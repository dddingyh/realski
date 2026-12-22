// Merges phone / keyboard / demo rider into the sim's three inputs.
import { clamp } from './sim/terrain.js';
const D = Math.PI / 180;
const dead = (x, d) => Math.sign(x) * Math.max(0, Math.abs(x) - d);
export class Input {
  constructor() {
    this.keys = new Set(); this.phone = null; this.phoneAt = -1e9; this.lastYaw = null; this.twist = 0; this.gain = 1.15; this.e = this.p = 0; this.k = { e: 0, p: 0 };
    if (typeof addEventListener === 'function') {
      addEventListener('keydown', (ev) => { if (/INPUT|SELECT/.test(ev.target.tagName)) return; this.keys.add(ev.code); if (/^(Arrow|Space)/.test(ev.code)) ev.preventDefault(); });
      addEventListener('keyup', (ev) => this.keys.delete(ev.code)); addEventListener('blur', () => this.keys.clear());
    }
  }
  onPhone(m, now) {
    if (this.phone && m.n < this.phone.n && this.phone.n - m.n < 200) return;      // late packet on the unordered channel
    const d = this.lastYaw === null ? 0 : m.yaw - this.lastYaw; this.lastYaw = m.yaw;
    if (Math.abs(d) < 1.5) this.twist = clamp(this.twist + d, -1.2, 1.2);
    this.phone = m; this.phoneAt = now;
  }
  phoneLive(now) { return now - this.phoneAt < 600; }
  update(dt, now, out) {
    const K = (a, b) => (this.keys.has(a) || this.keys.has(b) ? 1 : 0), live = this.phoneLive(now), follow = 1 - Math.exp(-dt / 0.03);
    // keyboard: hold to tilt further, release to flatten
    const ke = K('ArrowRight', 'KeyD') - K('ArrowLeft', 'KeyA'), kp = K('ArrowUp', 'KeyW') - K('ArrowDown', 'KeyS');
    const ramp = (v, t, r) => v + clamp(t - v, -r * dt, r * dt);
    this.k.e = ramp(this.k.e, ke * 48 * D, (ke ? 110 : 160) * D); this.k.p = ramp(this.k.p, kp * 22 * D, 90 * D);
    this.e += ((live ? dead(this.phone.edge, 1.5 * D) * this.gain : 0) - this.e) * follow;
    this.p += ((live ? dead(this.phone.pitch, 3 * D) * this.gain : 0) - this.p) * follow;
    this.twist *= Math.exp(-dt / 1.2);
    out.edge = this.e + this.k.e; out.pitch = this.p + this.k.p;
    out.twist = dead(this.twist, 0.08) + 0.6 * (K('KeyE', 'KeyE') - K('KeyQ', 'KeyQ'));
  }
}
