// Turns any microphone rate into 16 kHz, 16-bit sound in 100 ms pieces.
class Capture extends AudioWorkletProcessor {
  constructor() { super(); this.step = sampleRate / 16000; this.at = 0; this.sum = 0; this.n = 0; this.out = new Int16Array(1600); this.i = 0; }
  process([input]) {
    const x = input[0];
    if (!x) return true;
    for (const v of x) {
      this.sum += v; this.n++; this.at++;
      if (this.at >= this.step) {
        this.at -= this.step;
        this.out[this.i++] = Math.max(-1, Math.min(1, this.sum / this.n)) * 32767;
        this.sum = this.n = 0;
        if (this.i === 1600) { this.port.postMessage(this.out.buffer, [this.out.buffer]); this.out = new Int16Array(1600); this.i = 0; }
      }
    }
    return true;
  }
}
registerProcessor('capture', Capture);
