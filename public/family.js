import { $, renderLine, alarm, unlockSound, connect } from './shared.js';
const SAY = {
  calm: ['Watching over this call', 'Nothing dangerous so far. Keep this page open.'],
  caution: ['This call looks suspicious', 'The caller is using pressure tactics. Be ready to step in.'],
  danger: ['Likely scam. Step in now', 'Call them or go to them. Do not let them pay.'],
};
let last = 'calm';
const send = connect(() => ({ role: 'guardian', room: new URLSearchParams(location.search).get('room') ?? '' }), (m) => {
  if (m.type === 'no-room') {
    $('#verdict').textContent = 'This link has expired';
    $('#advice').textContent = 'Scan the QR code on the main screen again.';
  }
  if (m.type === 'ended' && m.level !== 'calm') {
    $('#verdict').textContent = 'The call has ended';
    $('#advice').textContent = m.kind === 'illegal' ? 'The caller asked for something illegal. Talk to them.' : m.level === 'danger' ? 'It was likely a scam. Check that they did not pay or share a code.' : 'It was suspicious. Ask them what the caller wanted.';
    alarm();
  }
  if (m.type !== 'state') return;
  document.body.dataset.level = m.level;
  [$('#verdict').textContent, $('#advice').textContent] = m.level === 'danger' && m.kind === 'illegal' ? ['Step in now', 'The caller is asking for something illegal.'] : SAY[m.level];
  $('#risk').textContent = m.risk;
  $('#bar').style.width = m.risk + '%';
  $('#log').replaceChildren(...m.entries.reverse().map(renderLine));
  $('#print').textContent = m.risk || m.entries.length ? `Evidence fingerprint ${m.hash.slice(0, 16)}` : '';
  if (m.level === 'danger' && last !== 'danger') alarm();
  last = m.level;
}, (ok) => { $('#live').textContent = ok ? 'Connected' : 'Reconnecting'; $('#live').classList.toggle('on', ok); });
$('#join').onclick = (e) => { unlockSound(); navigator.vibrate?.(80); e.target.hidden = true; if (last === 'danger') alarm(); };
document.querySelectorAll('[data-reply]').forEach((b) => (b.onclick = () => {
  if (!send({ type: 'reply', text: b.dataset.reply })) return;
  const t = b.textContent; b.textContent = 'Sent'; setTimeout(() => (b.textContent = t), 1500);
}));
