import { $, el, LABEL, renderLine, alarm, ringtone, unlockSound, connect } from './shared.js';
import { SAY, TYPES, ILLEGAL } from './words.js';
import { CALLS } from './calls.js';
import { Listener } from './listener.js';
import { playVoice, stopVoice } from './player.js';
import { Phone } from './phone.js';
import { showVerdict, askToNotify } from './after.js';
import './drill.js';

let state = { level: 'calm', risk: 0, evidence: {}, entries: [], kind: null };
let room, online = false, playing = 0, warning = Promise.resolve();
const emptyNote = $('#log .empty');
const lang = () => ($('#lang').value === 'auto' ? 'en' : $('#lang').value.slice(0, 2));
const advise = (level) => (state.kind === 'illegal' && ILLEGAL[lang()][level]) || SAY[lang()][level];
const note = (t) => ($('#note').textContent = t);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

for (const [k, v] of Object.entries(LABEL)) {
  const d = el('div', '', v); d.dataset.t = k; d.prepend(el('span')); $('#tactics').append(d);
}

function paint() {
  const was = document.body.dataset.level, say = SAY[lang()];
  document.body.dataset.level = state.level;
  const [title, advice] = advise(state.entries.length || mic.on ? state.level : 'ready');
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
    .then(() => state.level === 'danger' && playVoice(`warn-${state.kind === 'illegal' ? 'illegal-' : ''}${lang()}`, advise('danger')[0], `${lang()}-IN`))
    .then(() => mic.mute(false));
}

const drawLog = () => $('#log').replaceChildren(...(state.entries.length ? state.entries.map(renderLine) : [emptyNote]));
const guardians = (n) => ($('#family').textContent = n ? `${n} family phone${n > 1 ? 's' : ''} connected` : 'Add family phone');

const send = connect(() => ({ role: 'host', ...(room && { room }) }), (m) => {
  if (m.type === 'ready') { room = m.room; state = m; $('#qr').src = m.qr; $('#url').textContent = m.url; $('#dialqr').src = m.dialQr; $('#dialurl').textContent = m.dial; drawLog(); guardians(m.guardians); cloud(m.services); paint(); }
  if (m.type === 'guardians') guardians(m.count);
  if (m.type === 'reset') { state = m; $('#speed').textContent = ''; drawLog(); paint(); }
  if (m.type === 'heard') {
    state = { ...state, ...m, entries: [...state.entries, m.entry] };
    if (state.entries.length === 1) drawLog(); else $('#log').append(renderLine(m.entry));
    $('#log').scrollTo({ top: $('#log').scrollHeight, behavior: 'smooth' });
    $('#speed').textContent = `Last sentence checked in ${m.entry.ms} ms, on this laptop`;
    paint();
  }
  if (m.type === 'understood') { state = { ...state, ...m }; drawLog(); $('#log').scrollTo({ top: $('#log').scrollHeight }); paint(); }
  if (m.type === 'engine') { mic.use(m.engine); if (m.text) note(m.text); }
  if (m.type === 'hearing') $('#interim').textContent = m.on ? 'Hearing speech' : '';
  if (m.type === 'call') phone.receive(m.signal);
  if (m.type === 'ended') { note(''); showVerdict(m, lang()); }
  if (m.type === 'reply') {
    const r = $('#reply');
    r.replaceChildren(el('small', '', 'Message from your family'), m.text);
    r.hidden = false; clearTimeout(r.timer); r.timer = setTimeout(() => (r.hidden = true), 12000);
  }
  if (m.type === 'error') note(m.text);
}, (ok) => { online = ok; status(); }, (sound) => phone.hear(sound));

// With Sarvam, any of the three languages can be mixed. Chrome needs to be told which one.
function cloud({ sarvam }) {
  const any = $('#lang').options[0];
  if (any.hidden === !sarvam) return;
  any.hidden = !sarvam;
  $('#lang').value = sarvam ? 'auto' : 'en-IN';
}

function status() {
  $('#live').textContent = !online ? 'Reconnecting' : phone.busy ? 'On a call' : mic.on ? 'Listening' : playing ? 'Playing a sample call' : 'Not listening';
  $('#live').classList.toggle('on', online && (mic.on || !!playing));
}
const hear = (text, live = false) => { if (text.trim() && !send({ type: 'hear', text: text.trim(), live })) note('Not connected to the server. Trying again.'); };

const mic = new Listener({
  send,
  onText: (t) => hear(t, true),
  onInterim: (t) => ($('#interim').textContent = t),
  onLevel: (v) => ($('#level').style.transform = `scaleX(${v})`),
  onProblem: (t, fatal) => { note(t); if (fatal) listen(false); },
});
function listen(on, remote = null) {
  if (on) { stopSample(); note(''); mic.start($('#lang').value, remote); } else mic.stop();
  $('#listen').textContent = on ? 'Stop listening' : 'Start listening';
  $('#listen').classList.toggle('on', on);
  $('#meter').hidden = !on;
  status(); paint();
}
// Finish the last words, then ask the server for a verdict on the whole call.
async function finish() {
  await mic.finish();
  listen(false); note('Checking the whole call');
  send({ type: 'end' });
}
$('#listen').onclick = () => {
  unlockSound(); askToNotify();
  mic.on ? finish() : listen(true);
};

const phone = new Phone({
  signal: (data) => send({ type: 'signal', data }),
  sendSound: (buf) => send.sound(buf),
  onPiece: (buf) => mic.sound(buf),
  ring: ringtone,
  onAnswer: (stream) => {
    stopSample(); if (mic.on) listen(false);
    send({ type: 'reset' });
    onCall(true);
    listen(true, stream);
  },
  onEnd: async (talked) => {
    if (!talked) return;
    await finish();
    onCall(false);
  },
  onProblem: note,
});
function onCall(on) { $('#foot').classList.toggle('calling', on); $('#oncall').hidden = !on; status(); }
$('#getcall').onclick = () => { unlockSound(); askToNotify(); $('#dialpad').showModal(); };
$('#afterreport').onclick = () => { $('#after').close(); $('#report').click(); };
$('#lang').onchange = () => { if (mic.on) { const remote = mic.remote; listen(false); listen(true, remote); } paint(); };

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
