// Nanshan in an emulated phone: ride a lift, get off, ski, map jump, demo; prints per-frame CPU cost at 4x throttling. node tests/e2e_resort.mjs [outDir]
import { spawn } from 'node:child_process'; import { mkdirSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const { chromium, devices } = createRequire(import.meta.url)('playwright'), root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), out = process.argv[2] || path.join(os.tmpdir(), 'realski-e2e'); mkdirSync(out, { recursive: true });
const srv = spawn('python3', ['-m', 'http.server', '8198', '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' }), wait = (ms) => new Promise((r) => setTimeout(r, ms)); await wait(600);
let bad = 0; const ok = (n, c, i = '') => { if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + n, i); };
const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const ctx = await br.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, deviceScaleFactor: 1 }), p = await ctx.newPage(), errs = []; p.setDefaultTimeout(25000); p.on('pageerror', (e) => errs.push(String(e))); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await p.goto('http://127.0.0.1:8198/index.html?debug=1'); await p.waitForFunction(() => window.__ski?.terrain?.open && window.__ski.world); await wait(700); await p.screenshot({ path: out + '/rs-menu.png' });
  await p.tap('#b-touch'); await p.tap('#start'); await p.waitForFunction(() => window.__ski.S.playing);
  await p.tap('#mini'); await wait(300); await p.screenshot({ path: out + '/rs-map.png' }); await p.tap('#plist button:nth-child(2)'); await p.waitForFunction(() => /坐 2缆车/.test(document.getElementById('act').textContent) && !document.getElementById('act').hidden); ok('jump to the lift, button offers the ride', true);
  await p.tap('#act'); await p.waitForFunction(() => window.__ski.S.ride && window.__ski.sim.seat); await wait(1500); await p.screenshot({ path: out + '/rs-lift.png' }); const y0 = await p.evaluate(() => window.__ski.sim.pos[1]);
  await p.tap('#act'); ok('fast forward', await p.evaluate(() => window.__ski.S.ride.fast)); await p.evaluate(() => { const k = window.__ski, r = k.S.ride, d = k.world.chairAt(r.lift, r.k); let n = 0; while (k.world.chairAt(r.lift, r.k) < r.lift.len - 30 && n++ < 9000) k.world.update(k.cam.position, 0, 0.05, 7); });
  await p.waitForFunction(() => !window.__ski.S.ride); const top = await p.evaluate(() => { const k = window.__ski; return { y: k.sim.pos[1], seat: k.sim.seat, edge: k.terrain.edgeAt(k.sim.pos[0], k.sim.pos[2]) }; }); ok('gets off at the top, on snow', top.y > y0 + 50 && !top.seat && top.edge < 6, JSON.stringify(top));
  await p.evaluate(() => { const k = window.__ski; k.goTo(k.terrain.startOf(k.terrain.pistes.find((q) => q.name.startsWith('C2')))); }); await p.waitForFunction(() => /C2/.test(document.getElementById('where').textContent)); ok('piste name shown', true);
  const cdp = await ctx.newCDPSession(p); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 180, y: 380 }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 230, y: 380 }] }); await p.waitForFunction(() => window.__ski.sim.input.edge > 0.3); ok('steering works', true); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await p.evaluate(() => { const k = window.__ski; k.goTo({ x: -60, z: 330, heading: 0.2 }); }); await p.waitForFunction(() => document.getElementById('where').textContent === '道外'); ok('off-piste is recognised', true);
  await p.evaluate(() => { const k = window.__ski; k.goTo({ x: k.terrain.grid.x0 + 20, z: 0, heading: 0 }); k.S.from = null; }); await p.waitForFunction(() => window.__ski.terrain.inset(window.__ski.sim.pos[0], window.__ski.sim.pos[2]) > 60); ok('edge of the resort sends you back', true);
  // cost on a slow CPU, at the busiest places
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); const load = [];
  for (const [n, x, z] of [['D1', 60, 395], ['道外树林', -60, 330], ['山脚', 0, -400]]) { await p.evaluate(([x, z]) => { const k = window.__ski; k.sim.reset({ x, z, heading: 0, speed: 8 }); k.sim.fallen = 0; k.snap(); }, [x, z]); await wait(4000); load.push([n, await p.evaluate(() => ({ ...window.__ski.cost(40), ...window.__ski.info() }))]); }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); for (const [n, c] of load) { const ms = c.sim + c.rider + c.world + c.hud; ok(`CPU per frame at 4x slowdown, ${n}`, ms < 9, `${ms.toFixed(1)} ms ${JSON.stringify(c)}`); }
  console.log('JS heap', await p.evaluate(() => Math.round(performance.memory.usedJSHeapSize / 1e6)), 'MB');
  await p.evaluate(() => { const k = window.__ski; k.S.from = null; k.play(true); const t = k.terrain; k.sim.reset({ ...t.startOf(t.pistes.find((q) => q.name.startsWith('D1'))), speed: 6 }); t.goal = null; }); await wait(5000); await p.screenshot({ path: out + '/rs-demo.png' }); ok('demo rider follows a piste', await p.evaluate(() => !!window.__ski.terrain.goal));
  ok('no page errors', !errs.length, errs.join(' | '));
} catch (e) { bad++; console.log('FAIL', e); } finally { await br.close(); srv.kill(); }
process.exit(bad ? 1 : 0);
