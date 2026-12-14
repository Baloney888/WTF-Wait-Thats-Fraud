// npm run train: learns from data/train.tsv, then scores once on the held-out data/test.tsv
import { readFileSync, writeFileSync } from 'node:fs';
import { embed, MODEL } from './lib/embed.js';
import { parse, fit, predict, metrics } from './lib/classifier.js';

const train = parse(readFileSync('data/train.tsv', 'utf8'));
const test = parse(readFileSync('data/test.tsv', 'utf8'));
const seen = new Set(train.map((r) => r.text.toLowerCase()));
if (test.some((r) => seen.has(r.text.toLowerCase()))) throw new Error('Test sentence leaked into training data');

const X = await embed(train.map((r) => r.text)), Y = train.map((r) => r.y);
// Choose regularisation and alert threshold by 5-fold cross-validation on training data only.
// The score trades accuracy against false alarms, because a tool that cries wolf gets ignored.
let best = { score: -1 };
for (const l2 of [0.1, 0.3, 1, 3]) {
  const P = [];
  for (let f = 0; f < 5; f++) {
    const keep = X.map((_, i) => i).filter((i) => i % 5 !== f);
    const m = fit(keep.map((i) => X[i]), keep.map((i) => Y[i]), { l2 });
    X.forEach((x, i) => { if (i % 5 === f) P[i] = predict(m, x); });
  }
  for (const thr of [0.45, 0.5, 0.55, 0.6, 0.65]) {
    const s = metrics(P, Y, thr);
    const score = s.macroF1 - 0.5 * (s.falseAlarms / s.benign);
    console.log(`l2=${l2} threshold=${thr} cross-val F1=${s.macroF1.toFixed(3)} false alarms=${s.falseAlarms}/${s.benign}`);
    if (score > best.score) best = { l2, thr, score };
  }
}
const model = fit(X, Y, { l2: best.l2 });
const P = (await embed(test.map((r) => r.text))).map((x) => predict(model, x));
const s = metrics(P, test.map((r) => r.y), best.thr);
console.log(`\nHeld-out test (${test.length} sentences), l2=${best.l2}, threshold=${best.thr}`);
console.table(s.rows.map((r) => ({ ...r, precision: +r.precision.toFixed(2), recall: +r.recall.toFixed(2), f1: +r.f1.toFixed(2) })));
console.log(`macro F1 ${s.macroF1.toFixed(3)} | false alarms ${s.falseAlarms}/${s.benign}`);
test.forEach((r, i) => {
  const got = P[i].map((p, t) => (p >= best.thr ? 'AFIUPC'[t] : '')).join('') || 'N';
  if (got !== r.codes) console.log(`  expected ${r.codes} got ${got}: ${r.text}  [${P[i].map((p) => p.toFixed(2))}]`);
});
writeFileSync('model/tactics.json', JSON.stringify({
  embedder: MODEL, trainedOn: train.length, l2: best.l2, threshold: best.thr,
  test: { size: test.length, macroF1: s.macroF1, falseAlarms: s.falseAlarms, benign: s.benign, rows: s.rows },
  ...model,
}));
