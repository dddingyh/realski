// Demo rider: produces the same three inputs as the phone (edge, pitch, twist).
import { clamp } from './terrain.js';
const D = Math.PI / 180;
export class Bot {
  constructor(sim, { target = 9, tilt = 52 } = {}) { this.sim = sim; this.target = target; this.tilt = tilt; this.side = 1; }
  update(steps = 1) {
    const s = this.sim, i = s.input, v = s.speed, z = s.pos[2];
    const course = (v > 1 ? Math.atan2(s.vel[0], -s.vel[2]) : s.heading) - s.t.dir(-z - v * 0.6);      // relative to where the piste is heading
    const off = (s.pos[0] - s.t.center(-z)) / Math.min(s.t.half(-z), 24);
    const swing = clamp((v - this.target * 0.55) / (this.target * 0.45), 0.25, 1.35) * 55 * D;   // faster -> finish turns further across the hill
    if (this.side > 0 ? course > swing || off > 0.6 && course > 0.1 : course < -swing || off < -0.6 && course < -0.1) this.side *= -1;
    const want = this.side * this.tilt * D, max = 150 * D / 500;   // called once per 1/500 s step; tilts at a calm 150 deg/s
    i.edge += clamp(want - i.edge, -max * steps, max * steps); i.pitch = 6 * D; i.twist = 0;
  }
}
