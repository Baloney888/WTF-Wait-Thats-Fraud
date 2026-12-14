// One small logistic-regression head per scam tactic, on top of the sentence vectors.
export const TACTICS = { A: 'authority', F: 'fear', I: 'isolation', U: 'urgency', P: 'payment', C: 'credentials', D: 'illegal' };
export const sigmoid = (z) => 1 / (1 + Math.exp(-z));

export function parse(tsv) {
  return tsv.split(/\r?\n/).filter(Boolean).map((l) => {
    const [codes, text] = l.split('\t');
    return { text, codes, y: Object.keys(TACTICS).map((c) => +codes.includes(c)) };
  });
}

export function fit(X, Y, { l2, epochs = 400, lr = 0.05 }) {
  const n = X.length, d = X[0].length, k = Y[0].length;
  const mean = Array(d).fill(0), std = Array(d).fill(0);
  for (const x of X) x.forEach((v, j) => (mean[j] += v / n));
  for (const x of X) x.forEach((v, j) => (std[j] += (v - mean[j]) ** 2 / n));
  for (let j = 0; j < d; j++) std[j] = Math.sqrt(std[j]) + 1e-6;
  const Z = X.map((x) => x.map((v, j) => (v - mean[j]) / std[j]));
  const heads = [];
  for (let t = 0; t < k; t++) {
    const pos = Y.reduce((s, y) => s + y[t], 0), wPos = Math.sqrt((n - pos) / pos);
    const w = new Float64Array(d + 1), m = new Float64Array(d + 1), v = new Float64Array(d + 1);
    for (let e = 1; e <= epochs; e++) {
      const g = new Float64Array(d + 1);
      for (let i = 0; i < n; i++) {
        let z = w[d];
        for (let j = 0; j < d; j++) z += w[j] * Z[i][j];
        const err = (sigmoid(z) - Y[i][t]) * (Y[i][t] ? wPos : 1) / n;
        for (let j = 0; j < d; j++) g[j] += err * Z[i][j];
        g[d] += err;
      }
      for (let j = 0; j <= d; j++) {
        if (j < d) g[j] += l2 * w[j];
        m[j] = 0.9 * m[j] + 0.1 * g[j];
        v[j] = 0.999 * v[j] + 0.001 * g[j] * g[j];
        w[j] -= (lr * 0.1 * (m[j] / (1 - 0.9 ** e))) / (Math.sqrt(v[j] / (1 - 0.999 ** e)) + 1e-8);
      }
    }
    heads.push([...w]);
  }
  return { mean, std, heads };
}

export const predict = (model, x) =>
  model.heads.map((w) => {
    let z = w[x.length];
    for (let j = 0; j < x.length; j++) z += (w[j] * (x[j] - model.mean[j])) / model.std[j];
    return sigmoid(z);
  });

export function metrics(P, Y, thr = 0.5) {
  const names = Object.values(TACTICS).slice(0, P[0].length);
  const rows = names.map((name, t) => {
    let tp = 0, fp = 0, fn = 0;
    P.forEach((p, i) => {
      const hit = p[t] >= thr;
      if (hit && Y[i][t]) tp++; else if (hit) fp++; else if (Y[i][t]) fn++;
    });
    return { tactic: name, precision: tp / (tp + fp || 1), recall: tp / (tp + fn || 1), f1: (2 * tp) / (2 * tp + fp + fn || 1) };
  });
  const benign = Y.map((y, i) => [y, P[i]]).filter(([y]) => !y.some(Boolean));
  return {
    rows,
    macroF1: rows.reduce((s, r) => s + r.f1, 0) / rows.length,
    falseAlarms: benign.filter(([, p]) => p.some((v) => v >= thr)).length,
    benign: benign.length,
  };
}
