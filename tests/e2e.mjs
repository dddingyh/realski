// Game page + phone page in one browser, linked by BroadcastChannel; orientation events are synthetic. node tests/e2e.mjs [outDir]
import { spawn } from 'node:child_process'; import { mkdirSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright'), root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), out = process.argv[2] || path.join(os.tmpdir(), 'realski-e2e'); mkdirSync(out, { recursive: true });
const srv = spawn('python3', ['-m', 'http.server', '8190', '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' }), wait = (ms) => new Promise((r) => setTimeout(r, ms)); await wait(700);
let bad = 0; const ok = (n, c, i = '') => { if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + n, i); };
const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'] });
try {
  const ctx = await br.newContext({ viewport: { width: 1280, height: 760 } }), errs = [], page = async (u) => { const p = await ctx.newPage(); p.setDefaultTimeout(20000); p.on('pageerror', (e) => errs.push(String(e))); p.on('console', (m) => m.type() === 'error' && errs.push(m.text())); await p.goto('http://127.0.0.1:8190/' + u); return p; };
  const g = await page('index.html?local=1&debug=1'); await g.waitForFunction(() => window.__ski?.sim); await wait(1500); await g.screenshot({ path: out + '/menu.png' });
  const url = await g.evaluate(() => window.__ski.host.controllerUrl), ph = await page(new URL(url).pathname.slice(1) + new URL(url).search);
  await ph.setViewportSize({ width: 390, height: 780 }); await ph.screenshot({ path: out + '/phone-setup.png' });
  await ph.click('#go');
  await ph.evaluate(() => { window.__o = [0, 0, 0]; setInterval(() => dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: window.__o[0], beta: window.__o[1], gamma: window.__o[2] })), 16); });
  await g.waitForFunction(() => window.__ski.input.phoneLive(performance.now()), null, { timeout: 8000 }); ok('phone connects and streams', true);
  await g.evaluate(() => { window.__ski.load('green'); window.__ski.paint(); }); await ph.click('#restart'); await g.waitForFunction(() => window.__ski.S.playing); ok('phone button starts the run', true);
  await g.setViewportSize({ width: 480, height: 300 });                     // software GL: keep the frame rate up
  const until = (n, f) => g.waitForFunction(f).then(() => true, () => false).then(async (c) => ok(n, c, JSON.stringify(await read())));
  const read = () => g.evaluate(() => { const s = window.__ski.sim; return { e: s.input.edge * 57.3, p: s.input.pitch * 57.3, x: s.pos[0], h: s.heading * 57.3, v: s.speed, m: s.mode() }; });
  await ph.evaluate(() => { window.__o = [0, 0, 30]; });
  await until('tilt right -> right edge, turns right', () => window.__ski.sim.input.edge > 0.45 && window.__ski.sim.heading > 0.2); await ph.screenshot({ path: out + '/phone-play.png' });
  await ph.evaluate(() => { window.__o = [0, -20, 0]; }); await until('top down -> weight forward', () => window.__ski.sim.input.pitch > 0.2);
  await ph.evaluate(() => { window.__o = [0, 0, -30]; }); await until('tilt left -> turns left', () => window.__ski.sim.input.edge < -0.45 && window.__ski.sim.heading < -0.2);
  await ph.close(); await until('phone gone -> controls return to neutral', () => Math.abs(window.__ski.sim.input.edge) < 0.02);
  await g.setViewportSize({ width: 1280, height: 760 });
  // scenes from the demo rider, fast-forwarded
  const shot = async (id, sec, cam, name, force) => { await g.evaluate(async ([id, sec, cam, force]) => { const k = window.__ski; k.load(id); k.paint(); k.play(true); k.S.cam = cam; k.S.force = force; const { Bot } = await import('./src/sim/bot.js'); const b = new Bot(k.sim); for (let i = 0; i < sec * 500; i++) { b.update(); k.sim.step(0.002); } }, [id, sec, cam, force]); await wait(3000); await g.screenshot({ path: `${out}/${name}.png` }); };
  await shot('peak', 60, 0, 'peak'); await shot('blue', 30, 1, 'side');
  await g.click('#b-menu'); await g.click('#v-map'); await wait(1500); ok('mountain viewer', await g.evaluate(() => window.__ski.S.look === 'map' && window.__ski.S.run === 'peak')); await g.click('#v-back'); await g.click('#v-man'); await wait(1500); await g.screenshot({ path: out + '/man-view.png' }); await g.click('#v-back');
  await g.evaluate(() => { const k = window.__ski; k.load('blue'); k.play(false); k.sim.reset({ speed: 8, z: -100, x: k.sim.t.center(100) }); k.sim.fall('tree'); }); await g.waitForFunction(() => window.__ski.sim.fallen > 0.6); await g.screenshot({ path: out + '/fall.png' });
  await g.evaluate(() => { const k = window.__ski; k.load('blue'); k.play(false); k.sim.reset({ speed: 9 }); k.sim.unstable = 0.8; }); await g.waitForFunction(() => /稳住/.test(document.getElementById('toast').textContent)); ok('losing balance warns first', true);
  await g.evaluate(() => { window.__ski.sim._upset('jerk', 1); }); await g.waitForFunction(() => window.__ski.S.falls === 1 && /动作太猛/.test(document.getElementById('toast').textContent)); ok('then falls and says why', true);
  await g.evaluate(() => { const k = window.__ski; k.sim.pos[2] = -k.sim.t.run.len; }); await g.waitForSelector('#done:not([hidden])'); await g.screenshot({ path: out + '/done.png' }); ok('finish screen', true);
  ok('no page errors', !errs.length, errs.join(' | '));
} catch (e) { bad++; console.log('FAIL', e); } finally { await br.close(); srv.kill(); }
process.exit(bad ? 1 : 0);
