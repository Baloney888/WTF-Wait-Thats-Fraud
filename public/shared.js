export const LABEL = {
  authority: 'Claims to be official', fear: 'Scares you', isolation: 'Keeps you alone',
  urgency: 'Rushes you', payment: 'Asks for money', credentials: 'Asks for codes or access',
  illegal: 'Illegal request',
};
export const $ = (s) => document.querySelector(s);
export const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
// What the local model found, plus anything extra that Gemini understood.
export const found = (e) => [...e.tactics.filter((t) => !(e.cleared && t.name === 'illegal')), ...(e.ai ?? []).filter((a) => !e.tactics.some((t) => t.name === a.name))];
const bare = (w) => w.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');
// Highlights exactly the words the model says it relied on.
export function renderLine(entry) {
  const row = el('div', 'line' + (found(entry).length ? '' : ' plain'));
  const p = el('p');
  const words = entry.text.split(/\s+/), marked = new Set();
  for (const t of found(entry)) {
    const phrase = t.because.split(/\s+/);
    const at = words.findIndex((_, i) => phrase.every((w, k) => bare(words[i + k] ?? '') === bare(w)));
    if (at >= 0) phrase.forEach((_, k) => marked.add(at + k));
  }
  let run = null;
  words.forEach((w, i) => {
    if (i) (run && marked.has(i) ? run : p).append(' ');
    if (marked.has(i)) { if (!run) p.append((run = el('mark'))); run.append(w); } else { run = null; p.append(w); }
  });
  row.append(p);
  if (found(entry).length) {
    const why = el('div', 'why');
    found(entry).forEach((t) => why.append(el('span', '', `${LABEL[t.name]} ${Math.round(t.confidence * 100)}%`)));
    row.append(why);
  }
  if (entry.ai?.length) row.append(el('p', 'meaning', `Gemini: ${[...new Set(entry.ai.map((a) => a.meaning))].slice(0, 2).join(' ')}`));
  return row;
}
let audio;
export const unlockSound = () => { audio ??= new AudioContext(); audio.resume(); };
export function alarm() {
  navigator.vibrate?.([400, 150, 400, 150, 800]);
  if (!audio) return;
  [0, 0.3, 0.6].forEach((d) => {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + d;
    o.frequency.value = 740; g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.26);
  });
}
export function ringtone() {
  if (!audio) return;
  [0, 0.45].forEach((d) => [440, 554].forEach((f) => {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + d;
    o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.12, t + 0.03); g.gain.setValueAtTime(0.12, t + 0.3); g.gain.linearRampToValueAtTime(0.0001, t + 0.38);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.4);
  }));
}
export function connect(params, onMessage, onStatus, onSound) {
  let ws, stopped = false;
  const open = () => {
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/?${new URLSearchParams(params())}`);
    ws.binaryType = 'arraybuffer';
    ws.onopen = () => onStatus(true);
    ws.onmessage = (e) => { if (typeof e.data !== 'string') return onSound?.(e.data); const m = JSON.parse(e.data); if (m.type === 'no-room') stopped = true; onMessage(m); };
    ws.onclose = () => { onStatus(false); if (!stopped) setTimeout(open, 1500); };
  };
  open();
  const send = (m) => ws.readyState === 1 && (ws.send(JSON.stringify(m)), true);
  send.sound = (buf) => { if (ws.readyState === 1) ws.send(buf); };
  return send;
}
