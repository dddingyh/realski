// Phone attitude math: node tests/attitude.test.mjs
import { Attitude, rotation } from '../src/attitude.js'; import { sanitize } from '../src/net/protocol.js';
const D = 180 / Math.PI; let bad = 0; const ok = (n, c, i = '') => { if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + n, i); }, near = (a, b) => Math.abs(a - b) < 0.6;
const show = (a) => `edge ${(a.edge * D).toFixed(1)} pitch ${(a.pitch * D).toFixed(1)} yaw ${(a.yaw * D).toFixed(1)}`;
{ const a = new Attitude(); a.push(0, 0, 0); a.push(0, 0, 30); ok('portrait: right side down -> right edge', near(a.edge * D, 30) && near(a.pitch * D, 0), show(a)); a.push(0, -20, 0); ok('portrait: top down -> weight on the nose', near(a.pitch * D, 20) && near(a.edge * D, 0), show(a)); }
{ const a = new Attitude('landscape'); a.push(0, 0, 0); a.push(0, 0, 25); ok('landscape: far side down -> nose', near(a.pitch * D, 25), show(a)); a.push(0, 25, 0); ok('landscape: right hand (bottom end) down -> right edge', near(a.edge * D, 25), show(a)); }
{ const a = new Attitude(); a.push(0, 35, 0); ok('tilted grip counts as flat after calibration', near(a.edge, 0) && near(a.pitch, 0)); a.push(0, 15, 0); ok('...and pitch is measured from there', near(a.pitch * D, 20), show(a)); }
{ const a = new Attitude(); for (let k = 0; k <= 60; k++) a.push((360 - k) % 360, 5, 20); ok('clockwise turn -> +yaw, across the 0/360 wrap', near(a.yaw * D, 60), show(a)); }
// Handheld: build a pose from the tilt-back angle and steering angle, convert to W3C angles, check what the game sees
const mul = (A, B) => A.map((r) => [0, 1, 2].map((j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j])), rx = (a) => rotation(0, a, 0), rz = (a) => rotation(a, 0, 0);
const euler = (R) => { let b = Math.asin(Math.max(-1, Math.min(1, R[2][1]))), g = Math.atan2(-R[2][0], R[2][2]); if (Math.abs(g) > Math.PI / 2) { b = Math.PI - b; g = Math.atan2(R[2][0], -R[2][2]); } return [Math.atan2(-R[0][1] / Math.cos(b), R[1][1] / Math.cos(b)) * D, b * D, g * D]; };
for (const [name, scr] of [['portrait', 0], ['landscape', 90], ['landscape flipped', 270]]) for (const back of [35, 60, 88]) {
  // screen turned by scr, leaned `back` degrees up from flat, steered clockwise by st
  const pose = (st, lean = back) => euler(mul(mul(rx(lean), rz(-st)), rz(scr))), a = new Attitude('handheld'); a.screen = scr; a.push(...pose(0)); a.calibrate(); a._angles(); const z0 = Math.abs(a.edge) + Math.abs(a.pitch);
  a.push(...pose(25)); const e = a.edge * D, r = a.screenRoll() * D, want = back >= 55 ? 25 : 6; a.push(...pose(-25)); const e2 = a.edge * D; a.push(...pose(0, back - 15)); const p = a.pitch * D, pe = a.edge * D;
  ok(`handheld ${name}, held at ${back} deg`, z0 < 0.01 && e > 13 && e < 26 && near(e, -e2) && Math.abs(r - want) < 3 && near(p, 15) && near(pe, 0), `steer 25 -> edge ${e.toFixed(1)}, picture ${r.toFixed(1)}; push forward 15 -> pitch ${p.toFixed(1)}`);
}
// Nodding must not turn the picture, however flat the phone is held and even with the hand slightly crooked
for (const back of [15, 30, 45, 60, 80]) for (const crook of [0, 8]) {
  const pose = (lean) => euler(mul(mul(rotation(0, 0, crook), rx(lean)), rz(0))), a = new Attitude('handheld'); a.screen = 0; a.push(...euler(rx(back))); a.calibrate();
  let lo = 99, hi = -99; for (let n = -20; n <= 20; n += 2) { a.push(...pose(back + n)); const r = a.screenRoll() * D; lo = Math.min(lo, r); hi = Math.max(hi, r); }
  ok(`nod +-20 deg, held at ${back} deg, hand ${crook} deg crooked`, hi - lo < 2.5 && Math.max(hi, -lo) < crook + 2, `picture turns ${lo.toFixed(1)}..${hi.toFixed(1)}`);
}
ok('protocol drops junk', sanitize({ t: 'board', edge: NaN, pitch: 99 }).edge === 0 && sanitize({ t: 'board', pitch: 99 }).pitch === 1.6 && sanitize({ t: 'x' }) === null);
process.exit(bad ? 1 : 0);
