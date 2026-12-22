// Sculpts the realistic rider and writes assets/rider.bin. node tools/build_rider.mjs
import { B, REST, ARM_DIR, LEG_DIR, UARM, FARM, THIGH } from '../src/view/rig.js';
import { min, max, abs, hypot, sin, cos, exp, sqrt, cl, sm, smin, smax, ell, cone, box, noise, crease, build } from './sdf.mjs';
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

build(parts, B, 'rider.bin');
