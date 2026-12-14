// The laptop's side of a call: ring, answer, talk, hang up.
import { $ } from './shared.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const gathered = (p) => new Promise((r) => {
  if (p.iceGatheringState === 'complete') return r();
  p.addEventListener('icegatheringstatechange', () => p.iceGatheringState === 'complete' && r());
  setTimeout(r, 2500);
});

export class Phone {
  // onAnswer(remoteStream) runs when the caller can be heard, onEnd(talked) when the call is over.
  constructor({ signal, ring, onAnswer, onEnd, onProblem }) {
    Object.assign(this, { signal, ring, onAnswer, onEnd, onProblem });
    $('#answer').onclick = () => this.answer();
    $('#decline').onclick = () => { this.signal({ type: 'bye', declined: true }); this.#close(); };
    $('#hangup').onclick = () => { this.signal({ type: 'bye' }); this.#close(); };
    $('#incoming').addEventListener('cancel', (e) => e.preventDefault());
  }

  get busy() { return !!this.offer; }

  receive(m) {
    if (m.type === 'bye') return this.#close();
    if (m.type !== 'ring') return;
    if (this.busy) return this.signal({ type: 'bye', declined: true });
    this.offer = m.sdp; this.name = m.name; this.talked = false;
    $('#who').textContent = $('#talkingto').textContent = m.name;
    document.querySelectorAll('dialog[open]').forEach((d) => d.close());
    $('#incoming').showModal(); $('#answer').focus();
    this.#ringing();
  }

  async #ringing() { const o = this.offer; while (this.offer === o && $('#incoming').open) { this.ring(); await wait(2200); } }

  async answer() {
    $('#incoming').close();
    const pc = (this.pc = new RTCPeerConnection());
    pc.ontrack = (e) => {
      const stream = e.streams[0];
      $('#callsound').srcObject = stream;
      $('#callsound').play().catch(() => {});
      if (!this.talked) { this.talked = true; this.#timer(); this.onAnswer(stream); }
    };
    pc.onconnectionstatechange = () => {
      if (pc !== this.pc) return;
      if (pc.connectionState === 'failed') { this.onProblem('The call could not connect. Put both devices on the same Wi-Fi.'); this.signal({ type: 'bye' }); this.#close(); }
    };
    try {
      this.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch { this.onProblem('Microphone is blocked, so the caller cannot hear you. Allow it in the address bar.'); }
    if (pc !== this.pc) return this.mic?.getTracks().forEach((t) => t.stop());
    this.mic?.getTracks().forEach((t) => pc.addTrack(t, this.mic));
    await pc.setRemoteDescription({ type: 'offer', sdp: this.offer });
    await pc.setLocalDescription(await pc.createAnswer());
    await gathered(pc);
    if (pc === this.pc) this.signal({ type: 'answer', sdp: pc.localDescription.sdp });
  }

  #timer() {
    const from = Date.now(), show = () => ($('#calltime').textContent = new Date(Date.now() - from).toISOString().slice(14, 19));
    show(); this.tick = setInterval(show, 1000);
  }

  #close() {
    if (!this.offer) return;
    const talked = this.talked, pc = this.pc;
    this.offer = this.pc = null; this.talked = false;
    clearInterval(this.tick);
    if ($('#incoming').open) $('#incoming').close();
    this.mic?.getTracks().forEach((t) => t.stop()); this.mic = null;
    // Listening stops first, so the last words are kept. Then the line closes.
    Promise.resolve(this.onEnd(talked)).finally(() => pc?.close());
  }
}
