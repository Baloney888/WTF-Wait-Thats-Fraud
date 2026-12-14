// npm run evaluate: plays whole unseen conversations through the same engine the app uses.
import { readFileSync } from 'node:fs';
import { Call } from './lib/analyse.js';

const calls = JSON.parse(readFileSync('data/calls.json', 'utf8'));
const tally = {};
for (const [kind, list] of Object.entries(calls)) {
  tally[kind] = { calm: 0, caution: 0, danger: 0 };
  for (const lines of list) {
    const call = new Call(), path = [];
    for (const l of lines) { await call.hear(l); path.push(call.risk); }
    tally[kind][call.level]++;
    console.log(`${kind.padEnd(7)} ${call.level.padEnd(8)} ${path.join(' > ').padEnd(22)} ${lines[0].slice(0, 60)}`);
  }
}
console.table(tally);
