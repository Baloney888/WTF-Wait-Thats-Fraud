// The laptop's side of a call: ring, answer, talk, hang up. Sound travels through this laptop's own server,
// so it works on any network where the phone could open the page.
import { $ } from './shared.js';
import { capture, Voice } from './sound.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export class Phone {
  // onAnswer(callerStream) runs when the call starts, onPiece(sound) for everything the caller says, onEnd(talked) when it is over.
  constructor({ signal, sendSound, ring, onAnswer, onPiece, onEnd, onProblem }) {
    Object.assign(this, { signal, sendSound, ring, onAnswer, onPiece, onEnd, onProblem });
    $('#answer').onclick = () => this.answer();
    $('#decline').onclick = () => { this.signal({ type: 'bye', declined: true }); this.#close(); };
    $('#hangup').onclick = () => { this.signal({ type: 'bye' }); this.#close(); };
    $('#incoming').addEventListener('cancel', (e) => e.preventDefault());
  }

  get busy() { return !!this.call; }

  receive(m) {
    if (m.type === 'bye') return this.#close();
    if (m.type !== 'ring') return;
    if (this.busy) return this.signal({ type: 'bye', declined: true });
    this.call = {}; this.talked = false; this.pieces = 0;
    $('#who').textContent = $('#talkingto').textContent = m.name;
    document.querySelectorAll('dialog[open]').forEach((d) => d.close());
    $('#incoming').showModal(); $('#answer').focus();
    this.#ringing();
  }

  async #ringing() { const c = this.call; while (this.call === c && $('#incoming').open) { this.ring(); await wait(2200); } }

  // Sound from the caller.
  hear(buf) {
    if (!this.talked) return;
    this.pieces++;
    this.voice.play(buf);
    this.onPiece(buf);
  }

  async answer() {
    $('#incoming').close();
    const call = this.call;
    if (!call) return;
    this.ctx = new AudioContext(); this.ctx.resume();
    this.voice = new Voice(this.ctx);
    this.talked = true;
    this.#timer();
    this.onAnswer(this.voice.stream);
    this.signal({ type: 'answered' });
    setTimeout(() => { if (call === this.call && !this.pieces) this.onProblem("No sound is arriving from the caller's phone. Ask them to allow the microphone and call again."); }, 5000);
    let mic;
    try { mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); } catch { return this.onProblem('Microphone is blocked, so the caller cannot hear you. Allow it in the address bar.'); }
    if (call !== this.call) return mic.getTracks().forEach((t) => t.stop());
    this.mic = mic;
    capture(this.ctx, mic, (buf) => call === this.call && this.sendSound(buf));
  }

  #timer() {
    const from = Date.now(), show = () => ($('#calltime').textContent = new Date(Date.now() - from).toISOString().slice(14, 19));
    show(); this.tick = setInterval(show, 1000);
  }

  #close() {
    if (!this.call) return;
    const { talked, ctx } = this;
    this.call = this.ctx = null; this.talked = false;
    clearInterval(this.tick);
    if ($('#incoming').open) $('#incoming').close();
    this.mic?.getTracks().forEach((t) => t.stop()); this.mic = null;
    Promise.resolve(this.onEnd(talked)).finally(() => ctx?.close());
  }
}
