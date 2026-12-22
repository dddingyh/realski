// Articulated rider made of simple solids, posed by inverse kinematics from the physical state.
import * as THREE from '../../vendor/three/three.module.min.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Y = V(0, 1, 0);
const THIGH = 0.45, SHIN = 0.45, UARM = 0.29, FARM = 0.27;
const mat = (c, r = 0.8) => new THREE.MeshStandardMaterial({ color: c, roughness: r });

export function makeRider(scene) {
  const g = new THREE.Group(); scene.add(g);
  const M = { jacket: mat(0xd8432b), pants: mat(0x27364a), skin: mat(0xd9a07c, 0.6), dark: mat(0x15191f, 0.6), helmet: mat(0xf1efe8, 0.35), lens: new THREE.MeshStandardMaterial({ color: 0xe08a2e, roughness: 0.12, metalness: 0.6 }) };
  const add = (geo, m, parent = g) => { const o = new THREE.Mesh(geo, m); o.castShadow = true; parent.add(o); return o; };
  const limb = (r0, r1, len, m) => {                        // tapered, rounded; origin at the start, along +y
    const pts = []; for (let i = 0; i <= 6; i++) { const a = -Math.PI / 2 + i / 6 * Math.PI / 2; pts.push(new THREE.Vector2(Math.cos(a) * r0, Math.sin(a) * r0)); }
    for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI / 2; pts.push(new THREE.Vector2(Math.cos(a) * r1, len + Math.sin(a) * r1)); }
    return add(new THREE.LatheGeometry(pts, 14), m);
  };
  // board: rounded outline with sidecut, nose along +z in its own frame (x = right)
  const board = new THREE.Group(); g.add(board);
  { const s = new THREE.Shape(), L = 0.78, pts = []; for (let i = 0; i <= 40; i++) { const u = i / 40 * 2 - 1, y = u * L, e = Math.max(0, Math.abs(y) - 0.6) / 0.18; pts.push([(0.125 + 0.36 * 0.0625 * Math.min(1, Math.abs(y) / 0.6) ** 2) * Math.sqrt(Math.max(0, 1 - e * e)), y]); }
    pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); [...pts].reverse().forEach(([x, y]) => s.lineTo(-x, y));
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.014, bevelEnabled: false, steps: 1, curveSegments: 4 }); geo.rotateX(Math.PI / 2);   // shape y -> +z, thickness -> -y
    const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const e = Math.max(0, Math.abs(p.getZ(i)) - 0.56); p.setY(i, p.getY(i) + 0.014 + e * e * 2); } geo.computeVertexNormals();
    add(geo, [mat(0x1b8f9e, 0.35), mat(0x0d3f4a, 0.4)], board);
    for (const z of [0.26, -0.26]) { const b = add(new THREE.BoxGeometry(0.25, 0.03, 0.11), M.dark, board); b.position.set(0, 0.03, z); } }
  const legs = [0, 1].map(() => ({ shin: limb(0.062, 0.075, SHIN, M.pants), thigh: limb(0.08, 0.1, THIGH, M.pants), boot: add(new THREE.CapsuleGeometry(0.06, 0.17, 4, 10), M.dark) }));
  const arms = [0, 1].map(() => ({ up: limb(0.062, 0.052, UARM, M.jacket), fore: limb(0.052, 0.042, FARM, M.jacket), hand: add(new THREE.SphereGeometry(0.055, 12, 10), M.dark) }));
  const torso = new THREE.Group(); g.add(torso);             // y up, z = chest direction
  { const pts = [[0, -0.14], [0.165, -0.14], [0.175, -0.05], [0.155, 0.1], [0.175, 0.3], [0.17, 0.4], [0.11, 0.48], [0.055, 0.51], [0, 0.52]].map(([x, y]) => new THREE.Vector2(x, y));
    const t = add(new THREE.LatheGeometry(pts, 20), M.jacket, torso); t.scale.set(1.12, 1, 0.78);
    const pack = add(new THREE.BoxGeometry(0.24, 0.32, 0.1), M.pants, torso); pack.position.set(0, 0.24, -0.16);
    limb(0.05, 0.05, 0.08, M.skin).position.set(0, 0.49, 0); torso.add(g.children[g.children.length - 1]); }
  const head = new THREE.Group(); g.add(head);
  { const f = add(new THREE.SphereGeometry(0.098, 18, 14), M.skin, head); f.scale.set(0.9, 1.15, 0.98); f.position.y = 0.1;
    const h = add(new THREE.SphereGeometry(0.125, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), M.helmet, head); h.position.set(0, 0.125, -0.012); h.scale.set(0.95, 1.05, 1.08);
    const l = add(new THREE.CylinderGeometry(0.108, 0.104, 0.07, 18, 1, false, -1, 2), M.lens, head); l.position.set(0, 0.112, 0.008); }

  const place = (o, a, b) => { o.position.copy(a); o.quaternion.setFromUnitVectors(Y, b.clone().sub(a).normalize()); };
  const basis = (o, x, y, z) => o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  function bend(a, b, l1, l2, pole) {                        // joint position of a two-bone chain, b pulled in if out of reach
    const d = b.clone().sub(a); let L = d.length(); if (L > (l1 + l2) * 0.995) { L = (l1 + l2) * 0.995; } d.normalize();
    const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), p = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
    return [a.clone().addScaledVector(d, x).addScaledVector(p, h), a.clone().addScaledVector(d, L)];
  }
  const st = { t: 0, roll: 0, up: 0, edge: 0, press: 0, sway: 0, crouch: 0.78, lean: 0, wind: 0, face: 1, k: 0 };
  // s: BoardSim, face: +1 regular (chest to the right), -1 goofy
  function update(s, dt, face) {
    const n = V(...s.t.normal(s.pos[0], s.pos[2])), ax = s._axes(n.toArray()), F = V(...ax.f), R = V(...ax.r), P = V(...s.pos);
    const ease = (k) => 1 - Math.exp(-dt / k), fell = s.fallen > 0;
    st.k += ((fell ? 1 : 0) - st.k) * ease(0.15);
    // Body language is deliberately larger than the physics needs: stand tall between turns, sink deep into them.
    st.t += dt; st.edge += (s.edge - st.edge) * ease(0.09); st.press += (s.pitch * 180 / Math.PI / 30 - st.press) * ease(0.1);
    const deep = Math.min(1, Math.abs(st.edge) / 0.85), moving = Math.min(1, s.speed / 5), shaky = fell ? 0 : Math.max(0, (s.unstable - 0.2) / 0.8), wob = Math.sin(st.t * 11) * shaky;
    const tall = s.air ? 0.5 : 0.86 - 0.36 * deep * (0.4 + 0.6 * moving) - 0.12 * Math.max(0, s.out.load - 1) - 0.09 * Math.abs(st.press) - 0.004 * s.speed;
    st.crouch += (Math.min(0.86, Math.max(0.42, tall)) - st.crouch) * ease(0.1);
    st.wind += (Math.max(-1, Math.min(1, s.input.twist + s.yawRate * 0.15)) - st.wind) * ease(0.15);
    const e = s.edge, bUp = n.clone().multiplyScalar(Math.cos(e)).addScaledVector(R, Math.sin(e)), bR = R.clone().multiplyScalar(Math.cos(e)).addScaledVector(n, -Math.sin(e));
    const base = P.clone().addScaledVector(n, 0.135 * Math.abs(Math.sin(e)) + 0.01);
    if (fell) base.addScaledVector(n, 0.12 * st.k);
    board.position.copy(base); const X = V().crossVectors(bUp, F); basis(board, X, bUp, F);   // x = up cross forward (left), symmetric shape
    st.lean += (Math.max(-1.12, Math.min(1.12, s.lean * (1 + 0.3 * moving))) - st.lean) * ease(0.05);
    const lean = st.lean + wob * 0.16, up = n.clone().multiplyScalar(Math.cos(lean)).addScaledVector(R, Math.sin(lean));
    st.roll = fell ? st.roll + Math.min(7, s.speed) * 0.55 * dt : 0;
    if (st.k > 0.01) up.multiplyScalar(1 - st.k).addScaledVector(R, -face * st.k * Math.cos(st.roll)).addScaledVector(F, st.k * Math.sin(st.roll)).addScaledVector(n, 0.12 * st.k).normalize();   // down on the snow, spinning as it slides
    const press = st.press, H = base.clone().addScaledVector(up, st.crouch + 0.05).addScaledVector(F, press * 0.27 + Math.cos(st.t * 8) * shaky * 0.09).addScaledVector(R, -face * 0.06);
    if (st.k > 0.01) H.y = Math.max(H.y, s.t.height(H.x, H.z) + 0.16);
    const nose = F.clone().multiplyScalar(s.switch);
    const tUp = up.clone().addScaledVector(Y, 0.45 * (1 - st.k)).addScaledVector(R, face * (0.24 + 0.22 * deep) + wob * 0.45).addScaledVector(F, press * 0.3).addScaledVector(nose, 0.1).normalize();
    const chest = R.clone().multiplyScalar(face * 0.8).addScaledVector(nose, 0.62 + 0.55 * st.wind * face + 0.25 * deep).addScaledVector(R, st.wind * 0.5); chest.addScaledVector(tUp, -chest.dot(tUp)).normalize();
    const side = V().crossVectors(tUp, chest).normalize();   // wearer's left
    torso.position.copy(H); basis(torso, side, tUp, chest);
    const neck = H.clone().addScaledVector(tUp, 0.53), look = nose.clone().addScaledVector(chest, 0.25), hUp = tUp.clone().addScaledVector(Y, 0.6).normalize(); look.addScaledVector(hUp, -look.dot(hUp)).normalize();
    head.position.copy(neck); basis(head, V().crossVectors(hUp, look), hUp, look);
    const lead = side.dot(F) > 0 ? 1 : -1;
    legs.forEach((l, i) => {
      const w = i ? -1 : 1, foot = base.clone().addScaledVector(F, 0.26 * w).addScaledVector(bUp, 0.1), hip = H.clone().addScaledVector(side, 0.09 * w * lead).addScaledVector(tUp, -0.06);
      const [knee, end] = bend(foot, hip, SHIN, THIGH, R.clone().multiplyScalar(face).addScaledVector(F, 0.35 * w));
      place(l.shin, foot, knee); place(l.thigh, knee, end); l.boot.position.copy(foot).addScaledVector(bUp, -0.03).addScaledVector(bR, face * 0.02); l.boot.quaternion.setFromUnitVectors(Y, bR);
    });
    const spread = 0.46 + 0.14 * deep + (s.air ? 0.12 : 0) + 0.1 * shaky, inner = Math.sign(st.edge) || 1, flail = Math.max(shaky, st.k * Math.min(1, s.speed / 3));
    arms.forEach((a, i) => {
      const w = i ? -1 : 1, sh = H.clone().addScaledVector(tUp, 0.4).addScaledVector(side, 0.2 * w);
      const hand = sh.clone().addScaledVector(side, spread * 0.8 * w).addScaledVector(chest, 0.16 + 0.26 * st.wind * w).addScaledVector(tUp, -0.16 + 0.25 * st.k);
      // inside hand reaches for the snow, outside hand comes up for balance; arms windmill when balance goes
      const inside = side.dot(R) * w * inner; hand.addScaledVector(Y, -0.42 * deep * moving * inside);
      hand.addScaledVector(tUp, 0.4 * flail * Math.sin(st.t * 13 + i * 2.6)).addScaledVector(chest, 0.3 * flail * Math.cos(st.t * 13 + i * 2.6));
      hand.y = Math.max(hand.y, s.t.height(hand.x, hand.z) + 0.05);
      const [el, end] = bend(sh, hand, UARM, FARM, tUp.clone().multiplyScalar(-1).addScaledVector(chest, -0.5)); place(a.up, sh, el); place(a.fore, el, end); a.hand.position.copy(end);
    });
    return { F, R, n, P, bR, headHeight: head.position.y - s.t.height(head.position.x, head.position.z) };
  }
  return { update, group: g };
}
