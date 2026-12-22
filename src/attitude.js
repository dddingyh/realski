// Phone attitude -> board attitude. Uses deviceorientation (already fused by the OS, same sign convention on iOS and Android).
const D = Math.PI / 180;
// device -> world rotation (world z up), W3C Z-X'-Y'' angles
export function rotation(alpha, beta, gamma) {
  const cA = Math.cos(alpha * D), sA = Math.sin(alpha * D), cB = Math.cos(beta * D), sB = Math.sin(beta * D), cG = Math.cos(gamma * D), sG = Math.sin(gamma * D);
  return [
    [cA * cG - sA * sB * sG, -sA * cB, cA * sG + sA * sB * cG],
    [sA * cG + cA * sB * sG, cA * cB, sA * sG - cA * sB * cG],
    [-cB * sG, sB, cB * cG],
  ];
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export class Attitude {
  constructor(grip = 'portrait') { this.grip = grip; this.up0 = null; this.prev = null; this.yaw = 0; this.edge = 0; this.pitch = 0; }
  // nose of the "board" in device axes. portrait: top of the phone. landscape (top of the phone to the left): right side of the phone
  calibrate() { if (!this.R) return false; this.up0 = [...this.R[2]]; this.yaw = 0; this._basis(); this._angles(); return true; }
  // handheld (the phone is also the screen): forward is where the player looks, i.e. into the screen, or its top edge when it lies flat.
  // Turning it like a steering wheel and rolling it sideways both count as edge; `screen` is the page rotation in degrees.
  screenUp(screen = 0) { const a = screen * D; return [Math.sin(a), Math.cos(a), 0]; }
  _basis() {
    const u = this.up0; let f = this.grip === 'landscape' ? [1, 0, 0] : [0, 1, 0];
    if (this.grip === 'handheld') { f = this.screenUp(this.screen); f[2] = -1; }
    const k = dot(f, u); f = f.map((c, i) => c - k * u[i]); const l = Math.hypot(...f) || 1; this.f = f.map((c) => c / l);
    const g = this.f; this.r = [g[1] * u[2] - g[2] * u[1], g[2] * u[0] - g[0] * u[2], g[0] * u[1] - g[1] * u[0]];   // f x up = right
  }
  _angles() { const u = this.R[2], r = dot(u, this.r), n = dot(u, this.f), z = dot(u, this.up0); this.edge = Math.atan2(-r, z); this.pitch = Math.atan2(-n, Math.hypot(r, z)); }
  // How far to turn the picture back so the horizon stays level. Based on the steering angle measured from the calibrated pose, so
  // nodding the phone does not turn the picture; fades out for phones held flat, where there is no horizon to line up with.
  screenRoll() {
    if (!this.R || !this.up0) return 0;
    const up = Math.hypot(this.up0[0], this.up0[1]), lean = Math.atan2(up, this.up0[2]) / D, t = Math.min(1, Math.max(0, (lean - 25) / 30));
    return this.edge / Math.max(up, 0.3) * t * t * (3 - 2 * t);
  }
  push(alpha, beta, gamma) {
    const R = this.R = rotation(alpha || 0, beta, gamma);
    if (this.prev) {                                         // rotation about the vertical since the last sample
      const P = this.prev, m = (i, j) => dot(R[i], P[j]), d = 2 * Math.atan2(m(1, 0) - m(0, 1), 1 + m(0, 0) + m(1, 1) + m(2, 2));
      if (Math.abs(d) < 1) this.yaw -= d;
    }
    this.prev = R;
    if (!this.up0) this.calibrate(); else this._angles();
  }
}
