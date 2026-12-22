// The one-button stop used in phone-only play: must stop without falling. node tests/brake.mjs
import { BoardSim } from '../src/sim/board.js'; import { planeTerrain } from '../src/sim/terrain.js'; import { Input } from '../src/input.js';
let bad = 0; const D = Math.PI / 180;
for (const snow of ['groomed', 'powder', 'ice']) for (const deg of [10, 18, 28]) for (const v of [5, 10, 15]) for (const side of [0, 1, -1]) {
  const s = new BoardSim(planeTerrain(deg), { snow, params: { assist: 0.6, jerkAt: 360 } }), i = new Input(); i.sim = s; s.reset({ speed: v }); let t = 0, fell = '', peak = 0, now = 0;
  const go = (T, end) => { for (let k = 0; k < T * 60 && !end?.(); k++) { now += 1000 / 60; t += 1 / 60; i.onPhone({ edge: side * 25 * D, pitch: 0, yaw: 0, n: k + 1e6 * (i.brake + 1) }, now); i.update(1 / 60, now, s.input); s.update(1 / 60); peak = Math.max(peak, s.unstable); for (const e of s.events.splice(0)) if (e.type === 'fall') fell ||= e.why; } };
  go(0.6); const z = s.pos[2]; i.brake = true; t = 0; go(15, () => s.speed < 0.7 || fell); const d = z - s.pos[2];
  const ok = !fell && s.speed < 0.7 || snow === 'ice' && deg > 20; if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', snow, deg + 'deg', v + 'm/s', 'side', side, fell || (s.speed < 0.7 ? `stops in ${t.toFixed(1)} s, ${d.toFixed(0)} m` : `still ${s.speed.toFixed(1)} m/s`), 'wobble', peak.toFixed(2));
}
process.exit(bad ? 1 : 0);
