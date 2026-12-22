// Phone-only play in an emulated phone: sensor start, steering, level horizon, brake, touch fallback. node tests/e2e_handheld.mjs [outDir]
import { spawn } from 'node:child_process'; import { mkdirSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const { chromium, devices } = createRequire(import.meta.url)('playwright'), root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), out = process.argv[2] || path.join(os.tmpdir(), 'realski-e2e'); mkdirSync(out, { recursive: true });
const srv = spawn('python3', ['-m', 'http.server', '8193', '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' }), wait = (ms) => new Promise((r) => setTimeout(r, ms)); await wait(600);
let bad = 0; const ok = (n, c, i = '') => { if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + n, i); };
const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const ctx = await br.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, deviceScaleFactor: 1 }), p = await ctx.newPage(), errs = []; p.setDefaultTimeout(15000); p.on('pageerror', (e) => errs.push(String(e))); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await p.goto('http://127.0.0.1:8193/index.html?debug=1'); await p.waitForFunction(() => window.__ski?.sim); await p.evaluate(() => { window.__ski.load('green'); window.__ski.paint(); }); ok('phone gets phone-only mode, no QR', await p.evaluate(() => document.body.classList.contains('hh') && document.querySelector('aside').offsetHeight === 0));
  await wait(800); await p.screenshot({ path: out + '/hh-menu.png' });
  // steer clockwise by st, leaned back `lean` from flat (portrait)
  await p.evaluate(() => { const D = Math.PI / 180; window.__p = { st: 0, lean: 60 }; setInterval(() => { const { st, lean } = window.__p, c = Math.cos(st * D), s = Math.sin(st * D), cl = Math.cos(lean * D), sl = Math.sin(lean * D); const u = [-s * sl, c * sl, cl]; dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: Math.asin(u[1]) / D, gamma: Math.atan2(-u[0], u[2]) / D })); }, 16); });
  await p.tap('#start'); await p.waitForFunction(() => window.__ski.S.playing && window.__ski.S.hold > 0).catch(async (e) => { console.log(await p.evaluate(() => JSON.stringify({ ...window.__ski.S, touch: window.__ski.hand.touch, got: window.__ski.hand.got, toast: document.getElementById('toast').textContent })), errs); throw e; }); ok('start: holds still to calibrate', true); await p.waitForFunction(() => window.__ski.S.hold <= 0);
  const st = () => p.evaluate(() => { const k = window.__ski, s = k.sim; return JSON.stringify({ edge: +(s.input.edge * 57.3).toFixed(1), pitch: +(s.input.pitch * 57.3).toFixed(1), heading: +(s.heading * 57.3).toFixed(0), v: +s.speed.toFixed(1), roll: +(k.hand.roll * 57.3).toFixed(1), dpr: k.dpr }); });
  const until = async (n, f) => ok(n, await p.waitForFunction(f).then(() => true, () => false), await st());
  await until('held at 60 deg counts as flat', () => Math.abs(window.__ski.sim.input.edge) < 0.02 && Math.abs(window.__ski.sim.input.pitch) < 0.02);
  await p.evaluate(() => { window.__p.st = 25; }); await until('steer right 25 deg -> strong right edge, turns right, picture levelled', () => { const k = window.__ski; return k.sim.input.edge > 0.55 && k.sim.heading > 0.2 && Math.abs(k.hand.roll - 0.436) < 0.03; });
  await p.evaluate(() => { window.__p.st = 0; window.__p.lean = 38; }); await until('push screen forward -> nose', () => window.__ski.sim.input.pitch > 0.12);
  // hold it flat, hand slightly crooked, and nod: the picture must stay put
  await p.evaluate(() => { window.__p.lean = 32; window.__p.st = 0; }); await wait(400); await p.tap('#b-cal'); await p.evaluate(() => { window.__p.st = 12; window.__r = []; let i = 0; window.__t = setInterval(() => { window.__p.lean = 32 + 18 * Math.sin(i++ / 4); if (i > 40) window.__r.push(window.__ski.hand.roll * 57.3); }, 60); }); await p.waitForFunction(() => window.__r.length > 25 && window.__ski.hand.roll !== 0, null, { timeout: 30000 });
  { const [lo, hi] = await p.evaluate(() => { clearInterval(window.__t); return [Math.min(...window.__r), Math.max(...window.__r)]; }); ok('held flat, nodding +-18 deg: picture steady', Number.isFinite(lo) && hi - lo < 3 && hi < 8, `${lo.toFixed(1)}..${hi.toFixed(1)}`); }
  await p.evaluate(() => { window.__p.lean = 60; window.__p.st = 0; }); await wait(300); await p.tap('#b-cal');
  await p.evaluate(() => { window.__p.lean = 60; const k = window.__ski; k.load('blue'); k.play(false); k.sim.reset({ speed: 9, z: -150, x: k.sim.t.center(150) }); }); await wait(300);
  const box = await p.locator('#brake').boundingBox(), cdp = await ctx.newCDPSession(p); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + 40, y: box.y + 40 }] });
  await until('hold the brake button -> board across, slows down', () => window.__ski.sim.speed < 3 && !window.__ski.sim.fallen); await p.screenshot({ path: out + '/hh-brake.png' }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await until('release -> control returns', () => !window.__ski.input.brake);
  // pictures while steering: as the screen shows them
  for (const [name, side] of [['hh-right', 1], ['hh-left', -1]]) { await p.evaluate(([side]) => { const k = window.__ski; k.sim.reset({ speed: 8, z: -150, x: k.sim.t.center(150) }); k.sim.input.edge = side * 0.7; for (let i = 0; i < 450; i++) k.sim.step(0.002); window.__p.st = 24 * side; }, [side]); await wait(1800); await p.screenshot({ path: `${out}/${name}.png` }); }
  await p.setViewportSize({ width: 844, height: 390 }); await wait(1500); await p.screenshot({ path: out + '/hh-land.png' }); await p.tap('#b-menu'); await wait(500); await p.screenshot({ path: out + '/hh-land-menu.png' }); await p.setViewportSize({ width: 390, height: 664 });
  await p.tap('#b-touch'); await p.tap('#start'); await p.waitForFunction(() => window.__ski.S.playing); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 180, y: 300 }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 90, y: 300 }] });
  await until('touch mode: drag left -> left edge', () => window.__ski.sim.input.edge < -0.4);
  ok('no page errors', !errs.length, errs.join(' | '));
} catch (e) { bad++; console.log('FAIL', e); } finally { await br.close(); srv.kill(); }
process.exit(bad ? 1 : 0);
