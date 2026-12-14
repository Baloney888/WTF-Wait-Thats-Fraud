// Cuts live sound into sentences and turns each into text with Sarvam.
import { key } from './keys.js';

const RATE = 16000, FRAME = 480; // 30 ms
const START = 3, END = 20, MAX = 400, PRE = 12, MIN = 10; // in frames: a 0.6 s pause ends a sentence, 12 s at most
const TERMS = ['OTP', 'KYC', 'CBI', 'UPI', 'Aadhaar', 'AnyDesk', 'ganja', 'charas', 'cocaine', 'MDMA'];

export class Ears {
  constructor({ onText, onHearing, onProblem }) {
    Object.assign(this, { onText, onHearing, onProblem });
    this.lang = 'unknown'; this.reset();
  }

  reset() { this.rest = new Int16Array(0); this.pre = []; this.talk = []; this.loud = this.quiet = 0; this.floor = 120; this.on = false; this.jobs = Promise.resolve(); }

  push(buf) {
    const add = new Int16Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + (buf.byteLength & ~1)));
    const all = new Int16Array(this.rest.length + add.length);
    all.set(this.rest); all.set(add, this.rest.length);
    let i = 0;
    for (; i + FRAME <= all.length; i += FRAME) this.#frame(all.slice(i, i + FRAME));
    this.rest = all.slice(i);
  }

  #frame(f) {
    let s = 0;
    for (const v of f) s += v * v;
    const rms = Math.sqrt(s / f.length), speech = rms > Math.max(260, this.floor * 2.6);
    if (!speech) this.floor = this.floor * 0.97 + Math.min(rms, 900) * 0.03; // learn the room's noise
    if (!this.on) {
      this.pre.push(f); if (this.pre.length > PRE) this.pre.shift();
      this.loud = speech ? this.loud + 1 : 0;
      if (this.loud >= START) { this.on = true; this.talk = this.pre; this.pre = []; this.quiet = 0; this.onHearing(true); }
      return;
    }
    this.talk.push(f);
    this.quiet = speech ? 0 : this.quiet + 1;
    if (this.quiet >= END || this.talk.length >= MAX) this.#cut();
  }

  #cut() {
    const frames = this.talk, voiced = frames.length - this.quiet;
    this.on = false; this.talk = []; this.loud = this.quiet = 0;
    this.onHearing(false);
    if (voiced < MIN) return;
    const pcm = new Int16Array(frames.length * FRAME);
    frames.forEach((f, i) => pcm.set(f, i * FRAME));
    const text = transcribe(pcm, this.lang).catch((e) => { this.onProblem(e.message); return ''; });
    this.jobs = this.jobs.then(async () => { const t = await text; if (t.trim()) await this.onText(t.trim()); }); // keep spoken order
  }

  // End of call: use what was still being said, and wait for every sentence.
  async finish() { if (this.on) this.#cut(); await this.jobs; }
}

export function wav(pcm) {
  const h = Buffer.alloc(44), n = pcm.length * 2;
  h.write('RIFF', 0); h.writeUInt32LE(36 + n, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(n, 40);
  return Buffer.concat([h, Buffer.from(pcm.buffer, pcm.byteOffset, n)]);
}

export async function transcribe(pcm, lang) {
  const form = new FormData();
  form.set('model', 'saaras:v4');
  form.set('mode', 'transcribe');
  form.set('language_code', lang);
  form.set('keyterms', JSON.stringify(TERMS));
  form.set('file', new Blob([wav(pcm)], { type: 'audio/wav' }), 'speech.wav');
  const res = await fetch('https://api.sarvam.ai/speech-to-text', { method: 'POST', headers: { 'api-subscription-key': key('SARVAM_API_KEY') }, body: form, signal: AbortSignal.timeout(12000) })
    .catch(() => { throw new Error('Cannot reach Sarvam. Check the internet connection.'); });
  if (!res.ok) {
    console.error('Sarvam', res.status, (await res.text()).slice(0, 300));
    throw new Error({ 401: 'Sarvam rejected the key. Check SARVAM_API_KEY in .env.', 403: 'Sarvam rejected the key. Check SARVAM_API_KEY in .env.', 402: 'Sarvam credits are used up.', 429: 'Sarvam is busy. Slow down for a moment.' }[res.status] ?? `Sarvam error ${res.status}.`);
  }
  return (await res.json()).transcript ?? '';
}
