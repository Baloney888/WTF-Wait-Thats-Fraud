import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { embed, normalise } from './embed.js';
import { predict, TACTICS } from './classifier.js';

export const model = JSON.parse(readFileSync(new URL('../model/tactics.json', import.meta.url)));
const types = JSON.parse(readFileSync(new URL('../model/types.json', import.meta.url)));
const NAMES = Object.values(TACTICS);
const THRESHOLD = model.threshold;
const CHUNK_MARGIN = 0.1; // a fragment has less context than a full sentence, so ask for more certainty
const bar = (t, base) => (NAMES[t] === 'illegal' ? Math.max(base, 0.72) : base); // a single word must not turn the screen red too easily

// How much each tactic alone should worry us. Saying "I am from the bank" is normal, so authority
// is low. Scam tactics reach red only in combination. A request to do something illegal can reach red alone.
const WEIGHT = { authority: 0.2, fear: 0.4, isolation: 0.5, urgency: 0.2, payment: 0.45, credentials: 0.6, illegal: 0.8 };
export const LEVELS = { caution: 35, danger: 70 };

const score = async (texts) => (await embed(texts)).map((x) => predict(model, x));
const JOIN_MS = 6000; // live speech within this gap may be one sentence cut in two

// Speech arrives as long unpunctuated runs, so slide a window across it.
function windows(text) {
  const parts = text.split(/(?<=[.?!।])\s+/).filter((s) => normalise(s));
  return parts.flatMap((part) => {
    const w = part.split(/\s+/);
    if (w.length <= 10) return [{ text: part, bar: THRESHOLD }];
    const out = w.length <= 22 ? [{ text: part, bar: THRESHOLD }] : [];
    for (let i = 0; i < w.length; i += 5) {
      out.push({ text: w.slice(i, i + 10).join(' '), bar: THRESHOLD + CHUNK_MARGIN });
      if (i + 10 >= w.length) break;
    }
    return out;
  });
}

// Remove each three-word phrase in turn. The one whose removal hurts confidence most is the reason.
async function keyPhrase(text, t) {
  const w = text.split(/\s+/), span = 3;
  if (w.length <= span + 1) return text;
  const cut = w.slice(0, w.length - span + 1).map((_, i) => [...w.slice(0, i), ...w.slice(i + span)].join(' '));
  const left = (await score(cut)).map((p) => p[t]);
  const i = left.indexOf(Math.min(...left));
  return w.slice(i, i + span).join(' ');
}

export class Call {
  constructor() { this.reset(); }

  reset() {
    this.reviews = [];
    this.aiKind = null;
    this.evidence = Object.fromEntries(NAMES.map((n) => [n, 0]));
    this.entries = [];
    this.typeScores = types.names.map(() => 0);
    this.hash = '0'.repeat(64);
    this.startedAt = new Date().toISOString();
  }

  get risk() {
    return Math.round(100 * (1 - NAMES.reduce((p, n) => p * (1 - WEIGHT[n] * this.evidence[n]), 1)));
  }

  get level() {
    return this.risk >= LEVELS.danger ? 'danger' : this.risk >= LEVELS.caution ? 'caution' : 'calm';
  }

  // The most likely kind of scam, named only once the call is already suspicious.
  get kind() {
    if (this.level === 'calm') return null;
    if (this.aiKind) return this.aiKind;
    const part = (n) => WEIGHT[n] * this.evidence[n];
    if (this.evidence.illegal && NAMES.every((n) => part(n) <= part('illegal'))) return 'illegal';
    const [best, second] = this.typeScores.toSorted((a, b) => b - a);
    return best > 0.4 && best > second * 1.25 ? types.names[this.typeScores.indexOf(best)] : null; // unsure: do not guess
  }

  async hear(text, live = false) {
    const started = performance.now();
    const parts = windows(text);
    if (!parts.length) return null;
    // Microphones split sentences at pauses. Also read the end of the last line together with this one.
    const prev = this.entries.at(-1);
    const joinable = live && prev?.live && Date.now() - Date.parse(prev.at) < JOIN_MS && text.split(/\s+/).length <= 8;
    if (joinable) parts.push({ text: [...prev.text.split(/\s+/).slice(-6), text].join(' '), bar: THRESHOLD + CHUNK_MARGIN, joined: true });
    const vectors = await embed(parts.map((p) => p.text));
    const probs = vectors.map((x) => predict(model, x));
    const tactics = [];
    for (let t = 0; t < NAMES.length; t++) {
      let b = -1;
      probs.forEach((p, i) => {
        if (parts[i].joined && prev.tactics.some((x) => x.name === NAMES[t])) return;
        if (p[t] >= bar(t, parts[i].bar) && (b < 0 || p[t] > probs[b][t])) b = i;
      });
      if (b < 0) continue;
      const confidence = probs[b][t];
      this.evidence[NAMES[t]] = Math.max(this.evidence[NAMES[t]], confidence);
      tactics.push({ name: NAMES[t], confidence, because: await keyPhrase(parts[b].text, t) });
    }
    if (tactics.length) predict(types, vectors[0]).forEach((p, i) => { this.typeScores[i] += p; });
    const entry = { n: this.entries.length + 1, at: new Date().toISOString(), text, live, tactics, risk: this.risk };
    // Each entry's fingerprint includes the previous one, so editing an old line breaks the chain.
    this.hash = createHash('sha256').update(this.hash + JSON.stringify(entry)).digest('hex');
    entry.hash = this.hash;
    entry.ms = Math.round(performance.now() - started);
    this.entries.push(entry);
    return entry;
  }

  // Add what Gemini understood. It can never hide a scam sign that the local model found. The one thing
  // it may clear is a drug alarm, because "a coke and chips" needs more context than one sentence gives.
  review({ findings, kind }, lines = []) {
    let changed = false;
    for (const n of lines) {
      const e = this.entries[n - 1], clear = !!e?.tactics.some((t) => t.name === 'illegal') && !findings.some((f) => f.line === n && f.tactic === 'illegal');
      if (!e || !!e.cleared === clear) continue;
      e.cleared = clear; changed = true;
      this.#seal({ line: n, tactic: 'illegal', cleared: clear });
    }
    for (const f of findings) {
      const entry = this.entries[f.line - 1];
      if (!entry || (f.tactic === 'illegal' && f.confidence < 0.75) || entry.ai?.some((a) => a.name === f.tactic)) continue;
      const { line, tactic, confidence, quote, meaning } = f;
      (entry.ai ??= []).push({ name: tactic, confidence, because: quote, meaning });
      this.#seal({ line, tactic, confidence, quote, meaning });
      changed = true;
    }
    const named = ['none', 'unknown'].includes(kind) ? this.aiKind : kind;
    if (named !== this.aiKind) { this.aiKind = named; changed = true; }
    if (changed) {
      // The risk after each line, including what was understood later.
      const seen = {};
      for (const e of this.entries) {
        for (const t of [...e.tactics.filter((t) => !(e.cleared && t.name === 'illegal')), ...(e.ai ?? [])]) seen[t.name] = Math.max(seen[t.name] ?? 0, t.confidence);
        e.now = Math.round(100 * (1 - NAMES.reduce((p, n) => p * (1 - WEIGHT[n] * (seen[n] ?? 0)), 1)));
      }
      for (const n of NAMES) this.evidence[n] = seen[n] ?? 0;
    }
    return changed;
  }

  #seal(what) {
    const review = { review: this.reviews.length + 1, at: new Date().toISOString(), ...what };
    this.hash = createHash('sha256').update(this.hash + JSON.stringify(review)).digest('hex');
    this.reviews.push(review);
  }

  snapshot() {
    return { risk: this.risk, level: this.level, kind: this.kind, evidence: this.evidence, entries: this.entries, reviews: this.reviews, hash: this.hash, startedAt: this.startedAt };
  }
}
