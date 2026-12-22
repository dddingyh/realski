// Rest skeleton shared by the mesh builder (tools/build_rider.mjs) and the game. Metres, y up, facing +z, wearer's left = +x.
const c = Math.cos(0.6), s = Math.sin(0.6);
export const ARM_DIR = [c, -s, 0], THIGH = 0.45, SHIN = 0.45, UARM = 0.29, FARM = 0.27;
const arm = (k) => { const sh = [0.185 * k, 1.44, -0.01], el = [sh[0] + c * UARM * k, sh[1] - s * UARM, -0.01], wr = [el[0] + c * FARM * k, el[1] - s * FARM, -0.01]; return [sh, el, wr]; };
// legs apart in the rest pose, so the trouser legs are separate volumes
export const LEG_DIR = [0.31, -Math.sqrt(1 - 0.31 ** 2), 0];
const leg = (k) => { const S = k > 0 ? 'L' : 'R', p = (d) => [(0.095 + LEG_DIR[0] * d) * k, 1.0 + LEG_DIR[1] * d, 0]; return [['thigh' + S, p(0)], ['shin' + S, p(THIGH)], ['foot' + S, p(THIGH + SHIN)]]; };
const L = arm(1), R = arm(-1);
export const BONES = [
  ['pelvis', [0, 1.0, 0]], ['spine', [0, 1.13, 0]], ['chest', [0, 1.28, 0]], ['head', [0, 1.55, 0]],
  ['uarmL', L[0]], ['farmL', L[1]], ['handL', L[2]], ['uarmR', R[0]], ['farmR', R[1]], ['handR', R[2]],
...leg(1), ...leg(-1),
];
export const B = Object.fromEntries(BONES.map(([n], i) => [n, i])), REST = Object.fromEntries(BONES);

// Cartoon proportions: about three heads tall, short limbs, big hands and feet
const TL = [0.27, -Math.sqrt(1 - 0.27 ** 2), 0], TA = [Math.cos(0.62), -Math.sin(0.62), 0], T = { THIGH: 0.275, SHIN: 0.265, UARM: 0.19, FARM: 0.175 }, add = (p, d, k, l) => [p[0] + d[0] * l * k, p[1] + d[1] * l, p[2]];
const tb = [['pelvis', [0, 0.665, 0]], ['spine', [0, 0.76, 0]], ['chest', [0, 0.86, 0]], ['head', [0, 1.07, 0]]];
for (const [S, k] of [['L', 1], ['R', -1]]) { const a = [0.165 * k, 1.0, 0], b = add(a, TA, k, T.UARM), c = add(b, TA, k, T.FARM); tb.push(['uarm' + S, a], ['farm' + S, b], ['hand' + S, c]); }
for (const [S, k] of [['L', 1], ['R', -1]]) { const a = [0.105 * k, 0.645, 0], b = add(a, TL, k, T.THIGH), c = add(b, TL, k, T.SHIN); tb.push(['thigh' + S, a], ['shin' + S, b], ['foot' + S, c]); }
export const TOON = { ...T, BONES: tb, B: Object.fromEntries(tb.map(([n], i) => [n, i])), REST: Object.fromEntries(tb), ARM_DIR: TA, LEG_DIR: TL, file: 'rider_toon.bin', stance: 0.2, leg: 0.655, arm: 0.72, board: [1.12, 1, 0.84] };
export const REAL = { THIGH, SHIN, UARM, FARM, BONES, B, REST, ARM_DIR, LEG_DIR, file: 'rider.bin', stance: 0.26, leg: 1, arm: 1, board: [1, 1, 1] };
