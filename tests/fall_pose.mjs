// The body must stay down for the whole fall, from any speed. Runs the real rider rig without a renderer.
import * as THREE from '../vendor/three/three.module.min.js'; import { makeRider } from '../src/view/rider.js'; import { BoardSim } from '../src/sim/board.js'; import { makeTerrain } from '../src/sim/terrain.js';
let bad = 0;
for (const style of ['real', 'toon']) for (const face of [1, -1]) for (const heading of [0, 1.2, -1.2]) for (const speed of [4, 9, 16]) {
  const s = new BoardSim(makeTerrain('blue')), r = makeRider(new THREE.Scene(), { style }); s.reset({ z: -150, x: s.t.center(150), speed, heading });
  let stand = 0; for (let i = 0; i < 30; i++) { s.update(1 / 60); stand = r.update(s, 1 / 60, face).headHeight; }
  if (s.fallen) s.fallen = 0; s.fall('jerk'); let hi = 0, lo = 9, n = 0, t = 0;
  while (s.fallen && t < 6) { s.update(1 / 60); t += 1 / 60; if (!s.fallen) break; const h = r.update(s, 1 / 60, face).headHeight; if (t > 0.6) { hi = Math.max(hi, h); lo = Math.min(lo, h); n++; } }
  const ok = hi < 0.75 && lo > 0 && n > 5 && stand > (style === 'toon' ? 0.6 : 0.8); if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', `${style} face ${face} heading ${heading} speed ${speed}: standing ${stand.toFixed(2)} m, down ${lo.toFixed(2)}-${hi.toFixed(2)} m over ${t.toFixed(1)} s`);
}
process.exit(bad ? 1 : 0);
