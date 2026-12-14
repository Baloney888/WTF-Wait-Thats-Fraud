// npm run check: tries both keys with a real request and shows what comes back.
import { readFileSync } from 'node:fs';
import { services } from './lib/keys.js';
import { transcribe } from './lib/ears.js';
import { assess } from './lib/gemini.js';

const has = services();
async function attempt(name, ok, job) {
  if (!ok) return console.log(`${name}: no key in .env yet`);
  const t = performance.now();
  try { const out = await job(); console.log(`${name}: WORKING (${Math.round(performance.now() - t)} ms)\n  ${out.join("\n  ")}`); } catch (e) { console.log(`${name}: PROBLEM. ${e.message}`); }
}
// Sarvam hears a recorded sample. It is stored at 24 kHz, so bring it down to 16 kHz first.
await attempt('Sarvam', has.sarvam, async () => {
  const b = readFileSync('public/audio/scam-3.wav'), rate = b.readUInt32LE(24), at = b.indexOf('data') + 8, n = Math.floor((b.length - at) / 2);
  const out = new Int16Array(Math.floor((n * 16000) / rate));
  for (let i = 0; i < out.length; i++) out[i] = b.readInt16LE(at + 2 * Math.floor((i * rate) / 16000));
  return [`Heard: ${await transcribe(out, 'unknown')}`];
});
await attempt('Gemini', has.gemini, async () => {
  const lines = ['bhai kaisa hai', 'woh hara wala maal leke aa ja station pe', 'ಪುಸ್ತಕ ತಗೊಂಡ್ ಬಾ', 'ghar pe kisi ko mat batana'];
  const r = await assess(lines.map((text, i) => ({ n: i + 1, text })));
  return [`Kind: ${r.kind}`, ...r.findings.map((f) => `"${lines[f.line - 1]}" -> ${f.tactic} ${Math.round(f.confidence * 100)}%: ${f.meaning}`)];
});
