// Snow surface, trees, markers, sky, track and spray.
import * as THREE from '../../vendor/three/three.module.min.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
function canvasTex(w, h, fn, repeat) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
const corduroy = () => canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#f3f7fb'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 16; i++) { const x = i * 16; const l = g.createLinearGradient(x, 0, x + 16, 0); l.addColorStop(0, '#fff'); l.addColorStop(0.6, '#e9f0f7'); l.addColorStop(0.85, '#cbd9e7'); l.addColorStop(1, '#fff'); g.fillStyle = l; g.fillRect(x, 0, 16, h); }
  for (let i = 0; i < 900; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.5)' : 'rgba(170,190,212,.25)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
}, true);

export function buildWorld(scene, t) {
  const g = new THREE.Group(); scene.add(g); const { run } = t;
  const mats = [new THREE.MeshStandardMaterial({ map: corduroy(), roughness: 0.95 }), new THREE.MeshStandardMaterial({ color: 0xe6eef6, roughness: 1 })];
  const cols = []; for (let d = -run.half - 60; d <= run.half + 60;) { cols.push(d); d += Math.abs(d + 0.1) < run.half ? 1 : 3; }
  const inPiste = cols.map((d, i) => i + 1 < cols.length && (Math.abs(d + cols[i + 1]) / 2) < run.half + 0.5);
  const DS = 1.5, LEN = 60, rows = LEN / DS;
  for (let s0 = -60; s0 < run.len + 150; s0 += LEN) {
    const pos = [], nor = [], uv = [], a = [], b = [];
    for (let i = 0; i <= rows; i++) { const s = s0 + i * DS, c = t.center(s); for (const d of cols) { const x = c + d, z = -s; pos.push(x, t.height(x, z), z); nor.push(...t.normal(x, z)); uv.push(d / 1.6, s / 1.6); } }
    const W = cols.length; for (let i = 0; i < rows; i++) for (let j = 0; j < W - 1; j++) { const p = i * W + j; (inPiste[j] ? a : b).push(p, p + 1, p + W, p + 1, p + W + 1, p + W); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex([...a, ...b]); geo.addGroup(0, a.length, 0); geo.addGroup(a.length, b.length, 1);
    const m = new THREE.Mesh(geo, mats); m.receiveShadow = true; g.add(m);
  }
  // trees: trunk + three snow-dusted tiers, instanced
  const T = t.trees, o = new THREE.Object3D(), inst = (geo, color, fn) => { const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true }), T.length); T.forEach((q, i) => { fn(q); o.rotation.y = i * 2.4; o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.castShadow = true; m.frustumCulled = false; g.add(m); };
  inst(new THREE.CylinderGeometry(0.16, 0.24, 1.6, 6), 0x4a3728, (q) => { o.position.set(q.x, q.y + 0.6, q.z); o.scale.setScalar(1); });
  for (let k = 0; k < 3; k++) { const w = 0.27 - k * 0.07; inst(new THREE.ConeGeometry(w, 0.42, 8), 0x2d4a3e, (q) => { o.position.set(q.x, q.y + 1 + q.h * (0.18 + k * 0.24), q.z); o.scale.setScalar(q.h); }); inst(new THREE.ConeGeometry(w * 0.72, 0.29, 8), 0xe9f1f8, (q) => { o.position.set(q.x, q.y + 1 + q.h * (0.255 + k * 0.24), q.z); o.scale.setScalar(q.h); }); }
  // piste poles every 25 m, slope signs every 100 m, start and finish banners
  const poleG = new THREE.CylinderGeometry(0.035, 0.035, 1.7, 6), pm = [new THREE.MeshStandardMaterial({ color: 0xe5532d }), new THREE.MeshStandardMaterial({ color: 0x2166a8 })];
  for (let s = 0; s <= run.len; s += 25) [-1, 1].forEach((k, i) => { const x = t.center(s) + k * (run.half + 0.6), m = new THREE.Mesh(poleG, pm[i]); m.position.set(x, t.height(x, -s) + 0.8, -s); m.castShadow = true; g.add(m); });
  const board = (text, w, h, bg, fg) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: canvasTex(256 * w / h, 256, (c, W, H) => { c.fillStyle = bg; c.fillRect(0, 0, W, H); c.fillStyle = fg; c.font = `700 ${H * 0.55}px "PingFang SC","Noto Sans CJK SC",sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, W / 2, H * 0.54); }), side: THREE.DoubleSide }));
  for (let s = 60; s < run.len; s += 100) { const x = t.center(s) + run.half + 1.6, m = board(`${Math.round(t.slopeAt(s + 20) * 180 / Math.PI)}°`, 1.8, 0.9, '#10243a', '#fff'), p = new THREE.Mesh(poleG, pm[1]); m.position.set(x, t.height(x, -s) + 1.9, -s); p.position.set(x, t.height(x, -s) + 0.7, -s - 0.05); g.add(m, p); }
  for (const [s, text] of [[4, '出发'], [run.len, '终点']]) { const x = t.center(s), y = t.height(x, -s), m = board(text, 9, 1.1, '#e5532d', '#fff'); m.position.set(x, y + 4.6, -s); g.add(m); for (const k of [-4.6, 4.6]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 5.4, 8), pm[0]); p.position.set(x + k, t.height(x + k, -s) + 2.5, -s); p.castShadow = true; g.add(p); } }
  return { dispose() { scene.remove(g); g.traverse((q) => { q.geometry?.dispose(); [q.material].flat().forEach((m) => { m?.map?.dispose(); m?.dispose(); }); }); } };
}

export function buildSky(scene, shadow = 2048) {
  scene.background = new THREE.Color(0xbfd9ee); scene.fog = new THREE.Fog(0xcfe0ee, 90, 520);
  scene.add(new THREE.HemisphereLight(0xcfe4fa, 0xb9c6d6, 1.5));
  const sun = new THREE.DirectionalLight(0xffe3bd, 2.5); sun.castShadow = true; sun.shadow.mapSize.set(shadow, shadow); Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 160 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; scene.add(sun, sun.target);
  const ridges = new THREE.Group(); scene.add(ridges);
  [[900, 0x9db9d2, 210, 5], [760, 0xb4c9dc, 120, 9]].forEach(([r, c, h, f]) => {
    const pos = [], idx = [], col = [], top = new THREE.Color(c), low = new THREE.Color(0xcfe0ee), N = 220; for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, y = h * (0.45 + 0.3 * Math.abs(Math.sin(a * f + 1)) + 0.25 * Math.abs(Math.sin(a * f * 2.7)) + 0.08 * Math.sin(a * 61)); pos.push(Math.cos(a) * r, -900, Math.sin(a) * r, Math.cos(a) * r, -130, Math.sin(a) * r, Math.cos(a) * r, y - 60, Math.sin(a) * r); col.push(...low.toArray(), ...low.toArray(), ...top.toArray()); if (i < N) for (const k of [0, 1]) { const p = i * 3 + k; idx.push(p, p + 1, p + 3, p + 1, p + 4, p + 3); } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); ridges.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false, side: THREE.DoubleSide })));
  });
  return { follow(p) { sun.target.position.copy(p); sun.position.set(p.x + 45, p.y + 42, p.z - 30); ridges.position.set(p.x, p.y, p.z); } };
}

export function makeTrack(scene, MAX = 2400) {
  const pos = new Float32Array(MAX * 6), idx = new Uint16Array(MAX * 6), geo = new THREE.BufferGeometry(); let n = 0, last = null, broken = true; const alive = new Uint8Array(MAX);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x8fa9c4, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide })); m.frustumCulled = false; scene.add(m);
  return {
    clear() { n = 0; idx.fill(0); geo.index.needsUpdate = true; broken = true; last = null; },
    add(s) {
      if (s.air || s.speed < 0.2) { if (s.air) broken = true; return; }
      const [x, , z] = s.pos; if (last && Math.hypot(x - last[0], z - last[1]) < 0.18) return; last = [x, z];
      const v = Math.hypot(s.vel[0], s.vel[2]) || 1, px = -s.vel[2] / v, pz = s.vel[0] / v;             // px,pz: right of travel
      const fx = Math.sin(s.heading), fz = -Math.cos(s.heading), across = Math.abs(fx * px + fz * pz), flat = Math.abs(s.edge) < 0.07;
      const w = s.fallen ? 0.5 : Math.max(flat ? 0.13 : 0.03, across * 0.62), o = s.fallen || flat ? 0 : Math.sign(s.edge) * 0.12, cx = x + Math.cos(s.heading) * o, cz = z + Math.sin(s.heading) * o;
      const i = n % MAX; for (const [k, q] of [[0, -w], [3, w]]) { const X = cx + px * q, Z = cz + pz * q; pos.set([X, s.t.height(X, Z) + 0.015, Z], i * 6 + k); }
      const j = (i + MAX - 1) % MAX; idx.fill(0, i * 6, i * 6 + 6); const nx = (i + 1) % MAX; idx.fill(0, nx * 6, nx * 6 + 6);
      if (!broken && n > 0) idx.set([j * 2, j * 2 + 1, i * 2, j * 2 + 1, i * 2 + 1, i * 2], i * 6);
      broken = false; n++; geo.attributes.position.needsUpdate = true; geo.index.needsUpdate = true;
    },
  };
}

export function makeSpray(scene, MAX = 900) {
  const pos = new Float32Array(MAX * 3).fill(-1e4), vel = new Float32Array(MAX * 3), life = new Float32Array(MAX), geo = new THREE.BufferGeometry(); let k = 0, debt = 0;
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const map = canvasTex(32, 32, (g) => { const r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 32, 32); });
  const m = new THREE.Points(geo, new THREE.PointsMaterial({ map, size: 0.2, transparent: true, opacity: 0.75, depthWrite: false })); m.frustumCulled = false; scene.add(m);
  return { update(s, dt, b) {
    const pow = s.air ? 0 : Math.min(1, s.out.spray / 30) * Math.min(1, s.speed / 4); debt += pow * 520 * dt;
    const out = -Math.sign(s.edge || 1), slip = Math.min(5, Math.abs(s.out.slip));
    while (debt > 1) { debt--; const i = k++ % MAX, u = (Math.random() - 0.5) * 1.2, r = () => Math.random() - 0.5; life[i] = 0.35 + Math.random() * 0.5;
      for (let a = 0; a < 3; a++) { const A = ['x', 'y', 'z'][a]; pos[i * 3 + a] = b.P[A] + b.F[A] * u - b.R[A] * out * 0.12; vel[i * 3 + a] = s.vel[a] * 0.55 + b.R[A] * out * (0.6 + slip * 0.6) * Math.random() * 1.4 + b.n[A] * (0.5 + Math.random() * (1 + slip * 0.5)) + r(); } }
    for (let i = 0; i < MAX; i++) if (life[i] > 0) { life[i] -= dt; vel[i * 3 + 1] -= 7 * dt; const d = 1 - 1.5 * dt; for (let a = 0; a < 3; a++) { vel[i * 3 + a] *= d; pos[i * 3 + a] += vel[i * 3 + a] * dt; } if (life[i] <= 0) pos[i * 3 + 1] = -1e4; }
    geo.attributes.position.needsUpdate = true;
  } };
}
