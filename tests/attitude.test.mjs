// Phone attitude math: node tests/attitude.test.mjs
import { Attitude } from '../src/attitude.js'; import { sanitize } from '../src/net/protocol.js';
const D = 180 / Math.PI; let bad = 0; const ok = (n, c, i = '') => { if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + n, i); }, near = (a, b) => Math.abs(a - b) < 0.6;
const show = (a) => `edge ${(a.edge * D).toFixed(1)} pitch ${(a.pitch * D).toFixed(1)} yaw ${(a.yaw * D).toFixed(1)}`;
{ const a = new Attitude(); a.push(0, 0, 0); a.push(0, 0, 30); ok('portrait: right side down -> right edge', near(a.edge * D, 30) && near(a.pitch * D, 0), show(a)); a.push(0, -20, 0); ok('portrait: top down -> weight on the nose', near(a.pitch * D, 20) && near(a.edge * D, 0), show(a)); }
{ const a = new Attitude('landscape'); a.push(0, 0, 0); a.push(0, 0, 25); ok('landscape: far side down -> nose', near(a.pitch * D, 25), show(a)); a.push(0, 25, 0); ok('landscape: right hand (bottom end) down -> right edge', near(a.edge * D, 25), show(a)); }
{ const a = new Attitude(); a.push(0, 35, 0); ok('tilted grip counts as flat after calibration', near(a.edge, 0) && near(a.pitch, 0)); a.push(0, 15, 0); ok('...and pitch is measured from there', near(a.pitch * D, 20), show(a)); }
{ const a = new Attitude(); for (let k = 0; k <= 60; k++) a.push((360 - k) % 360, 5, 20); ok('clockwise turn -> +yaw, across the 0/360 wrap', near(a.yaw * D, 60), show(a)); }
ok('protocol drops junk', sanitize({ t: 'board', edge: NaN, pitch: 99 }).edge === 0 && sanitize({ t: 'board', pitch: 99 }).pitch === 1.6 && sanitize({ t: 'x' }) === null);
process.exit(bad ? 1 : 0);
