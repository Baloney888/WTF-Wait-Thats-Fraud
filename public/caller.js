// The caller's phone. Sound goes straight to the laptop; only the introduction passes through the server.
const $ = (s) => document.querySelector(s);
const room = new URLSearchParams(location.search).get('room') ?? '', api = `/api/call/${encodeURIComponent(room)}`;
let pc, events, mic, timer, giveUp;

const show = (title, info, live) => { $('#title').textContent = title; $('#info').textContent = info; $('#live').textContent = live; $('#live').classList.toggle('on', !!pc); };
const post = (m) => fetch(api, { method: 'POST', body: JSON.stringify(m) });

// Wait until this device has listed its network addresses, then everything fits in one message.
export const gathered = (p) => new Promise((r) => {
  if (p.iceGatheringState === 'complete') return r();
  p.addEventListener('icegatheringstatechange', () => p.iceGatheringState === 'complete' && r());
  setTimeout(r, 2500);
});

async function dial() {
  if (!navigator.mediaDevices) return show('Open the secure link', 'Scan the code on the laptop again. The address must start with https.', 'Not ready');
  $('#dial').disabled = true;
  try { mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); } catch {
    $('#dial').disabled = false;
    return show('Microphone is blocked', 'Allow the microphone for this page, then try again.', 'Not ready');
  }
  pc = new RTCPeerConnection();
  mic.getTracks().forEach((t) => pc.addTrack(t, mic));
  pc.ontrack = (e) => { $('#sound').srcObject = e.streams[0]; };
  pc.onconnectionstatechange = () => {
    if (pc?.connectionState === 'connected') talking();
    if (pc?.connectionState === 'failed') end('Could not connect', 'Put both devices on the same Wi-Fi. If this phone is sharing the hotspot, call from another phone.');
  };
  events = new EventSource(api + '/events');
  events.onerror = () => { if (events?.readyState === 2) end('Could not reach the laptop', 'The line may be busy, or the code is old. Scan the code again.'); };
  events.onmessage = async (e) => {
    const m = JSON.parse(e.data);
    if (m.type === 'answer') { await pc?.setRemoteDescription({ type: 'answer', sdp: m.sdp }); show('Connecting', 'One moment.', 'Connecting'); }
    if (m.type === 'bye') end('Call ended', m.declined ? 'The call was declined.' : 'They hung up.');
  };
  await new Promise((r) => { events.onopen = r; setTimeout(r, 4000); });
  if (!pc) return;
  await pc.setLocalDescription(await pc.createOffer());
  await gathered(pc);
  const res = await post({ type: 'ring', name: $('#name').value.trim(), sdp: pc.localDescription.sdp }).catch(() => null);
  if (!res?.ok) return end('Could not reach the laptop', 'Scan the code on the laptop again.');
  $('#namebox').hidden = true;
  $('#dial').disabled = false; $('#dial').textContent = 'Hang up';
  show('Calling', 'Waiting for an answer.', 'Ringing');
  giveUp = setTimeout(() => { post({ type: 'bye' }); end('No answer', 'Try again.'); }, 45000);
}
function talking() {
  clearTimeout(giveUp);
  if (timer) return;
  const from = Date.now();
  const tick = () => show('On the call', 'Speak normally.', new Date(Date.now() - from).toISOString().slice(14, 19));
  tick(); timer = setInterval(tick, 1000);
}
function end(title, info) {
  clearTimeout(giveUp); clearInterval(timer); timer = null;
  events?.close(); pc?.close(); mic?.getTracks().forEach((t) => t.stop());
  pc = events = mic = null;
  $('#namebox').hidden = false; $('#dial').disabled = false; $('#dial').textContent = 'Call again';
  show(title, info, 'Ended');
}
$('#dial').onclick = async () => { if (!pc) return dial(); await post({ type: 'bye' }).catch(() => {}); end('Call ended', 'You hung up.'); };
window.addEventListener('pagehide', () => { if (pc) navigator.sendBeacon(api, JSON.stringify({ type: 'bye' })); });
