// Demo rider: produces the same three inputs as the phone (edge, pitch, twist).
import { clamp } from './terrain.js';
const D = Math.PI / 180;
export class Bot {
  constructor(sim, { target = 9, tilt = 52 } = {}) { this.sim = sim; this.target = target; this.tilt = tilt; this.side = 1; }
  update(steps = 1) {
    const s = this.sim, i = s.input, v = s.speed, [x, , z] = s.pos, q = s.t.track(x, z, v), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    const course = wrap((v > 1 ? Math.atan2(s.vel[0], -s.vel[2]) : s.heading) - q.dir), off = clamp(q.off * q.half / Math.min(q.half, 24), -3, 3);      // relative to where the piste is heading
    const swing = clamp((v - this.target * 0.55) / (this.target * 0.45), 0.25, 1.35) * 55 * D;   // faster -> finish turns further across the hill
    if (this.side > 0 ? course > swing || off > 0.6 && course > 0.1 : course < -swing || off < -0.6 && course < -0.1) this.side *= -1;
    let want = this.side * this.tilt * D; i.pitch = 6 * D;
    if (s.t.open && (v < 5 || q.half < 8)) { const aim = clamp(-off * 0.5, -0.9, 0.9); want = clamp((aim - course) * 1.1, -38 * D, 38 * D); if (v > this.target) want = this.side * this.tilt * D; }   // slow or narrow: just steer along the line
    const max = 150 * D / 500;                              // called once per 1/500 s step; tilts at a calm 150 deg/s
    i.edge += clamp(want - i.edge, -max * steps, max * steps); i.twist = 0;
  }
}
