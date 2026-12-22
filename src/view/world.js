// Snow surface, trees, markers, sky, track and spray.
import * as THREE from '../../vendor/three/three.module.min.js';
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export function canvasTex(w, h, fn, repeat) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
const corduroy = () => canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#f3f7fb'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 16; i++) { const x = i * 16; const l = g.createLinearGradient(x, 0, x + 16, 0); l.addColorStop(0, '#fff'); l.addColorStop(0.6, '#e9f0f7'); l.addColorStop(0.85, '#cbd9e7'); l.addColorStop(1, '#fff'); g.fillStyle = l; g.fillRect(x, 0, 16, h); }
  for (let i = 0; i < 900; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.5)' : 'rgba(170,190,212,.25)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
}, true);

export const GN = `
float hh(vec3 p){p=fract(p*.3183099+vec3(.1,.17,.13));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
// Snow with drifts and glitter; rock shows through where the ground is steep (rock = 0..1: how readily)
function snowMaterial(opts, rock) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.93, ...opts });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;varying vec3 vWN;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 wq=vec4(transformed,1.);vec3 wn=objectNormal;\n#ifdef USE_INSTANCING\nwq=instanceMatrix*wq;wn=mat3(instanceMatrix)*wn;\n#endif\nvW=(modelMatrix*wq).xyz;vWN=normalize(mat3(modelMatrix)*wn);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;varying vec3 vWN;${GN}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float dist=length(vViewPosition);float big=vn(vec3(vW.xz*.035,1.)),mid=vn(vec3(vW.xz*.21,4.));diffuseColor.rgb*=.93+.07*big+.045*mid;float rk=0.;
        ${rock ? `float e=vWN.y+(vn(vW*.11)-.5)*.2+(vn(vW*.55)-.5)*.13+(vn(vW*2.3)-.5)*.07*step(dist,300.);rk=smoothstep(${(0.62 + 0.14 * rock).toFixed(3)},${(0.55 + 0.14 * rock).toFixed(3)},e);
        vec3 rc=mix(vec3(.115,.11,.115),vec3(.27,.245,.225),vn(vec3(vW.x*.5,vW.y*2.2,vW.z*.5)));rc*=.65+.6*vn(vW*3.1);diffuseColor.rgb=mix(diffuseColor.rgb,rc,rk);` : ''}`)
      .replace('#include <opaque_fragment>', `vec3 gl=floor(vW*42.);float sp=step(.9965,hh(gl))*step(.55,hh(gl+floor(normalize(vViewPosition)*23.)));outgoingLight+=vec3(1.,.97,.9)*sp*(1.-rk)*.9*smoothstep(26.,4.,dist);\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'snow' + rock; return m;
}
export const geoFrom = (pos, nor, uv, idx) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); if (idx) g.setIndex(idx); if (!nor) g.computeVertexNormals(); return g; };
// Merge simple geometries (with matrices) into one
export function merge(list) { const pos = [], nor = [], v = new THREE.Vector3(); for (const [g0, m] of list) { const g = g0.index ? g0.toNonIndexed() : g0, p = g.attributes.position, n = g.attributes.normal, nm = new THREE.Matrix3().getNormalMatrix(m); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z); } } return geoFrom(pos, nor); }
export const mx = (x, y, z, ry = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V(sx, sy, sz));

// Spruce, height 1: drooping tiers of separate branches, snow lying on the upper side
export function treeGeo(tiers, br, seed) {
  const pos = [], col = []; let q = seed; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647, tri = (a, b, c, ca, cb, cc) => { pos.push(...a, ...b, ...c); col.push(...ca, ...cb, ...cc); };
  const G = [0.018, 0.045, 0.03], G2 = [0.035, 0.085, 0.05], S = [0.80, 0.86, 0.93], S2 = [0.5, 0.58, 0.66];
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283, b = (i + 1) / 6 * 6.283, w = [0.055, 0.035, 0.022], r = 0.018; tri([Math.cos(a) * r, 0, Math.sin(a) * r], [Math.cos(a) * r * 0.7, 0.3, Math.sin(a) * r * 0.7], [Math.cos(b) * r, 0, Math.sin(b) * r], w, w, w); }
  for (let t = 0; t < tiers; t++) {
    const k = t / tiers, y = 0.13 + 0.87 * k ** 0.92, r = 0.21 * (1 - k) ** 0.85 + 0.018, up = 0.3 * (1 - k * 0.55) * (3.2 / tiers + 0.32), off = rnd() * 6;
    for (let i = 0; i < br; i++) {
      const a = off + i / br * 6.283, w = 3.1416 / br, R = r * (0.72 + rnd() * 0.5), d = R * (0.42 + rnd() * 0.25), n = r * 0.55, tip = [Math.cos(a) * R, y - d, Math.sin(a) * R], L = [Math.cos(a - w) * n, y - d * 0.35, Math.sin(a - w) * n], Q = [Math.cos(a + w) * n, y - d * 0.35, Math.sin(a + w) * n], T = [0, Math.min(1, y + up * 0.55), 0], M = [Math.cos(a) * R * 0.6, y - d * 0.32 + 0.012, Math.sin(a) * R * 0.6], sn = rnd() < 0.72, cm = sn ? S : G2, ct = sn && rnd() < 0.6 ? S2 : G2;
      tri(T, M, L, G, cm, G); tri(T, Q, M, G, G, cm); tri(L, M, tip, G, cm, ct); tri(M, Q, tip, cm, G, ct);
    }
  }
  const g = geoFrom(pos); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); const n = g.attributes.normal, p = g.attributes.position;   // round the shading so the crown reads as a volume
  for (let i = 0; i < n.count; i++) { const v = V(p.getX(i) * 2.2 + n.getX(i) * 0.5, 0.35 + Math.abs(n.getY(i)) * 0.5, p.getZ(i) * 2.2 + n.getZ(i) * 0.5).normalize(); n.setXYZ(i, v.x, v.y, v.z); } return g;
}

export function buildWorld(scene, t, { treeNear = 95 } = {}) {
  const g = new THREE.Group(); scene.add(g); const { run } = t, M = !!run.mountain, dyn = [], lods = [];
  const add = (geo, mat, cast = true, recv = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = recv; g.add(m); return m; };
  // ---- snow near the run: fine mesh that follows the piste
  const tex = corduroy(), piste = snowMaterial({ map: tex, bumpMap: tex, bumpScale: 0.7 }, 0), wild = snowMaterial({ color: 0xe9f0f7 }, M ? 1 : 0);
  const NP = M ? 40 : 2 * run.half, out = [1.2, 2.6, 4.5, 7, 10, 14, 19, 25, 32, 40, 50, 60], DS = 1.5, LEN = 60, rows = LEN / DS, OV = M ? 2.5 : 0;
  const cols = (s) => { const h = t.half(s), c = []; for (let i = out.length - 1; i >= 0; i--) c.push(-h - out[i]); for (let i = 0; i <= NP; i++) c.push(h * (i / NP * 2 - 1)); for (const o of out) c.push(h + o); return c; };
  for (let s0 = -60; s0 < run.len + 150; s0 += LEN) {
    const pos = [], nor = [], uv = [], a = [], b = []; let W = 0;
    for (let i = 0; i <= rows; i++) { const s = s0 + i * DS, c = t.center(s), cs = cols(s); W = cs.length; cs.forEach((d, j) => { const x = c + d, z = -s; pos.push(x, t.height(x, z) - (j === 0 || j === W - 1 ? OV : 0), z); nor.push(...t.normal(x, z)); uv.push(d / 1.6, s / 1.6); }); }
    for (let i = 0; i < rows; i++) for (let j = 0; j < W - 1; j++) { const p = i * W + j; (j >= out.length && j < out.length + NP && s0 + i * DS > (M ? -14 : -99) ? a : b).push(p, p + 1, p + W, p + 1, p + W + 1, p + W); }
    const geo = geoFrom(pos, nor, uv, [...a, ...b]); geo.addGroup(0, a.length, 0); geo.addGroup(a.length, b.length, 1); add(geo, [piste, wild], false);
  }
  const foot = t.height(t.center(run.len), -run.len) - (M ? 14 : 170);
  if (M) {                                                   // ---- the rest of the mountain, coarse, pulled under the fine mesh where they overlap
    const ST = 13, X = 1100, S0 = -640, S1 = 2560, pos = [], nor = [], idx = [], nx = Math.round(2 * X / ST) + 1, ns = Math.round((S1 - S0) / ST) + 1;
    for (let i = 0; i < ns; i++) for (let j = 0; j < nx; j++) {
      const s = S0 + i * ST, x = -X + j * ST, z = -s, d = Math.abs(x - t.center(s)) - t.half(s), edge = THREE.MathUtils.smoothstep(Math.hypot(x / X, Math.max(0, s - 1500) / (S1 - 1500), Math.min(0, s - 250) / (250 - S0)), 0.55, 0.98); let y = t.height(x, z); y += (foot - 6 - y) * edge;
      if (d < 46 && s > -66 && s < run.len + 154) y -= 7; pos.push(x, y, z); const n = t.normal(x, z), e2 = 1 - edge * 0.8; nor.push(n[0] * e2, n[1] + edge, n[2] * e2);
      if (i && j) { const p = i * nx + j; idx.push(p - nx - 1, p - nx, p - 1, p - nx, p, p - 1); }
    }
    add(geoFrom(pos, nor, null, idx), wild, false);
  }
  // ---- forest, in chunks with two levels of detail
  const treeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }), hi = [treeGeo(13, 11, 11), treeGeo(12, 10, 77)], lo = treeGeo(4, 5, 5), chunk = new Map(), o = new THREE.Object3D(), tint = new THREE.Color();
  for (const q of t.trees) if (!q.rock && !q.tower) { const k = Math.floor(-q.z / 70) + ':' + Math.floor((q.x + 4000) / 120) + ':' + (Math.floor(q.x * 7) & 1); (chunk.get(k) || chunk.set(k, []).get(k)).push(q); }
  for (const [k, list] of chunk) {
    const mk = (geo, cast) => { const m = new THREE.InstancedMesh(geo, treeMat, list.length); list.forEach((q, i) => { o.position.set(q.x, q.y - 0.15, q.z); o.rotation.set(0, q.x * 9.7 + q.z, 0); const w = 0.85 + 0.45 * Math.abs(Math.sin(q.x * 3.1 + q.z)); o.scale.set(q.h * w, q.h * 1.15, q.h * w); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, tint.setScalar(0.8 + 0.4 * Math.abs(Math.sin(q.x * 1.7 + q.z * 2.3)))); }); m.castShadow = cast; m.computeBoundingSphere(); g.add(m); return m; };
    const H = mk(hi[+k.split(':')[2]], true), L = mk(lo, false); lods.push({ H, L, c: H.boundingSphere.center, r: H.boundingSphere.radius });
  }
  // ---- rocks
  const rocks = t.trees.filter((q) => q.rock);
  if (rocks.length) { const rg = new THREE.IcosahedronGeometry(1, 3), p = rg.attributes.position; for (let i = 0; i < p.count; i++) { const v = V().fromBufferAttribute(p, i), k = 0.72 + 0.35 * Math.abs(Math.sin(v.x * 2.7 + v.y * 1.9 + 1) * Math.cos(v.z * 3.1 - v.y * 2.2)) + 0.1 * Math.sin(v.x * 9 + v.z * 7); v.multiplyScalar(k); p.setXYZ(i, v.x, v.y, v.z); } rg.computeVertexNormals();
    const m = new THREE.InstancedMesh(rg, snowMaterial({ color: 0xe9f0f7 }, 1.35), rocks.length); rocks.forEach((q, i) => { o.position.set(q.x, q.y + q.h * 0.15, q.z); o.rotation.set(0, q.x, 0); o.scale.set(q.h * 1.15, q.h * 0.95, q.h); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; g.add(m); }

  // ---- piste markers, slope signs, start and finish
  const std = (color, more) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...more }), red = std(0xd8432b), blue = std(0x2166a8), poleG = new THREE.CylinderGeometry(0.035, 0.035, 1.7, 8), PL = [[], []];
  for (let s = 0; s <= run.len; s += 25) [-1, 1].forEach((k, i) => { const x = t.center(s) + k * (t.half(s) + 0.6); PL[i].push([poleG, mx(x, t.height(x, -s) + 0.8, -s)]); });
  add(merge(PL[0]), red); add(merge(PL[1]), blue);
  const sign = (text, w, h, bg, fg) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: canvasTex(Math.round(256 * w / h), 256, (c, W, H) => { c.fillStyle = bg; c.fillRect(0, 0, W, H); c.fillStyle = fg; c.font = `700 ${H * 0.55}px "PingFang SC","Noto Sans CJK SC",sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, W / 2, H * 0.54); }), side: THREE.DoubleSide }));
  const post = (x, s, h, r = 0.05) => { const p = add(new THREE.CylinderGeometry(r, r, h, 10), blue); p.position.set(x, t.height(x, -s) + h / 2 - 0.4, -s); return p; };
  for (let s = 60; s < run.len; s += 100) { const x = t.center(s) + t.half(s) + 1.7, m = sign(`${Math.round(t.slopeAt(s + 20) * 180 / Math.PI)}°`, 1.5, 0.75, '#10243a', '#fff'); m.position.set(x, t.height(x, -s) + 1.9, -s + 0.07); g.add(m); post(x, s, 2.7); }
  for (const [s, z] of (run.zones || []).slice(1)) { const x = t.center(s) - t.half(s) - 2.6, m = sign(z, 3.6, 0.8, '#d8432b', '#fff'); m.position.set(x, t.height(x, -s) + 2.4, -s + 0.07); g.add(m); post(x - 1.5, s, 3.2); post(x + 1.5, s, 3.2); }
  for (const [s, text] of [[4, '出发'], [run.len, '终点']]) { const x = t.center(s), w = Math.min(t.half(s) - 2, 7), y = t.height(x, -s), m = sign(text, 2 * w, 1.2, '#d8432b', '#fff'); m.position.set(x, y + 5, -s); g.add(m); for (const k of [-w, w]) { const p = post(x + k, s, 6.2, 0.09); p.material = red; } }

  // ---- buildings and lift
  const wood = std(0x5b3a24), dark = std(0x2c2623), stone = std(0x77736e), snowy = std(0xf0f5fa, { roughness: 0.95 }), steel = std(0x59636d, { metalness: 0.5, roughness: 0.5 }), warm = new THREE.MeshStandardMaterial({ color: 0x3a2a18, emissive: 0xffb65c, emissiveIntensity: 1.1, roughness: 0.3 });
  const BX = new THREE.BoxGeometry(1, 1, 1), parts = new Map(), put = (mat, geo, m) => (parts.get(mat) || parts.set(mat, []).get(mat)).push([geo, m]);
  const gable = (() => { const p = [[-0.5, 0, 0.5], [0.5, 0, 0.5], [0, 1, 0.5], [-0.5, 0, -0.5], [0.5, 0, -0.5], [0, 1, -0.5]]; return geoFrom([0, 1, 2, 4, 3, 5].flatMap((i) => p[i])); })();
  function chalet(x, z, ry, w, d, floors) {
    const y = Math.min(...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => t.height(x + a * w / 2, z + b * d / 2))) - 0.3, R = mx(x, y, z, ry), P = (mat, geo, m) => put(mat, geo, R.clone().multiply(m)), bh = 1.9, h = floors * 2.7, top = bh + h, rh = w * 0.34, an = Math.atan2(rh, w / 2), sl = Math.hypot(rh, w / 2) + 1.1;
    P(stone, BX, mx(0, bh / 2, 0, 0, 0, 0, w, bh, d)); P(wood, BX, mx(0, bh + h / 2, 0, 0, 0, 0, w * 0.97, h, d * 0.97)); P(wood, gable, mx(0, top, 0, 0, 0, 0, w * 0.97, rh, d * 0.97));
    for (const k of [-1, 1]) { const cx = k * (w / 4 + 0.3), cy = top + rh / 2 - 0.12; P(dark, BX, mx(cx, cy, 0, 0, 0, -k * an, sl, 0.16, d + 2)); P(snowy, BX, mx(cx + k * 0.02, cy + 0.33, 0, 0, 0, -k * an, sl - 0.1, 0.5, d + 1.8)); }
    P(stone, BX, mx(w * 0.22, top + rh * 0.95, -d * 0.2, 0, 0, 0, 0.8, 1.9, 0.8)); P(snowy, BX, mx(w * 0.22, top + rh * 0.95 + 1.05, -d * 0.2, 0, 0, 0, 1, 0.25, 1));
    for (let f = 0; f < floors; f++) { const fy = bh + 1.45 + f * 2.7; for (const sgn of [-1, 1]) for (let i = 0; i < Math.floor(w / 2.6); i++) { const wx = (i - (Math.floor(w / 2.6) - 1) / 2) * 2.4; P(warm, BX, mx(wx, fy, sgn * d * 0.488, 0, 0, 0, 1.05, 1.2, 0.05)); P(dark, BX, mx(wx, fy - 0.68, sgn * d * 0.492, 0, 0, 0, 1.35, 0.1, 0.16)); for (const e of [-0.72, 0.72]) P(dark, BX, mx(wx + e, fy, sgn * d * 0.49, 0, 0, 0, 0.3, 1.25, 0.07)); }
      if (f === floors - 1) { P(wood, BX, mx(0, fy - 1.35, d / 2 + 0.6, 0, 0, 0, w * 0.97, 0.14, 1.4)); P(dark, BX, mx(0, fy - 0.45, d / 2 + 1.25, 0, 0, 0, w * 0.97, 0.12, 0.09)); P(snowy, BX, mx(0, fy - 0.36, d / 2 + 1.25, 0, 0, 0, w * 0.97, 0.08, 0.14)); for (let i = 0; i <= w * 1.6; i++) P(dark, BX, mx(-w * 0.48 + i * 0.6, fy - 0.9, d / 2 + 1.25, 0, 0, 0, 0.07, 0.9, 0.05)); } }
  }
  if (t.lift) {
    const L = t.lift, E = run.len; [[-1, 18, 0.5, 13, 11, 3], [-1, 48, 0.2, 10, 9, 2], [1, 24, -0.6, 11, 10, 2], [-1, 88, 0.9, 9, 8, 2], [1, 58, -0.2, 12, 9, 3], [-1, 22, 0.1, 10, 9, 2], [1, 92, 0.4, 9, 8, 2], [1, 20, -0.3, 10, 9, 2], [-1, 60, -0.4, 12, 10, 3], [-1, 100, 0.3, 9, 8, 2]].forEach(([k, off, ry, w, d, f], i) => { const s = E - 45 + [0, 8, 62, 20, 95, 58, 60, 118, 92, 74][i], x = t.center(s) + k * (t.half(s) + off); chalet(x, -s, ry, w, d, f); });
    { const x = t.center(8) - t.half(8) - 9, z = -2; chalet(x, z, 0.5, 9, 7, 1); }
    const u = V(Math.sin(L.ang), 0, 0), A = L.pts[0], Bp = L.pts[L.pts.length - 1], dir = V(Bp.x - A.x, 0, Bp.z - A.z).normalize(), sd = V(-dir.z, 0, dir.x), yaw = Math.atan2(dir.x, dir.z), G = 2.7, cyl = new THREE.CylinderGeometry(1, 1, 1, 12);
    L.pts.forEach((p, i) => { const end = i === 0 || i === L.pts.length - 1; if (!end) { put(steel, cyl, mx(p.x, (p.y - 1 + p.top) / 2, p.z, 0, 0, 0, 0.32, p.top - p.y + 1, 0.32)); put(steel, BX, mx(p.x, p.top, p.z, yaw, 0, 0, G * 2 + 0.6, 0.3, 0.35)); put(stone, cyl, mx(p.x, p.y, p.z, 0, 0, 0, 0.9, 0.9, 0.9)); for (const k of [-1, 1]) put(dark, BX, mx(p.x + sd.x * G * k, p.top - 0.22, p.z + sd.z * G * k, yaw, 0, 0, 0.16, 0.3, 2.2)); }
      else { put(steel, BX, mx(p.x, p.top + 1.2, p.z, yaw, 0, 0, 7.6, 1.6, 9)); put(snowy, BX, mx(p.x, p.top + 2.25, p.z, yaw, 0, 0, 7.8, 0.5, 9.2)); put(warm, BX, mx(p.x, p.top + 1.2, p.z, yaw, 0, 0, 7.66, 0.55, 7.5)); for (const [a, b] of [[-2, -3], [2, -3], [-2, 3], [2, 3]]) put(steel, BX, mx(p.x + sd.x * a + dir.x * b, (p.y - 1 + p.top) / 2, p.z + sd.z * a + dir.z * b, yaw, 0, 0, 0.35, p.top - p.y + 1.4, 0.35)); } });
    const seg = []; let tot = 0; for (let i = 1; i < L.pts.length; i++) { const a = L.pts[i - 1], b = L.pts[i], l = Math.hypot(b.x - a.x, b.top - a.top, b.z - a.z); seg.push({ a, b, l, d0: tot }); tot += l; }
    const at = (d) => { let e = seg[seg.length - 1]; for (const q of seg) if (d <= q.d0 + q.l) { e = q; break; } const k = (d - e.d0) / e.l; return V(e.a.x + (e.b.x - e.a.x) * k, e.a.top + (e.b.top - e.a.top) * k - e.l * 0.035 * 4 * k * (1 - k), e.a.z + (e.b.z - e.a.z) * k); };
    for (const k of [-1, 1]) { const pts = []; for (let d = 0; d <= tot; d += 7) pts.push(at(d).addScaledVector(sd, G * k)); add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, 0.035, 4), dark, false, false); }
    const chair = [merge([[cyl, mx(0, -1.25, 0, 0, 0, 0, 0.035, 2.5, 0.035)], [BX, mx(0, -2.45, 0.1, 0, 0, 0, 1.9, 0.07, 0.07)], ...[-0.92, 0.92].map((x) => [BX, mx(x, -2.75, 0.2, 0, 0, 0, 0.06, 0.65, 0.06)])]), merge([[BX, mx(0, -3.05, 0.32, 0, 0, 0, 1.85, 0.1, 0.52)], [BX, mx(0, -2.75, 0.03, 0, -0.18, 0, 1.85, 0.6, 0.08)]])];
    const N = Math.floor(tot / 24) * 2, ch = [new THREE.InstancedMesh(chair[0], steel, N), new THREE.InstancedMesh(chair[1], std(0x1d3f5c), N)]; for (const c of ch) { c.castShadow = true; c.frustumCulled = false; g.add(c); }
    dyn.push((time) => { for (let i = 0; i < N; i++) { const up = i < N / 2, q = ((i % (N / 2)) * 24 + time * 4.5) % (N / 2 * 24), p = at(up ? q : tot - q).addScaledVector(sd, up ? G : -G); o.position.copy(p); o.rotation.set(0, yaw + (up ? 0 : Math.PI), 0); o.scale.setScalar(1); o.updateMatrix(); for (const c of ch) c.setMatrixAt(i, o.matrix); } for (const c of ch) c.instanceMatrix.needsUpdate = true; });
  }
  for (const [mat, list] of parts) add(merge(list), mat);
  // red line of the run, for the overview
  let route = null; if (M) { const pts = []; for (let s = 0; s <= run.len; s += 12) { const x = t.center(s); pts.push(V(x, t.height(x, -s) + 5, -s)); } route = add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 400, 3.2, 6), new THREE.MeshBasicMaterial({ color: 0xd8432b, fog: false }), false, false); route.visible = false; }

  return {
    route, foot,
    update(cam, time) { for (const l of lods) { const near = l.c.distanceTo(cam) - l.r < treeNear; l.H.visible = near; l.L.visible = !near; } for (const f of dyn) f(time); },
    dispose() { scene.remove(g); g.traverse((q) => { q.geometry?.dispose(); [q.material].flat().forEach((m) => { m?.map?.dispose(); m?.dispose(); }); q.dispose?.(); }); },
  };
}

export const SUN = V(45, 42, -30).normalize(); const HORIZON = 0xd3e2ee;
export function buildSky(scene, shadow = 2048) {
  scene.background = new THREE.Color(HORIZON); scene.fog = new THREE.Fog(HORIZON, 90, 520);
  scene.add(new THREE.HemisphereLight(0xcfe2fa, 0xc3d2e4, 1.6));
  const sun = new THREE.DirectionalLight(0xfff0dd, 2.75); sun.castShadow = true; sun.shadow.mapSize.set(shadow, shadow); Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 160 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; scene.add(sun, sun.target);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(9000, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: SUN }, hz: { value: new THREE.Color(HORIZON) } }, vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform vec3 sun,hz;${GN}
      void main(){vec3 v=normalize(d);float h=max(v.y,0.);vec3 c=mix(hz,vec3(.23,.47,.78),pow(smoothstep(0.,.55,h),.75));c=mix(c,vec3(.075,.22,.52),smoothstep(.35,1.,h));float s=max(dot(v,sun),0.);
      vec2 q=v.xz/(v.y+.16);float f=0.,a=.5;vec3 p=vec3(q*vec2(1.1,2.6),2.);for(int i=0;i<5;i++){f+=a*vn(p);p=p*2.07+3.1;a*=.5;}float cl=smoothstep(.5,.82,f)*smoothstep(.03,.22,v.y)*.7;c=mix(c,vec3(.97,.97,.98),cl);
      c+=vec3(1.,.82,.55)*(pow(s,9.)*.16+pow(s,90.)*.35+smoothstep(.99955,.9998,s)*4.);gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}` })); dome.renderOrder = -10; dome.frustumCulled = false; scene.add(dome);
  // far ranges: a ring of real relief, lit and hazed into its vertex colours
  const nz = (x, y) => { const h = (i, j) => { const q = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return q - Math.floor(q); }, i = Math.floor(x), j = Math.floor(y), f = x - i, k = y - j, u = f * f * (3 - 2 * f), v = k * k * (3 - 2 * k); return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; };
  const rg = (x, y) => { let a = 0, w = 1, k = 1, pr = 1; for (let i = 0; i < 6; i++) { const n = 1 - Math.abs(2 * nz(x * k + i * 13.7, y * k + i * 7.3) - 1); a += w * n * n * pr; pr = 0.35 + 0.65 * n; w *= 0.5; k *= 2.1; } return a / 1.6; };
  const NA = 420, NR = 46, P = [], C = [], I = [], hz = new THREE.Color(HORIZON), rock = new THREE.Color(0x55606e), snow = new THREE.Color(0xf4f7fb), shade = new THREE.Color(0x8ba6c6), wood = new THREE.Color(0x3b5150), hAt = (x, z, r) => THREE.MathUtils.smoothstep(r, 2300, 4300) * (180 + 1500 * rg(x / 2300 + 5, z / 2300 + 2)) * (0.62 + 0.5 * nz(x / 3100 + 9, z / 3100)) + 25 * nz(x / 300, z / 300);
  for (let i = 0; i <= NR; i++) for (let j = 0; j <= NA; j++) { const r = 700 + 7300 * (i / NR) ** 1.15, a = j / NA * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r, y = hAt(x, z, r), e = 60, n = V(hAt(x - e, z, Math.hypot(x - e, z)) - hAt(x + e, z, Math.hypot(x + e, z)), 2 * e, hAt(x, z - e, Math.hypot(x, z - e)) - hAt(x, z + e, Math.hypot(x, z + e))).normalize();
    const lit = Math.max(0, n.dot(SUN)); P.push(x, y, z); C.push(lit, 1 - n.y, 1 - Math.exp(-r / 8800) * (0.6 + 0.4 * THREE.MathUtils.smoothstep(y, 0, 700)));   // light, steepness, haze: coloured per pixel below
    if (i && j) { const p = i * (NA + 1) + j, w = NA + 1; I.push(p - w - 1, p - w, p - 1, p - w, p, p - 1); } }
  const far = geoFrom(P, null, null, I); far.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); const u = Object.fromEntries(Object.entries({ hz, rock, snow, shade, wood }).map(([k, value]) => [k, { value }])), ranges = new THREE.Mesh(far, new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide, vertexShader: 'attribute vec3 color;varying vec3 k,p;void main(){k=color;p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 k,p;uniform vec3 hz,rock,snow,shade,wood;${GN}
      void main(){float a=vn(p/170.),b=vn(p/62.),c=vn(vec3(p.x/24.,p.y/60.,p.z/24.));float n=(a-.5)*.5+(b-.5)*.36+(c-.5)*.26;float lit=clamp(k.x+n*.35,0.,1.);
      vec3 col=mix(shade,snow,smoothstep(.12,.62,lit));col=mix(col,rock*(.45+.95*lit),smoothstep(.27,.40,k.y+n*.42)*.88);
      float tr=(1.-smoothstep(150.,430.,p.y+n*260.))*smoothstep(.36,.56,vn(vec3(p.xz/150.,3.))*.6+vn(vec3(p.xz/38.,5.))*.4);col=mix(col,wood*(.7+.5*c),tr*.8);gl_FragColor=vec4(mix(col,hz,k.z),1.);\n#include <colorspace_fragment>\n}` })); ranges.frustumCulled = false; scene.add(ranges);
  return {
    follow(p, cam) { sun.target.position.copy(p); sun.position.copy(p).addScaledVector(SUN, 68); dome.position.copy(cam); },
    setRun(t, foot) { const M = !!t.run.mountain; SUN.copy(t.open ? V(-34, 34, 46) : V(45, 42, -30)).normalize(); ranges.visible = !t.open; if (t.open) { scene.fog.near = 260; scene.fog.far = 9500; return; } ranges.position.set(0, foot - 12, -t.run.len / 2); scene.fog.near = M ? 160 : 90; scene.fog.far = M ? 5200 : 620; },
  };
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
