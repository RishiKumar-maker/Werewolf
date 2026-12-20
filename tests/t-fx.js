// Effects: 2s point rays that follow the fingertip, the Sheriff shot, shake, lightning, timers (avatars are real animators on plain bones).
import * as THREE from 'three';
import { ok, eq, test } from './harness.js';
import { createFx } from '../js/scene/fx.js';
import { seatFrame, headWorld } from '../js/scene/avatar.js';
import { createAnimator, BONES, ORDERS } from '../js/scene/anim.js';

function fakeAvatar(slot) { // the real animator on plain bone objects: same aim, same fingertip as the scene avatar
  const bones = Object.fromEntries(BONES.map((b) => [b, { rotation: { x: 0, y: 0, z: 0, order: ORDERS[b] } }]));
  const anim = createAnimator(bones, { seed: slot + 1, frame: seatFrame(slot) });
  return {
    slot, group: { visible: true }, update: (dt) => anim.update(dt), pointRay: () => anim.pointRay(),
    play: (n, o = {}) => anim.play(n, { ...o, target: typeof o.target === 'number' ? headWorld(o.target) : o.target }),
    get name() { return anim.name; },
  };
}
function mk() {
  const scene = new THREE.Scene();
  const list = [...Array(8).keys()].map(fakeAvatar);
  const log = { flash: [], cues: [] };
  const table = { group: new THREE.Group() };
  const fx = createFx({ scene, avatars: { get: (s) => list[s] }, table, tex: {}, flash: (v) => log.flash.push(v) });
  fx.onCue((n) => log.cues.push(n));
  const step = (secs) => { for (let i = 0; i < Math.round(secs * 60); i++) { list.forEach((a) => a.update(1 / 60)); fx.update(1 / 60); } };
  return { fx, list, log, table, step };
}
const endOf = (pr) => { const m = pr.mesh, psi = m.rotation.y, eps = -m.rotation.x; return { x: m.position.x + Math.sin(psi) * Math.cos(eps) * m.scale.z, y: m.position.y + Math.sin(eps) * m.scale.z, z: m.position.z + Math.cos(psi) * Math.cos(eps) * m.scale.z }; };
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

test('fx: the point ray waits for the arm, follows the fingertip toward the target head, and ends after 2s', () => {
  const { fx, list, step } = mk(); list[1].play('point', { target: 4 }); fx.pointRay(1, 4); const r = fx.rays[1];
  step(0.2); eq(r.pr.mesh.visible, false, 'hidden while the arm is still coming up');
  step(0.8); ok(r.pr.mesh.visible && r.pr.mesh.material.opacity > 0.5, 'visible at 1s');
  const d = gap(endOf(r.pr), headWorld(4)); ok(d > 0.1 && d < 0.25, `ends just short of the target's head (${d.toFixed(3)}m)`);
  const tip = list[1].pointRay().tip; ok(gap({ x: r.pr.mesh.position.x, y: r.pr.mesh.position.y, z: r.pr.mesh.position.z }, tip) < 0.05, 'starts at the fingertip');
  step(1.2); eq([r.on, r.pr.mesh.visible], [false, false], 'gone after 2s');
});

test('fx: rays are independent per seat, stop when the clip changes, and ignore bad targets', () => {
  const { fx, list, step } = mk(); list[0].play('point', { target: 3 }); list[5].play('point', { target: 1 }); fx.pointRay(0, 3); fx.pointRay(5, 1); fx.pointRay(2, -1);
  step(1); eq([fx.rays[0].pr.mesh.visible, fx.rays[5].pr.mesh.visible, fx.rays[2].on], [true, true, false], 'two rays at once, none for a missing target');
  ok(gap(endOf(fx.rays[0].pr), headWorld(3)) < 0.25 && gap(endOf(fx.rays[5].pr), headWorld(1)) < 0.25, 'each ray ends at its own target');
  list[0].play('nod'); step(0.05); eq([fx.rays[0].pr.mesh.visible, fx.rays[5].pr.mesh.visible], [false, true], 'another clip ends that ray only');
  list[5].group.visible = false; step(0.05); eq(fx.rays[5].on, false, 'a hidden avatar loses its ray');
});

test('fx: Sheriff shot raises the arm, then flash + beam + jolt at 0.45s, and a gasp from the target', () => {
  const { fx, list, log, table, step } = mk(); fx.shot(0, 4); eq(list[0].name, 'shoot', 'shooter plays shoot');
  step(0.3); eq([fx.muzzle.visible, fx.beam.mesh.visible, log.flash.length], [false, false, 0], 'nothing before the recoil');
  step(0.2); eq([fx.muzzle.visible, fx.beam.mesh.visible, log.flash, log.cues, list[4].name], [true, true, [0.5], ['shot'], 'gasp'], 'muzzle flash, beam, room flash, cue, gasp');
  ok(gap(endOf(fx.beam), headWorld(4)) < 0.05, 'the beam reaches the target'); ok(Math.abs(table.group.position.x) + Math.abs(table.group.position.z) > 0, 'the table jolts');
  step(0.5); eq([fx.muzzle.visible, fx.beam.mesh.visible, table.group.position.x, table.group.position.z], [false, false, 0, 0], 'all gone, table back exactly in place');
  fx.shot(0, -1); fx.shot(9, 2); step(1); eq(log.cues, ['shot'], 'bad arguments do nothing');
});

test('fx: slam shakes the table, reduced motion does not; lightning flashes and cues thunder', () => {
  const { fx, log, table, step } = mk(); fx.slam(); step(0.1); ok(Math.abs(table.group.position.x) + Math.abs(table.group.position.z) > 0, 'table moves'); ok(Math.abs(table.group.position.x) <= 0.006, 'only slightly');
  step(0.3); eq([table.group.position.x, table.group.position.z], [0, 0], 'settles');
  fx.setReduced(true); fx.slam(); fx.shake(); step(0.1); eq([table.group.position.x, table.group.position.z], [0, 0], 'no shake with reduced motion'); eq(log.cues, ['slam', 'slam'], 'the cue still fires');
  fx.lightning(); eq([log.flash, log.cues[2]], [[1], 'thunder'], 'lightning');
});

test('fx: after() runs in order once, clear() drops timers, rays and effects', () => {
  const { fx, list, step } = mk(); const seen = [];
  fx.after(0.2, () => seen.push('b')); fx.after(0.1, () => seen.push('a')); fx.after(5, () => seen.push('late'));
  step(0.05); eq(seen, [], 'not yet'); step(0.2); eq(seen, ['a', 'b'], 'in time order, once'); step(0.5); eq(seen, ['a', 'b'], 'never repeated');
  list[2].play('point', { target: 6 }); fx.pointRay(2, 6); fx.shake(); step(0.7); fx.clear(); step(0.1);
  eq([fx.rays[2].on, fx.rays[2].pr.mesh.visible, fx.beam.mesh.visible, fx.muzzle.visible], [false, false, false, false], 'everything hidden'); step(6); eq(seen, ['a', 'b'], 'the late timer was dropped');
});
