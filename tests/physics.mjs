// Checks the board model against closed-form results. node tests/physics.mjs
import { BoardSim, SNOW, DEFAULTS } from '../src/sim/board.js';
import { planeTerrain, makeTerrain, RUNS } from '../src/sim/terrain.js';
import { Bot } from '../src/sim/bot.js';
const D = Math.PI / 180, G = 9.81; let bad = 0;
const ok = (n, c, info = '') => { if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + n + '  ' + info); };
const near = (a, b, tol) => Math.abs(a - b) <= tol * Math.abs(b);
const mk = (deg, o = {}, st = {}) => { const s = new BoardSim(planeTerrain(deg), { ...o, params: { wobble: 0, ...o.params } }); s.reset(st); return s; };
const run = (s, T, fn) => { for (let t = 0; t < T; t += 0.002) { fn && fn(s, t); s.step(0.002); } return s; };

for (const a of [6, 12, 20, 30]) {
  const s = run(mk(a), 1), th = G * (Math.sin(a * D) - 0.035 * Math.cos(a * D));
  ok(`straight glide ${a} deg: acceleration`, near(s.speed, th, 0.04), `${s.speed.toFixed(2)} vs ${th.toFixed(2)} m/s after 1 s`);
}
{ const s = run(mk(20), 90), k = 0.5 * 1.1 * 0.5 / 75, th = Math.sqrt(G * (Math.sin(20 * D) - 0.035 * Math.cos(20 * D)) / k);
  ok('terminal speed at 20 deg', near(s.speed, th, 0.03), `${(s.speed * 3.6).toFixed(0)} vs ${(th * 3.6).toFixed(0)} km/h`); }
for (const [v, e] of [[4, 20], [5, 30], [6, 40]]) {          // pure carve on the flat, no rider torque
  const s = mk(0, { params: { assist: 0 } }, { speed: v }); s.input.edge = e * D; run(s, 1);
  const R = s.speed / Math.abs(s.yawRate), th = 8 * Math.cos(s.edge);
  ok(`carve radius v=${v} edge=${e}`, near(R, th, 0.08) && s.mode() === 'carve', `${R.toFixed(2)} vs ${th.toFixed(2)} m, ${s.mode()}`);
}
for (const a of [10, 20, 30]) {                             // board across the hill: holds when edge + 4 deg > slope
  const slide = (e) => { const s = mk(a, { params: { assist: 0 } }, { heading: 90 * D }); s.input.edge = s.edge = e * D; s.lean = a * D; run(s, 1.5); const v = s.speed; run(s, 1); return [v, (s.speed - v)]; };   // [speed, gain over the next second]
  const lo = slide(a - 4 - 3), hi = slide(a - 4 + 3);
  ok(`side-slip threshold on ${a} deg`, lo[1] > 0.2 && hi[0] < 0.2 && hi[1] < 0.02, `edge ${a - 7}: ${lo.map((q) => q.toFixed(2))}, edge ${a - 1}: ${hi.map((q) => q.toFixed(2))}`);
}
{ const d = {}; for (const k in SNOW) { const s = mk(15, { snow: k, params: { falls: false } }, { heading: 90 * D }); s.vel = [0, -Math.sin(15 * D) * 12, -Math.cos(15 * D) * 12]; s.input.edge = s.edge = 45 * D; s.lean = 30 * D; let t = 0; while (s.speed > 0.6 && t < 20) { s.step(0.002); t += 0.002; } d[k] = Math.hypot(...s.pos); }
  ok('hockey stop: ice longest, groomed shortest', d.ice > d.powder && d.powder > d.groomed, JSON.stringify(d)); }
{ const s = mk(20, { params: { assist: 0 } }, { heading: 90 * D }); s.input.edge = s.edge = 25 * D; s.lean = 20 * D; s.input.pitch = 25 * D; run(s, 2.5);
  ok('weight on front foot: nose drops down the hill', s.heading < 60 * D, `heading ${(s.heading / D).toFixed(0)} deg`); }
{ const s = mk(18, {}, { heading: 90 * D }); s.input.edge = -30 * D; run(s, 3);
  ok('tilt downhill from standstill: turns down and goes', s.heading < 45 * D && s.speed > 1.5 && !s.fallen, `heading ${(s.heading / D).toFixed(0)}, ${s.speed.toFixed(1)} m/s`); }
{ const s = mk(18, {}, { speed: 9 }); s.input.edge = 40 * D; run(s, 9);
  ok('hold one edge: turns uphill and stops', s.speed < 1, `${s.speed.toFixed(2)} m/s, heading ${(s.heading / D).toFixed(0)}`); }
{ const s = mk(20, { params: { guard: false } }, { heading: 80 * D }); s.vel = [0, -Math.sin(20 * D) * 7, -Math.cos(20 * D) * 7]; s.input.edge = -30 * D; let fell = false; run(s, 0.6, () => { fell ||= s.fallen > 0; });
  ok('side-slipping onto the downhill edge: edge catch', fell); }
for (const a of [12, 20, 30]) for (const v of [3, 6, 9]) {   // sideways at speed, tilt to the other edge: must come round, not lock up
  const s = mk(a, {}, { heading: 95 * D }); s.vel = [0, -Math.sin(a * D) * v, -Math.cos(a * D) * v]; s.edge = 38 * D; s.lean = 30 * D; s.input.edge = -38 * D; let fell = false; run(s, 2.5, () => { fell ||= s.fallen > 0; });
  ok(`edge change from sideways, ${a} deg ${v} m/s`, !fell && s.heading < 30 * D && s.edge < -20 * D, `heading ${(s.heading / D).toFixed(0)}, edge ${(s.edge / D).toFixed(0)}`); }
{ const s = mk(20, {}, { speed: 10 }); let worst = -1, E = 1e9; run(s, 12, (q, t) => { q.input.edge = 45 * D * Math.sign(Math.sin(t * 2)); const e = q.speed ** 2 / 2 + G * q.pos[1]; worst = Math.max(worst, e - E); E = e; });
  ok('energy never increases', worst < 1e-3, worst.toExponential(1)); }
// Balance: each kind of rough riding ends in a fall for its own reason, one mistake can be saved, calm riding costs nothing
{ const why = (deg, o, st, T, fn) => { const s = mk(deg, { ...o, params: { wobble: 1.5, ...o.params } }, st); let r = null, peak = 0; run(s, T, (q, t) => { fn(q, t); peak = Math.max(peak, q.unstable); for (const e of q.events.splice(0)) if (e.type === 'fall') r ||= e.why; }); return [r, +peak.toFixed(2)]; };
  const snatch = (hz) => (q, t) => { q.input.edge = 50 * D * Math.sign(Math.sin(t * hz * 2 * Math.PI)); };
  let r = why(15, {}, { speed: 11 }, 5, snatch(1.5)); ok('snatching edge to edge: falls', r[0] === 'jerk' || r[0] === 'edge', r);
  r = why(15, {}, { speed: 9 }, 3, (q, t) => { q.input.edge = (t < 1 ? 0 : 40) * D; }); ok('one abrupt move: wobble, no fall', !r[0] && r[1] > 0.05, r);
  r = why(18, {}, { speed: 12 }, 5, (q) => { q.input.pitch = -28 * D; }); ok('sitting back at speed: falls', r[0] === 'back', r);
  r = why(25, {}, { speed: 20 }, 8, () => {}); ok('straight-lining too fast: falls', r[0] === 'flat', r);
  r = why(12, {}, { speed: 9 }, 12, (q, t) => { q.input.edge = 45 * D * Math.sin(t * 1.6); }); ok('smooth linked turns: no fall', !r[0] && r[1] < 0.6, r); }
for (const id in RUNS) if (!RUNS[id].open) for (const snow of ['groomed', 'powder', 'ice']) {
  const s = new BoardSim(makeTerrain(id), { snow }), b = new Bot(s); let falls = 0, t = 0, vm = 0, air = 0, gm = 0, off = 0, pk = 0; const modes = {};
  while (-s.pos[2] < RUNS[id].len && t < 500) { b.update(); s.step(0.002); t += 0.002; vm = Math.max(vm, s.speed); pk = Math.max(pk, s.unstable); gm = Math.max(gm, s.out.load); off = Math.max(off, s.t.offPiste(s.pos[0], s.pos[2])); const m = s.mode(); modes[m] = (modes[m] || 0) + 0.002; for (const e of s.events.splice(0)) { if (e.type === 'fall') falls++; if (e.type === 'land') air++; } }
  ok(`bot rides ${id}/${snow}`, t < 500 && (snow === 'ice' || falls === 0), `t=${t.toFixed(0)}s vmax=${(vm * 3.6).toFixed(0)}km/h falls=${falls} jumps=${air} wobble=${pk.toFixed(2)} off=${off.toFixed(1)}m ` + Object.entries(modes).map(([k, v]) => k + ':' + (v / t * 100).toFixed(0) + '%').join(' '));
}
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
