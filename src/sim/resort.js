// A real resort as open terrain: measured ground, real piste lines and lifts, free riding anywhere. Data: tools/build_resort.py
// World: x east, z south, metres from the resort origin; y above the lowest point of the core area.
import { clamp, smooth } from './terrain.js';
const D = Math.PI / 180;
export const DIFF = { easy: ['初级', '#2f9e4f'], intermediate: ['中级', '#2166c8'], advanced: ['高级', '#d8432b'], expert: ['专家', '#1b1d22'] };

export function makeResort(J, buf) {
  const G = J.grid, core = new Int16Array(buf, J.off[0], G.nx * G.nz), rings = J.rings.map((r, i) => ({ ...r, a: new Int16Array(buf.slice(J.off[1 + i], J.off[1 + i] + r.n * r.n * 2)) }));
  // cubic B-spline over a height grid: smooth slope and curvature, which the physics needs
  const spline = (a, nx, nz, u, v, k) => {
    u = clamp(u, 1, nx - 2.001); v = clamp(v, 1, nz - 2.001); const i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, f2 = f * f, f3 = f2 * f, g2 = g * g, g3 = g2 * g;
    const a0 = (1 - 3 * f + 3 * f2 - f3) / 6, a1 = (4 - 6 * f2 + 3 * f3) / 6, a2 = (1 + 3 * f + 3 * f2 - 3 * f3) / 6, a3 = f3 / 6, b = [(1 - 3 * g + 3 * g2 - g3) / 6, (4 - 6 * g2 + 3 * g3) / 6, (1 + 3 * g + 3 * g2 - 3 * g3) / 6, g3 / 6];
    let s = 0; for (let m = 0; m < 4; m++) { const o = (j - 1 + m) * nx + i; s += b[m] * (a0 * a[o - 1] + a1 * a[o] + a2 * a[o + 1] + a3 * a[o + 2]); } return s / k;
  };
  const X1 = G.x0 + (G.nx - 1) * G.step, Z1 = G.z0 + (G.nz - 1) * G.step, inset = (x, z) => Math.min(x - G.x0, X1 - x, z - G.z0, Z1 - z);
  const ringH = (r, x, z) => spline(r.a, r.n, r.n, (x + r.half) / r.step, (z + r.half) / r.step, r.k);
  function ground(x, z) {
    const e = inset(x, z), k = smooth(4, 60, e); let y = 0;
    if (k > 0) y += k * spline(core, G.nx, G.nz, (x - G.x0) / G.step, (z - G.z0) / G.step, 100);
    if (k < 1) { const m = Math.max(Math.abs(x), Math.abs(z)), q = 1 - smooth(rings[0].half - 300, rings[0].half - 40, m); y += (1 - k) * ((q > 0 ? q * ringH(rings[0], x, z) : 0) + (q < 1 ? (1 - q) * ringH(rings[1], x, z) : 0)); }
    return y;
  }
  // ---- pistes: length along the line, and a 2 m field with the nearest piste, so lookups are cheap
  const pistes = J.pistes.map((p, i) => { const s = [0]; for (let k = 1; k < p.pts.length; k++) s.push(s[k - 1] + Math.hypot(p.pts[k][0] - p.pts[k - 1][0], p.pts[k][1] - p.pts[k - 1][1])); return { ...p, i, s, len: s[s.length - 1], label: p.name || '连接道' }; });
  const FS = 2, fx = Math.round((X1 - G.x0) / FS) + 1, fz = Math.round((Z1 - G.z0) / FS) + 1, edge = new Float32Array(fx * fz).fill(99), lat = new Float32Array(fx * fz), who = new Int16Array(fx * fz).fill(-1), sg = new Int16Array(fx * fz), REACH = 14;
  const project = (p, k, x, z) => { const a = p.pts[k], b = p.pts[k + 1], vx = b[0] - a[0], vz = b[1] - a[1], L2 = vx * vx + vz * vz || 1, t = clamp(((x - a[0]) * vx + (z - a[1]) * vz) / L2, 0, 1), dx = x - a[0] - t * vx, dz = z - a[1] - t * vz, L = Math.sqrt(L2); return { t, d: Math.hypot(dx, dz), side: Math.sign(vx * dz - vz * dx) || 1, s: p.s[k] + t * L, dir: Math.atan2(vx, -vz) }; };   // side +: right of travel
  for (const p of [...pistes].sort((a, b) => !!b.kind - !!a.kind)) for (let k = 0; k < p.pts.length - 1; k++) {   // where a mogul line overlaps a groomed run, the groomed run wins
    const a = p.pts[k], b = p.pts[k + 1], r = p.w / 2 + REACH, i0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - r - G.x0) / FS)), i1 = Math.min(fx - 1, Math.ceil((Math.max(a[0], b[0]) + r - G.x0) / FS)), j0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - r - G.z0) / FS)), j1 = Math.min(fz - 1, Math.ceil((Math.max(a[1], b[1]) + r - G.z0) / FS));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const q = project(p, k, G.x0 + i * FS, G.z0 + j * FS), e = q.d - p.w / 2, o = j * fx + i; if (e < edge[o] || !p.kind && who[o] >= 0 && pistes[who[o]].kind && e < -3) { edge[o] = e; lat[o] = q.d * q.side; who[o] = p.i; sg[o] = k; } }
  }
  const cell = (x, z) => { const i = Math.round((x - G.x0) / FS), j = Math.round((z - G.z0) / FS); return i < 0 || j < 0 || i >= fx || j >= fz ? -1 : j * fx + i; };
  const edgeAt = (x, z) => { const u = (x - G.x0) / FS, v = (z - G.z0) / FS, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= fx - 1 || j >= fz - 1) return 99; const f = u - i, g = v - j, o = j * fx + i; return (edge[o] * (1 - f) + edge[o + 1] * f) * (1 - g) + (edge[o + fx] * (1 - f) + edge[o + fx + 1] * f) * g; };
  const at = (x, z) => { const o = cell(x, z); if (o < 0 || who[o] < 0) return null; const p = pistes[who[o]]; let best = null; for (let k = Math.max(0, sg[o] - 1); k <= Math.min(p.pts.length - 2, sg[o] + 1); k++) { const q = project(p, k, x, z); if (!best || q.d < best.d) best = q; } return { p, ...best, off: best.d * best.side }; };
  // moguls, waves and kickers of the snow park lines
  const shaped = pistes.some((p) => p.kind);
  function feature(x, z) {
    const o = cell(x, z); if (o < 0 || who[o] < 0 || !pistes[who[o]].kind) return 0; const q = at(x, z), p = q.p, k = smooth(p.w / 2, p.w / 2 - 2.5, q.d) * smooth(6, 16, q.s) * smooth(p.len - 5, p.len - 15, q.s); if (k <= 0) return 0;
    if (p.kind === 'mogul') return k * 0.3 * (0.5 + 0.5 * Math.cos(Math.PI * (q.s / 4.8 + q.off / 2.8)) * Math.cos(Math.PI * (q.s / 4.8 - q.off / 2.8)));
    if (p.kind === 'wave') return k * 0.32 * (1 - Math.cos(q.s / 13 * 2 * Math.PI));
    const u = (q.s - 45) % 85; if (q.s < 45 || q.s > p.len - 40 || u > 13) return 0; return smooth(4.2, 3, q.d) * (u < 9 ? 1.15 * (u / 9) ** 2 : 1.15 * smooth(13, 9, u));
  }
  const height = shaped ? (x, z) => ground(x, z) + feature(x, z) : ground;
  const e = 0.3;
  function normal(x, z) { const gx = (height(x + e, z) - height(x - e, z)) / (2 * e), gz = (height(x, z + e) - height(x, z - e)) / (2 * e), l = 1 / Math.hypot(gx, 1, gz); return [-gx * l, l, -gz * l]; }
  function curveAccel(x, z, vx, vz) { const v = Math.hypot(vx, vz); if (v < 0.1) return 0; const c = 0.7, ux = vx / v * c, uz = vz / v * c; return (height(x + ux, z + uz) - 2 * height(x, z) + height(x - ux, z - uz)) / (c * c) * v * v; }
  const fall = (x, z) => { const r = 6, gx = ground(x + r, z) - ground(x - r, z), gz = ground(x, z + r) - ground(x, z - r); return Math.atan2(-gx, gz); };
  // which way is "down the run" here
  const heading = (x, z) => { const q = at(x, z); return q && q.d < q.p.w / 2 + 6 ? q.dir : fall(x, z); };

  // ---- trees, hashed for collisions
  const nT = J.trees, txy = new Int16Array(buf.slice(J.off[3], J.off[3] + nT * 4)), th = new Uint8Array(buf, J.off[4], nT), trees = [], hash = new Map(), key = (x, z) => Math.floor(x / 10) + ':' + Math.floor(z / 10);
  const solid = (q) => { const k = key(q.x, q.z); (hash.get(k) || hash.set(k, []).get(k)).push(q); };
  for (let i = 0; i < nT; i++) { const q = { x: txy[i * 2] / 10, z: txy[i * 2 + 1] / 10, h: Math.max(2.5, th[i]), r: 0.3 }; q.y = height(q.x, q.z); trees.push(q); solid(q); }
  const buildings = J.buildings.filter((b) => b.pts.every(([x, z]) => edgeAt(x, z) > 0.5));      // map errors: nothing stands on a piste
  for (const b of buildings) { b.pts.forEach((p, i) => { const q = b.pts[(i + 1) % b.pts.length], n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 1.6); for (let k = 0; k < n; k++) solid({ x: p[0] + (q[0] - p[0]) * k / n, z: p[1] + (q[1] - p[1]) * k / n, r: 0.9 }); }); }
  // ---- lifts: cable line with towers at the mapped points
  const lifts = J.lifts.map((l, i) => {
    const chair = l.type === 'chair_lift', raw = l.pts.map((p) => [...p]);
    if (chair) for (const [a, b, at] of [[0, 1, 1], [raw.length - 1, raw.length - 2, raw.length - 1]]) { const A = raw[a], B = raw[b], L = Math.hypot(B[0] - A[0], B[1] - A[1]); if (L > 40) raw.splice(at, 0, [A[0] + (B[0] - A[0]) * 15 / L, A[1] + (B[1] - A[1]) * 15 / L, 7]); }   // a low tower just outside each station
    const N = raw.length, pts = raw.map(([x, z, h], k) => { const y = height(x, z), end = k === 0 || k === N - 1; return { x, z, y, end, top: y + (chair ? (end ? 3.75 : h || 9) : 0.1), mast: chair && !end && edgeAt(x, z) > -1.5 }; });
    // raise towers until the chairs clear the ground everywhere
    if (chair) for (let it = 0; it < 90; it++) for (let k = 1; k < N; k++) { const a = pts[k - 1], b = pts[k], L = Math.hypot(b.x - a.x, b.z - a.z); let need = 0; for (let q = 0.08; q < 0.93; q += 0.07) { const x = a.x + (b.x - a.x) * q, z = a.z + (b.z - a.z) * q; if (Math.min(q, 1 - q) * L < 9 && (a.end || b.end)) continue; need = Math.max(need, height(x, z) + 4.6 - (a.top + (b.top - a.top) * q - L * 0.08 * q * (1 - q))); } if (need > 0) { if (!a.end) a.top += need * 0.6; if (!b.end) b.top += need * 0.6; } }
    const segs = []; let len = 0;
    for (let k = 1; k < N; k++) { const a = pts[k - 1], b = pts[k], L = Math.hypot(b.x - a.x, b.top - a.top, b.z - a.z); segs.push({ a, b, L, d0: len }); len += L; if (b.mast) solid({ x: b.x, z: b.z, r: 0.45 }); }
    const pos = (d) => { const s = segs.find((q) => d <= q.d0 + q.L) || segs[segs.length - 1], k = clamp((d - s.d0) / s.L, 0, 1); return { x: s.a.x + (s.b.x - s.a.x) * k, y: s.a.top + (s.b.top - s.a.top) * k - (chair ? s.L * 0.08 * k * (1 - k) : 0), z: s.a.z + (s.b.z - s.a.z) * k, dir: Math.atan2(s.b.x - s.a.x, -(s.b.z - s.a.z)) }; };
    return { ...l, i, chair, pts, segs, len, pos, label: l.name || { magic_carpet: '魔毯', drag_lift: '拖牵', platter: '拖牵' }[l.type] || '缆车' };
  });
  // get off a lift: a clear spot by the top station, on snow if a piste is close
  const exitOf = (l) => { const p = l.pts[l.pts.length - 1], d0 = l.pos(l.len).dir; let best = null; for (const r of [6, 9, 13, 18]) for (let k = 0; k < 16; k++) { const a = k / 16 * 6.283, x = p.x + Math.sin(a) * r, z = p.z - Math.cos(a) * r, c = Math.max(0, edgeAt(x, z)) + r * 0.12 + 0.4 * Math.abs(Math.sin((a - d0) / 2)) + (near(x, z, 2.5) ? 50 : 0); if (!best || c < best.c) best = { c, x, z }; } return { x: best.x, z: best.z, heading: heading(best.x, best.z) }; };
  const nearTrees = (x, z) => { const o = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const h = hash.get(key(x + i * 10, z + j * 10)); if (h) o.push(...h); } return o; }, near = (x, z, r) => nearTrees(x, z).some((q) => Math.hypot(q.x - x, q.z - z) < q.r + r);
  const startOf = (p) => { const k = Math.min(p.len * 0.3, 4); let i = 0; while (p.s[i + 1] < k) i++; const a = p.pts[i], b = p.pts[i + 1], t = (k - p.s[i]) / (p.s[i + 1] - p.s[i]); return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, heading: Math.atan2(b[0] - a[0], -(b[1] - a[1])) }; };

  const T = {
    id: J.id, open: true, run: { name: J.name, len: 1e9, half: 12 }, data: J, height, normal, curveAccel, heading, at, edgeAt, pistes, lifts, trees, buildings, rings, ringH, grid: { ...G, x1: X1, z1: Z1 }, inset, exitOf, startOf, nearTrees, near,
    field: { nx: fx, nz: fz, step: FS, edge, lat, who }, offPiste: (x, z) => Math.max(0, edgeAt(x, z)), slope: (x, z) => Math.acos(clamp(normal(x, z)[1], -1, 1)) / D,
    goal: null,                                             // piste the demo rider follows
    track(x, z, v) { const p = T.goal || (at(x, z) || {}).p; if (!p) return { dir: heading(x, z), off: 0, half: 10 }; let b = null, bk = 0; for (let k = 0; k < p.pts.length - 1; k++) { const q = project(p, k, x, z); if (!b || q.d < b.d) { b = q; bk = k; } } const S = b.s + 4 + v * 0.6; let k = bk; while (k < p.pts.length - 2 && p.s[k + 1] < S) k++; const n = p.pts[k], m = p.pts[k + 1]; return { dir: Math.atan2(m[0] - n[0], -(m[1] - n[1])), off: b.d * b.side / (p.w / 2), half: p.w / 2, left: p.len - b.s, d: b.d }; },
    // unused by open terrain, kept so shared code can call them
    center: () => 0, dir: () => 0, half: () => 12, slopeAt: () => 0,
  };
  const L = lifts.find((l) => l.chair && l.label === J.start) || lifts.find((l) => l.chair) || lifts[0]; T.spawn = exitOf(L); return T;
}
export async function loadResort(id, base = new URL('../../assets/resorts/', import.meta.url)) { const [j, b] = await Promise.all([fetch(new URL(id + '.json', base)), fetch(new URL(id + '.bin', base))]); if (!j.ok || !b.ok) throw new Error('resort data missing'); return makeResort(await j.json(), await b.arrayBuffer()); }
