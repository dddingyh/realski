// Sculpts the rider as signed distance fields, meshes them (surface nets), assigns bone weights, writes assets/rider.bin.
// node tools/build_rider.mjs
import { writeFileSync } from 'node:fs';
import { B, REST, ARM_DIR, LEG_DIR, UARM, FARM, THIGH } from '../src/view/rig.js';
const { min, max, abs, hypot, sin, cos, exp, sqrt } = Math, cl = (x, a, b) => (x < a ? a : x > b ? b : x), sm = (a, b, x) => { const t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k / 4; }, smax = (a, b, k) => -smin(-a, -b, k);
// ---- primitives
const ell = (x, y, z, cx, cy, cz, rx, ry, rz) => { const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz, k0 = hypot(a, b, c), k1 = hypot(a / rx, b / ry, c / rz); return k1 < 1e-9 ? -min(rx, ry, rz) : k0 * (k0 - 1) / k1; };
const cone = (x, y, z, a, b, ra, rb) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2], t = cl((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz), 0, 1); return hypot(px - dx * t, py - dy * t, pz - dz * t) - (ra + (rb - ra) * t); };
const box = (x, y, z, cx, cy, cz, hx, hy, hz, r) => { const a = abs(x - cx) - hx + r, b = abs(y - cy) - hy + r, c = abs(z - cz) - hz + r; return hypot(max(a, 0), max(b, 0), max(c, 0)) + min(max(a, b, c), 0) - r; };
const hash = (i, j, k) => { const s = sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = (t) => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j), w = f(z - k), m = (a, b, t) => a + (b - a) * t; return m(m(m(hash(i, j, k), hash(i + 1, j, k), u), m(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v), m(m(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), m(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v), w) * 2 - 1; };
// creased cloth: ridged noise stretched along the folds
const crease = (x, y, z) => { const n = noise(x + 0.35 * noise(y, z, x), y, z); return 1 - 2 * abs(n); };
const mir = (f) => (x, y, z) => f(abs(x), y, z);
const sh = REST.uarmL, el = REST.farmL, wr = REST.handL, [cA, sA] = [ARM_DIR[0], -ARM_DIR[1]];
const armT = (x, y) => (x - sh[0]) * cA - (y - sh[1]) * sA;               // distance along the left arm from the shoulder
const armU = (x, y) => (x - sh[0]) * sA + (y - sh[1]) * cA;               // up from the arm axis

const lgT = (x, y) => (x - 0.095) * LEG_DIR[0] + (y - 1) * LEG_DIR[1], lgU = (x, y) => -(x - 0.095) * LEG_DIR[1] + (y - 1) * LEG_DIR[0];   // along the left leg from the hip, and outwards from it
// hips: trousers and jacket skirt share these weights, so the jacket stays outside the trousers however deep the crouch
const hips = (X, y, z) => { const s = sm(-0.045, 0.045, X), t = sm(1.06, 0.86, y - 0.3 * max(0, -z - 0.02) - 0.1 * max(0, z)); return { pelvis: 1 - t, thighL: t * s, thighR: t * (1 - s) }; };

const parts = {
  jacket: { h: 0.0145, box: [[-0.78, 0.84, -0.26], [0.78, 1.66, 0.26]], f(X, y, z) {
    const x = abs(X), t = armT(x, y), u = armU(x, y);
    let torso = ell(x, y, z, 0, 1.31, -0.012, 0.188, 0.235, 0.128); torso = smin(torso, ell(x, y, z, 0, 1.09, 0, 0.183, 0.2, 0.136), 0.14);
    torso = smin(torso, ell(x, y, z, 0, 0.94, -0.004, 0.222, 0.15, 0.165), 0.12);
    torso = smin(torso, ell(x, y, z, 0.08, 1.33, 0.06, 0.1, 0.1, 0.07), 0.08);                                 // chest
    torso = smin(torso, ell(x, y, z, 0.1, 1.43, -0.02, 0.11, 0.06, 0.085), 0.09);                              // shoulder yoke
    // cloth sags in the waist: horizontal drapes, stronger at the sides, drawcord at the hem
    const w = exp(-(((y - 1.08) / 0.12) ** 2)); torso -= 0.0085 * w * crease(X * 5, y * 21 + 5 * abs(X), z * 5) + 0.004 * crease(X * 9 + 3, y * 7, z * 9);
    torso += 0.007 * exp(-(((y - 0.915) / 0.009) ** 2));
    let arm = cone(x, y, z, sh, el, 0.079, 0.066); arm = smin(arm, cone(x, y, z, el, wr, 0.067, 0.054), 0.03);
    const e = exp(-(((t - UARM) / 0.075) ** 2)), ang = Math.atan2(u, z), wrs = exp(-(((t - UARM - FARM + 0.05) / 0.05) ** 2));
    arm -= (0.0075 * e + 0.004 * wrs) * crease(t * 24 + 0.9 * sin(ang), ang * 1.1, X > 0 ? 3 : 9) + 0.0035 * crease(t * 9, ang * 1.6, X > 0 ? 1 : 5);
    arm = smax(arm, t - (UARM + FARM - 0.012), 0.012); arm += 0.005 * exp(-(((t - UARM - FARM + 0.045) / 0.006) ** 2));
    let d = smin(torso, arm, 0.075);
    d = smax(d, 0.885 - y, 0.014);                                                                            // hem
    const cy = y - 0.12 * (z + 0.02), col = max(abs(hypot(x / 1.0, (z + 0.008) / 0.95) - 0.083 - 0.1 * (1.58 - cy)) - 0.013, abs(cy - 1.525) - 0.055); d = smin(d, col, 0.03);   // stand-up collar
    let hood = ell(x, y, z, 0, 1.462, -0.135, 0.13, 0.092, 0.07); hood = smin(hood, cone(x, y, z, [0.06, 1.5, -0.1], [0.105, 1.515, 0.01], 0.034, 0.018), 0.05);
    hood = smax(hood, -ell(x, y, z, 0, 1.555, -0.115, 0.082, 0.075, 0.05), 0.02) - 0.004 * crease(X * 13, y * 13, z * 13); d = smin(d, hood, 0.022);
    // flaps of the hip pockets and the front placket
    if (z > 0) { d -= 0.0045 * sm(0.021, 0.016, abs(X - 0.004)) * sm(0.89, 0.91, y); const px = (x - 0.115) * 0.93 + (y - 1.0) * 0.36, py = (y - 1.0) * 0.93 - (x - 0.115) * 0.36; d -= 0.005 * sm(0.018, 0.014, abs(px)) * sm(0.078, 0.072, abs(py)); }
    return d;
  }, w(X, y, z) {
    const x = abs(X), S = X > 0 ? 'L' : 'R', t = armT(x, y), a = sm(-0.075, 0.075, t) * sm(0.05, 0.13, x + (y - 1.2) * 0.12) * sm(-0.17, -0.085, armU(x, y)), f = sm(UARM - 0.06, UARM + 0.06, t);
    const p = sm(1.2, 1.08, y), c = sm(1.14, 1.32, y), q = hips(X, y, z), o = {};
    o['uarm' + S] = a * (1 - f); o['farm' + S] = a * f; for (const k in q) o[k] = (1 - a) * p * q[k]; o.chest = (1 - a) * c * (1 - p); o.spine = (1 - a) * (1 - p) * (1 - c); return o;
  } },
  pants: { h: 0.0155, box: [[-0.44, 0.1, -0.22], [0.44, 1.1, 0.24]], f(X, y, z) {
    const x = abs(X), t = lgT(x, y), u = lgU(x, y);
    let d = ell(x, y, z, 0, 0.99, -0.005, 0.158, 0.105, 0.11); d = smin(d, ell(x, y, z, 0.075, 0.94, -0.04, 0.08, 0.095, 0.075), 0.06);
    let leg = cone(t, u, z, [0.02, -0.006, -0.004], [THIGH, 0, 0.01], 0.09, 0.081); leg = smin(leg, cone(t, u, z, [THIGH, 0, 0.01], [0.84, 0, -0.012], 0.081, 0.1), 0.05);
    const a = Math.atan2(u, z), k = exp(-(((t - THIGH - 0.02) / 0.1) ** 2)), b = exp(-(((t - 0.8) / 0.07) ** 2)), g = X > 0 ? 2 : 8;
    leg -= 0.009 * k * crease(t * 21 + 0.8 * sin(a), a * 1.1, g) + 0.0095 * b * crease(t * 23 + sin(a + 1), a * 1.2, g + 3) + 0.0045 * crease(t * 7, a * 1.6, g + 6);
    d = smin(d, leg, 0.05) - 0.005 * exp(-(((y - 0.86) / 0.05) ** 2)) * crease(X * 8, y * 24, z * 9);
    d -= 0.004 * sm(0.036, 0.031, abs(z + 0.005)) * sm(0.068, 0.062, abs(t - 0.26)) * sm(0.03, 0.05, u);                                 // cargo pocket
    return smax(smax(d, t - 0.865, 0.012), y - 0.955, 0.02);                                                  // hidden under the jacket above this
  }, w(X, y, z) {
    const S = X > 0 ? 'L' : 'R', k = sm(THIGH - 0.07, THIGH + 0.07, lgT(abs(X), y)), o = hips(X, y, z); o['shin' + S] = o['thigh' + S] * k; o['thigh' + S] *= 1 - k; return o;
  } },
  gloves: { h: 0.009, box: [[0.58, 0.95, -0.12], [0.82, 1.18, 0.12]], mirror: true, f(x, y, z) {
    const t = armT(x, y) - UARM - FARM, u = armU(x, y);                    // t along the hand, u = back of the hand, z = thumb side
    let d = cone(t, u, z, [-0.03, 0, 0], [0.005, 0, 0], 0.058, 0.05); d = smax(d, -0.035 - t, 0.01); d = smin(d, box(t, u, z, 0.055, -0.004, 0, 0.052, 0.026, 0.05, 0.024), 0.03);
    for (let i = 0; i < 4; i++) { const q = -0.037 + i * 0.0245, l = i === 0 || i === 3 ? -0.006 : 0.006; d = smin(d, cone(t, u, z, [0.095, -0.004, q], [0.128 + l, -0.024, q * 0.95], 0.0155, 0.0145), 0.007); d = smin(d, cone(t, u, z, [0.128 + l, -0.024, q * 0.95], [0.13 + l, -0.055, q * 0.9], 0.0145, 0.013), 0.007); }
    d = smin(d, cone(t, u, z, [0.03, -0.012, 0.045], [0.075, -0.03, 0.073], 0.019, 0.016), 0.016); d += 0.004 * exp(-(((t - 0.0) / 0.006) ** 2)); return d - 0.0015 * crease(t * 30, u * 30, z * 30);
  }, w: () => ({ handL: 1 }) },
  boots: { h: 0.013, box: [[REST.footL[0] - 0.11, REST.footL[1] - 0.13, -0.17], [REST.footL[0] + 0.12, REST.footL[1] + 0.23, 0.24]], mirror: true, f(X, Y, z) {
    const x = X - REST.footL[0], y = Y - REST.footL[1] + 0.1; let foot = ell(x, y, z, 0, 0.045, 0.045, 0.058, 0.062, 0.155); foot = smin(foot, ell(x, y, z, 0, 0.05, -0.055, 0.052, 0.068, 0.07), 0.05);
    let d = smin(foot, cone(x, y, z, [0, 0.08, -0.03], [0, 0.25, -0.006], 0.06, 0.062), 0.06); d = smax(d, y - 0.25, 0.02); d = smax(d, -(y - 0.002), 0.01);
    const sx = abs(x) - 0.052 + 0.012 * sm(0.03, -0.06, z), sole = smax(smax(hypot(max(sx + 0.02, 0), max(abs(z - 0.035) - 0.125, 0)) - 0.035, y - 0.026, 0.006), -0.012 - y, 0.006); d = smin(d, sole, 0.006);
    if (z > 0 && y > 0.07) d -= 0.005 * sm(0.03, 0.024, abs(x)) - 0.003 * sin(y * 190) * sm(0.022, 0.015, abs(x));                    // tongue and laces
    d += 0.0035 * exp(-(((y - 0.13 + 0.4 * z) / 0.004) ** 2)); return d;
  }, w: (x, y) => { const k = sm(0.02, 0.12, y - REST.footL[1]); return { footL: 1 - k, shinL: k }; } },
  head: { h: 0.0085, box: [[-0.11, 1.44, -0.13], [0.11, 1.82, 0.15]], f(X, y, z) {
    const x = abs(X); let d = ell(x, y, z, 0, 1.685, -0.008, 0.077, 0.108, 0.097); d = smin(d, ell(x, y, z, 0, 1.612, 0.028, 0.055, 0.056, 0.062), 0.05);   // skull, jaw
    d = smin(d, ell(x, y, z, 0, 1.578, 0.07, 0.021, 0.016, 0.018), 0.03); d = smin(d, ell(x, y, z, 0.043, 1.648, 0.055, 0.024, 0.022, 0.026), 0.03);        // chin, cheekbones
    d = smin(d, cone(x, y, z, [0, 1.69, 0.088], [0, 1.65, 0.108], 0.009, 0.0125), 0.016); d = smin(d, ell(x, y, z, 0.011, 1.647, 0.1, 0.0085, 0.007, 0.009), 0.007);   // nose
    d = smin(d, ell(x, y, z, 0, 1.6155, 0.082, 0.023, 0.0062, 0.0135), 0.007); d = smin(d, ell(x, y, z, 0, 1.6035, 0.081, 0.019, 0.0068, 0.0125), 0.007); d += 0.0025 * exp(-(((y - 1.6098) / 0.0016) ** 2)) * sm(0.027, 0.018, x) * sm(0.06, 0.08, z);   // lips
    d = smin(d, cone(x, y, z, [0, 1.46, -0.015], [0, 1.6, -0.008], 0.058, 0.054), 0.03); return d;
  }, w: (x, y) => { const h = sm(1.5, 1.58, y); return { head: h, chest: 1 - h }; } },
  gaiter: { h: 0.0105, box: [[-0.12, 1.46, -0.12], [0.12, 1.66, 0.12]], f(x, y, z) { const r = 0.068 + 0.022 * sm(1.55, 1.47, y), q = hypot(x, (z + 0.008 - 0.018 * sm(1.52, 1.6, y)) / 1.06); return smax(max(q - r, r - 0.014 - q), abs(y - 1.545 - 0.12 * z) - 0.062, 0.008) - 0.0035 * crease(x * 10, y * 42, z * 10); }, w: (x, y) => { const h = sm(1.5, 1.57, y); return { head: h, chest: 1 - h }; } },
  helmet: { h: 0.0098, box: [[-0.14, 1.58, -0.16], [0.14, 1.86, 0.15]], f(X, y, z) {
    const x = abs(X); let d = ell(x, y, z, 0, 1.712, -0.012, 0.107, 0.127, 0.129);
    const inner = ell(x, y, z, 0, 1.705, -0.012, 0.09, 0.113, 0.11), rim = 1.728 + (z < 0 ? 0.55 * z + 0.0 : 0) - 0.02 * sm(0.0, 0.1, z) + 0.03 * sm(0.03, 0.11, z); d = smax(d, rim - y, 0.012); d = smin(d, ell(x, y, z, 0.088, 1.678, -0.022, 0.024, 0.062, 0.046), 0.02);   // ear pads
    d = smin(d, ell(x, y, z, 0, 1.752, 0.113, 0.07, 0.009, 0.022), 0.014);                                                                      // brim
    for (const q of [0.028, 0.062]) d = smax(d, -ell(x, y, z, q, 1.835 - q * 0.42, -0.0, 0.0065, 0.03, 0.04), 0.006); d = smax(d, -ell(x, y, z, 0.04, 1.77, -0.137, 0.022, 0.0065, 0.03), 0.006);   // vents
    d += 0.0028 * exp(-(((y - 1.765 - 0.1 * z) / 0.0035) ** 2)); return smax(d, -inner, 0.006);
  }, w: () => ({ head: 1 }) },
  frame: { h: 0.0072, box: [[-0.13, 1.64, -0.16], [0.13, 1.76, 0.15]], f(X, y, z) {
    const x = abs(X), R = hypot(x, (z + 0.012) * 0.82); let d = max(abs(R - 0.0965) - 0.0135, box(x, y, 0, 0, 1.7, 0, 0.082, 0.043, 1, 0.03), 0.035 - z); d = smax(d, -ell(x, y, 0, 0, 1.655, 0, 0.019, 0.022, 1), 0.012); d = smax(d, -max(box(x, y, 0, 0, 1.702, 0, 0.073, 0.034, 1, 0.026), 0.101 - R), 0.004);
    const st = max(abs(ell(x, y, z, 0, 1.712, -0.012, 0.1105, 0.1305, 0.1325)) - 0.0035, abs(y - 1.703 - 0.12 * (0.04 - z)) - 0.017, z - 0.06); return min(d, st);
  }, w: () => ({ head: 1 }) },
  lens: { h: 0.0085, box: [[-0.1, 1.64, 0.0], [0.1, 1.76, 0.14]], f(X, y, z) { const x = abs(X), R = hypot(x, (z + 0.012) * 0.82, (y - 1.702) * 0.55); let d = max(abs(R - 0.1015) - 0.006, box(x, y, 0, 0, 1.702, 0, 0.075, 0.036, 1, 0.027), 0.035 - z); return smax(d, -ell(x, y, 0, 0, 1.655, 0, 0.018, 0.023, 1), 0.01); }, w: () => ({ head: 1 }) },
};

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

const chunks = [], head = []; let off = 0; const push = (ta) => { const b = Buffer.from(ta.buffer); const o = off; chunks.push(b); off += b.length; const pad = (4 - off % 4) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); off += pad; } return o; };
let T = 0;
for (const [name, part] of Object.entries(parts)) {
  const m = mesh(part), w = m.pos.map((p) => Object.entries(part.w(...p)).filter(([, x]) => x > 0.004).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([b, x]) => [B[b], x]));
  if (part.mirror) { const n = m.pos.length, flip = (b) => { const k = Object.keys(B)[b]; return B[k.replace(/L$/, 'R')]; }; for (let i = 0; i < n; i++) { const p = m.pos[i], q = m.nor[i]; m.pos.push([-p[0], p[1], p[2]]); m.nor.push([-q[0], q[1], q[2]]); w.push(w[i].map(([b, x]) => [flip(b), x])); } const I = m.idx.length; for (let i = 0; i < I; i += 3) m.idx.push(m.idx[i] + n, m.idx[i + 2] + n, m.idx[i + 1] + n); }
  const N = m.pos.length, P = new Int16Array(N * 3), Q = new Int8Array(N * 4), J = new Uint8Array(N * 4), W = new Uint8Array(N * 4);
  m.pos.forEach((p, i) => { p.forEach((c, a) => { P[i * 3 + a] = Math.round(c * 16000); Q[i * 4 + a] = Math.round(m.nor[i][a] * 127); }); const s = w[i].reduce((a, [, x]) => a + x, 0); let left = 255; w[i].forEach(([b, x], k) => { const v = k === w[i].length - 1 ? left : Math.round(x / s * 255); left -= v; J[i * 4 + k] = b; W[i * 4 + k] = v; }); });
  T += m.idx.length / 3; console.log(name.padEnd(8), N, 'verts', m.idx.length / 3, 'tris'); head.push({ name, n: N, i: m.idx.length, p: push(P), q: push(Q), j: push(J), w: push(W), x: push(new Uint16Array(m.idx)) }); if (N > 65535) throw new Error('too many vertices');
}
const js = Buffer.from(JSON.stringify(head)), hd = Buffer.alloc(4 + Math.ceil(js.length / 4) * 4, 32); hd.writeUInt32LE(hd.length - 4, 0); js.copy(hd, 4);
writeFileSync(new URL('../assets/rider.bin', import.meta.url), Buffer.concat([hd, ...chunks])); console.log(T, 'triangles,', ((hd.length + off) / 1024).toFixed(0), 'KB');
