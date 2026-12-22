// Ski runs as analytic height fields. World: x right, y up, downhill = -z. s = -z = horizontal distance down the run.
const D = Math.PI / 180;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// profile: [distance m, slope deg] knots, blended smoothly. rollers: [start, count, wavelength m, amplitude m]
// mountain: a whole peak around the run (width and bends vary down the piste, steepness is measured along it)
export const RUNS = {
  nanshan: { name: '北京南山 · 真实雪场', desc: '真实地形、雪道和缆车，自由滑，可坐缆车、可滑道外', open: true },
  peak: { name: '整座山 · 山顶到山脚', desc: '落差约 500 米：山脊、陡壁、林道、波浪包、村庄', len: 1750, half: 18, bend: 0, mountain: true,
    profile: [[0, 5], [50, 11], [150, 15], [230, 26], [390, 28], [470, 15], [600, 11], [800, 13], [930, 19], [1090, 22], [1180, 11], [1320, 13], [1480, 11], [1640, 8], [1750, 3]],
    widths: [[0, 15], [140, 17], [240, 21], [420, 20], [520, 12], [820, 11], [930, 19], [1120, 22], [1200, 24], [1500, 30], [1750, 36]], rollers: [[1200, 4, 27, 0.4]],
    zones: [[0, '山顶'], [210, '陡壁'], [480, '林间窄道'], [900, '中段雪道'], [1190, '波浪包'], [1420, '回村大坡']] },
  green: { name: '绿道 · 练习坡', desc: '7–10°，宽、平顺，先熟悉换刃', len: 500, half: 24, bend: 0, profile: [[0, 7], [80, 10], [380, 10], [500, 4]] },
  blue: { name: '蓝道 · 中级', desc: '12–18°，缓弯，坡度有变化', len: 800, half: 20, bend: 14, profile: [[0, 9], [90, 15], [300, 18], [420, 12], [560, 18], [700, 14], [800, 4]] },
  black: { name: '黑道 · 陡坡', desc: '25–32°，不立刃就刹不住', len: 700, half: 18, bend: 8, profile: [[0, 12], [70, 25], [280, 32], [420, 26], [560, 30], [650, 16], [700, 5]] },
  mix: { name: '变坡道 · 起伏', desc: '6–26° 连续变坡加波浪包，会失重、会腾空', len: 850, half: 22, bend: 10, profile: [[0, 8], [100, 16], [200, 8], [290, 24], [400, 26], [500, 10], [640, 18], [780, 12], [850, 4]], rollers: [[520, 4, 26, 0.45]] },
};

export function makeTerrain(id) {
  const run = RUNS[id], M = !!run.mountain, STEP = 0.5, PRE = M ? 700 : 60, POST = M ? 900 : 160;
  const knots = (p, s) => { if (s <= p[0][0]) return p[0][1]; for (let i = 1; i < p.length; i++) if (s < p[i][0]) return p[i - 1][1] + (p[i][1] - p[i - 1][1]) * smooth(p[i - 1][0], p[i][0], s); return p[p.length - 1][1]; };
  const slopeAt = (s) => {
    const p = run.profile; let d = p[p.length - 1][1];
    if (s <= p[0][0]) d = p[0][1];
    else for (let i = 1; i < p.length; i++) if (s < p[i][0]) { d = p[i - 1][1] + (p[i][1] - p[i - 1][1]) * smooth(p[i - 1][0], p[i][0], s); break; }
    if (s > run.len) d *= 1 - smooth(run.len, run.len + 60, s) * 1.6;      // run-out climbs gently so riders stop
    if (run.mountain) { if (s < -18) d = -30 * smooth(-18, -70, s); } else if (s < -5) d *= smooth(-25, -5, s);
    return d * D;
  };
  // winding of the mountain run: centre line x(s) and its derivative
  const bends = [[62, 205, 0.4], [34, 91, 2.1], [70, 330, 1.0]], env = (s) => smooth(15, 240, s) * (1 - 0.75 * smooth(run.len - 420, run.len, s));
  const bendX = (s) => { let x = 0; for (const [a, l, p] of bends) x += a * Math.sin(s / l + p); return x * env(s); }, bendD = (s) => (bendX(s + 0.5) - bendX(s - 0.5));
  const n = Math.ceil((PRE + run.len + POST) / STEP) + 2, H = new Float64Array(n), G = new Float64Array(n);
  for (let i = 0; i < n; i++) G[i] = -Math.tan(slopeAt(i * STEP - PRE)) * Math.hypot(1, M ? bendD(i * STEP - PRE) : 0);
  for (let i = 1; i < n; i++) H[i] = H[i - 1] + (G[i] + G[i - 1]) / 2 * STEP;
  const h0 = H[PRE / STEP];
  const profileH = (s) => {
    const u = clamp((s + PRE) / STEP, 0, n - 1.001), i = Math.floor(u), f = u - i;
    return H[i] - h0 + STEP * (G[i] * f + (G[i + 1] - G[i]) * f * f / 2);
  };
  const center = M ? bendX : (s) => run.bend * Math.sin(s / 95) * smooth(20, 120, s);
  const dir = (s) => Math.atan(M ? bendD(s) : (center(s + 0.5) - center(s - 0.5))), half = M ? (s) => knots(run.widths, s) : () => run.half;
  const nz = (x, y) => { const h = (i, j) => { const q = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return q - Math.floor(q); }, i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; };
  const ridged = (x, y) => { let a = 0, w = 1, k = 1; for (let o = 0; o < 4; o++) { a += w * (1 - Math.abs(2 * nz(x * k + o * 17, y * k - o * 9) - 1)); w *= 0.5; k *= 2.03; } return a / 1.875; };
  // shape of the mountain beside the run: a ridge that falls away near the top, a shallow valley further down, village flats at the foot
  const flank = (s, sd) => { const top = 1 - smooth(120, 520, s), low = smooth(1250, 1650, s); return -0.62 * top + (sd > 0 ? 0.2 : -0.12) * (1 - top) * (1 - low) + 0.03 * low; };
  function mountainH(x, z) {
    const s = -z, c = center(s), dd = x - c, m = bendD(s), soft = 55 * Math.tanh(dd / 55), t = s + m * soft / (1 + m * m); let y = profileH(t);     // level across the piste, not across the map
    const o = Math.abs(dd) - half(s); if (o <= 0) return y;
    const k = smooth(0, 14, o), far = smooth(25, 220, o), sd = Math.sign(dd), foot = smooth(run.len - 120, run.len + 260, s);
    y += k * (0.4 * Math.sin(x * 0.31 + s * 0.17) + 0.3 * Math.sin(s * 0.29 - x * 0.13) + 0.05 * Math.min(o, 12)) + flank(s, sd) * (o - 10 * (1 - Math.exp(-o / 10))) * (1 - 0.45 * smooth(150, 700, o));
    if (far > 0) y += far * (1 - 0.8 * foot) * ((ridged(x / 210 + 3.1, s / 210) - 0.52) * 105 + (nz(x / 38, s / 38) - 0.5) * 9);
    return y;
  }
  function height(x, z) {
    const s = -z; let y = M ? mountainH(x, z) : profileH(s);
    for (const [a, c, w, amp] of run.rollers || []) if (s > a && s < a + c * w) y += amp * (1 - Math.cos((s - a) / w * 2 * Math.PI)) / 2;
    if (M) return y;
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
  const offPiste = (x, z) => Math.max(0, Math.abs(x - center(-z)) - half(-z));
  // deterministic trees outside the piste
  const trees = []; let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  if (!M) for (let s = -30; s < run.len + 120; s += 3.2) for (const side of [-1, 1]) {
    const x = center(s) + side * (run.half + 5 + rnd() * 34), z = -s - rnd() * 3; trees.push({ x, z, y: height(x, z), r: 0.35, h: 4 + rnd() * 6 });
  }
  let lift = null;
  if (M) {
    // chairlift: straight line from the village to just beside the summit
    const a = { x: center(run.len - 60) + 62, s: run.len - 60 }, b = { x: center(10) + 27, s: 10 }, N = 24, pts = [];
    for (let i = 0; i <= N; i++) { const k = i / N, x = a.x + (b.x - a.x) * k; let s = a.s + (b.s - a.s) * k; const over = Math.abs(x - center(s)) < half(s) + 4; if (over && i % N) continue; const z = -s, y = height(x, z); pts.push({ x, z, y, top: y + (i % N ? 10.5 : 5) }); if (i % N) trees.push({ x, z, y, r: 0.5, h: 0, tower: true }); }
    lift = { pts, ang: Math.atan2(b.x - a.x, a.s - b.s) };
    const onLine = (x, s) => Math.abs(x - (a.x + (b.x - a.x) * (a.s - s) / (a.s - b.s))) < 7;
    // forest: dense in the middle, thinning to the tree line, clear around the village
    for (let s = 170; s < run.len + 330; s += 3.1) for (let q = 0; q < 9; q++) {
      const side = q % 2 ? 1 : -1, o = q < 4 ? 3.5 + rnd() * 22 : 20 + rnd() ** 1.5 * 260, x = center(s) + side * (half(s) + o), S = s + rnd() * 3.1, line = smooth(250, 560, S), village = S > run.len - 190 && o < 130;
      const dens = line * (0.35 + 0.9 * nz(x / 46, S / 46)) * (o > 20 ? 0.8 : 1) * (village ? 0.12 : 1); if (rnd() > dens || onLine(x, S)) continue;
      const z = -S, nn = normal(x, z); if (nn[1] < 0.74) continue; trees.push({ x, z, y: height(x, z), r: 0.35, h: (4 + rnd() * 6.5) * (0.55 + 0.45 * line) });
    }
    for (let i = 0; i < 46; i++) { const s = 20 + rnd() * 520, x = center(s) + (rnd() < 0.5 ? -1 : 1) * (half(s) + 5 + rnd() * 45), r = 0.6 + rnd() ** 2 * 2.6; trees.push({ x, z: -s, y: height(x, -s), r: r * 0.8, h: r, rock: true }); }
  }
  return { id, run, height, normal, curveAccel, center, dir, half, offPiste, trees, lift, slopeAt, heading: (x, z) => dir(-z), track: (x, z, v) => ({ dir: dir(-z + v * 0.6), off: (x - center(-z)) / half(-z), half: half(-z) }) };
}

// Infinite constant slope, for tests
export function planeTerrain(deg) {
  const t = Math.tan(deg * D), c = Math.cos(deg * D), s = Math.sin(deg * D);
  return { run: { len: 1e9, half: 1e9 }, height: (x, z) => z * t, normal: () => [0, c, -s], curveAccel: () => 0, center: () => 0, dir: () => 0, half: () => 1e9, offPiste: () => 0, trees: [], heading: () => 0, track: () => ({ dir: 0, off: 0, half: 1e9 }) };
}
