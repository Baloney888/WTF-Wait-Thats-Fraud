// The caller's phone. Sound goes to the laptop's server over ordinary https requests, the same way the ring does.
import { capture, level, Voice } from './sound.js';
const $ = (s) => document.querySelector(s);
const room = new URLSearchParams(location.search).get('room') ?? '', api = `/api/call/${encodeURIComponent(room)}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let call = null; // { ctx, mic, events, voice, out, timer, giveUp }

const show = (title, info, live) => { $('#title').textContent = title; $('#info').textContent = info; $('#live').textContent = live; $('#live').classList.toggle('on', !!call); };
const post = (m) => fetch(api, { method: 'POST', body: JSON.stringify(m) });

async function dial() {
  if (!navigator.mediaDevices) return show('Open the secure link', 'Scan the code on the laptop again. The address must start with https.', 'Not ready');
  $('#dial').disabled = true;
  const ctx = new AudioContext(); ctx.resume(); // must start inside the tap
  let mic;
  try { mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); } catch {
    $('#dial').disabled = false; ctx.close();
    return show('Microphone is blocked', 'Allow the microphone for this page, then try again.', 'Not ready');
  }
  ctx.resume();
  const c = (call = { ctx, mic, out: [], voice: new Voice(ctx), events: new EventSource(api + '/events') });
  c.events.onerror = () => { if (c === call && c.events.readyState === 2) end('Could not reach the laptop', 'The line may be busy, or the code is old. Scan the code again.'); };
  c.events.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (c !== call) return;
    if (m.type === 'answered') talk(c);
    if (m.type === 'voice') c.voice.play(Uint8Array.from(atob(m.pcm), (x) => x.charCodeAt(0)).buffer);
    if (m.type === 'bye') end('Call ended', m.declined ? 'The call was declined.' : 'They hung up.');
  };
  await new Promise((r) => { c.events.onopen = r; setTimeout(r, 4000); });
  if (c !== call) return;
  const res = await post({ type: 'ring', name: $('#name').value.trim() }).catch(() => null);
  if (!res?.ok) return end('Could not reach the laptop', 'Scan the code on the laptop again.');
  $('#namebox').hidden = true;
  $('#dial').disabled = false; $('#dial').textContent = 'Hang up';
  show('Calling', 'Waiting for an answer.', 'Ringing');
  c.giveUp = setTimeout(() => { post({ type: 'bye' }); end('No answer', 'Try again.'); }, 45000);
}

async function talk(c) {
  clearTimeout(c.giveUp);
  if (c.timer) return;
  const from = Date.now();
  let loudAt = from;
  const tick = () => show('On the call', Date.now() - loudAt > 5000 ? 'I hear silence. Speak louder, or check this phone\'s microphone.' : 'Speak normally.', new Date(Date.now() - from).toISOString().slice(14, 19));
  tick(); c.timer = setInterval(tick, 1000);
  $('#meter').hidden = false;
  navigator.wakeLock?.request('screen').catch(() => {});
  await capture(c.ctx, c.mic, (buf) => {
    const v = level(buf);
    if (v > 0.05) loudAt = Date.now();
    $('#level').style.transform = `scaleX(${v})`;
    c.out.push(new Uint8Array(buf));
    if (c.out.length > 100) c.out.shift(); // keep at most 10 seconds if the network stalls
  });
  // One request at a time, so the sound stays in order.
  while (c === call) {
    const now = c.out.splice(0);
    if (now.length) await fetch(api + '/voice', { method: 'POST', body: new Blob(now) }).catch(() => c.out.unshift(...now));
    await wait(80);
  }
}

function end(title, info) {
  const c = call; call = null;
  if (c) { clearTimeout(c.giveUp); clearInterval(c.timer); c.events.close(); c.mic.getTracks().forEach((t) => t.stop()); c.ctx.close(); }
  $('#meter').hidden = true;
  $('#namebox').hidden = false; $('#dial').disabled = false; $('#dial').textContent = 'Call again';
  show(title, info, 'Ended');
}
$('#dial').onclick = async () => { if (!call) return dial(); await post({ type: 'bye' }).catch(() => {}); end('Call ended', 'You hung up.'); };
window.addEventListener('pagehide', () => { if (call) navigator.sendBeacon(api, JSON.stringify({ type: 'bye' })); });
