// Phone-only play: this device is both the screen and the board.
import { Attitude } from './attitude.js';
const D = Math.PI / 180, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const isHandheld = (q) => (q.has('handheld') ? q.get('handheld') !== '0' : matchMedia('(pointer: coarse)').matches && matchMedia('(hover: none)').matches);
export const screenAngle = () => (screen.orientation?.angle ?? window.orientation ?? 0);

export class Handheld {
  constructor(el, input) {
    this.el = el; this.input = input; this.att = new Attitude('handheld'); this.touch = false; this.got = 0; this.listening = false; this.n = 0; this.roll = 0; this.level = true; this.drag = { id: null, edge: 0, pitch: 0 };
    el.addEventListener('pointerdown', (e) => { if (!this.touch || this.drag.id !== null) return; this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, edge: 0, pitch: 0 }; try { el.setPointerCapture(e.pointerId); } catch { /* synthetic */ } });
    el.addEventListener('pointermove', (e) => { const g = this.drag; if (e.pointerId !== g.id) return; const w = Math.min(innerWidth, innerHeight) * 0.3; g.edge = clamp((e.clientX - g.x) / w, -1, 1); g.pitch = clamp((g.y - e.clientY) / w, -1, 1); });
    for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, (e) => { if (e.pointerId === this.drag.id) this.drag = { id: null, edge: 0, pitch: 0 }; });
  }
  // Must be called directly from a tap (iOS). Resolves to 'ok' | 'denied' | 'insecure' | 'none'
  async enable() {
    if (!isSecureContext) return 'insecure';
    const O = window.DeviceOrientationEvent; if (!O) return 'none';
    let granted = true; if (O.requestPermission) try { granted = (await O.requestPermission()) === 'granted'; } catch { granted = false; }
    if (!this.listening) { this.listening = true; addEventListener('deviceorientation', (e) => { if (e.beta === null || e.gamma === null) return; this.got++; this.att.push(e.alpha, e.beta, e.gamma); }); }
    const n = this.got, t0 = performance.now(); while (this.got < n + 3 && performance.now() - t0 < 1500) await new Promise((r) => setTimeout(r, 50));
    return this.got > n ? 'ok' : granted ? 'none' : 'denied';                       // trust the data, not the permission answer
  }
  calibrate() { this.att.screen = screenAngle(); return this.att.calibrate(); }
  update(dt, now) {
    if (this.touch) {                                       // full drag = full edge whatever the sensitivity slider says
      this.input.onPhone({ edge: this.drag.edge * 50 * D / this.input.gain, pitch: this.drag.pitch * Math.abs(this.drag.pitch) * 22 * D / this.input.gain / this.input.pitchGain + Math.sign(this.drag.pitch) * this.input.deadPitch, yaw: 0, n: ++this.n }, now);
    } else if (this.got) this.input.onPhone({ edge: this.att.edge, pitch: this.att.pitch, yaw: 0, n: ++this.n }, now);
    const want = this.touch ? 0 : clamp(this.level ? this.att.screenRoll() : 0, -45 * D, 45 * D); this.roll += (want - this.roll) * (1 - Math.exp(-dt / 0.06));
  }
}
