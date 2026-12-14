import { $, el, LABEL, renderLine, alarm, unlockSound, connect } from './shared.js';
import { SAY, TYPES } from './words.js';
import { CALLS } from './calls.js';
import { Mic, micSupported } from './mic.js';
import { playVoice, stopVoice } from './player.js';
import './drill.js';

let state = { level: 'calm', risk: 0, evidence: {}, entries: [], kind: null };
let room, online = false, playing = 0, warning = Promise.resolve();
const emptyNote = $('#log .empty');
const lang = () => $('#lang').value.slice(0, 2);
const note = (t) => ($('#note').textContent = t);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

for (const [k, v] of Object.entries(LABEL)) {
  const d = el('div', '', v); d.dataset.t = k; d.prepend(el('span')); $('#tactics').append(d);
}

function paint() {
  const was = document.body.dataset.level, say = SAY[lang()];
  document.body.dataset.level = state.level;
  const [title, advice] = say[state.entries.length || mic.on ? state.level : 'ready'];
  if ($('#verdict').textContent !== title) $('#verdict').textContent = title;
  $('#verdict').lang = $('#advice').lang = lang();
  $('#advice').textContent = advice;
  $('#risk').textContent = state.risk;
  $('#bar').style.width = state.risk + '%';
  $('#back').hidden = state.level === 'calm';
  if (state.level !== 'calm') {
    const [name, line] = TYPES[state.kind ?? 'unknown'];
    $('#kind').textContent = name;
    $('#backlabel').textContent = say.back;
    $('#backline').textContent = line[lang()];
  }
  for (const d of $('#tactics').children) {
    const v = state.evidence[d.dataset.t] ?? 0;
    d.classList.toggle('hit', v > 0);
    d.firstChild.textContent = v ? Math.round(v * 100) + '%' : '';
  }
  if (state.level === 'danger' && was !== 'danger') { alarm(); warn(); }
}

// Speak the warning aloud, with the microphone ignoring it.
function warn() {
  if (!$('#speak').checked) return;
  mic.mute(true);
  warning = wait(900)
    .then(() => state.level === 'danger' && playVoice(`warn-${lang()}`, SAY[lang()].danger[0], $('#lang').value))
    .then(() => mic.mute(false));
}

const drawLog = () => $('#log').replaceChildren(...(state.entries.length ? state.entries.map(renderLine) : [emptyNote]));
const guardians = (n) => ($('#family').textContent = n ? `${n} family phone${n > 1 ? 's' : ''} connected` : 'Add family phone');

const send = connect(() => ({ role: 'host', ...(room && { room }) }), (m) => {
  if (m.type === 'ready') { room = m.room; state = m; $('#qr').src = m.qr; $('#url').textContent = m.url; drawLog(); guardians(m.guardians); paint(); }
  if (m.type === 'guardians') guardians(m.count);
  if (m.type === 'reset') { state = m; $('#speed').textContent = ''; drawLog(); paint(); }
  if (m.type === 'heard') {
    state = { ...state, ...m, entries: [...state.entries, m.entry] };
    if (state.entries.length === 1) drawLog(); else $('#log').append(renderLine(m.entry));
    $('#log').scrollTo({ top: $('#log').scrollHeight, behavior: 'smooth' });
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
  $('#live').textContent = !online ? 'Reconnecting' : mic.on ? 'Listening' : playing ? 'Playing a sample call' : 'Not listening';
  $('#live').classList.toggle('on', online && (mic.on || !!playing));
}
const hear = (text, live = false) => { if (text.trim() && !send({ type: 'hear', text: text.trim(), live })) note('Not connected to the server. Trying again.'); };

const mic = new Mic({
  onText: (t) => hear(t, true),
  onInterim: (t) => ($('#interim').textContent = t),
  onLevel: (v) => ($('#level').style.transform = `scaleX(${v})`),
  onProblem: (t, fatal) => { note(t); if (fatal) listen(false); },
});
function listen(on) {
  if (on) { stopSample(); note(''); mic.start($('#lang').value); } else mic.stop();
  $('#listen').textContent = on ? 'Stop listening' : 'Start listening';
  $('#listen').classList.toggle('on', on);
  $('#meter').hidden = !on;
  status(); paint();
}
$('#listen').onclick = () => { unlockSound(); micSupported ? listen(!mic.on) : note('Open this page in Google Chrome to use the microphone.'); };
$('#lang').onchange = () => { if (mic.on) { listen(false); listen(true); } paint(); };

function stopSample() { playing = 0; stopVoice(); $('#interim').textContent = ''; status(); }
document.querySelectorAll('[data-sample]').forEach((b) => (b.onclick = async () => {
  unlockSound(); if (mic.on) listen(false); stopSample();
  const id = (playing = Date.now()), key = b.dataset.sample; status(); send({ type: 'reset' });
  for (const [i, s] of CALLS[key].lines.entries()) {
    $('#interim').textContent = s; await playVoice(`${key}-${i + 1}`, s);
    if (playing !== id) return;
    $('#interim').textContent = ''; hear(s); await wait(1100); await warning;
    if (playing !== id) return;
  }
  stopSample();
}));

$('#type').onsubmit = (e) => { e.preventDefault(); unlockSound(); hear($('#text').value); $('#text').value = ''; };
$('#reset').onclick = () => { stopSample(); $('#reply').hidden = true; send({ type: 'reset' }); };
$('#family').onclick = () => $('#pair').showModal();
$('#practice').onclick = () => { if (mic.on) listen(false); stopSample(); document.dispatchEvent(new Event('drill')); };
$('#report').onclick = () => {
  if (!state.entries.length) return note('Nothing to report yet.');
  localStorage.setItem('scamshield-report', JSON.stringify(state));
  window.open('/report.html', '_blank');
};
