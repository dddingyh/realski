// Snowboard dynamics (DOM-free). SI units, radians. See docs/PHYSICS.md.
// Sign conventions: heading 0 = straight down (-z), + = to the right. edge + = right edge in the snow. pitch + = weight on the nose.
import { clamp, smooth } from './terrain.js';
const D = Math.PI / 180, G = 9.81;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export const SNOW = {
  groomed: { name: '压雪', strength: 1.35, mu: 0.035 },
  powder: { name: '软雪', strength: 0.95, mu: 0.07 },
  ice: { name: '冰面', strength: 0.5, mu: 0.02 },
};
export const DEFAULTS = {
  mass: 75, inertia: 3.2,       // kg, yaw inertia of rider + board kg m2
  effEdge: 1.2,                 // m, effective edge length
  sidecut: 8,                   // m, sidecut radius
  baseBite: 4 * D,              // sideways friction angle of a flat base
  cdaUpright: 0.5, cdaTuck: 0.32, rho: 1.1,
  maxAngulation: 35 * D,        // how far the board may be tilted beyond the rider's balance line
  maxEdge: 68 * D, edgeRate: 300 * D,
  twistK: 110, twistMax: 65,    // N m, rider twisting the board (phone yaw)
  assist: 0.35,                 // 0..1 rider steering into the turn that the edge asks for
  guard: true,                  // rider keeps the board flat while it still slides sideways onto the new edge (off = you can catch an edge)
  falls: true,
};
const NS = 13;                  // contact stations

export class BoardSim {
  constructor(terrain, { snow = 'groomed', params = {} } = {}) {
    this.t = terrain; this.p = { ...DEFAULTS, ...params }; this.snow = { ...SNOW[snow] };
    this.input = { edge: 0, pitch: 0, twist: 0 };
    this.reset();
  }
  reset({ x = this.t.center(0), z = 0, heading = 0, speed = 0 } = {}) {
    this.heading = heading; this.yawRate = 0; this.edge = 0; this.pitch = 0; this.lean = 0; this.switch = 1;
    this.pos = [x, this.t.height(x, z), z];
    const n = this.t.normal(x, z), f = this._axes(n).f;
    this.vel = f.map((c) => c * speed);
    this.air = false; this.airTime = 0; this.fallen = 0; this.catchT = 0; this.time = 0; this.acc = 0; this.dist = 0;
    this.events = []; this.out = { load: 1, slip: 0, fwd: speed, latG: 0, gripUse: 0, spray: 0, n };
  }
  _axes(n) {
    const h = [Math.sin(this.heading), 0, -Math.cos(this.heading)], k = dot(h, n);
    const f = norm([h[0] - n[0] * k, -n[1] * k, h[2] - n[2] * k]);
    return { f, r: cross(f, n) };
  }
  get speed() { return Math.hypot(...this.vel); }
  update(dt) { this.acc = Math.min(this.acc + dt, 0.1); const h = 1 / 500; while (this.acc >= h) { this.step(h); this.acc -= h; } }

  fall(why) { if (this.fallen > 0) return; this.fallen = 1e-6; this.yawRate *= 0.3; this.events.push({ type: 'fall', why }); }

  step(dt) {
    const { p, t, input } = this; this.time += dt;
    const [x, , z] = this.pos, n = t.normal(x, z), { f, r } = this._axes(n);
    let vf = dot(this.vel, f), vr = dot(this.vel, r); const v = this.speed;

    if (this.fallen > 0) return this._tumble(dt, n);
    if (this.air) return this._fly(dt);

    // Riding switch: keep "tilt right = go right on screen". Only swap while the board is nearly flat.
    if (this.switch * vf < -1.5 && Math.abs(vf) > 1.5 * Math.abs(vr) && Math.abs(this.edge) < 8 * D) this.switch *= -1;
    const sw = this.switch;

    // Normal load: gravity plus terrain curvature
    const an = G * n[1] + n[1] * t.curveAccel(x, z, this.vel[0], this.vel[2]);
    if (an < 0 && v > 3) { this.air = true; this.airTime = 0; this.out.load = 0; this.events.push({ type: 'takeoff' }); return this._fly(dt); }
    const N = clamp(an, 0.05 * G, 4 * G);                       // per unit mass

    // Rider: board tilt follows the command, but only within reach of the balance line
    let cmd = clamp(sw * input.edge, -p.maxEdge, p.maxEdge);
    const reach = this.lean * cmd < 0 ? Math.max(12 * D, p.maxAngulation - Math.abs(this.lean)) : p.maxAngulation + Math.abs(this.lean);
    cmd = clamp(cmd, -reach, reach);
    // Edge change while sideways: flatten first, pivot, then set the new edge
    if (p.guard) { const onto = smooth(0.8, 1.8, this.out.slip * Math.sign(cmd)); cmd = clamp(cmd, -(1 - onto) * p.maxEdge - 2 * D, (1 - onto) * p.maxEdge + 2 * D); }
    // Standing still you cannot stand on the downhill edge: the board goes flat instead
    const wrong = this.lean * cmd < 0 ? smooth(0.03, 0.1, Math.abs(this.lean)) * (1 - smooth(2, 4, v)) : 0;
    cmd *= 1 - wrong;
    this.edge += clamp((cmd - this.edge) * 18, -p.edgeRate, p.edgeRate) * dt;
    this.pitch += (clamp(sw * input.pitch, -30 * D, 30 * D) - this.pitch) * 10 * dt;
    const th = this.edge, ath = Math.abs(th), sg = Math.sign(th) || 1, press = this.pitch / (30 * D);   // -1..1

    // Edge line in the snow is an arc: radius = sidecut * cos(edge) (flat board: no arc)
    const kappa = sg * smooth(2 * D, 9 * D, ath) / (p.sidecut * Math.cos(ath));
    const off = t.offPiste(x, z), S = off > 0 ? Math.min(this.snow.strength, 0.95) : this.snow.strength;
    let mu = this.snow.mu + 0.02 * Math.sin(ath) + 0.05 * Math.max(0, -press) + 0.12 * smooth(0, 3, off);
    const slow = 1 - smooth(2.5, 5, v);

    // The rider's centre of mass sits over the centre of pressure; lever arms are measured from there.
    const xc = 0.25 * press * p.effEdge / 2, V0 = 0.12 - 0.05 * slow;   // V0: slip scale of the regularised friction
    let Fx = 0, Fr = 0, Tq = 0, cap = 0, slipSum = 0, diss = 0;
    for (let i = 0; i < NS; i++) {
      const u = (i / (NS - 1)) * 2 - 1, s = u * p.effEdge / 2;
      const w = (1 + 0.75 * press * u) / NS;
      // pressing one foot at low speed releases that end's edge, so it drops towards the fall line
      const thI = ath * (1 - 0.95 * slow * clamp(press * u * 2.5, 0, 1));
      const a = kappa * s, ca = Math.cos(a), sa = Math.sin(a), vri = vr + this.yawRate * (s - xc);
      const lon = ca * vf + sa * vri, lat = -sa * vf + ca * vri;
      // Holding limit: the snow platform supports a load up to tan(edge angle + base friction angle), capped by snow strength.
      // Sliding towards the engaged edge digs it in (that is how an edge is caught).
      const bite = Math.min(Math.tan(Math.min(thI + p.baseBite, 80 * D)), S);
      const dig = lat * sg > 0 ? smooth(4 * D, 10 * D, thI) * smooth(0.5, 1.5, Math.abs(lat)) : 0;
      const c = bite + (Math.max(S, bite) - bite) * dig;
      const fl = -N * w * c * lat / Math.hypot(lat, V0), fo = -N * w * mu * lon / Math.hypot(lon, 0.05);
      Fx += ca * fo - sa * fl; const fr = sa * fo + ca * fl; Fr += fr; Tq += fr * (s - xc);
      cap += w * c * N; slipSum += w * lat; diss += Math.abs(fl * lat);
    }
    Tq *= p.mass;

    // Rider torque: phone twist, plus steering help into the turn the edge asks for
    let rider = clamp(p.twistK * input.twist, -p.twistMax, p.twistMax);
    if (p.assist > 0) {
      const dir = sw, want = clamp(sw * input.edge, -50 * D, 50 * D), wa = Math.abs(want);
      // stop steering once the board already points well inside the direction of travel
      const inside = Math.atan2(-vr * Math.sign(want), Math.abs(vf)), ease = 1 - smooth(18 * D, 42 * D, inside);
      const target = ease * dir * Math.sign(want) * smooth(3 * D, 12 * D, wa) * Math.max(v, 3.5 * slow) / (p.sidecut * Math.cos(wa));
      if (wa > 3 * D) rider += clamp(p.assist * 160 * (clamp(target, -2.5, 2.5) - this.yawRate), -70, 70);
    }
    this.yawRate += (Tq + rider - 1.5 * this.yawRate) / p.inertia * dt;

    const cda = press > 0 ? p.cdaUpright + (p.cdaTuck - p.cdaUpright) * press : p.cdaUpright;
    const drag = 0.5 * p.rho * cda / p.mass * v;
    const gf = -G * f[1], gr = -G * r[1];
    vf += (gf + Fx - drag * vf) * dt; vr += (gr + Fr - drag * vr) * dt;

    const ratio = Fr / N;
    this.lean += (Math.atan(ratio) - this.lean) * Math.min(1, dt / 0.12);     // rider stays in line with the resultant force
    const o = this.out; o.load = N / G; o.slip = slipSum; o.fwd = vf; o.latG = Fr / G; o.gripUse = Math.abs(Fr) / Math.max(cap, 1e-3); o.spray = diss; o.n = n;

    // Catching an edge: sliding sideways onto the engaged edge
    const into = slipSum * sg;
    if (into > 2.2 && ath > 9 * D) this.catchT += dt; else this.catchT = Math.max(0, this.catchT - dt * 2);
    if (p.falls && this.catchT > 0.1) { this.catchT = 0; this.fall('edge'); }

    this.vel = [0, 1, 2].map((i) => f[i] * vf + r[i] * vr);
    this.heading += this.yawRate * dt;
    this._move(dt);
    this.pos[1] = t.height(this.pos[0], this.pos[2]);
    if (p.falls) for (const q of this._near()) if (Math.hypot(q.x - this.pos[0], q.z - this.pos[2]) < q.r + 0.35 && v > 1.5) { this.vel = this.vel.map((c) => c * -0.15); this.fall('tree'); break; }
  }
  _near() {
    const k = Math.round(this.pos[2] / 5);
    if (k !== this._nk) { this._nk = k; this._nl = this.t.trees.filter((q) => Math.abs(q.z - this.pos[2]) < 9); }
    return this._nl;
  }
  _move(dt) { const b = [...this.pos]; for (let i = 0; i < 3; i++) this.pos[i] += this.vel[i] * dt; this.dist += Math.hypot(this.pos[0] - b[0], this.pos[2] - b[2]); }
  _fly(dt) {
    const { p, t, input } = this; this.airTime += dt;
    const k = 0.5 * p.rho * p.cdaUpright / p.mass * this.speed;
    this.vel = this.vel.map((c, i) => c - (k * c + (i === 1 ? G : 0)) * dt);
    this.yawRate += clamp(p.twistK * input.twist, -20, 20) / p.inertia * dt;
    this.edge += (clamp(this.switch * input.edge, -35 * D, 35 * D) - this.edge) * 8 * dt; this.lean *= 1 - 3 * dt;
    this.heading += this.yawRate * dt; this._move(dt);
    this.out.load = 0; this.out.spray = 0; this.out.gripUse = 0; this.out.latG = 0; this.out.slip = 0;
    const h = t.height(this.pos[0], this.pos[2]);
    if (this.pos[1] <= h) {
      const n = t.normal(this.pos[0], this.pos[2]), into = -dot(this.vel, n);
      this.vel = this.vel.map((c, i) => c + n[i] * into); this.pos[1] = h; this.air = false;
      if (this.airTime > 0.15) this.events.push({ type: 'land', impact: into, time: this.airTime });
      if (p.falls && into > 7) this.fall('landing');
    }
  }
  _tumble(dt, n) {
    this.fallen += dt; const v = this.speed;
    const gt = [0, 1, 2].map((i) => (i === 1 ? -G : 0) + G * n[1] * n[i]), mu = 0.75 * G * n[1];
    this.vel = this.vel.map((c, i) => c + (gt[i] - mu * c / Math.max(v, 0.3)) * dt);
    this.heading += this.yawRate * dt; this.yawRate *= 1 - dt; this.edge *= 1 - 4 * dt; this.lean *= 1 - 4 * dt;
    this.out.spray = v; this.out.gripUse = 0; this.out.latG = 0; this.out.slip = 0;
    this._move(dt); this.pos[1] = this.t.height(this.pos[0], this.pos[2]);
    if (this.fallen > 1.6 && v < 1.2 || this.fallen > 5) {
      if (this.t.offPiste(this.pos[0], this.pos[2]) > 2) { this.pos[0] = this.t.center(-this.pos[2]); this.pos[1] = this.t.height(this.pos[0], this.pos[2]); }
      this.fallen = 0; this.vel = [0, 0, 0]; this.heading = 0; this.yawRate = 0; this.switch = 1; this.edge = this.lean = 0; this.events.push({ type: 'up' });
    }
  }
  // what the board is doing, for HUD and sound
  mode() {
    if (this.fallen > 0) return 'fall'; if (this.air) return 'air'; if (this.speed < 0.4) return 'stop';
    const a = Math.atan2(Math.abs(this.out.slip), Math.abs(this.out.fwd)) / D, e = Math.abs(this.edge) / D;
    if (a > 50) return 'side'; if (a > 7) return 'skid'; return e > 9 ? 'carve' : 'flat';
  }
}
