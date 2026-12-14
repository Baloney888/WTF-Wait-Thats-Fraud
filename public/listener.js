// Listens to the microphone or to a caller. Uses Sarvam through the server when there is a key, otherwise Chrome.
import { Mic, micSupported } from './mic.js';
import { capture, level } from './sound.js';

export class Listener {
  constructor({ send, ...on }) { this.send = send; Object.assign(this, on); this.chrome = new Mic(on); this.on = false; }

  start(lang, remote = null) {
    Object.assign(this, { on: true, lang, remote, muted: false, loudAt: performance.now(), quiet: false });
    this.send({ type: 'listen', on: true, lang: lang === 'auto' ? 'unknown' : lang, source: remote ? 'call' : 'mic' });
  }

  // The server says which engine to use. It can also switch to Chrome in the middle of a call.
  async use(engine) {
    if (!this.on) return;
    this.#release();
    this.cloud = engine === 'sarvam';
    if (!this.cloud) {
      if (!micSupported) return this.onProblem('Open this page in Google Chrome to use the microphone.', true);
      return this.chrome.start(this.lang === 'auto' ? 'en-IN' : this.lang, this.remote);
    }
    if (this.remote) return;
    const run = (this.run = {});
    let mic;
    try { mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } }); } catch { return this.onProblem('Microphone is blocked. Allow it in the address bar.', true); }
    if (run !== this.run) return mic.getTracks().forEach((t) => t.stop());
    this.mic = mic; this.ctx = new AudioContext();
    await capture(this.ctx, mic, (buf) => {
      if (run !== this.run) return;
      this.send.sound(this.muted ? new ArrayBuffer(buf.byteLength) : buf); // silence while the laptop itself is speaking
      this.sound(buf);
    });
  }

  // Level meter and a hint when nothing can be heard.
  sound(buf) {
    if (!this.on || !this.cloud) return;
    const v = level(buf), now = performance.now();
    this.onLevel(v);
    if (v > 0.05) { this.loudAt = now; if (this.quiet) { this.quiet = false; this.onProblem(''); } }
    else if (now - this.loudAt > 8000 && !this.quiet) { this.quiet = true; this.onProblem(this.remote ? "I hear silence from the caller. Check the phone's microphone." : `I hear silence from "${this.mic?.getAudioTracks()[0].label}". Is it the right microphone?`); }
  }

  mute(on) { if (this.remote) return; this.muted = on; if (this.on && !this.cloud) this.chrome.mute(on); }

  async finish() { if (this.on && !this.cloud) await this.chrome.finish(); this.#release(); this.on = false; }

  stop() { if (!this.on) return; this.on = false; this.#release(); this.send({ type: 'listen', on: false }); this.onInterim(''); this.onLevel(0); }

  #release() {
    this.run = null;
    if (this.chrome.on) this.chrome.stop();
    this.mic?.getTracks().forEach((t) => t.stop()); this.mic = null;
    this.ctx?.close(); this.ctx = null;
  }
}
