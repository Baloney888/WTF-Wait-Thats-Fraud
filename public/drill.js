// Practice: hear a call, decide when to hang up, then compare with what ScamShield noticed.
import { $, el, LABEL, connect } from './shared.js';
import { CALLS } from './calls.js';
import { playVoice, stopVoice } from './player.js';

const box = $('#drill'), total = Object.keys(CALLS).length;
let queue = [], right = 0, played = 0, run = 0, heard = [], current, send, waiting;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function button(text, fn) {
  const b = el('button', 'main', text); b.onclick = fn;
  $('#drillbtns').replaceChildren(b); b.focus();
}
// A separate connection, so practice never touches the real call or the family phone.
const score = (text) => new Promise((r) => { waiting = r; send({ type: 'hear', text }); });

function open() {
  send ??= connect(() => ({ role: 'host' }), (m) => { if (m.type === 'heard') waiting?.(m); }, () => {});
  right = played = 0; queue = Object.keys(CALLS).sort(() => Math.random() - 0.5);
  $('#drilltitle').textContent = 'Can you spot the scam?';
  $('#drilltext').textContent = 'You will hear a call. Hang up the moment you think it is a scam. If it is genuine, stay until the end.';
  $('#drilllog').replaceChildren();
  box.showModal();
  button('Start', next);
}
async function next() {
  const key = queue.pop(), id = ++run;
  current = CALLS[key]; heard = [];
  $('#drilltitle').textContent = 'Incoming call';
  $('#drilltext').textContent = `Call ${played + 1} of ${total}`;
  $('#drilllog').replaceChildren();
  button('Hang up', () => finish(true));
  send({ type: 'reset' });
  for (const [i, s] of current.lines.entries()) {
    $('#drilllog').append(el('p', '', s));
    $('#drilllog').scrollTop = 1e6;
    const result = score(s).then((m) => id === run && heard.push({ ...m, line: i + 1 }));
    await playVoice(`${key}-${i + 1}`, s);
    if (id !== run) return;
    await result; await wait(600);
    if (id !== run) return;
  }
  finish(false);
}
function finish(hungUp) {
  run++; stopVoice(); played++;
  const at = $('#drilllog').children.length, good = hungUp !== current.real;
  if (good) right++;
  $('#drilltitle').textContent = good ? (current.real ? 'Right. It was genuine' : 'Right. You stopped a scam') : current.real ? 'That one was genuine' : 'That was a scam';
  const warned = heard.find((m) => m.level !== 'calm');
  $('#drilltext').textContent = (hungUp ? `You hung up on line ${at}. ` : 'You stayed until the end. ')
    + (warned ? `ScamShield warned on line ${warned.line}.` : 'ScamShield gave no warning on the lines it heard.');
  for (const m of heard) for (const t of m.entry.tactics) $('#drilllog').children[m.line - 1].append(el('small', '', LABEL[t.name]));
  queue.length ? button('Next call', next) : button(`Finish: ${right} of ${played} right`, () => box.close());
}
document.addEventListener('drill', open);
box.addEventListener('close', () => { run++; stopVoice(); });
$('#drillclose').onclick = () => box.close();
