import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { embed, normalise } from './embed.js';
import { predict, TACTICS } from './classifier.js';

export const model = JSON.parse(readFileSync(new URL('../model/tactics.json', import.meta.url)));
const NAMES = Object.values(TACTICS);
const THRESHOLD = model.threshold;

// How much each tactic alone should worry us. Saying "I am from the bank" is normal, so authority
// is low. No single tactic reaches the red level: it takes a combination, as in real scams.
const WEIGHT = { authority: 0.2, fear: 0.4, isolation: 0.5, urgency: 0.2, payment: 0.45, credentials: 0.6 };
export const LEVELS = { caution: 35, danger: 70 };

const score = async (texts) => (await embed(texts)).map((x) => predict(model, x));

// Speech arrives as long unpunctuated runs, so slide a window across it.
function windows(text) {
  const parts = text.split(/(?<=[.?!।])\s+/).filter((s) => normalise(s));
  return parts.flatMap((part) => {
    const w = part.split(/\s+/);
    if (w.length <= 16) return [part];
    const out = [];
    for (let i = 0; i < w.length; i += 8) {
      out.push(w.slice(i, i + 14).join(' '));
      if (i + 14 >= w.length) break;
    }
    return out;
  });
}

// Remove each word pair in turn and measure how far the model's confidence falls.
async function keyWords(text, t) {
  const w = text.split(/\s+/);
  if (w.length < 3) return text;
  const variants = w.slice(0, -1).map((_, i) => [...w.slice(0, i), ...w.slice(i + 2)].join(' '));
  const [full, ...rest] = await score([text, ...variants]);
  const drop = Array(w.length).fill(0);
  rest.forEach((p, i) => { drop[i] += full[t] - p[t]; drop[i + 1] += full[t] - p[t]; });
  const max = Math.max(...drop);
  if (max <= 0.02) return text;
  return w.filter((_, i) => drop[i] >= max * 0.5).join(' ');
}

export class Call {
  constructor() { this.reset(); }

  reset() {
    this.evidence = Object.fromEntries(NAMES.map((n) => [n, 0]));
    this.entries = [];
    this.hash = '0'.repeat(64);
    this.startedAt = new Date().toISOString();
  }

  get risk() {
    return Math.round(100 * (1 - NAMES.reduce((p, n) => p * (1 - WEIGHT[n] * this.evidence[n]), 1)));
  }

  get level() {
    return this.risk >= LEVELS.danger ? 'danger' : this.risk >= LEVELS.caution ? 'caution' : 'calm';
  }

  async hear(text) {
    const started = performance.now();
    const parts = windows(text);
    if (!parts.length) return null;
    const probs = await score(parts);
    const tactics = [];
    for (let t = 0; t < NAMES.length; t++) {
      let b = 0;
      probs.forEach((p, i) => { if (p[t] > probs[b][t]) b = i; });
      const confidence = probs[b][t];
      if (confidence < THRESHOLD) continue;
      this.evidence[NAMES[t]] = Math.max(this.evidence[NAMES[t]], confidence);
      tactics.push({ name: NAMES[t], confidence, because: await keyWords(parts[b], t) });
    }
    const entry = { n: this.entries.length + 1, at: new Date().toISOString(), text, tactics, risk: this.risk };
    // Each entry's fingerprint includes the previous one, so editing an old line breaks the chain.
    this.hash = createHash('sha256').update(this.hash + JSON.stringify(entry)).digest('hex');
    entry.hash = this.hash;
    entry.ms = Math.round(performance.now() - started);
    this.entries.push(entry);
    return entry;
  }

  snapshot() {
    return { risk: this.risk, level: this.level, evidence: this.evidence, entries: this.entries, hash: this.hash, startedAt: this.startedAt };
  }
}
