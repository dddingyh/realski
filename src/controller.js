import { createRemoteClient } from './net/client.js';
import { normalizeRoomCode } from './net/protocol.js';
import { Attitude } from './attitude.js';
const $ = (id) => document.getElementById(id), D = 180 / Math.PI, q = new URLSearchParams(location.search);
const store = { get: (k, d) => { try { return localStorage.getItem('realski.' + k) || d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem('realski.' + k, v); } catch { /* private mode */ } } };
const cfg = { stance: store.get('stance', 'regular'), grip: store.get('grip', 'portrait') };
const HELP = { portrait: '手机平放在手上，屏幕朝上，顶端指向电脑屏幕。顶端就是板头。', landscape: '手机横过来，顶端朝左，屏幕朝上，两手各握一端。远离你的一侧就是板头。' };
for (const id of ['stance', 'grip']) {
  const paint = () => { for (const b of $(id).children) { b.classList.toggle('on', b.dataset.v === cfg[id]); b.setAttribute('aria-pressed', b.dataset.v === cfg[id]); } $('grip-help').textContent = HELP[cfg.grip]; };
  $(id).onclick = (e) => { const v = e.target.dataset.v; if (v) { cfg[id] = v; store.set(id, v); paint(); } }; paint();
}
const urlRoom = normalizeRoomCode(q.get('room')); if (urlRoom) { $('room').value = urlRoom; $('room-row').hidden = true; }

let att = null, client = null, touch = null, got = 0, n = 0, lastSend = 0;
const TXT = { connecting: '连接中…', connected: '已连接', reconnecting: '重连中…', stale: '电脑无响应', error: '连接出错' };
function onStatus(s) { $('conn').textContent = s.state === 'connected' ? TXT.connected : s.message || TXT[s.state] || s.state; $('rtt').textContent = s.state === 'connected' && s.rttMs !== null ? s.rttMs + ' ms' : ''; }
function onOri(e) { if (e.beta === null || e.gamma === null) return; got++; if (!touch) { att.push(e.alpha, e.beta, e.gamma); send(); } }
function send(force) {
  const now = performance.now(); if (!client || !force && now - lastSend < 14) return; lastSend = now;
  const s = touch || att; client.send({ t: 'board', edge: s.edge, pitch: s.pitch, yaw: touch ? 0 : att.yaw, n: ++n, ts: now }, { unreliable: true });
}
function draw() {
  const s = touch || att, e = s.edge * D, p = s.pitch * D, toe = cfg.stance === 'regular' ? 1 : -1;
  $('board').style.transform = `rotateX(${(-p + 18).toFixed(1)}deg) rotateY(${e.toFixed(1)}deg)`;
  $('l').textContent = toe > 0 ? '← 后刃' : '← 前刃'; $('r').textContent = toe > 0 ? '前刃 →' : '后刃 →';
  $('l').classList.toggle('on', e < -4); $('r').classList.toggle('on', e > 4);
  $('read').textContent = `立刃 ${Math.abs(e).toFixed(0)}°　${p > 3 ? '压板头' : p < -3 ? '压板尾' : '重心居中'} ${Math.abs(p).toFixed(0)}°`;
  requestAnimationFrame(draw);
}
async function wake() { try { if (document.visibilityState === 'visible') await navigator.wakeLock?.request('screen'); } catch { /* not allowed */ } }

$('go').onclick = async () => {
  const room = normalizeRoomCode($('room').value); if (!room) { $('err').textContent = '房间码是电脑屏幕上的 6 位字母数字。'; return; }
  $('err').textContent = '';
  const O = window.DeviceOrientationEvent; let allowed = !!O;                       // iOS asks for permission, must run inside the tap
  if (O && O.requestPermission) try { allowed = (await O.requestPermission()) === 'granted'; } catch { allowed = false; }
  att = new Attitude(cfg.grip); addEventListener('deviceorientation', onOri);
  client = createRemoteClient({ room, local: q.has('local'), onStatus, makeHello: () => ({ t: 'hello', v: 1, stance: cfg.stance }),
    onMessage: (m) => { if (m.t === 'haptic') navigator.vibrate?.(m.pattern); if (m.t === 'state') $('state').textContent = `${m.kmh.toFixed(0)} km/h　${m.text}`; } });
  $('setup').hidden = true; $('play').hidden = false; draw(); wake(); document.addEventListener('visibilitychange', wake);
  setInterval(() => send(), 50);                                                     // keep-alive when the phone lies still
  setTimeout(() => { if (!got) { setTouch(true); $('state').textContent = !isSecureContext ? '传感器需要 HTTPS，已改用触屏' : allowed ? '没有读到传感器，已改用触屏' : '未授权运动传感器，已改用触屏'; } }, 1500);
};
$('cal').onclick = () => { if (touch) { touch.edge = touch.pitch = 0; } else att.calibrate(); navigator.vibrate?.(20); send(true); };
$('restart').onclick = () => client.send({ t: 'btn', id: 'restart', ts: performance.now() });
function setTouch(on) { touch = on ? { edge: 0, pitch: 0 } : null; $('touch').textContent = on ? '改用体感' : '改用触屏'; $('cal').hidden = on; }
$('touch').onclick = () => { setTouch(!touch); $('state').textContent = touch ? '在上方区域拖动：左右立刃，上下压板头板尾' : ''; };
const pad = $('pad'); let id = null;
const drag = (e) => { if (!touch || e.pointerId !== id) return; const r = pad.getBoundingClientRect(); touch.edge = Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / (r.width * 0.42))) * 55 / D; touch.pitch = Math.max(-1, Math.min(1, -(e.clientY - r.top - r.height / 2) / (r.height * 0.42))) * 25 / D; send(); };
pad.onpointerdown = (e) => { id = e.pointerId; pad.setPointerCapture(id); drag(e); }; pad.onpointermove = drag;
pad.onpointerup = pad.onpointercancel = () => { if (touch) { touch.edge = touch.pitch = 0; send(true); } id = null; };
