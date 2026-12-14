// Plays a voice file. If it is missing, the browser's own voice reads the text.
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let clip;
export function stopVoice() { clip?.pause(); clip = null; window.speechSynthesis?.cancel(); }
export function playVoice(name, text, lang = 'en-IN') {
  stopVoice();
  return new Promise((done) => {
    const a = (clip = new Audio(`/audio/${name}.wav`));
    let used = false;
    const fallback = () => {
      if (used) return;
      used = true;
      if (!window.speechSynthesis) return wait(1200 + text.length * 30).then(done);
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang; u.onend = done; speechSynthesis.speak(u);
      wait(2000 + text.length * 90).then(done);
    };
    a.onended = done; a.onpause = done; a.onerror = fallback;
    a.play().catch((e) => { if (e.name !== 'AbortError') fallback(); });
  });
}
