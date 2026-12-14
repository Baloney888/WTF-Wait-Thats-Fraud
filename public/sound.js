// Microphone in and voice out, as small pieces of 16 kHz sound. Shared by the laptop and the phone.
export const level = (buf) => { const a = new Int16Array(buf); let s = 0; for (const v of a) s += v * v; return Math.min(1, (Math.sqrt(s / a.length) / 32768) * 9); };

export async function capture(ctx, stream, onPiece) {
  await ctx.audioWorklet.addModule('/worklet.js');
  const from = ctx.createMediaStreamSource(stream), node = new AudioWorkletNode(ctx, 'capture', { numberOfOutputs: 1 }), mute = ctx.createGain();
  mute.gain.value = 0;
  node.port.onmessage = (e) => onPiece(e.data);
  from.connect(node).connect(mute).connect(ctx.destination); // must reach an output, or Safari never runs it
  return () => { node.port.onmessage = null; from.disconnect(); node.disconnect(); mute.disconnect(); };
}

export class Voice {
  constructor(ctx) { this.ctx = ctx; this.next = 0; this.copy = ctx.createMediaStreamDestination(); }
  get stream() { return this.copy.stream; }
  play(buf) {
    const pcm = new Int16Array(buf), b = this.ctx.createBuffer(1, pcm.length, 16000), ch = b.getChannelData(0), now = this.ctx.currentTime;
    for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i] / 32768;
    if (this.next < now) this.next = now + 0.15;        // start, or recover from a gap
    if (this.next > now + 1) return;                    // too far behind: skip to stay live
    const s = this.ctx.createBufferSource();
    s.buffer = b; s.connect(this.ctx.destination); s.connect(this.copy); s.start(this.next);
    this.next += b.duration;
  }
}
