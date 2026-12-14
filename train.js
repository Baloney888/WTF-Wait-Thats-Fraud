// npm run train: learns from data/train.tsv, then scores once on the held-out data/test.tsv
import { readFileSync, writeFileSync } from 'node:fs';
import { embed, MODEL } from './lib/embed.js';
import { parse, fit, predict, metrics } from './lib/classifier.js';

const six = (rows) => rows.map((r) => ({ ...r, y: r.y.slice(0, 6) })); // the seventh sign has its own step: train-slang.js
const train = six(parse(readFileSync('data/train.tsv', 'utf8')));
const test = six(parse(readFileSync('data/test.tsv', 'utf8')));
const seen = new Set(train.map((r) => r.text.toLowerCase()));
if (test.some((r) => seen.has(r.text.toLowerCase()))) throw new Error('Test sentence leaked into training data');

// Callers often run several tactics together in one breath, so also train on joined sentences.
// Both halves come from the same fold, which keeps cross-validation free of leakage.
let seed = 7;
const rand = (n) => ((seed = (seed * 48271) % 2147483647) % n);
const script = (t) => (/[\u0900-\u097f]/.test(t) ? 'hi' : /[\u0c80-\u0cff]/.test(t) ? 'kn' : 'latin');
const rows = train.map((r, i) => ({ ...r, fold: i % 5 }));
while (rows.length < train.length * 2) {
  const i = rand(train.length), j = rand(train.length), a = train[i], b = train[j];
  if (i === j || i % 5 !== j % 5 || script(a.text) !== script(b.text)) continue;
  rows.push({ text: a.text + ' ' + b.text, y: a.y.map((v, t) => v | b.y[t]), fold: i % 5 });
}
// The live engine also checks short chunks of speech. Any chunk of normal talk is still normal.
for (const r of rows.filter((r) => !r.y.some(Boolean))) {
  const w = r.text.split(/\s+/);
  if (w.length < 8) continue;
  const at = rand(w.length - 5);
  rows.push({ text: w.slice(at, at + 10).join(' '), y: r.y, fold: r.fold });
}
const X = await embed(rows.map((r) => r.text)), Y = rows.map((r) => r.y);
// Choose regularisation and alert threshold by 5-fold cross-validation on training data only.
// The score trades accuracy against false alarms, because a tool that cries wolf gets ignored.
let best = { score: -1 };
for (const l2 of [0.1, 0.3, 1, 3]) {
  const P = [];
  for (let f = 0; f < 5; f++) {
    const keep = X.map((_, i) => i).filter((i) => rows[i].fold !== f);
    const m = fit(keep.map((i) => X[i]), keep.map((i) => Y[i]), { l2 });
    X.forEach((x, i) => { if (rows[i].fold === f) P[i] = predict(m, x); });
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
// Second, smaller model: which kind of scam is it? Used only after the tactics raise a warning.
const kinds = readFileSync('data/types.tsv', 'utf8').split(/\r?\n/).filter(Boolean).map((l) => l.split('\t'));
const names = [...new Set(kinds.map(([k]) => k))];
const KX = await embed(kinds.map(([, t]) => t)), KY = kinds.map(([k]) => names.map((n) => +(n === k)));
const argmax = (p) => p.indexOf(Math.max(...p));
let right = 0;
for (let f = 0; f < 8; f++) {
  const keep = KX.map((_, i) => i).filter((i) => i % 8 !== f);
  const m = fit(keep.map((i) => KX[i]), keep.map((i) => KY[i]), { l2: 0.3 });
  KX.forEach((x, i) => { if (i % 8 === f) right += KY[i][argmax(predict(m, x))]; });
}
console.log(`Scam type: ${right}/${KX.length} correct in 8-fold cross-validation`);
writeFileSync('model/types.json', JSON.stringify({ names, crossVal: right / KX.length, ...fit(KX, KY, { l2: 0.3 }) }));

writeFileSync('model/tactics.json', JSON.stringify({
  embedder: MODEL, trainedOn: train.length, l2: best.l2, threshold: best.thr,
  test: { size: test.length, macroF1: s.macroF1, falseAlarms: s.falseAlarms, benign: s.benign, rows: s.rows },
  ...model,
}));
