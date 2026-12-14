// Keeps Chrome's speech recognition running and never throws away heard words.
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const micSupported = !!SR;
const IDLE_MS = 1100;   // a pause this long ends a sentence
const MAX_WORDS = 14;   // do not let a fast talker delay the check
const words = (t) => t.trim().split(/\s+/).filter(Boolean);

export class Mic {
  constructor({ onText, onInterim, onProblem, onLevel }) {
    Object.assign(this, { onText, onInterim, onProblem, onLevel });
    this.on = false; this.muted = false;
  }

  // Pass a call's incoming sound as "remote" to listen to the caller instead of the microphone.
  async start(lang, remote = null) {
    this.on = true; this.lang = lang; this.ending = false;
    this.remote = remote; this.track = remote?.getAudioTracks()[0] ?? null;
    this.lastWords = performance.now(); this.loudSince = 0;
    this.#listen();
    await this.#meter();
  }

  stop() {
    this.#flush();
    this.on = false;
    const r = this.rec; this.rec = null; r?.abort();
    cancelAnimationFrame(this.frame); clearTimeout(this.idle);
    if (!this.remote) this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = this.remote = this.track = null;
    this.ctx?.close(); this.ctx = null;
    this.onInterim(''); this.onLevel(0);
  }

  // Let Chrome finish the last words before stopping.
  async finish() {
    if (!this.on) return;
    this.ending = true;
    try { this.rec?.stop(); } catch {}
    await new Promise((r) => setTimeout(r, 1000));
    this.stop();
  }

  // Ignore the laptop's own spoken warning. On a call we hear only the caller, so there is no need.
  mute(on) {
    if (this.track) return;
    if (on) this.#flush();
    this.muted = on;
    if (!on && this.on) this.#restart();
  }

  #listen() {
    const rec = (this.rec = new SR());
    this.used = new Map(); this.tail = null;
    Object.assign(rec, { lang: this.lang, continuous: true, interimResults: true });
    rec.onresult = (e) => {
      if (rec !== this.rec || this.muted) return;
      this.lastWords = performance.now();
      this.onProblem('');
      const open = [];
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const all = words(e.results[i][0].transcript), used = this.used.get(i) ?? 0;
        if (e.results[i].isFinal) {
          this.used.set(i, Infinity);
          if (used !== Infinity) this.#commit(all.slice(used));
        } else if (used !== Infinity) open.push({ i, all, fresh: all.slice(used) });
      }
      this.tail = open;
      const fresh = open.flatMap((o) => o.fresh);
      this.onInterim(fresh.join(' '));
      clearTimeout(this.idle);
      if (fresh.length >= MAX_WORDS) this.#flush();
      else if (fresh.length) this.idle = setTimeout(() => this.#flush(), IDLE_MS);
    };
    rec.onerror = (e) => {
      if (rec !== this.rec || e.error === 'no-speech' || e.error === 'aborted') return;
      const fatal = {
        'not-allowed': 'Microphone is blocked. Allow it in the address bar.',
        'service-not-allowed': 'This browser blocks speech recognition. Use Google Chrome.',
        'audio-capture': 'No microphone found. Check Windows sound settings.',
        'language-not-supported': 'This language is not available here.',
      }[e.error];
      this.onProblem(fatal ?? 'Speech recognition lost its internet connection. Trying again.', !!fatal);
      if (!fatal) this.delay = 1500;
    };
    // Chrome ends a session on its own after silence or about a minute. Keep the words, start again.
    rec.onend = () => {
      if (rec !== this.rec || !this.on) return;
      this.#flush();
      if (this.ending) return;
      setTimeout(() => { if (this.on && rec === this.rec) this.#listen(); }, this.delay ?? 50);
      this.delay = undefined;
    };
    try { this.track ? rec.start(this.track) : rec.start(); } catch { this.track = null; setTimeout(() => { if (this.on && rec === this.rec) this.#listen(); }, 400); }
  }

  #restart() {
    const r = this.rec; this.rec = null; r?.abort();
    this.lastWords = performance.now();
    setTimeout(() => this.on && !this.rec && this.#listen(), 150);
  }

  #flush() {
    clearTimeout(this.idle);
    for (const o of this.tail ?? []) { this.used.set(o.i, o.all.length); this.#commit(o.fresh); }
    this.tail = null;
    this.onInterim('');
  }

  #commit(list) { if (list.length && !this.muted) this.onText(list.join(' ')); }

  // A live level meter, so you can see whether the laptop hears anything at all.
  async #meter() {
    if (this.remote) this.stream = this.remote;
    else try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } });
      if (!this.on) return stream.getTracks().forEach((t) => t.stop());
      this.stream = stream;
    } catch { return; }
    const device = this.stream.getAudioTracks()[0].label;
    this.ctx = new AudioContext();
    const an = this.ctx.createAnalyser(); an.fftSize = 1024;
    this.ctx.createMediaStreamSource(this.stream).connect(an);
    const buf = new Float32Array(an.fftSize);
    let smooth = 0, heardAt = performance.now();
    const tick = () => {
      if (!this.on) return;
      an.getFloatTimeDomainData(buf);
      const level = Math.min(1, Math.sqrt(buf.reduce((s, v) => s + v * v, 0) / buf.length) * 9);
      smooth = Math.max(level, smooth * 0.9);
      this.onLevel(smooth);
      const now = performance.now();
      if (level > 0.12) { heardAt = now; this.loudSince ||= now; } else if (now - heardAt > 1500) this.loudSince = 0;
      if (now - heardAt > 8000 && now - this.lastWords > 8000) this.onProblem(this.remote ? 'The caller is quiet.' : `I hear silence from "${device}". Is it the right microphone?`);
      else if (!this.muted && this.loudSince && now - this.loudSince > 7000 && now - this.lastWords > 7000) {
        // If this Chrome cannot read the call directly, use the microphone, which hears the speaker.
        this.track = null;
        this.onProblem('I hear sound but no words. Come closer, or check the language.');
        this.loudSince = now; this.#restart();
      }
      this.frame = requestAnimationFrame(tick);
    };
    tick();
  }
}
