// Sculpts the cartoon rider and writes assets/rider_toon.bin. node tools/build_toon.mjs
import { TOON } from '../src/view/rig.js';
import { min, max, abs, hypot, sin, cos, exp, sqrt, cl, sm, smin, smax, ell, cone, box, noise, crease, build } from './sdf.mjs';
const { REST, ARM_DIR, LEG_DIR, UARM, FARM, THIGH, SHIN, B } = TOON, sh = REST.uarmL, el = REST.farmL, wr = REST.handL, [cA, sA] = [ARM_DIR[0], -ARM_DIR[1]], hp = REST.thighL, ft = REST.footL;
const armT = (x, y) => (x - sh[0]) * cA - (y - sh[1]) * sA, armU = (x, y) => (x - sh[0]) * sA + (y - sh[1]) * cA, lgT = (x, y) => (x - hp[0]) * LEG_DIR[0] + (y - hp[1]) * LEG_DIR[1], lgU = (x, y) => -(x - hp[0]) * LEG_DIR[1] + (y - hp[1]) * LEG_DIR[0];
const hips = (X, y, z) => { const s = sm(-0.05, 0.05, X), t = sm(0.7, 0.53, y - 0.25 * max(0, -z - 0.02) - 0.1 * max(0, z)); return { pelvis: 1 - t, thighL: t * s, thighR: t * (1 - s) }; };
const puff = (t, p) => sqrt(abs(sin(Math.PI * t / p)) + 0.012);              // quilted tubes with a tight seam between them
const HC = [0, 1.315, 0.0], skull = (x, y, z) => ell(x, y, z, 0, HC[1], 0, 0.232, 0.222, 0.212);
const head1 = () => ({ head: 1 });

const parts = {
  coat: { h: 0.0135, box: [[-0.58, 0.44, -0.3], [0.58, 1.2, 0.3]], f(X, y, z) {
    const x = abs(X), t = armT(x, y); let d = ell(x, y, z, 0, 0.86, -0.004, 0.196, 0.24, 0.166); d = smin(d, ell(x, y, z, 0, 0.67, 0, 0.222, 0.15, 0.19), 0.13); d = smin(d, ell(x, y, z, 0.09, 0.985, -0.005, 0.12, 0.07, 0.105), 0.09);
    d += 0.012 - 0.024 * puff(y - 0.565, 0.082) * sm(1.05, 0.99, y);
    let a = cone(x, y, z, sh, el, 0.088, 0.083); a = smin(a, cone(x, y, z, el, wr, 0.083, 0.074), 0.03); a += 0.010 - 0.021 * puff(t + 0.02, 0.074) * sm(0.02, 0.07, t); a = smax(a, t - (UARM + FARM - 0.02), 0.018); d = smin(d, a, 0.045); d = smax(d, 0.548 - y, 0.03);
    const q = hypot(x, (z + 0.004) * 1.06), c = hypot(q - 0.112, (y - 1.075) * 0.8) - 0.036; d = smin(d, c, 0.025); return d - 0.0025 * crease(X * 13, y * 13, z * 13);
  }, w(X, y, z) {
    const x = abs(X), S = X > 0 ? 'L' : 'R', t = armT(x, y), a = sm(-0.06, 0.06, t) * sm(0.06, 0.13, x) * sm(-0.16, -0.085, armU(x, y)), f = sm(UARM - 0.05, UARM + 0.05, t), p = sm(0.83, 0.73, y), c = sm(0.76, 0.9, y), q = hips(X, y, z), o = {};
    o['uarm' + S] = a * (1 - f); o['farm' + S] = a * f; for (const k in q) o[k] = (1 - a) * p * q[k]; o.chest = (1 - a) * (1 - p) * c; o.spine = (1 - a) * (1 - p) * (1 - c); return o;
  } },
  pants: { h: 0.0135, box: [[-0.42, 0.08, -0.2], [0.42, 0.66, 0.22]], f(X, y, z) {
    const x = abs(X), t = lgT(x, y), u = lgU(x, y), a = Math.atan2(u, z), g = X > 0 ? 2 : 8; let d = ell(x, y, z, 0, 0.62, 0, 0.165, 0.1, 0.13); let l = cone(t, u, z, [0, 0, 0], [THIGH, 0, 0.004], 0.102, 0.1); l = smin(l, cone(t, u, z, [THIGH, 0, 0.004], [0.475, 0, 0], 0.1, 0.112), 0.04);
    l -= 0.007 * exp(-(((t - THIGH) / 0.07) ** 2)) * crease(t * 19 + 0.7 * sin(a), a, g) + 0.008 * exp(-(((t - 0.44) / 0.05) ** 2)) * crease(t * 21 + sin(a + 1), a * 1.1, g + 3); d = smin(d, l, 0.05); return smax(smax(d, t - 0.478, 0.02), y - 0.63, 0.02);
  }, w(X, y, z) { const S = X > 0 ? 'L' : 'R', k = sm(THIGH - 0.06, THIGH + 0.06, lgT(abs(X), y)), o = hips(X, y, z); o['shin' + S] = o['thigh' + S] * k; o['thigh' + S] *= 1 - k; return o; } },
  boots: { h: 0.0125, box: [[ft[0] - 0.13, -0.03, -0.17], [ft[0] + 0.13, 0.27, 0.24]], mirror: true, f(X, y, z) {
    const x = X - ft[0]; let d = ell(x, y, z, 0, 0.07, 0.055, 0.082, 0.075, 0.15); d = smin(d, ell(x, y, z, 0, 0.06, -0.05, 0.076, 0.075, 0.08), 0.05); d = smin(d, cone(x, y, z, [0, 0.1, -0.03], [0, 0.18, -0.02], 0.08, 0.084), 0.06); d = smax(d, y - 0.205, 0.02);
    const c = hypot(hypot(x, z + 0.02) - 0.078, y - 0.2) - 0.026; d = smin(d, c + 0.004 * noise(x * 60, y * 60, z * 60), 0.012); d = smax(d, 0.012 - y, 0.01);
    const so = smax(hypot(max(abs(x) - 0.055, 0), max(abs(z - 0.035) - 0.112, 0)) - 0.04, abs(y - 0.012) - 0.026, 0.012); d = smin(d, so, 0.006); if (z > 0.03 && y > 0.09) d -= 0.006 * sm(0.03, 0.022, abs(x)); return d;
  }, w: (x, y) => { const k = sm(0.12, 0.2, y); return { footL: 1 - k, shinL: k }; } },
  mitts: { h: 0.0105, box: [[0.36, 0.62, -0.14], [0.66, 0.9, 0.16]], mirror: true, f(x, y, z) {
    const t = armT(x, y) - UARM - FARM, u = armU(x, y); let d = ell(t, u, z, 0.062, -0.004, 0, 0.074, 0.05, 0.064); d = smin(d, cone(t, u, z, [-0.02, 0, 0], [0.03, 0, 0], 0.054, 0.052), 0.03); d = smin(d, cone(t, u, z, [0.03, -0.008, 0.045], [0.074, -0.016, 0.082], 0.026, 0.024), 0.018);
    const c = hypot(hypot(u, z) - 0.05, t + 0.012) - 0.026; return smin(d, c + 0.005 * noise(x * 55, y * 55, z * 55), 0.01);
  }, w: () => ({ handL: 1 }) },
  head: { h: 0.0125, box: [[-0.3, 1.0, -0.26], [0.3, 1.58, 0.28]], f(X, y, z) {
    const x = abs(X); let d = skull(x, y, z); d = smin(d, ell(x, y, z, 0.095, 1.235, 0.075, 0.1, 0.082, 0.105), 0.09); d = smin(d, ell(x, y, z, 0, 1.165, 0.085, 0.062, 0.045, 0.062), 0.07);       // round cheeks, small chin
    d = smin(d, ell(x, y, z, 0, 1.272, 0.222, 0.021, 0.018, 0.02), 0.018); const ear = smax(ell(x, y, z, 0.228, 1.285, -0.012, 0.032, 0.052, 0.036), -ell(x, y, z, 0.25, 1.287, 0.012, 0.016, 0.032, 0.018), 0.012); d = smin(d, ear, 0.02);
    return smin(d, cone(x, y, z, [0, 1.0, -0.01], [0, 1.14, 0], 0.075, 0.08), 0.03);
  }, w: (x, y) => { const h = sm(1.06, 1.13, y); return { head: h, chest: 1 - h }; } },
  hair: { h: 0.0115, box: [[-0.29, 1.08, -0.3], [0.29, 1.52, 0.29]], f(X, y, z) {
    const x = abs(X); let d = smax(ell(x, y, z, 0, 1.33, -0.012, 0.243, 0.226, 0.222), 1.185 + 0.62 * sm(-0.06, 0.2, z) * 0.5 - y, 0.03); d = smax(d, z - 0.05 - 0.4 * max(0, y - 1.4), 0.02);
    for (const [a, l, w] of [[-0.95, 0.05, 0.05], [-0.55, 0.075, 0.052], [-0.15, 0.06, 0.05], [0.25, 0.085, 0.055], [0.62, 0.06, 0.05], [0.98, 0.06, 0.045]]) { const px = sin(a) * 0.222, pz = cos(a) * 0.2; d = smin(d, cone(X, y, z, [px * 0.97, 1.465, pz * 0.97], [px * 1.07 + 0.03, 1.425 - l, pz * 1.07], w * 0.74, 0.008), 0.016); }     // fringe
    for (let i = 0; i < 7; i++) { const a = Math.PI + (i - 3) * 0.5; d = smin(d, cone(X, y, z, [sin(a) * 0.205, 1.21, cos(a) * 0.19], [sin(a) * 0.225 + 0.012, 1.135 + 0.018 * (i % 2), cos(a) * 0.225], 0.042, 0.01), 0.02); }
    return d - 0.0035 * abs(sin(Math.atan2(X, z) * 15 + y * 9));
  }, w: head1 },
  hat: { h: 0.0125, box: [[-0.31, 1.36, -0.31], [0.31, 1.88, 0.31]], f(X, y, z) {
    const yy = y - 0.12 * z * 0.6, a = Math.atan2(X, z); let d = smax(ell(X, y, z, 0, 1.42, -0.012, 0.25, 0.238, 0.238), 1.44 - yy, 0.02); d += 0.0045 * cos(a * 26) * sm(1.64, 1.56, y);
    const q = hypot(X, (z + 0.012) * 1.05); d = smin(d, max(hypot(q - 0.243, max(abs(yy - 1.452) - 0.026, 0)) - 0.024 + 0.005 * cos(a * 26), -9), 0.006); return d;
  }, w: head1 },
  pom: { h: 0.0115, box: [[-0.12, 1.58, -0.14], [0.12, 1.84, 0.12]], f(x, y, z) { const X = x, Y = y - 1.705, Z = z + 0.015, r = hypot(X, Y, Z); return r - 0.078 - 0.016 * noise(X / r * 7 + 3, Y / r * 7, Z / r * 7) - 0.008 * noise(X / r * 17, Y / r * 17, Z / r * 17); }, w: head1 },
  frame: { h: 0.0088, box: [[-0.29, 1.4, -0.3], [0.29, 1.64, 0.32]], f(X, y, z) {
    const x = abs(X), c = 0.94, s = 0.34, Y = 1.515 + (y - 1.515) * c + (z - 0.2) * s, Z = 0.2 + (z - 0.2) * c - (y - 1.515) * s, R = hypot(x, (Z + 0.03) * 0.95); let d = max(abs(R - 0.262) - 0.024, box(x, Y, 0, 0, 1.52, 0, 0.158, 0.066, 1, 0.055), 0.03 - Z); d = smax(d, -ell(x, Y, 0, 0, 1.446, 0, 0.03, 0.024, 1), 0.015); d = smax(d, -max(box(x, Y, 0, 0, 1.522, 0, 0.14, 0.049, 1, 0.044), 0.268 - R), 0.006);
    const q = hypot(X, (z + 0.012) * 1.05), st = max(abs(q - 0.262) - 0.0055, abs(y - 1.49 - 0.1 * z) - 0.022, z - 0.12); return min(d, st);
  }, w: head1 },
  lens: { h: 0.0078, box: [[-0.2, 1.42, 0.05], [0.2, 1.64, 0.32]], f(X, y, z) { const x = abs(X), c = 0.94, s = 0.34, Y = 1.515 + (y - 1.515) * c + (z - 0.2) * s, Z = 0.2 + (z - 0.2) * c - (y - 1.515) * s, R = hypot(x, (Z + 0.03) * 0.95, (Y - 1.52) * 0.6); return smax(max(abs(R - 0.266) - 0.0125, box(x, Y, 0, 0, 1.522, 0, 0.143, 0.052, 1, 0.045), 0.03 - Z), -ell(x, Y, 0, 0, 1.456, 0, 0.028, 0.026, 1), 0.012); }, w: head1 },
  scarf: { h: 0.0115, box: [[-0.22, 1.0, -0.22], [0.22, 1.2, 0.24]], f(X, y, z) { const q = hypot(X, (z - 0.004) * 0.98), a = Math.atan2(X, z), k = (o, r, yy) => hypot(q - r, (y - yy - 0.012 * sin(a + o)) * 0.95) - 0.038; let d = smin(k(0, 0.135, 1.085), k(2.4, 0.128, 1.128), 0.012); d = smin(d, ell(X, y, z, 0.075, 1.085, 0.135, 0.042, 0.046, 0.04), 0.014); return d - 0.004 * crease(a * 2.2, y * 34, 1); }, w: (x, y) => { const h = sm(1.08, 1.17, y) * 0.55; return { head: h, chest: 1 - h }; } },
};
build(parts, B, TOON.file, 1.24);
