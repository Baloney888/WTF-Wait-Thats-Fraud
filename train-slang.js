// Adds the seventh sign, "asks for something illegal", without touching the six scam signs.
import { readFileSync, writeFileSync } from 'node:fs';
import { embed } from './lib/embed.js';
import { parse, fit, predict } from './lib/classifier.js';

const read = (f) => parse(readFileSync(`data/${f}.tsv`, 'utf8'));
const train = [...read('train'), ...read('slang')], test = read('slang-test');
const said = new Set(train.map((r) => r.text.toLowerCase()));
if (test.some((r) => said.has(r.text.toLowerCase()))) throw new Error('Test sentence leaked into training data');

const own = fit(await embed(train.map((r) => r.text)), train.map((r) => [r.y[6]]), { l2: 0.1 });
const model = JSON.parse(readFileSync('model/tactics.json', 'utf8'));
// Rewrite the new detector in the scale the other six already use.
const w = own.heads[0], d = model.mean.length;
const head = w.slice(0, d).map((v, j) => (v * model.std[j]) / own.std[j]);
head.push(w[d] + w.slice(0, d).reduce((s, v, j) => s + (v * (model.mean[j] - own.mean[j])) / own.std[j], 0));
model.heads = [...model.heads.slice(0, 6), head];
const P = (await embed(test.map((r) => r.text))).map((x) => predict(model, x)[6]);
test.forEach((r, i) => console.log(r.y[6] === +(P[i] >= model.threshold) ? 'ok   ' : 'WRONG', P[i].toFixed(2), r.codes, r.text));
writeFileSync('model/tactics.json', JSON.stringify(model));
