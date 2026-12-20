// Vote tokens (7.1): covered in the tray, simultaneous reveal onto the plates, piles, counters, reduced motion, clear.
import * as THREE from 'three';
import { ok, eq, test } from './harness.js';
import { createVotes } from '../js/scene/votes.js';
import { polar, seatAngle, TABLE_Y } from '../js/scene/seats.js';
import { PLATE_R, TRAY_Y } from '../js/scene/table.js';

const run = (v, secs) => { for (let i = 0; i < Math.round(secs * 60); i++) v.update(1 / 60); };
const mk = () => { const scene = new THREE.Scene(); return { scene, v: createVotes({ scene }) }; };
const xz = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const all = (v) => [...v.tokens.values()];

test('votes: covered tokens wait on the tray ring, one per voter, face down, and pop in', () => {
  const { scene, v } = mk(); eq(v.state, 'idle', 'idle at first'); ok(scene.children.includes(v.group), 'group is in the scene');
  v.cover([0, 2, 5]); v.cover([2, 5, 9, -1]); eq([v.tokens.size, v.state], [3, 'covering'], 'three voters, invalid slots ignored, covering twice adds nothing');
  const maps = new Set(all(v).map((k) => k.mat.map)); eq(maps.size, 1, 'every token shows the same covered side (no hint who voted for whom)');
  all(v).forEach((k) => { const p = k.mesh.position; ok(Math.abs(xz(p, { x: 0, z: 0 }) - 0.27) < 1e-6 && Math.abs(p.y - (TRAY_Y + 0.006)) < 1e-6, `token ${k.slot} rests on the tray ring`); ok(k.mesh.scale.x < 0.1, 'starts tiny'); });
  run(v, 0.3); ok(all(v).every((k) => k.mode === 'wait' && k.mesh.scale.x === 1), 'popped to full size and waiting');
});

test('votes: reveal sends every token at the same moment, flips it, and lays it on the chosen plate', () => {
  const { v } = mk(); v.setLocal(0); v.cover([0, 2, 3, 5, 6]); run(v, 0.3);
  const start = all(v).map((k) => k.mesh.position.clone());
  v.reveal({ votes: [{ voter: 0, target: 3 }, { voter: 2, target: 3 }, { voter: 3, target: 6 }, { voter: 5, target: 6 }, { voter: 6, target: -1 }] });
  eq(v.state, 'revealed', 'revealed'); v.cover([0, 1, 2]); eq(v.tokens.size, 5, 'late covers are ignored after the reveal');
  run(v, 0.1); ok(all(v).every((k, i) => k.mode === 'slide' && k.mesh.position.distanceTo(start[i]) > 0.005), 'all five are already moving after 0.1s');
  run(v, 0.2); const mid = all(v).map((k) => k.mesh.position.y); ok(mid.every((y) => y > TRAY_Y + 0.03), 'tokens hop in an arc');
  run(v, 0.6);
  all(v).forEach((k) => { const c = k.key === 'skip' ? { x: 0, z: 0 } : polar(PLATE_R, k.key, 0); eq(k.mode, 'rest', `token ${k.slot} arrived`); ok(xz(k.mesh.position, c) <= 0.151, `token ${k.slot} lies on its target`); ok(k.mesh.scale.z === 1, 'flat again'); });
  eq(new Set(all(v).map((k) => k.mat.map)).size, 5, 'face up: each voter shows its own colour and number');
  eq(all(v).map((k) => k.key), [3, 3, 6, 6, 'skip'], 'keys follow the votes, skip goes to the tray');
  all(v).filter((k) => k.key !== 'skip').forEach((k) => ok(Math.abs(k.mesh.position.y - (TABLE_Y + 0.012)) < 0.02, 'on the plate height'));
  ok(Math.abs(all(v)[4].mesh.position.y - (TRAY_Y + 0.006)) < 1e-6, 'skip token lies in the tray');
  all(v).forEach((k) => ok(Math.abs(k.mesh.rotation.y - seatAngle(0)) < 1e-9, 'reads upright for the local seat'));
});

test('votes: counters pop above the plates after the slide; counts from the engine win; zero-vote nominees get one; skip only when used', () => {
  const { v } = mk(); v.reveal({ votes: [{ voter: 0, target: 3 }, { voter: 2, target: 3 }, { voter: 5, target: -1 }], counts: { 3: 4, 6: 0 }, skip: 1 });
  eq([...v.counters.keys()].sort().join(), '3,6,skip', 'counters for both nominees and for skip');
  run(v, 0.5); ok([...v.counters.values()].every((c) => !c.sprite.visible), 'hidden while the tokens travel');
  run(v, 0.4); ok([...v.counters.values()].every((c) => c.sprite.visible), 'shown once they land');
  run(v, 0.5); ok([...v.counters.values()].every((c) => Math.abs(c.sprite.scale.x - 0.26) < 0.004), 'settled at full size');
  const p3 = v.counters.get(3).sprite.position, plate = polar(PLATE_R, 3, 0); ok(xz(p3, plate) < 1e-6 && p3.y > TABLE_Y + 0.2, 'floats above its plate');
  ok(v.counters.get('skip').sprite.position.x === 0 && v.counters.get('skip').sprite.position.y > TRAY_Y + 0.2, 'skip counter floats above the tray');
  const w = mk().v; w.reveal({ votes: [{ voter: 1, target: 2 }] }); eq([...w.counters.keys()], [2], 'no skip counter when nobody skipped');
});

test('votes: a plate takes eight tokens without overlap; reveal also works without a cover phase', () => {
  const { v } = mk(); v.reveal({ votes: [0, 1, 2, 3, 4, 5, 6, 7].map((voter) => ({ voter, target: 4 })) }); run(v, 1.2);
  const t = all(v), c = polar(PLATE_R, 4, 0); eq(t.length, 8, 'eight tokens');
  const flat = t.slice(0, 7); flat.forEach((k) => ok(xz(k.mesh.position, c) + 0.05 <= 0.19, 'inside the plate'));
  let min = 9; for (let i = 0; i < 7; i++) for (let j = i + 1; j < 7; j++) min = Math.min(min, xz(flat[i].mesh.position, flat[j].mesh.position)); ok(min >= 0.099, `flat tokens do not overlap (closest ${min.toFixed(3)}m)`);
  ok(t[7].mesh.position.y > t[0].mesh.position.y, 'the eighth is stacked on top'); eq(v.counters.get(4).sprite.visible, true, 'counter shown');
});

test('votes: clear removes everything and allows a fresh round; reduced motion is quick and flat', () => {
  const { scene, v } = mk(); v.cover([0, 1]); v.reveal({ votes: [{ voter: 0, target: 1 }] }); run(v, 1.2); v.clear();
  eq([v.tokens.size, v.state, v.group.children.filter((o) => o.isMesh).length], [0, 'idle', 0], 'no tokens left'); ok([...v.counters.values()].every((c) => !c.sprite.visible), 'counters hidden');
  v.cover([3]); eq([v.tokens.size, v.state], [1, 'covering'], 'covering works again');
  v.clear(); v.setReduced(true); v.reveal({ votes: [{ voter: 2, target: 5 }] }); let top = 0; for (let i = 0; i < 20; i++) { v.update(1 / 60); top = Math.max(top, v.tokens.get(2).mesh.position.y); }
  eq(v.tokens.get(2).mode, 'rest', 'arrived within 0.35s'); ok(top <= TRAY_Y + 0.01, 'no hop arc'); ok(v.counters.get(5).sprite.visible, 'counter already shown'); ok(scene.children.length > 0, 'scene intact');
});
