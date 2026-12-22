// Distance-field primitives, surface-nets mesher and the .bin writer shared by the rider builders.
import { writeFileSync } from 'node:fs';
export const { min, max, abs, hypot, sin, cos, exp, sqrt } = Math, cl = (x, a, b) => (x < a ? a : x > b ? b : x), sm = (a, b, x) => { const t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k / 4; }, smax = (a, b, k) => -smin(-a, -b, k);
// ---- primitives
export const ell = (x, y, z, cx, cy, cz, rx, ry, rz) => { const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz, k0 = hypot(a, b, c), k1 = hypot(a / rx, b / ry, c / rz); return k1 < 1e-9 ? -min(rx, ry, rz) : k0 * (k0 - 1) / k1; };
export const cone = (x, y, z, a, b, ra, rb) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2], t = cl((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz), 0, 1); return hypot(px - dx * t, py - dy * t, pz - dz * t) - (ra + (rb - ra) * t); };
export const box = (x, y, z, cx, cy, cz, hx, hy, hz, r) => { const a = abs(x - cx) - hx + r, b = abs(y - cy) - hy + r, c = abs(z - cz) - hz + r; return hypot(max(a, 0), max(b, 0), max(c, 0)) + min(max(a, b, c), 0) - r; };
export const hash = (i, j, k) => { const s = sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
export const noise = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = (t) => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j), w = f(z - k), m = (a, b, t) => a + (b - a) * t; return m(m(m(hash(i, j, k), hash(i + 1, j, k), u), m(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v), m(m(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), m(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v), w) * 2 - 1; };
// creased cloth: ridged noise stretched along the folds
export const crease = (x, y, z) => { const n = noise(x + 0.35 * noise(y, z, x), y, z); return 1 - 2 * abs(n); };
function mesh(part) {
  const { h, f, box: [lo, hi] } = part, n = [0, 1, 2].map((a) => Math.ceil((hi[a] - lo[a]) / h) + 1), id = (i, j, k) => i + n[0] * (j + n[1] * k), v = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) v[id(i, j, k)] = f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
  const cell = new Int32Array(v.length).fill(-1), pos = [], idx = [];
  const E = []; for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) E.push([a, a | b]);
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    const c = [0, 1, 2, 3, 4, 5, 6, 7].map((q) => v[id(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]); let s = [0, 0, 0], m = 0;
    for (const [a, b] of E) if (c[a] < 0 !== c[b] < 0) { const t = c[a] / (c[a] - c[b]); m++; for (let q = 0; q < 3; q++) s[q] += (a >> q & 1) + t * ((b >> q & 1) - (a >> q & 1)); }
    if (m) { cell[id(i, j, k)] = pos.length; pos.push([lo[0] + (i + s[0] / m) * h, lo[1] + (j + s[1] / m) * h, lo[2] + (k + s[2] / m) * h]); }
  }
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) { const a = v[id(i, j, k)] < 0;
    for (let q = 0; q < 3; q++) { const o = [i, j, k]; o[q]++; if (v[id(...o)] < 0 === a) continue; const u = (q + 1) % 3, w = (q + 2) % 3, g = (du, dw) => { const p = [i, j, k]; p[u] -= du; p[w] -= dw; return cell[id(...p)]; }; const Q = [g(0, 0), g(1, 0), g(1, 1), g(0, 1)]; if (Q.some((x) => x < 0)) continue; const [A, Bq, C, D] = a ? Q : [Q[0], Q[3], Q[2], Q[1]]; idx.push(A, Bq, C, A, C, D); } }
  const e = h * 0.4, nor = pos.map((p) => { for (let r = 0; r < 2; r++) { const g = [0, 1, 2].map((a) => { const x = [...p], y = [...p]; x[a] += e; y[a] -= e; return f(...x) - f(...y); }), l = hypot(...g) || 1, d = cl(f(...p), -h, h) * 0.7; for (let a = 0; a < 3; a++) p[a] -= g[a] / l * d; } const g = [0, 1, 2].map((a) => { const x = [...p], y = [...p]; x[a] += e; y[a] -= e; return f(...x) - f(...y); }), l = hypot(...g) || 1; return g.map((c) => c / l); });
  return { pos, nor, idx };
}

export function build(parts, B, file, coarse = 1) {
const chunks = [], head = []; let off = 0; const push = (ta) => { const b = Buffer.from(ta.buffer); const o = off; chunks.push(b); off += b.length; const pad = (4 - off % 4) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); off += pad; } return o; };
let T = 0;
for (const [name, part] of Object.entries(parts)) {
  const m = mesh({ ...part, h: part.h * coarse }), w = m.pos.map((p) => Object.entries(part.w(...p)).filter(([, x]) => x > 0.004).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([b, x]) => [B[b], x]));
  if (part.mirror) { const n = m.pos.length, flip = (b) => { const k = Object.keys(B)[b]; return B[k.replace(/L$/, 'R')]; }; for (let i = 0; i < n; i++) { const p = m.pos[i], q = m.nor[i]; m.pos.push([-p[0], p[1], p[2]]); m.nor.push([-q[0], q[1], q[2]]); w.push(w[i].map(([b, x]) => [flip(b), x])); } const I = m.idx.length; for (let i = 0; i < I; i += 3) m.idx.push(m.idx[i] + n, m.idx[i + 2] + n, m.idx[i + 1] + n); }
  const N = m.pos.length, P = new Int16Array(N * 3), Q = new Int8Array(N * 4), J = new Uint8Array(N * 4), W = new Uint8Array(N * 4);
  m.pos.forEach((p, i) => { p.forEach((c, a) => { P[i * 3 + a] = Math.round(c * 16000); Q[i * 4 + a] = Math.round(m.nor[i][a] * 127); }); const s = w[i].reduce((a, [, x]) => a + x, 0); let left = 255; w[i].forEach(([b, x], k) => { const v = k === w[i].length - 1 ? left : Math.round(x / s * 255); left -= v; J[i * 4 + k] = b; W[i * 4 + k] = v; }); });
  T += m.idx.length / 3; console.log(name.padEnd(8), N, 'verts', m.idx.length / 3, 'tris'); head.push({ name, n: N, i: m.idx.length, p: push(P), q: push(Q), j: push(J), w: push(W), x: push(new Uint16Array(m.idx)) }); if (N > 65535) throw new Error('too many vertices');
}
const js = Buffer.from(JSON.stringify(head)), hd = Buffer.alloc(4 + Math.ceil(js.length / 4) * 4, 32); hd.writeUInt32LE(hd.length - 4, 0); js.copy(hd, 4);
writeFileSync(new URL('../assets/' + file, import.meta.url), Buffer.concat([hd, ...chunks])); console.log(T, 'triangles,', ((hd.length + off) / 1024).toFixed(0), 'KB');
}
