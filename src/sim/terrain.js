// Ski runs as analytic height fields. World: x right, y up, downhill = -z. s = -z = horizontal distance down the run.
const D = Math.PI / 180;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// profile: [distance m, slope deg] knots, blended smoothly. rollers: [start, count, wavelength m, amplitude m]
export const RUNS = {
  green: { name: '绿道 · 练习坡', desc: '7–10°，宽、平顺，先熟悉换刃', len: 500, half: 24, bend: 0, profile: [[0, 7], [80, 10], [380, 10], [500, 4]] },
  blue: { name: '蓝道 · 中级', desc: '12–18°，缓弯，坡度有变化', len: 800, half: 20, bend: 14, profile: [[0, 9], [90, 15], [300, 18], [420, 12], [560, 18], [700, 14], [800, 4]] },
  black: { name: '黑道 · 陡坡', desc: '25–32°，不立刃就刹不住', len: 700, half: 18, bend: 8, profile: [[0, 12], [70, 25], [280, 32], [420, 26], [560, 30], [650, 16], [700, 5]] },
  mix: { name: '变坡道 · 起伏', desc: '6–26° 连续变坡加波浪包，会失重、会腾空', len: 850, half: 22, bend: 10, profile: [[0, 8], [100, 16], [200, 8], [290, 24], [400, 26], [500, 10], [640, 18], [780, 12], [850, 4]], rollers: [[520, 4, 26, 0.45]] },
};

export function makeTerrain(id) {
  const run = RUNS[id], STEP = 0.5, PRE = 60, POST = 160;
  const slopeAt = (s) => {
    const p = run.profile; let d = p[p.length - 1][1];
    if (s <= p[0][0]) d = p[0][1];
    else for (let i = 1; i < p.length; i++) if (s < p[i][0]) { d = p[i - 1][1] + (p[i][1] - p[i - 1][1]) * smooth(p[i - 1][0], p[i][0], s); break; }
    if (s > run.len) d *= 1 - smooth(run.len, run.len + 60, s) * 1.6;      // run-out climbs gently so riders stop
    if (s < -5) d *= smooth(-25, -5, s);
    return d * D;
  };
  const n = Math.ceil((PRE + run.len + POST) / STEP) + 2, H = new Float64Array(n), G = new Float64Array(n);
  for (let i = 0; i < n; i++) G[i] = -Math.tan(slopeAt(i * STEP - PRE));
  for (let i = 1; i < n; i++) H[i] = H[i - 1] + (G[i] + G[i - 1]) / 2 * STEP;
  const h0 = H[PRE / STEP];
  const profileH = (s) => {
    const u = clamp((s + PRE) / STEP, 0, n - 1.001), i = Math.floor(u), f = u - i;
    return H[i] - h0 + STEP * (G[i] * f + (G[i + 1] - G[i]) * f * f / 2);
  };
  const center = (s) => run.bend * Math.sin(s / 95) * smooth(20, 120, s);
  function height(x, z) {
    const s = -z; let y = profileH(s);
    for (const [a, c, w, amp] of run.rollers || []) if (s > a && s < a + c * w) y += amp * (1 - Math.cos((s - a) / w * 2 * Math.PI)) / 2;
    const o = Math.abs(x - center(s)) - run.half;
    if (o > 0) { const k = smooth(0, 10, o); y += k * (o * 0.12 + 0.35 * Math.sin(x * 0.31 + s * 0.17) + 0.25 * Math.sin(s * 0.29 - x * 0.13)); }
    return y;
  }
  const e = 0.3;
  function normal(x, z) {
    const gx = (height(x + e, z) - height(x - e, z)) / (2 * e), gz = (height(x, z + e) - height(x, z - e)) / (2 * e), l = 1 / Math.hypot(gx, 1, gz);
    return [-gx * l, l, -gz * l];
  }
  // d2h/dt2 along horizontal velocity (vx, vz), averaged over about a board length
  function curveAccel(x, z, vx, vz) {
    const v = Math.hypot(vx, vz); if (v < 0.1) return 0;
    const c = 0.7, ux = vx / v * c, uz = vz / v * c;
    return (height(x + ux, z + uz) - 2 * height(x, z) + height(x - ux, z - uz)) / (c * c) * v * v;
  }
  const offPiste = (x, z) => Math.max(0, Math.abs(x - center(-z)) - run.half);
  // deterministic trees outside the piste
  const trees = []; let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let s = -30; s < run.len + 120; s += 3.2) for (const side of [-1, 1]) {
    const x = center(s) + side * (run.half + 5 + rnd() * 34), z = -s - rnd() * 3; trees.push({ x, z, y: height(x, z), r: 0.35, h: 4 + rnd() * 6 });
  }
  return { id, run, height, normal, curveAccel, center, offPiste, trees, slopeAt };
}

// Infinite constant slope, for tests
export function planeTerrain(deg) {
  const t = Math.tan(deg * D), c = Math.cos(deg * D), s = Math.sin(deg * D);
  return { run: { len: 1e9, half: 1e9 }, height: (x, z) => z * t, normal: () => [0, c, -s], curveAccel: () => 0, center: () => 0, offPiste: () => 0, trees: [] };
}
