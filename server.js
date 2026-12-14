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

// Calls from another phone. The sound goes directly between the two devices (WebRTC);
// the server only introduces them. Plain requests are used because iPhones refuse
// WebSockets on a self-signed certificate.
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
  if (m.type === 'ring') toAll(room.hosts, { type: 'call', signal: { type: 'ring', name: String(m.name || 'Unknown number').slice(0, 40), sdp: String(m.sdp) } });
  else if (m.type === 'bye') toAll(room.hosts, { type: 'call', signal: { type: 'bye' } });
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
  return { type: 'state', ...s, entries: s.entries.filter((e) => e.tactics.length).slice(-6) };
};

wss.on('connection', (ws, req) => {
  const q = new URL(req.url, 'http://x').searchParams;
  const guardian = q.get('role') === 'guardian';
  let code = q.get('room');

  if (guardian && !rooms.has(code)) { send(ws, { type: 'no-room' }); return ws.close(); }
  if (!guardian && !rooms.has(code)) {
    do code = String(randomInt(100000, 1000000)); while (rooms.has(code));
    rooms.set(code, { call: new Call(), hosts: new Set(), guardians: new Set(), queue: Promise.resolve() });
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
      send(ws, { type: 'ready', room: code, url, qr, dial, dialQr, guardians: guardians.size, ...call.snapshot() }));
  }

  ws.on('message', (raw) => {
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
    // One sentence at a time, so the evidence chain keeps the spoken order.
    room.queue = room.queue.then(async () => {
      if (msg.type === 'reset') {
        call.reset();
        toAll(hosts, { type: 'reset', ...call.snapshot() });
      } else if (msg.type === 'hear' && typeof msg.text === 'string') {
        const entry = await call.hear(msg.text.slice(0, 2000), msg.live === true);
        if (!entry) return;
        const { entries, ...rest } = call.snapshot();
        toAll(hosts, { type: 'heard', entry, ...rest });
      } else if (msg.type === 'end') {
        // Queued behind the last sentence, so the verdict covers the whole call.
        const { entries, ...rest } = call.snapshot();
        toAll(hosts, { type: 'ended', ...rest, lines: entries.length });
        toAll(guardians, { type: 'ended', ...rest, lines: entries.length });
        return;
      } else return;
      toAll(guardians, guardianView(call));
    }).catch((err) => { console.error(err); send(ws, { type: 'error', text: 'Could not analyse that sentence.' }); });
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
server.listen(PORT, () => console.log(`ScamShield Live: http://localhost:${PORT}\nFamily phones join via ${baseUrl()}`));
