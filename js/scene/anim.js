// Tiny procedural animator for the fallback avatar: 13 named clips over 8 bone groups, 0.25s crossfades,
// held poses, additive idle life, and a point/shoot aim solver. Pure math (no three), so it is testable on its own.
// Axes: avatar faces +Z, its left is +X. rotation.x > 0 leans/looks DOWN, x < 0 raises an arm FORWARD; y > 0 turns toward +X.
import { createRng } from '../engine/rng.js';

export const CLIP_NAMES = Object.freeze(['idle', 'nod', 'shake', 'shrug', 'gasp', 'thumbsUp', 'thumbsDown', 'raiseHand', 'point', 'slam', 'shoot', 'headsDown', 'slump']);
export const BONES = Object.freeze(['hips', 'spine', 'chest', 'head', 'lUpper', 'lLower', 'rUpper', 'rLower']);
export const ORDERS = Object.freeze({ hips: 'XYZ', spine: 'YXZ', chest: 'YXZ', head: 'YXZ', lUpper: 'YXZ', rUpper: 'YXZ', lLower: 'XYZ', rLower: 'XYZ' });
// bone pivots, relative to their parent bone (hips: relative to the seat point)
export const JOINTS = Object.freeze({
  hips: [0, 0.04, 0.1], spine: [0, 0, 0], chest: [0, 0.24, 0], head: [0, 0.34, 0.02],
  lUpper: [0.21, 0.26, 0], rUpper: [-0.21, 0.26, 0], lLower: [0, -0.27, 0], rLower: [0, -0.27, 0],
});
export const TIP = [0, -0.31, 0]; // hand tip in the forearm frame
export const HEAD_CENTER = [0, 0.12, 0]; // in the head frame
export const REST = Object.freeze({
  spine: { x: 0.3 }, head: { x: -0.12 }, // hands rest on the table edge (checked with fk: tip y +0.33, z +0.78)
  lUpper: { x: -1.3, z: 0.1 }, lLower: { x: -0.425 }, rUpper: { x: -1.3, z: -0.1 }, rLower: { x: -0.425 },
});

// --- tiny 3x3 matrix helpers (row-major), matching three's Euler order semantics: 'YXZ' = Ry * Rx * Rz
const mul = (a, b) => [
  a[0] * b[0] + a[1] * b[3] + a[2] * b[6], a[0] * b[1] + a[1] * b[4] + a[2] * b[7], a[0] * b[2] + a[1] * b[5] + a[2] * b[8],
  a[3] * b[0] + a[4] * b[3] + a[5] * b[6], a[3] * b[1] + a[4] * b[4] + a[5] * b[7], a[3] * b[2] + a[4] * b[5] + a[5] * b[8],
  a[6] * b[0] + a[7] * b[3] + a[8] * b[6], a[6] * b[1] + a[7] * b[4] + a[8] * b[7], a[6] * b[2] + a[7] * b[5] + a[8] * b[8],
];
const app = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const rx = (a) => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c]; };
const ry = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c]; };
const rz = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1]; };
export function euler(order, p) {
  const m = { X: rx(p.x), Y: ry(p.y), Z: rz(p.z) };
  return mul(mul(m[order[0]], m[order[1]]), m[order[2]]);
}
const wrap = (a) => ((((a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smooth = (k) => k * k * (3 - 2 * k);

// --- poses: { bone: {x,y,z} } plus an optional scalar `aim` (0..1) for point/shoot
export function fullPose(sparse = {}) {
  const p = { aim: sparse.aim || 0 };
  BONES.forEach((b) => { p[b] = { x: 0, y: 0, z: 0, ...REST[b], ...sparse[b] }; });
  return p;
}
const clonePose = (p) => { const o = { aim: p.aim }; BONES.forEach((b) => { o[b] = { ...p[b] }; }); return o; };
function lerpInto(out, a, b, k) {
  out.aim = a.aim + (b.aim - a.aim) * k;
  BONES.forEach((n) => ['x', 'y', 'z'].forEach((ax) => { out[n][ax] = a[n][ax] + (b[n][ax] - a[n][ax]) * k; }));
}

// forward kinematics in avatar space (origin = seat point)
export function fk(pose) {
  const rs = mul(euler(ORDERS.hips, pose.hips), euler(ORDERS.spine, pose.spine));
  const chest = add(JOINTS.hips, app(rs, JOINTS.chest));
  const rc = mul(rs, euler(ORDERS.chest, pose.chest));
  const head = add(chest, app(rc, JOINTS.head));
  const rh = mul(rc, euler(ORDERS.head, pose.head));
  const out = { chest, head, headCenter: add(head, app(rh, HEAD_CENTER)), arms: {} };
  ['l', 'r'].forEach((s) => {
    const shoulder = add(chest, app(rc, JOINTS[`${s}Upper`]));
    const ru = mul(rc, euler(ORDERS[`${s}Upper`], pose[`${s}Upper`]));
    const elbow = add(shoulder, app(ru, JOINTS[`${s}Lower`]));
    const rl = mul(ru, euler(ORDERS[`${s}Lower`], pose[`${s}Lower`]));
    out.arms[s] = { shoulder, elbow, tip: add(elbow, app(rl, TIP)), dir: app(rl, [0, -1, 0]) };
  });
  return out;
}
export const restHeadCenter = () => fk(fullPose()).headCenter;

// --- clips: keys are [time, sparse pose]; missing channels fall back to REST. hold = keep the last pose until another clip.
const K = (t, p = {}) => [t, p];
const REST_K = {};
const POINT = { rUpper: { x: -1.5, z: -0.05 }, rLower: { x: -0.05 }, spine: { x: 0.2 }, aim: 1 };
export const CLIPS = Object.freeze({
  idle: { dur: Infinity, keys: [K(0)] },
  nod: { dur: 1.0, keys: [K(0), K(0.2, { head: { x: 0.3 } }), K(0.4), K(0.6, { head: { x: 0.3 } }), K(0.85), K(1.0)] },
  shake: { dur: 1.2, keys: [K(0), K(0.2, { head: { y: 0.5 } }), K(0.4, { head: { y: -0.5 } }), K(0.6, { head: { y: 0.5 } }), K(0.8, { head: { y: -0.5 } }), K(1.0, { head: { y: 0 } }), K(1.2)] },
  shrug: { dur: 1.5, keys: [K(0), K(0.3, { spine: { x: 0.18 }, head: { z: 0.18, x: -0.05 }, lUpper: { x: -0.35, z: 0.55 }, lLower: { x: -1.45 }, rUpper: { x: -0.35, z: -0.55 }, rLower: { x: -1.45 } }),
    K(1.0, { spine: { x: 0.18 }, head: { z: 0.18, x: -0.05 }, lUpper: { x: -0.35, z: 0.55 }, lLower: { x: -1.45 }, rUpper: { x: -0.35, z: -0.55 }, rLower: { x: -1.45 } }), K(1.5)] },
  gasp: { dur: 1.6, keys: [K(0), K(0.2, { spine: { x: 0.1 }, head: { x: -0.4 }, lUpper: { x: -1.0, z: 0.12 }, lLower: { x: -2.3 }, rUpper: { x: -1.0, z: -0.12 }, rLower: { x: -2.3 } }),
    K(1.2, { spine: { x: 0.1 }, head: { x: -0.4 }, lUpper: { x: -1.0, z: 0.12 }, lLower: { x: -2.3 }, rUpper: { x: -1.0, z: -0.12 }, rLower: { x: -2.3 } }), K(1.6)] },
  thumbsUp: { dur: 2.0, keys: [K(0), K(0.4, { rUpper: { x: -1.9, z: -0.15 }, rLower: { x: -0.2 } }), K(1.5, { rUpper: { x: -1.9, z: -0.15 }, rLower: { x: -0.2 } }), K(2.0)] },
  thumbsDown: { dur: 2.0, keys: [K(0), K(0.4, { rUpper: { x: -1.9, z: -0.15 }, rLower: { x: -0.2, y: Math.PI } }), K(1.5, { rUpper: { x: -1.9, z: -0.15 }, rLower: { x: -0.2, y: Math.PI } }), K(2.0)] },
  raiseHand: { dur: 2.2, keys: [K(0), K(0.5, { rUpper: { x: -2.75, z: -0.3 }, rLower: { x: -0.25 }, head: { z: -0.08 } }), K(1.7, { rUpper: { x: -2.75, z: -0.3 }, rLower: { x: -0.25 }, head: { z: -0.08 } }), K(2.2)] },
  point: { dur: 2.2, keys: [K(0), K(0.5, POINT), K(1.8, POINT), K(2.2)] },
  slam: { dur: 1.5, keys: [K(0), K(0.35, { spine: { x: 0.0 }, head: { x: -0.2 }, lUpper: { x: -2.0, z: 0.2 }, lLower: { x: -0.5 }, rUpper: { x: -2.0, z: -0.2 }, rLower: { x: -0.5 } }),
    K(0.5, { spine: { x: 0.45 }, head: { x: 0.1 }, lUpper: { x: -1.175, z: 0.2 }, lLower: { x: -0.975 }, rUpper: { x: -1.175, z: -0.2 }, rLower: { x: -0.975 } }),
    K(1.1, { spine: { x: 0.45 }, head: { x: 0.1 }, lUpper: { x: -1.175, z: 0.2 }, lLower: { x: -0.975 }, rUpper: { x: -1.175, z: -0.2 }, rLower: { x: -0.975 } }), K(1.5)] },
  shoot: { dur: 1.6, keys: [K(0), K(0.35, POINT), K(0.45, { ...POINT, spine: { x: 0.12 }, head: { x: -0.35 } }), K(0.65, POINT), K(1.3, POINT), K(1.6)] },
  headsDown: { dur: 0.8, hold: true, keys: [K(0), K(0.8, { spine: { x: 0.8 }, head: { x: 0.5 }, lUpper: { x: -1.35, z: 0.1 }, lLower: { x: -1.6 }, rUpper: { x: -1.35, z: -0.1 }, rLower: { x: -1.6 } })] },
  slump: { dur: 1.4, hold: true, keys: [K(0), K(1.4, { spine: { x: 0.65, z: 0.6 }, head: { x: 0.8, z: -0.5 }, lUpper: { x: 0.2, z: 0.2 }, lLower: { x: -0.15 }, rUpper: { x: 0.1, z: -0.2 }, rLower: { x: -0.15 } })] },
});
const KEYFRAMES = Object.fromEntries(CLIP_NAMES.map((n) => [n, CLIPS[n].keys.map(([t, p]) => [t, fullPose(p)])]));

function sample(name, t, out) { // smoothstep between neighbouring keys, holds the last key
  const ks = KEYFRAMES[name];
  if (t <= ks[0][0]) { lerpInto(out, ks[0][1], ks[0][1], 0); return out; }
  for (let i = 1; i < ks.length; i++) {
    if (t <= ks[i][0]) { lerpInto(out, ks[i - 1][1], ks[i][1], smooth((t - ks[i - 1][0]) / (ks[i][0] - ks[i - 1][0]))); return out; }
  }
  lerpInto(out, ks[ks.length - 1][1], ks[ks.length - 1][1], 0);
  return out;
}

// Make the right arm point at `local` (a point in avatar space): torso yaw takes ~60% of the heading, the shoulder the rest.
export function solveAim(pose, local) {
  const p = clonePose(pose);
  Object.assign(p.rUpper, { x: POINT.rUpper.x, y: 0 });
  Object.assign(p.rLower, { x: POINT.rLower.x });
  const s0 = fk(p).arms.r.shoulder;
  p.spine.y = clamp(0.6 * Math.atan2(local.x - s0[0], local.z - s0[2]), -0.75, 0.75);
  for (let i = 0; i < 8; i++) { // aim the shoulder -> fingertip line, which is what pointRay() reports
    const a = fk(p).arms.r;
    const v = [a.tip[0] - a.shoulder[0], a.tip[1] - a.shoulder[1], a.tip[2] - a.shoulder[2]];
    const dh = wrap(Math.atan2(local.x - a.shoulder[0], local.z - a.shoulder[2]) - Math.atan2(v[0], v[2]));
    const dist = Math.hypot(local.x - a.shoulder[0], local.z - a.shoulder[2]);
    const de = Math.atan2(local.y - a.shoulder[1], dist) - Math.asin(clamp(v[1] / (Math.hypot(v[0], v[1], v[2]) || 1), -1, 1));
    p.rUpper.y += dh;
    p.rUpper.x -= de;
  }
  return p;
}

export function createAnimator(bones, { seed = 1, frame = { x: 0, y: 0, z: 0, yaw: 0 } } = {}) {
  const rng = createRng(seed * 7919 + 13);
  let pose = fullPose();
  let from = clonePose(pose);
  const tgt = fullPose();
  let name = 'idle';
  let clipT = 0, fadeT = 1, fade = 0.25, t = rng.next() * 10;
  let aimTarget = null;
  let locked = false;
  const life = { y: 0, x: 0, ty: 0, tx: 0, next: 2 };
  const toLocal = (w) => {
    const dx = w.x - frame.x, dz = w.z - frame.z, c = Math.cos(frame.yaw), s = Math.sin(frame.yaw);
    return { x: dx * c - dz * s, y: w.y - frame.y, z: dx * s + dz * c };
  };
  const toWorld = (v) => {
    const c = Math.cos(frame.yaw), s = Math.sin(frame.yaw);
    return { x: v[0] * c + v[2] * s + frame.x, y: v[1] + frame.y, z: -v[0] * s + v[2] * c + frame.z };
  };

  const api = {
    get name() { return name; },
    get time() { return clipT; },
    get pose() { return pose; },
    get held() { return !!CLIPS[name].hold && clipT >= CLIPS[name].dur; },
    get locked() { return locked; },
    setFrame(f) { frame = f; },
    lock(b) { locked = !!b; },
    play(n, opts = {}) {
      if (!CLIPS[n] || (locked && !opts.force)) return false;
      from = clonePose(pose);
      name = n;
      clipT = 0;
      fadeT = 0;
      fade = opts.fade ?? 0.25;
      aimTarget = n === 'point' || n === 'shoot' ? opts.target || null : null;
      return true;
    },
    release() { return api.play('idle'); },
    pointRay() { // world-space ray along the right forearm
      const a = fk(pose).arms.r;
      const o = toWorld(a.shoulder), tip = toWorld(a.tip);
      const d = Math.hypot(tip.x - o.x, tip.y - o.y, tip.z - o.z) || 1;
      return { origin: o, tip, dir: { x: (tip.x - o.x) / d, y: (tip.y - o.y) / d, z: (tip.z - o.z) / d } };
    },
    update(dt) {
      t += dt;
      clipT += dt;
      sample(name, clipT, tgt);
      if (aimTarget && tgt.aim > 0) { // blend the solved aim in with the clip's aim weight
        const solved = solveAim(tgt, toLocal(aimTarget));
        tgt.spine.y += (solved.spine.y - tgt.spine.y) * tgt.aim;
        tgt.rUpper.y += (solved.rUpper.y - tgt.rUpper.y) * tgt.aim;
        tgt.rUpper.x += (solved.rUpper.x - tgt.rUpper.x) * tgt.aim;
      }
      if (fadeT < fade) { fadeT = Math.min(fade, fadeT + dt); lerpInto(pose, from, tgt, smooth(fadeT / fade)); } else lerpInto(pose, tgt, tgt, 0);
      // idle life: breathing always, small random head turns while idling
      const breath = Math.sin(t * 1.7);
      const calm = name === 'idle' ? 1 : 0.5;
      life.next -= dt;
      if (life.next <= 0) { life.next = 2 + rng.next() * 3; life.ty = (rng.next() - 0.5) * 0.4; life.tx = (rng.next() - 0.5) * 0.1; }
      const k = Math.min(1, dt * 2.5);
      life.y += (name === 'idle' ? life.ty - life.y : -life.y) * k;
      life.x += (name === 'idle' ? life.tx - life.x : -life.x) * k;
      BONES.forEach((b) => {
        const r = bones[b].rotation;
        r.x = pose[b].x + (b === 'spine' ? 0.014 * breath * calm : 0) + (b === 'chest' ? 0.01 * breath * calm : 0) + (b === 'head' ? life.x : 0);
        r.y = pose[b].y + (b === 'head' ? life.y : 0);
        r.z = pose[b].z;
      });
      const c = CLIPS[name];
      if (!c.hold && c.dur !== Infinity && clipT >= c.dur) api.play('idle');
    },
  };
  BONES.forEach((b) => { bones[b].rotation.order = ORDERS[b]; });
  return api;
}
