import * as THREE from '../vendor/three/three.module.min.js';
import { RUNS, makeTerrain, clamp } from './sim/terrain.js';
import { BoardSim, SNOW } from './sim/board.js';
import { Bot } from './sim/bot.js';
import { Input } from './input.js';
import { makeRider, makeEnv } from './view/rider.js';
import { buildWorld, buildSky, makeTrack, makeSpray } from './view/world.js';
import { makeSound } from './sound.js';
import { createRemoteHost, drawQR } from './net/host.js';
import { Handheld, isHandheld } from './handheld.js';
import { loadResort, DIFF } from './sim/resort.js';
import { buildResort } from './view/resort.js';

const $ = (id) => document.getElementById(id), D = 180 / Math.PI, q = new URLSearchParams(location.search);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const HH = isHandheld(q); document.body.classList.toggle('hh', HH);   // HH: play on this phone alone
const renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, HH ? 1.75 : 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 0.95;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(55, 1, 0.15, 12000), sky = buildSky(scene, HH ? 1024 : 2048), env = makeEnv(renderer), track = makeTrack(scene), spray = makeSpray(scene), sound = makeSound(), input = new Input(), hand = HH ? new Handheld($('touch'), input) : null;
const arrows = [0xd8432b, 0x2166a8, 0x1d8a4e].map((c) => { const a = new THREE.ArrowHelper(V(0, 1, 0), V(), 1, c, 0.22, 0.13); a.visible = false; for (const o of [a.line, a.cone]) { o.material.depthTest = false; o.renderOrder = 5; } scene.add(a); return a; });
const resize = () => { renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }; addEventListener('resize', resize); resize();

const S = { run: 'nanshan', ride: null, snow: 'groomed', wobble: 1.5, playing: false, demo: false, cam: 0, force: false, stance: 1, time: 0, vmax: 0, falls: 0, carve: 0, done: false };
let zone = 0, world, terrain, sim, bot, camDir = 0, camPitch = 0, camPos = V(), camSnap = true;
let rider; const keep = { get: (k, d) => { try { return localStorage.getItem('realski.' + k) || d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem('realski.' + k, v); } catch { /* private mode */ } } };
function setRider(style) { rider?.dispose(); S.rider = style; keep.set('rider', style); rider = makeRider(scene, { env, style }); if (S.look === 'man') $('v-name').textContent = RIDERS[style]; }
const RIDERS = { toon: '卡通', real: '写实' };
const resorts = {}; let loading = 0;
function load(id) {
  const t0 = performance.now(), n = ++loading; S.run = id; S.ride = null; S.loadMs = 0;
  if (!RUNS[id].open) { use(makeTerrain(id), t0); return Promise.resolve(); }
  $('busy').hidden = false; $('start').disabled = $('demo').disabled = true;
  return (resorts[id] ||= loadResort(id)).then((t) => { if (n === loading) use(t, t0); }, () => { delete resorts[id]; if (n !== loading) return; toast('雪场数据没下载成功，检查网络后重选一次', 4000); if (!terrain) { load('peak'); paint(); } }).finally(() => { if (n === loading) { $('busy').hidden = true; $('start').disabled = $('demo').disabled = false; } });
}
function use(t, t0) { world?.dispose(); terrain = t; document.body.classList.toggle('open', !!t.open); world = t.open ? buildResort(scene, t, { low: HH }) : buildWorld(scene, terrain, { treeNear: HH ? 55 : 95 }); if (t.open) { mini = world.drawMap(document.createElement('canvas'), 700); miniPic = mini.cv; pisteList(); } sky.setRun(terrain, world.foot); restart(); S.loadMs = Math.round(performance.now() - t0); }
let mini, miniPic, here = null;
function restart() {
  $('brake').style.visibility = '';
  sim = new BoardSim(terrain, { snow: S.snow, params: { assist: $('assist').value / 100, guard: $('guard').checked, wobble: S.wobble, jerkAt: HH ? 230 * Math.max(1, input.gain / 1.15) : 230 } });
  S.ride = null; here = null; const at = terrain.open ? S.from || terrain.spawn : null; sim.reset(at ? { ...at, speed: 1.5 } : { speed: 1.5 }); bot = new Bot(sim); input.sim = sim; input.brake = false; track.clear(); input.twist = 0; camSnap = true; camDir = sim.heading; zone = 0;
  Object.assign(S, { time: 0, vmax: 0, falls: 0, carve: 0, done: false }); $('done').hidden = true;
}
function play(demo) { S.demo = demo; sound.start(); restart(); S.playing = true; $('menu').hidden = true; $('hud').hidden = false; document.activeElement?.blur(); }
function menu() { S.playing = false; S.hold = 0; toast('', 0); $('menu').hidden = false; $('done').hidden = true; $('hud').hidden = true; $('mapbox').hidden = true; }
let toastT; const toast = (s, ms = 1300) => { $('toast').textContent = s; $('toast').classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('show'), ms); };

// menu
for (const id in RUNS) { const b = document.createElement('button'); b.innerHTML = `${RUNS[id].name}<small>${RUNS[id].desc}</small>`; b.dataset.id = id; b.onclick = () => { load(id); paint(); }; $('runs').append(b); }
for (const id in SNOW) { const b = document.createElement('button'); b.textContent = SNOW[id].name; b.dataset.id = id; b.onclick = () => { S.snow = id; paint(); }; $('snow').append(b); }
for (const [v, t] of [[0, '不会失衡'], [1.5, '普通'], [2, '严格']]) { const b = document.createElement('button'); b.textContent = t; b.dataset.id = v; b.onclick = () => { S.wobble = v; paint(); }; $('wobble').append(b); }
for (const id in RIDERS) { const b = document.createElement('button'); b.textContent = RIDERS[id]; b.dataset.id = id; b.onclick = () => { setRider(id); paint(); }; $('who').append(b); }
setRider(q.get('rider') in RIDERS ? q.get('rider') : keep.get('rider', 'toon') in RIDERS ? keep.get('rider', 'toon') : 'toon');
function paint() { for (const [k, v] of [['runs', S.run], ['snow', S.snow], ['wobble', String(S.wobble)], ['who', S.rider]]) for (const b of $(k).children) { b.classList.toggle('on', b.dataset.id === v); b.setAttribute('aria-pressed', b.dataset.id === v); } }
for (const id of ['assist', 'gain']) $(id).oninput = () => { $(id).nextElementSibling.textContent = $(id).value + '%'; if (id === 'gain') input.gain = $(id).value / 100; };
// phone-only start: ask for the sensor inside the tap, hold still for a moment, take that pose as "flat"
async function playHere() {
  $('start').disabled = true; sound.start(); const r = hand.touch ? 'touch' : await hand.enable(); $('start').disabled = false;
  if (r !== 'ok' && r !== 'touch') { setTouch(true); toast({ denied: '没有授权运动传感器，先用手指拖动；刷新页面可重新授权', insecure: '传感器需要 HTTPS，改用手指拖动', none: '读不到陀螺仪，改用手指拖动' }[r], 3000); }
  play(false); try { navigator.wakeLock?.request('screen').catch(() => {}); } catch { /* unsupported */ }
  if (!hand.touch) { S.hold = 1.6; toast('拿稳，这个姿势就是放平', 1500); }
}
function setTouch(on) { hand.touch = on; $('b-touch').textContent = on ? '改用陀螺仪' : '改用手指'; $('b-cal').hidden = on; $('how').textContent = on ? '手指左右拖立刃转弯，上下拖移动重心，松手放平。' : HOW; }
const HOW = '像方向盘一样握着手机，左右转就是立刃转弯；屏幕往前倒压板头，往回收压板尾。', recal = () => { hand.calibrate(); buzz(20); toast('已把这个姿势设为放平', 900); };
$('start').onclick = () => (HH ? playHere() : play(false)); $('demo').onclick = () => play(true); $('again').onclick = () => (HH && !S.demo ? playHere() : play(S.demo)); $('tomenu').onclick = $('b-menu').onclick = menu; $('b-re').onclick = restart;
const nextCam = () => { S.cam = (S.cam + 1) % 3; camSnap = true; }; const force = () => { S.force = !S.force; }; $('b-cam').onclick = nextCam; $('b-force').onclick = force;
addEventListener('keydown', (e) => { if (!S.playing) return; if (e.code === 'KeyR') restart(); if (e.code === 'KeyV') nextCam(); if (e.code === 'KeyF') force(); if (e.code === 'Escape') menu(); });

// phone
let qrFor;
const host = HH ? { send: () => false } : createRemoteHost({
  local: q.has('local'),
  onMessage(m) {
    if (m.t === 'hello') { S.stance = m.stance === 'goofy' ? -1 : 1; input.phone = null; input.lastYaw = null; }
    if (m.t === 'board') input.onPhone(m, performance.now());
    if (m.t === 'btn') { if (S.playing && !S.demo) restart(); else play(false); }
  },
  onStatus(s) {
    const t = { starting: '正在开房间…', waiting: '等待手机扫码', pairing: '发现手机，连接中…', connected: '手机已连接', stale: '手机没有响应', error: '连接出错' }[s.state];
    $('net').textContent = (s.message || t) + (s.connected && s.rttMs !== null ? `，延迟 ${s.rttMs} ms` : ''); $('phone').textContent = s.connected ? `手机已连接${s.rttMs !== null ? ` ${s.rttMs} ms` : ''}` : s.state === 'stale' ? t : '';
    $('room').innerHTML = `房间码 <b>${s.roomCode}</b>`; if (qrFor !== s.controllerUrl) { qrFor = s.controllerUrl; drawQR($('qr'), qrFor, 6).catch(() => {}); }
  },
});
if (!HH && (!isSecureContext || location.hostname === 'localhost')) { const p = document.createElement('p'); p.textContent = '当前是本地地址，手机体感要用 HTTPS 网址打开本页。'; $('net').after(p); }
const buzz = (...pattern) => (HH ? navigator.vibrate?.(pattern) : host.send({ t: 'haptic', pattern }));
if (HH) setupHandheld();

const MODE = { stop: '停住', flat: '平板直滑', carve: '刻滑', skid: '搓雪', side: '横滑刹车', air: '腾空', fall: '摔倒' }, WHY = { edge: '卡刃了：板还横着就换刃', tree: '撞树了', landing: '落地没站稳', jerk: '动作太猛，失去平衡', skid: '高速横滑太久，失控了', back: '重心太靠后', nose: '重心太靠前，栽了', flat: '速度太快，板太平' };
function setupHandheld() {
  $('start').textContent = '在这台手机上滑'; $('assist').value = 60; $('gain').value = 180; $('gain').max = 280; for (const id of ['assist', 'gain']) $(id).oninput();
  input.deadPitch = 6 / D; input.pitchGain = 0.55;           // the phone is held by hand, so small nods must not count
  $('level').onchange = () => { hand.level = $('level').checked; };
  setTouch(false); $('b-touch').onclick = () => setTouch(!hand.touch); $('b-cal').onclick = recal;
  const b = $('brake'), set = (on) => (e) => { e.preventDefault(); input.brake = on; b.classList.toggle('down', on); }; b.onpointerdown = set(true); b.onpointerup = b.onpointercancel = b.onpointerleave = set(false);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && S.playing && !S.demo && !hand.touch) { S.hold = 1.6; toast('拿稳，这个姿势就是放平', 1500); } });
  for (const t of ['contextmenu', 'gesturestart']) document.addEventListener(t, (e) => e.preventDefault());
}
// drop the resolution when the phone cannot keep up
// ---- open resort: where am I, lifts, map
const inMenu = () => !$('menu').hidden;
function roam(dt) {
  $('brake').style.visibility = '';
  const [x, , z] = sim.pos, q = terrain.at(x, z), p = q && q.d < q.p.w / 2 + 1 ? q.p : null;
  if (p !== here && !(p && here && q.d > p.w / 2 - 1.5)) { here = p; if (p && p.name && p !== S.lastPiste) { S.lastPiste = p; toast(`${p.name}　${DIFF[p.diff]?.[0] || ''}`, 1500); } }
  if (terrain.inset(x, z) < 30) { toast('到雪场边界了，送你回起点', 1800); restart(); return; }
  const lift = terrain.lifts.find((l) => l.chair && Math.hypot(l.pts[0].x - x, l.pts[0].z - z) < 24), flat = sim.speed < 1.3 && !sim.fallen && !sim.air;
  S.act = lift && sim.speed < 7 ? { text: `坐 ${lift.label}`, go: () => board(lift) } : flat ? { text: '蹬一下', go: push } : null; $('act').hidden = !S.act || S.demo; if (S.act) $('act').textContent = S.act.text;
  if (S.demo) autopilot(dt, lift, flat);
}
function push() { const h = S.demo ? terrain.track(sim.pos[0], sim.pos[2], 0).dir : camDir; sim.heading = h; sim.vel = [Math.sin(h) * 3, 0, -Math.cos(h) * 3]; sim.yawRate = 0; buzz(20); }
function board(lift) { S.ride = { lift, k: world.nextChair(lift), az: 2.25, el: 0.2, fast: S.demo, last: 0 }; sim.reset({ x: lift.pts[0].x, z: lift.pts[0].z }); sim.input.edge = sim.input.pitch = 0; toast(`${lift.label}　上山 ${Math.round(lift.pts[lift.pts.length - 1].y - lift.pts[0].y)} 米`, 2200); buzz(30); }
function ride(dt) {
  const r = S.ride, d = world.chairAt(r.lift, r.k); if (d < r.last - 5 || d > r.lift.len - 5) { S.ride = null; sim.seat = null; sim.reset({ ...terrain.exitOf(r.lift), speed: 1.5 }); camSnap = true; track.clear(); if (hand && !hand.touch && !S.demo) { S.hold = 1.2; toast('下车，拿稳手机', 1100); } return; }
  r.last = d; r.at = world.seat(r.lift, d, false); r.at.y -= 3; sim.seat = r.at; sim.pos = [r.at.x, r.at.y, r.at.z]; sim.vel = [0, 0, 0];
  $('brake').style.visibility = 'hidden'; $('act').hidden = S.demo; $('act').textContent = r.fast ? '正常速度' : '快进'; S.act = { go: () => { r.fast = !r.fast; } };
}
// demo rider: follow a piste, take whatever starts nearby next, otherwise the lift
function autopilot(dt, lift, flat) {
  const [x, , z] = sim.pos, near = (r) => terrain.pistes.filter((p) => p !== terrain.goal && p.len > 90 && !p.kind && Math.hypot(terrain.startOf(p).x - x, terrain.startOf(p).z - z) < r), pick = (a) => a[Math.floor(Math.random() * a.length)];
  if (!terrain.goal) terrain.goal = pick(near(60)) || terrain.pistes.find((p) => p.name.startsWith('C2')); const q = terrain.track(x, z, 0);
  if (q.left < 8) { const n = near(45); if (n.length) terrain.goal = pick(n); else { terrain.goal = null; return board(lift || terrain.lifts.filter((l) => l.chair).sort((a, b) => Math.hypot(a.pts[0].x - x, a.pts[0].z - z) - Math.hypot(b.pts[0].x - x, b.pts[0].z - z))[0]); } }
  if (flat && (S.still = (S.still || 0) + dt) > 0.8) { S.still = 0; push(); }
}
function goTo(at, name) { S.from = at; $('mapbox').hidden = true; if (inMenu() || !S.playing) return; restart(); if (name) toast(name, 1500); if (hand && !hand.touch) S.hold = 1.2; }
function pisteList() {
  const box = $('plist'); box.innerHTML = ''; const add = (text, color, fn) => { const b = document.createElement('button'); b.textContent = text; b.style.setProperty('--c', color); b.onclick = fn; box.append(b); };
  for (const l of terrain.lifts) if (l.chair) { const a = l.pts[0], d = l.pos(0).dir, x = a.x - Math.sin(d) * 7, z = a.z + Math.cos(d) * 7; add(`${l.label}（山下）`, '#10243a', () => goTo({ x, z, heading: d }, l.label)); }
  for (const df in DIFF) for (const p of terrain.pistes) if (p.diff === df && p.name) add(p.name, DIFF[df][1], () => goTo(terrain.startOf(p), p.name));
}
function openMap() { $('mapbox').hidden = false; const c = $('bigmap'); c.width = miniPic.width; c.height = miniPic.height; const g = c.getContext('2d'); g.drawImage(miniPic, 0, 0); g.fillStyle = '#ff7a1a'; g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.arc(mini.X(sim.pos[0]), mini.Z(sim.pos[2]), 11, 0, 7); g.stroke(); g.fill(); }
$('mini').onclick = openMap; $('map-x').onclick = () => { $('mapbox').hidden = true; }; $('act').onclick = () => S.act?.go();
addEventListener('keydown', (e) => { if (S.playing && terrain.open && (e.code === 'Enter' || e.code === 'KeyG')) { e.preventDefault(); S.act?.go(); } if (S.playing && terrain.open && e.code === 'KeyM') $('mapbox').hidden ? openMap() : ($('mapbox').hidden = true); });
let slowT = 0, seenT = 0;
function quality(dt) { seenT += dt; if (seenT < 2) return; slowT = Math.max(0, slowT + (dt > 0.04 ? dt : -dt)); const r = renderer.getPixelRatio(); if (slowT > 1.5 && r > 0.8) { slowT = 0; seenT = 1; renderer.setPixelRatio(Math.max(0.8, r * 0.8)); resize(); } }
function hud(dt) {
  const s = sim, o = s.out, m = s.mode(), n = o.n || [0, 1, 0], slope = Math.acos(clamp(n[1], -1, 1)) * D, e = s.edge * D, toe = e * S.stance > 0;
  $('speed').firstChild.textContent = ((S.ride ? S.ride.fast ? 18.2 : 2.6 : s.speed) * 3.6).toFixed(0); $('mode').textContent = S.ride ? '坐缆车' : MODE[m];
  $('d-slope').textContent = slope.toFixed(0) + '°'; $('d-edge').textContent = Math.abs(e) < 3 ? '放平' : `${toe ? '前刃' : '后刃'} ${Math.abs(e).toFixed(0)}°`;
  $('d-slip').textContent = s.speed < 0.5 || s.air || s.fallen ? '—' : Math.min(90, Math.atan2(Math.abs(o.slip), Math.abs(o.fwd)) * D).toFixed(0) + '°'; $('d-g').textContent = Math.hypot(o.load, o.latG).toFixed(1) + ' G';
  const u = $('grip').querySelector('u'); u.style.width = clamp(o.gripUse, 0, 1) * 100 + '%'; u.classList.toggle('hot', o.gripUse > 0.93);
  const bal = $('bal').querySelector('u'); bal.style.width = (s.fallen ? 0 : clamp(1 - s.unstable, 0, 1)) * 100 + '%'; bal.classList.toggle('hot', s.unstable > 0.55);
  if (terrain.open) {
    $('where').textContent = S.ride ? S.ride.lift.label : here ? here.label : '道外'; $('where').style.background = S.ride ? '#10243a' : here ? DIFF[here.diff]?.[1] || '#48617a' : '#6b5b4b';
    if (miniPic) { const c = $('mini'), W = c.width, g = c.getContext('2d'), k = 1.05, x = mini.X(s.pos[0]), y = mini.Z(s.pos[2]), r = W / k / 2; g.fillStyle = '#dbe5ee'; g.fillRect(0, 0, W, W); g.drawImage(miniPic, x - r, y - r, 2 * r, 2 * r, 0, 0, W, W); g.save(); g.translate(W / 2, W / 2); g.rotate(s.speed > 1 ? Math.atan2(s.vel[0], -s.vel[2]) : s.heading); g.fillStyle = '#ff7a1a'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -15); g.lineTo(11, 12); g.lineTo(0, 6); g.lineTo(-11, 12); g.closePath(); g.stroke(); g.fill(); g.restore(); }
  } else $('prog').firstChild.style.backgroundSize = clamp(-s.pos[2] / terrain.run.len, 0, 1) * 100 + '% 100%'; $('prog').lastChild.textContent = `${S.time.toFixed(1)} s`;
  // left: slope in profile with the rider. right: board from above, travel direction (red) vs board
  const g = $('diag').getContext('2d'); g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, 220, 110); g.lineCap = 'round';
  const a = slope / D, L = 86, x0 = 10, y1 = 98; g.fillStyle = '#c9d7e4'; g.beginPath(); g.moveTo(x0, y1); g.lineTo(x0 + L, y1); g.lineTo(x0, y1 - L * Math.tan(a)); g.fill();
  g.save(); g.translate(x0 + L * 0.45, y1 - L * 0.55 * Math.tan(a)); g.rotate(a); g.strokeStyle = '#10243a'; g.lineWidth = 3; const pl = clamp(s.pitch, -0.5, 0.5); g.beginPath(); g.moveTo(-13, -3 - pl * 8); g.lineTo(13, -3 + pl * 8); g.stroke(); g.lineWidth = 2.5; g.beginPath(); g.moveTo(0, -4); g.lineTo(pl * 14, -24); g.stroke(); g.beginPath(); g.arc(pl * 17, -29, 4, 0, 7); g.fillStyle = '#10243a'; g.fill(); g.restore();
  g.save(); g.translate(165, 55); g.strokeStyle = '#c9d7e4'; g.lineWidth = 1; g.beginPath(); g.arc(0, 0, 46, 0, 7); g.stroke();
  if (s.speed > 0.5) { const c = Math.atan2(s.vel[0], -s.vel[2]), l = clamp(16 + s.speed * 1.6, 16, 46); g.strokeStyle = '#d8432b'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.sin(c) * l, -Math.cos(c) * l); g.stroke(); }
  g.rotate(s.heading); g.fillStyle = '#10243a'; g.beginPath(); g.roundRect(-6, -30, 12, 60, 6); g.fill(); if (Math.abs(e) > 3) { g.strokeStyle = '#ffb547'; g.lineWidth = 2 + Math.abs(e) / 14; g.beginPath(); g.moveTo(Math.sign(e) * 7, -24); g.lineTo(Math.sign(e) * 7, 24); g.stroke(); } g.fillStyle = '#fff'; g.fillRect(-2, -26, 4, 6); g.restore();
}
// model viewer: turn around the whole mountain or around the rider; drag to rotate
const LOOK = { az: 0, el: 0, idle: 0 };
function look(what) { S.look = what; S.playing = false; $('menu').hidden = !!what; $('viewer').hidden = !what; $('v-swap').hidden = what !== 'man'; if (world.route) world.route.visible = what === 'map'; rider.group.visible = true; LOOK.el = what === 'map' ? 0.5 : 0.12; LOOK.az = what === 'map' ? 3.75 : 2.4; cam.fov = what === 'map' ? 42 : 34; cam.updateProjectionMatrix(); $('v-name').textContent = what === 'map' ? terrain.run.name : RIDERS[S.rider]; camSnap = true; if (what === 'man') { restart(); sim.reset({ speed: 0 }); } }
function lookCam(b) {
  const m = S.look === 'map', p = terrain.run.len / 2, c = m && terrain.open ? V(20, 105, 60) : m ? V(terrain.center(p), terrain.height(terrain.center(p), -p) + 10, -p) : b.P.clone().add(V(0, 0.82, 0)), r = (m ? (terrain.open ? 1250 : 2050) * Math.max(1, 0.85 / cam.aspect) : 3.7 * Math.max(1, 0.75 / cam.aspect));
  cam.position.set(c.x + Math.sin(LOOK.az) * Math.cos(LOOK.el) * r, c.y + Math.sin(LOOK.el) * r, c.z + Math.cos(LOOK.az) * Math.cos(LOOK.el) * r); cam.position.y = Math.max(cam.position.y, terrain.height(cam.position.x, cam.position.z) + (m ? 60 : 0.3)); cam.lookAt(c);
}
for (const el of [$('gl'), $('touch')]) { let d = null; el.addEventListener('pointerdown', (e) => { d = [e.clientX, e.clientY]; }); addEventListener('pointerup', () => { d = null; }); el.addEventListener('pointermove', (e) => { if (d && S.ride) { S.ride.az -= (e.clientX - d[0]) * 0.008; S.ride.el = clamp(S.ride.el + (e.clientY - d[1]) * 0.005, -0.5, 1.2); d = [e.clientX, e.clientY]; return; } if (!d || !S.look) return; LOOK.az -= (e.clientX - d[0]) * 0.008; LOOK.el = clamp(LOOK.el + (e.clientY - d[1]) * 0.005, 0.03, 1.4); LOOK.idle = 3; d = [e.clientX, e.clientY]; }); }
$('v-map').onclick = () => { if (!terrain.run.mountain && !terrain.open) { load('peak'); paint(); } look('map'); }; $('v-man').onclick = () => look('man'); $('v-back').onclick = () => look(null); $('v-swap').onclick = () => { setRider(S.rider === 'toon' ? 'real' : 'toon'); paint(); };
function rideCam(dt) { const q = S.ride.at, a = q.dir + Math.PI + S.ride.az, r = 5.2 * Math.max(1, 0.7 / cam.aspect), c = V(q.x, q.y + 0.35, q.z); cam.position.set(c.x + Math.sin(a) * Math.cos(S.ride.el) * r, c.y + Math.sin(S.ride.el) * r, c.z - Math.cos(a) * Math.cos(S.ride.el) * r); cam.position.y = Math.max(cam.position.y, terrain.height(cam.position.x, cam.position.z) + 0.5); cam.lookAt(c); rider.group.visible = true; camSnap = true; if (Math.abs(cam.fov - 62) > 0.1) { cam.fov = 62; cam.updateProjectionMatrix(); } }
const turnTo = (a, b) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a));
function camera(dt, b) {
  if (S.look) return lookCam(b); if (S.ride) return rideCam(dt);
  const s = sim, P = b.P, vh = Math.hypot(s.vel[0], s.vel[2]), ahead = terrain.open ? s.heading : terrain.dir(-s.pos[2] + 6), want = terrain.open ? (vh > 1 ? turnTo(camDir, Math.atan2(s.vel[0], -s.vel[2])) : s.speed < 0.3 ? turnTo(camDir, terrain.heading(s.pos[0], s.pos[2])) : camDir) : vh > 1 ? ahead + clamp(Math.atan2(s.vel[0], -s.vel[2]) - ahead, -1.4, 1.4) * 0.7 : ahead;
  camDir = camSnap ? (terrain.open ? s.heading : terrain.dir(-s.pos[2])) : camDir + (want - camDir) * (1 - Math.exp(-dt / 0.55));
  const d = V(Math.sin(camDir), 0, -Math.cos(camDir)), r = V(Math.cos(camDir), 0, Math.sin(camDir)); let eye, look;
  if (S.cam === 1) { eye = P.clone().addScaledVector(r, 6.5).addScaledVector(d, 0.5); eye.y = Math.max(P.y + 1.1, terrain.height(eye.x, eye.z) + 0.8); look = P.clone().add(V(0, 0.75, 0)); }
  else if (S.cam === 2) { eye = P.clone().addScaledVector(b.n, 1.5); look = eye.clone().addScaledVector(d, 6); look.y = terrain.height(look.x, look.z) + 0.7; }
  else {                                                     // follow only about half of the slope angle: the horizon stays in view and steep runs visibly fall away
    eye = P.clone().addScaledVector(d, -4.7 - vh * 0.05); eye.y = Math.max(terrain.height(eye.x, eye.z) + 2, P.y + 1.6);
    const gx = P.clone().addScaledVector(d, 7), fallAway = Math.atan2(P.y - terrain.height(gx.x, gx.z), 7), pitch = 0.13 + 0.55 * fallAway;
    camPitch = camSnap ? pitch : camPitch + (pitch - camPitch) * (1 - Math.exp(-dt / 0.35)); look = eye.clone().addScaledVector(d, 6).add(V(0, -6 * Math.tan(camPitch), 0));
  }
  camPos.lerp(eye, camSnap || S.cam ? 1 : 1 - Math.exp(-dt / 0.07)); camSnap = false; cam.position.copy(camPos); cam.lookAt(S.cam ? look : look.sub(eye).add(camPos)); if (hand && S.playing) cam.rotateZ(-hand.roll);   // keep the horizon level in the player's hands
  rider.group.visible = S.cam !== 2;
  const f = (cam.aspect < 0.8 ? 74 : 56) + Math.min(cam.aspect < 0.8 ? 10 : 18, vh * 0.7); if (Math.abs(cam.fov - f) > 0.05) { cam.fov += (f - cam.fov) * Math.min(1, dt * 4); cam.updateProjectionMatrix(); }
}
let last = performance.now(), idle = 0, stateT = 0, wasMode = '', wasShaky = false;
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (hand && S.playing) { hand.update(dt, now); quality(dt); }
  if (S.playing && S.hold > 0) { S.hold -= dt; if (S.hold <= 0) { hand.calibrate(); buzz(30); toast('出发', 700); } }
  else if (S.playing && S.ride) ride(dt);
  else if (S.playing) {
    if (terrain.open) roam(dt);
    if (S.demo) bot.update(dt * 500); else input.update(dt, now, sim.input);
    sim.update(dt); if (!S.done) { S.time += dt; S.vmax = Math.max(S.vmax, sim.speed); if (sim.mode() === 'carve') S.carve += dt; }
    for (const e of sim.events.splice(0)) {
      if (e.type === 'fall') { S.falls++; toast(WHY[e.why], 2200); buzz(200); }
      if (e.type === 'land') { toast(`腾空 ${e.time.toFixed(2)} s`, 900); buzz(clamp(e.impact * 25, 20, 150)); }
    }
    const m = sim.mode(); if (m !== wasMode && (m === 'side' || m === 'skid')) buzz(18); wasMode = m;
    const shaky = sim.unstable > 0.55; if (shaky && !wasShaky) { buzz(30, 40, 30, 40, 30); toast('要摔了，稳住！', 700); } wasShaky = sim.unstable > (wasShaky ? 0.35 : 0.55);
    if (sim.speed < 0.3 && !sim.fallen && !S.done && !S.demo) { if ((idle += dt) > 4) { idle = -6; toast(HH ? '回到放平的姿势，屏幕往前倒，板头会往山下落' : '把手机放平、压板头，板头会往山下落', 2600); } } else idle = 0;
    if ((stateT += dt) > 0.25) { stateT = 0; host.send({ t: 'state', kmh: sim.speed * 3.6, text: MODE[m] }); }
    if (!S.done && -sim.pos[2] >= terrain.run.len) { S.done = true; $('res').innerHTML = [['用时', S.time.toFixed(1) + ' s'], ['最高速度', (S.vmax * 3.6).toFixed(0) + ' km/h'], ['刻滑时间占比', (S.carve / S.time * 100).toFixed(0) + '%'], ['摔倒', S.falls + ' 次']].map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join(''); $('done').hidden = false; }
    if (!S.ride) track.add(sim);
    const Z = terrain.run.zones; if (Z && Z[zone + 1] && -sim.pos[2] > Z[zone + 1][0]) toast(Z[++zone][1], 1600);
  }
  const b = rider.update(sim, dt || 0.016, S.stance); spray.update(sim, S.playing ? dt : 0, b); camera(dt || 0.016, b); sky.follow(b.P, cam.position); world.update(cam.position, now / 1000, dt, S.ride?.fast ? 7 : 1); if (S.look && (LOOK.idle -= dt) < 0) LOOK.az += dt * 0.12; sound.update(sim, S.playing);
  const show = !!S.force && S.playing && !sim.fallen, n = sim.out.n, c = b.P.clone().addScaledVector(b.n, 0.9);
  const set = (a, v, k) => { const l = v.length() * k; a.visible = show && l > 0.08; if (a.visible) { a.position.copy(c); a.setDirection(v.clone().normalize()); a.setLength(l, 0.2, 0.12); } };
  set(arrows[0], V(...sim.vel), 0.15); set(arrows[1], V(-0, -1, 0), 1.2); set(arrows[2], b.n.clone().multiplyScalar(sim.out.load).addScaledVector(b.R, sim.out.latG), 1.2);
  if (S.playing) hud(dt); renderer.render(scene, cam);
}
load(q.get('run') in RUNS ? q.get('run') : 'nanshan').finally(() => requestAnimationFrame(frame)); paint();
if (q.has('debug')) window.__ski = { S, get sim() { return sim; }, input, host, load, play, look, setRider, cost: (n = 60) => { const T = {}, m = (k, f) => { const a = performance.now(); for (let i = 0; i < n; i++) f(i); T[k] = +((performance.now() - a) / n).toFixed(2); }; m('sim', () => sim.update(1 / 60)); m('rider', () => rider.update(sim, 1 / 60, 1)); m('world', (i) => world.update(cam.position, i / 60, 1 / 60, 1)); m('hud', () => hud(1 / 60)); return T; }, board, goTo, get terrain() { return terrain; }, get world() { return world; }, hand, snap: () => { camSnap = true; }, info: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles }), scene, cam, paint };
