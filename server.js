import express from 'express';
import { createServer } from 'node:http';
import { createServer as createSecure } from 'node:https';
import { networkInterfaces } from 'node:os';
import { randomInt } from 'node:crypto';
import { WebSocketServer } from 'ws';
import QRCode from 'qrcode';
import { Call, model } from './lib/analyse.js';
import { embed } from './lib/embed.js';
import { certificate } from './lib/cert.js';
import { key, services } from './lib/keys.js';
import { Ears } from './lib/ears.js';
import { assess } from './lib/gemini.js';

const PORT = Number(process.env.PORT || 3000), SECURE_PORT = PORT + 443; // phones only allow the microphone on https
const app = express();
const server = createServer(app);
const wss = new WebSocketServer({ server, maxPayload: 64 * 1024 });
const rooms = new Map(); // code -> { call, hosts, guardians, queue }

app.use(express.static('public'));
for (const f of ['latin', 'devanagari', 'kannada']) {
  app.use(`/fonts/${f}`, express.static(`node_modules/@fontsource-variable/anek-${f}`));
}
app.get('/api/model', (_q, res) => res.json({ embedder: model.embedder, trainedOn: model.trainedOn, test: model.test }));

// Calls from another phone. The sound passes through this server, because many hotspots
// block phones and laptops from reaching each other directly. Plain requests are used because
// iPhones refuse WebSockets on a self-signed certificate.
app.get('/api/call/:room/events', (req, res) => {
  const room = rooms.get(req.params.room);
  if (!room) return res.sendStatus(404);
  if (room.caller) return res.sendStatus(409);
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  res.write(': ready\n\n');
  room.caller = res;
  const beat = setInterval(() => res.write(': beat\n\n'), 15000);
  req.on('close', () => {
    clearInterval(beat);
    room.caller = null;
    toAll(room.hosts, { type: 'call', signal: { type: 'bye' } });
  });
});
app.post('/api/call/:room', express.json({ limit: '64kb', type: () => true }), (req, res) => {
  const room = rooms.get(req.params.room), m = req.body ?? {};
  if (!room?.caller) return res.sendStatus(404);
  if (m.type === 'ring') toAll(room.hosts, { type: 'call', signal: { type: 'ring', name: String(m.name || 'Unknown number').slice(0, 40) } });
  else if (m.type === 'bye') toAll(room.hosts, { type: 'call', signal: { type: 'bye' } });
  res.sendStatus(204);
});

app.post('/api/call/:room/voice', express.raw({ limit: '512kb', type: () => true }), (req, res) => {
  const room = rooms.get(req.params.room);
  if (!room?.caller || !Buffer.isBuffer(req.body)) return res.sendStatus(404);
  room.hosts.forEach((ws) => ws.readyState === 1 && ws.send(req.body));
  if (room.source === 'call') room.ears.push(req.body);
  res.sendStatus(204);
});

// Prefer a normal Wi-Fi/hotspot address over virtual adapters. PUBLIC_URL overrides it.
function lanIps() {
  return Object.entries(networkInterfaces())
    .filter(([name]) => !/virtual|vethernet|vmware|wsl|docker/i.test(name))
    .flatMap(([, list]) => list).filter((i) => i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254'))
    .map((i) => i.address);
}
const baseUrl = () => process.env.PUBLIC_URL ?? `http://${lanIps()[0] ?? 'localhost'}:${PORT}`;
const callUrl = () => process.env.PUBLIC_URL ?? `https://${lanIps()[0] ?? 'localhost'}:${SECURE_PORT}`;

const send = (ws, msg) => ws.readyState === 1 && ws.send(JSON.stringify(msg));
const toAll = (set, msg) => set.forEach((ws) => send(ws, msg));
const guardianView = (call) => {
  const s = call.snapshot();
  return { type: 'state', ...s, entries: s.entries.filter((e) => e.tactics.length || e.ai).slice(-6) };
};

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function makeRoom() {
  const room = { call: new Call(), hosts: new Set(), guardians: new Set(), queue: Promise.resolve(), source: null, epoch: 0, thinkAt: 0 };
  // One thing at a time, so the evidence chain keeps the spoken order.
  room.enqueue = (job) => (room.queue = room.queue.then(job).catch((err) => { console.error(err); toAll(room.hosts, { type: 'error', text: 'Could not analyse that sentence.' }); }));
  room.hear = (text, live) => room.enqueue(async () => {
    const entry = await room.call.hear(text.slice(0, 2000), live);
    if (!entry) return;
    const { entries, reviews, ...rest } = room.call.snapshot();
    toAll(room.hosts, { type: 'heard', entry, ...rest });
    toAll(room.guardians, guardianView(room.call));
    think(room);
  });
  room.ears = new Ears({
    onText: (text) => room.hear(text, true),
    onHearing: (on) => toAll(room.hosts, { type: 'hearing', on }),
    onProblem: (text) => {
      const fatal = /key|credits/.test(text);
      if (fatal) room.source = null;
      toAll(room.hosts, fatal ? { type: 'engine', engine: 'browser', text } : { type: 'error', text });
    },
  });
  return room;
}

// Gemini rereads the conversation in the background. The local result is already on screen by then.
function think(room) {
  if (!key('GEMINI_API_KEY') || Date.now() < (room.pausedUntil ?? 0)) return;
  room.dirty = true;
  room.thinking ??= (async () => {
    while (room.dirty) {
      await wait(Math.max(0, room.thinkAt - Date.now()));
      room.dirty = false; room.thinkAt = Date.now() + 5000; // free limits are small
      const epoch = room.epoch;
      try {
        const lines = room.call.entries.slice(-25), result = await assess(lines);
        await room.enqueue(() => {
          if (epoch !== room.epoch || !room.call.review(result, lines.map((e) => e.n))) return;
          toAll(room.hosts, { type: 'understood', ...room.call.snapshot() });
          toAll(room.guardians, guardianView(room.call));
        });
      } catch (err) {
        room.pausedUntil = Date.now() + 15000; room.dirty = false;
        toAll(room.hosts, { type: 'error', text: err.message });
      }
    }
  })().finally(() => { room.thinking = null; });
}

// The verdict covers the last words and Gemini's reading of them, but never waits long.
async function verdict(room) {
  room.source = null;
  await room.ears.finish(); await room.queue;
  await Promise.race([room.thinking, wait(8000)]);
  await room.enqueue(() => {
    const { entries, reviews, ...rest } = room.call.snapshot(), msg = { type: 'ended', ...rest, lines: entries.length };
    toAll(room.hosts, msg); toAll(room.guardians, msg);
  });
}

wss.on('connection', (ws, req) => {
  const q = new URL(req.url, 'http://x').searchParams;
  const guardian = q.get('role') === 'guardian';
  let code = q.get('room');

  if (guardian && !rooms.has(code)) { send(ws, { type: 'no-room' }); return ws.close(); }
  if (!guardian && !rooms.has(code)) {
    do code = String(randomInt(100000, 1000000)); while (rooms.has(code));
    rooms.set(code, makeRoom());
  }
  const room = rooms.get(code);
  clearTimeout(room.expiry);
  const { call, hosts, guardians } = room;
  (guardian ? guardians : hosts).add(ws);

  if (guardian) {
    send(ws, guardianView(call));
    toAll(hosts, { type: 'guardians', count: guardians.size });
  } else {
    const url = `${baseUrl()}/family.html?room=${code}`, dial = `${callUrl()}/call.html?room=${code}`;
    Promise.all([url, dial].map((u) => QRCode.toDataURL(u, { margin: 1, width: 320 }))).then(([qr, dialQr]) =>
      send(ws, { type: 'ready', room: code, url, qr, dial, dialQr, guardians: guardians.size, services: services(), ...call.snapshot() }));
  }

  ws.on('message', (raw, binary) => {
    if (binary) {
      if (guardian) return;
      if (room.source === 'mic') room.ears.push(raw);
      else room.caller?.write(`data: {"type":"voice","pcm":"${raw.toString('base64')}"}\n\n`);
      return;
    }
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (guardian) {
      if (msg.type === 'reply') toAll(hosts, { type: 'reply', text: String(msg.text).slice(0, 140) });
      return;
    }
    if (msg.type === 'signal') {
      room.caller?.write(`data: ${JSON.stringify(msg.data)}\n\n`);
      return;
    }
    if (msg.type === 'listen') {
      room.ears.reset();
      room.ears.lang = ['en-IN', 'hi-IN', 'kn-IN'].includes(msg.lang) ? msg.lang : 'unknown';
      const ok = msg.on && services().sarvam;
      room.source = ok ? (msg.source === 'call' ? 'call' : 'mic') : null;
      if (msg.on) toAll(hosts, { type: 'engine', engine: ok ? 'sarvam' : 'browser' });
    }
    if (msg.type === 'hear' && typeof msg.text === 'string') room.hear(msg.text, msg.live === true);
    if (msg.type === 'end') verdict(room);
    if (msg.type === 'reset') room.enqueue(() => {
      room.epoch++; call.reset();
      toAll(hosts, { type: 'reset', ...call.snapshot() });
      toAll(guardians, guardianView(call));
    });
  });

  ws.on('close', () => {
    (guardian ? guardians : hosts).delete(ws);
    if (guardian) toAll(hosts, { type: 'guardians', count: guardians.size });
    if (!hosts.size && !guardians.size) room.expiry = setTimeout(() => rooms.delete(code), 10 * 60_000);
  });
});

console.log('Loading language model...');
await embed(['warm up']);
createSecure(await certificate(lanIps()), app).listen(SECURE_PORT);
server.listen(PORT, () => console.log(`WTF: Wait, That's Fraud is running at http://localhost:${PORT}\nFamily phones join via ${baseUrl()}`));
