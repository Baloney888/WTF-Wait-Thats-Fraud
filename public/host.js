import { $, el, LABEL, renderLine, alarm, unlockSound, connect } from './shared.js';

const SAY = {
  ready: ['Ready when you are', 'Put the call on speaker, then start listening.'],
  calm: ['Nothing suspicious so far', 'Keep talking. I am checking every sentence.'],
  caution: ['Be careful with this caller', 'Slow down. Do not share codes or send money. Ask someone you trust.'],
  danger: ['This looks like a scam. Hang up', 'Real police never arrest anyone over a phone call. Hang up and call 1930, the cybercrime helpline.'],
};
// Sample calls are only text. They go through the same live model as the microphone.
const SAMPLES = {
  scam: [
    'Hello, am I speaking with the owner of this phone number?',
    'I am Inspector Rakesh Kumar from the CBI office in Mumbai.',
    'A parcel with your Aadhaar details was stopped at the airport and it contained drugs.',
    'You are being placed under digital arrest and you could be jailed.',
    'Do not hang up, and do not let anyone in your family know about this.',
    'To prove you are innocent, transfer your savings to the government account I give you.',
  ],
  genuine: [
    'Good morning, I am calling from your bank about your new debit card.',
    'The card was posted yesterday and should reach you by Thursday.',
    'You can activate it yourself at any ATM whenever you have time.',
    'Please remember that we will never ask for your PIN or OTP.',
    'If you have doubts, hang up and call the number printed on your passbook.',
  ],
};
let emptyNote, online = false;
let state = { level: 'calm', risk: 0, evidence: {}, entries: [] }, room, listening = false, playing = 0;

for (const [k, v] of Object.entries(LABEL)) {
  const d = el('div', '', v); d.dataset.t = k; d.prepend(el('span')); $('#tactics').append(d);
}
const note = (t) => ($('#note').textContent = t);

function paint() {
  const was = document.body.dataset.level;
  document.body.dataset.level = state.level;
  const key = state.entries.length || listening ? state.level : 'ready';
  if ($('#verdict').textContent !== SAY[key][0]) $('#verdict').textContent = SAY[key][0];
  $('#advice').textContent = key === 'danger' && !state.evidence.authority ? 'Do not pay and do not share any code. Hang up and call 1930, the cybercrime helpline.' : SAY[key][1];
  $('#risk').textContent = state.risk;
  $('#bar').style.width = state.risk + '%';
  for (const d of $('#tactics').children) {
    const v = state.evidence[d.dataset.t] ?? 0;
    d.classList.toggle('hit', v > 0);
    d.firstChild.textContent = v ? Math.round(v * 100) + '%' : '';
  }
  if (state.level === 'danger' && was !== 'danger') alarm();
}
function drawLog() {
  if (!emptyNote) emptyNote = $('#log .empty');
  $('#log').replaceChildren(...(state.entries.length ? state.entries.map(renderLine) : [emptyNote]));
}


const send = connect(() => ({ role: 'host', ...(room && { room }) }), (m) => {
  if (m.type === 'ready') { room = m.room; state = m; $('#qr').src = m.qr; $('#url').textContent = m.url; drawLog(); guardians(m.guardians); paint(); }
  if (m.type === 'guardians') guardians(m.count);
  if (m.type === 'reset') { state = m; $('#speed').textContent = ''; drawLog(); paint(); }
  if (m.type === 'heard') {
    const entries = [...state.entries, m.entry];
    state = { ...state, ...m, entries };
    if (entries.length === 1) drawLog(); else $('#log').append(renderLine(m.entry));
    $('#log').lastChild.scrollIntoView({ behavior: 'smooth', block: 'end' });
    $('#speed').textContent = `Last sentence checked in ${m.entry.ms} ms, on this laptop`;
    paint();
  }
  if (m.type === 'reply') {
    const r = $('#reply');
    r.replaceChildren(el('small', '', 'Message from your family'), m.text);
    r.hidden = false; clearTimeout(r.timer); r.timer = setTimeout(() => (r.hidden = true), 12000);
  }
  if (m.type === 'error') note(m.text);
}, (ok) => { online = ok; status(); });

function status() {
  $('#live').textContent = !online ? 'Reconnecting' : listening ? 'Listening' : playing ? 'Playing a sample call' : 'Not listening';
  $('#live').classList.toggle('on', online && (listening || !!playing));
}
function guardians(n) { $('#family').textContent = n ? `${n} family phone${n > 1 ? 's' : ''} connected` : 'Add family phone'; }
const hear = (text) => { if (text.trim() && !send({ type: 'hear', text: text.trim() })) note('Not connected to the server. Trying again.'); };

// Microphone
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec;
function listen(on) {
  listening = on;
  $('#listen').textContent = on ? 'Stop listening' : 'Start listening';
  $('#listen').classList.toggle('on', on);
  $('#interim').textContent = '';
  if (on) {
    stopSample();
    rec = new SR();
    Object.assign(rec, { lang: $('#lang').value, continuous: true, interimResults: true });
    const mine = rec;
    rec.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) hear(e.results[i][0].transcript); else interim += e.results[i][0].transcript;
      }
      $('#interim').textContent = interim;
    };
    rec.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      note({ 'not-allowed': 'Microphone is blocked. Allow it in the address bar.', network: 'Speech recognition needs internet. You can still type or play a sample.', 'audio-capture': 'No microphone found.' }[e.error] ?? `Speech error: ${e.error}`);
      listen(false);
    };
    rec.onend = () => { if (listening && rec === mine) setTimeout(() => { if (listening && rec === mine) try { mine.start(); } catch {} }, 200); };
    note(''); rec.start();
  } else { const r = rec; rec = null; r?.stop(); }
  status(); paint();
}
$('#listen').onclick = () => { unlockSound(); SR ? listen(!listening) : note('Open this page in Google Chrome to use the microphone.'); };
$('#lang').onchange = () => { if (listening) { listen(false); listen(true); } };

// Sample calls, played from voice files in /audio. If a file is missing, the browser's own voice reads it.
let clip;
function play(file, text) {
  return new Promise((done) => {
    clip = new Audio(file);
    const fallback = () => speak(text).then(done);
    clip.onended = done; clip.onpause = done; clip.onerror = fallback;
    clip.play().catch((e) => { if (e.name !== 'AbortError') fallback(); });
  });
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function speak(text) {
  const guard = wait(1500 + text.length * 90);
  if (!window.speechSynthesis) return wait(1200 + text.length * 30);
  return Promise.race([guard, new Promise((done) => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-IN'; u.onend = done; u.onerror = () => wait(1500).then(done); speechSynthesis.speak(u);
  })]);
}
function stopSample() { playing = 0; clip?.pause(); clip = null; window.speechSynthesis?.cancel(); $('#interim').textContent = ''; status(); }
document.querySelectorAll('[data-sample]').forEach((b) => (b.onclick = async () => {
  unlockSound(); if (listening) listen(false); stopSample();
  const id = (playing = Date.now()); status(); send({ type: 'reset' });
  for (const [i, s] of SAMPLES[b.dataset.sample].entries()) {
    $('#interim').textContent = s; await play(`/audio/${b.dataset.sample}-${i + 1}.wav`, s);
    if (playing !== id) return;
    $('#interim').textContent = ''; hear(s); await wait(700);
    if (playing !== id) return;
  }
  stopSample();
}));

$('#type').onsubmit = (e) => { e.preventDefault(); unlockSound(); hear($('#text').value); $('#text').value = ''; };
$('#reset').onclick = () => { stopSample(); $('#reply').hidden = true; send({ type: 'reset' }); };
$('#family').onclick = () => $('#pair').showModal();
$('#report').onclick = () => {
  if (!state.entries.length) return note('Nothing to save yet.');
  const t = [
    'SCAMSHIELD LIVE: CALL EVIDENCE', `Call started: ${new Date(state.startedAt).toLocaleString('en-IN')}`, `Risk score: ${state.risk}/100`,
    'Report cyber fraud: call 1930 or visit cybercrime.gov.in', 'Automatic transcript and AI assessment. May contain errors.', '',
    ...state.entries.flatMap((e) => [`[${new Date(e.at).toLocaleTimeString('en-IN')}] ${e.text}`, ...e.tactics.map((x) => `    ${LABEL[x.name]} (${Math.round(x.confidence * 100)}%): "${x.because}"`), `    SHA-256 ${e.hash}`]),
    '', `Final fingerprint: ${state.hash}`,
  ].join('\r\n');
  const a = el('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + t], { type: 'text/plain' })); a.download = `scamshield-evidence-${room}.txt`; a.click();
  note('Evidence file saved.');
};
