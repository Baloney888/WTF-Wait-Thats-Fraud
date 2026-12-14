import { $, el, found, LABEL } from './shared.js';
import { TYPES } from './words.js';

const data = JSON.parse(localStorage.getItem('scamshield-report') ?? 'null');
if (data?.entries?.length) { data.entries.forEach((e) => { e.risk = e.now ?? e.risk; }); draw(data); }

function draw({ entries, risk, level, kind, hash, startedAt }) {
  const page = $('#page'), time = (t) => new Date(t).toLocaleTimeString('en-IN');
  const name = TYPES[kind ?? 'unknown'][0];
  const warned = entries.findIndex((e) => e.risk >= 35);
  const asked = entries.findIndex((e) => found(e).some((t) => t.name === 'payment' || t.name === 'credentials'));
  let key = 'No warning was raised during this call.';
  if (warned >= 0 && asked > warned) key = `First warning on line ${warned + 1}, ${asked - warned} line${asked - warned > 1 ? 's' : ''} before the caller asked for money or codes.`;
  else if (warned >= 0) key = `First warning on line ${warned + 1}.`;
  page.replaceChildren(
    el('h1', '', level === 'calm' ? 'This call looked normal' : `Call report: ${name}`),
    el('p', 'soft', `${new Date(startedAt).toLocaleString('en-IN')}. ${entries.length} line${entries.length > 1 ? 's' : ''} heard. Final risk ${risk} out of 100.`),
    el('p', 'key', key), el('h2', '', 'How the risk rose'), chart(entries, warned, asked),
    Object.assign(el('p', 'soft noprint', 'Point at the chart to read each line.'), { id: 'tip' }),
    el('h2', '', 'What was said'), table(entries, time));
  if (level !== 'calm' && kind !== 'illegal') page.append(...complaint({ entries, risk, name, hash, startedAt, time }));
  const print = el('button', '', 'Print or save as PDF'); print.onclick = () => window.print();
  page.append(el('h2', '', 'Evidence fingerprint'), el('p', 'soft', 'Each line is sealed together with the one before it. Keep this code to show later that the transcript was not changed.'), el('code', '', hash),
    el('p', 'soft', 'Automatic transcript and AI assessment. Both may contain errors.'), print);
}

function chart(entries, warned, asked) {
  const W = 800, H = 300, L = 34, R = 16, T = 26, B = 46, n = entries.length;
  const x = (i) => L + ((W - L - R) * i) / n, y = (v) => T + (H - T - B) * (1 - v / 100);
  const s = (tag, a, text) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in a) e.setAttribute(k, a[k]); if (text != null) e.textContent = text; return e; };
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Risk after each line: ${entries.map((e) => e.risk).join(', ')}` });
  for (const [v, t] of [[35, 'Be careful, from 35'], [70, 'Hang up, from 70']]) {
    svg.append(s('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: '#15231e', 'stroke-opacity': 0.25 }), s('text', { x: L + 4, y: y(v) - 6, class: 's' }, t));
  }
  svg.append(s('line', { x1: L, x2: W - R, y1: y(0), y2: y(0), stroke: '#15231e', 'stroke-opacity': 0.4 }), s('text', { x: L - 8, y: y(0) + 4, 'text-anchor': 'end', class: 's' }, 0), s('text', { x: L - 8, y: y(100) + 4, 'text-anchor': 'end', class: 's' }, 100),
    s('text', { x: (L + W - R) / 2, y: H - 4, 'text-anchor': 'middle', class: 's' }, 'Line of the call'));
  let d = `M${x(0)} ${y(0)}`;
  entries.forEach((e, i) => { d += `H${x(i + 0.5)}V${y(e.risk)}`; });
  svg.append(s('path', { d: d + `H${x(n)}`, fill: 'none', stroke: '#b0121d', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
  const every = Math.ceil(n / 14);
  entries.forEach((e, i) => {
    if (i % every === 0) svg.append(s('text', { x: x(i + 0.5), y: H - 24, 'text-anchor': 'middle', class: 's' }, i + 1));
    if (i === warned || i === asked || i === n - 1) {
      const text = [i === warned && 'first warning', i === asked && 'asked for money or codes'].filter(Boolean).join(', ');
      const end = i + 0.5 > n / 2;
      svg.append(s('circle', { cx: x(i + 0.5), cy: y(e.risk), r: 5, fill: '#b0121d', stroke: '#fff', 'stroke-width': 2 }),
        s('text', { x: x(i + 0.5) + (end ? -10 : 10), y: y(e.risk) + (end ? -8 : 18), 'text-anchor': end ? 'end' : 'start', 'font-weight': 650 }, `${e.risk}${text && ', ' + text}`));
    }
    const hit = s('rect', { x: x(i), y: T, width: x(1) - x(0), height: H - T - B, fill: 'transparent' });
    hit.onmouseenter = () => { $('#tip').textContent = `Line ${i + 1}, risk ${e.risk}: ${e.text}`; hit.setAttribute('fill', '#15231e10'); };
    hit.onmouseleave = () => hit.setAttribute('fill', 'transparent');
    svg.append(hit);
  });
  return svg;
}

function table(entries, time) {
  const t = el('table'), head = el('tr');
  ['Time', 'Caller said', 'Risk'].forEach((h) => head.append(el('th', '', h)));
  t.append(head);
  entries.forEach((e) => {
    const r = el('tr'), said = el('td', '', e.text);
    found(e).forEach((x) => said.append(el('small', '', `${LABEL[x.name]}: "${x.because}"${x.meaning ? `. Gemini: ${x.meaning}` : ''}`)));
    r.append(el('td', 'soft', time(e.at)), said, el('td', '', e.risk)); t.append(r);
  });
  return t;
}

function complaint({ entries, risk, name, hash, startedAt, time }) {
  const f = {}, grid = el('div', 'two noprint'), out = el('textarea');
  out.setAttribute('aria-label', 'Complaint draft');
  const write = () => (out.value = [
    'To: National Cyber Crime Reporting Portal (cybercrime.gov.in, helpline 1930)', `Subject: Complaint about a suspected fraud call (${name})`, '',
    `My name is ${f.name.value || '[your name]'}. On ${new Date(startedAt).toLocaleString('en-IN')} I received a call from ${f.number.value || '[caller number]'}.`,
    `Amount lost: ${f.amount.value || '[amount, or none]'}.`, '', 'During the call the caller:',
    ...entries.filter((e) => found(e).length).map((e) => `- ${time(e.at)}: said "${e.text}" (${found(e).map((t) => LABEL[t.name].toLowerCase()).join(', ')})`),
    '', `An automatic tool rated this call ${risk} out of 100 for scam risk.`, `Transcript fingerprint (SHA-256): ${hash}`, '', 'I request you to register this complaint and investigate.'].join('\n'));
  for (const [k, t] of [['name', 'Your name'], ['number', "Caller's number"], ['amount', 'Amount lost']]) {
    const l = el('label', '', t); f[k] = el('input'); f[k].oninput = write; l.append(f[k]); grid.append(l);
  }
  write();
  const copy = el('button', '', 'Copy complaint');
  copy.onclick = async () => { await navigator.clipboard.writeText(out.value); copy.textContent = 'Copied'; setTimeout(() => (copy.textContent = 'Copy complaint'), 1500); };
  return [el('h2', '', 'Complaint draft'), el('p', 'soft noprint', 'Fill in the blanks and check every line before you send it. These details stay on this page.'), grid, out, copy];
}
