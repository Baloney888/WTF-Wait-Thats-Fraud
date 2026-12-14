// npm run evaluate: plays whole unseen conversations through the same engine the app uses.
import { readFileSync } from 'node:fs';
import { Call } from './lib/analyse.js';

const tally = {};
for (const [file, live] of [['calls', false], ['calls2', true], ['calls3', true]])
for (const [kind, list] of Object.entries(JSON.parse(readFileSync(`data/${file}.json`, 'utf8')))) {
  const key = `${file} ${kind}`;
  tally[key] = { calm: 0, caution: 0, danger: 0 };
  for (const lines of list) {
    const call = new Call(), path = [];
    for (const l of lines) { await call.hear(l, live); path.push(call.risk); }
    tally[key][call.level]++;
    console.log(`${kind.padEnd(7)} ${call.level.padEnd(8)} ${path.join(' > ').padEnd(22)} ${(call.kind ?? '').padEnd(9)} ${lines[0].slice(0, 50)}`);
  }
}
console.table(tally);
