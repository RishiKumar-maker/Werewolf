// Phase 13, part 1: tiers and the FPS probe (pure), dust motes, ghost wisps. Runs on real three through the import map.
import { ok, eq, test } from './harness.js';
import { TIERS, TIER_NAMES, createProbe, effectiveTier, isTier, pixelRatioFor, trimmedFps } from '../js/core/quality.js';
import { createDust, DUST_MAX } from '../js/scene/dust.js';
import { createWisps, seatPoint, WISP_CAP } from '../js/scene/wisps.js';
import { BONES, CLIPS, checkAvatar, countTriangles } from '../tools/glbcheck.js';

const lcg = (seed = 7) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const feed = (p, dt, n) => { const out = []; for (let i = 0; i < n; i++) { const r = p.frame(dt); if (r) out.push({ at: i + 1, ...r }); } return out; };
const near = (a, b, e = 0.01) => Math.abs(a - b) <= e;

test('tiers match spec 7.4; pixel ratio caps; URL beats setting, auto uses the probe, med until then', () => {
  eq(TIER_NAMES, ['low', 'med', 'high'], 'three tiers');
  eq([TIERS.low.shadows, TIERS.low.pixelRatio, TIERS.low.bloom], [false, 1, false], 'low: no shadows, ratio 1, no post');
  eq([TIERS.med.shadows, TIERS.med.pixelRatio, TIERS.med.bloom], [true, 1.5, false], 'med: one shadow light, ratio up to 1.5');
  eq([TIERS.high.shadowType, TIERS.high.pixelRatio, TIERS.high.bloom], ['soft', 2, true], 'high: soft shadows, ratio up to 2, bloom');
  ok(TIERS.low.dust < TIERS.med.dust && TIERS.med.dust < TIERS.high.dust && TIERS.low.wisps < TIERS.high.wisps, 'effects scale with the tier');
  eq([pixelRatioFor('high', 3), pixelRatioFor('med', 3), pixelRatioFor('low', 3), pixelRatioFor('high', 1.25), pixelRatioFor('high', undefined), pixelRatioFor('high', 0)], [2, 1.5, 1, 1.25, 1, 1], 'caps, small screens keep their own ratio, bad values mean 1');
  eq([effectiveTier('high', 'low', 'med'), effectiveTier('low', 'high', undefined), effectiveTier('auto', 'high', undefined), effectiveTier('auto', null, undefined), effectiveTier('nonsense', 'low', 'nope')], ['med', 'low', 'high', 'med', 'low'], 'precedence');
  ok(isTier('med') && !isTier('auto') && !isTier(undefined), 'isTier');
});

test('probe: 60fps climbs to high and keeps it, 45fps stays med, 30fps drops to low, a weak high falls back to med', () => {
  const up = feed(createProbe(), 1 / 60, 230);
  eq(up.map((r) => [r.tier, r.done, r.at]), [['high', false, 110], ['high', true, 220]], 'warmup 20 + sample 90 frames, then the high check');
  eq(feed(createProbe(), 1 / 45, 120).map((r) => [r.tier, r.done]), [['med', true]], '45fps is fine for med');
  eq(feed(createProbe(), 1 / 30, 120).map((r) => [r.tier, r.done]), [['low', true]], '30fps goes to low');
  const p = createProbe(); feed(p, 1 / 60, 110); eq(feed(p, 1 / 40, 110).map((r) => [r.tier, r.done]), [['med', true]], 'high at 40fps is refused');
  eq([p.done, p.frame(0.016)], [true, null], 'a finished probe stays quiet');
  eq(feed(createProbe({ start: 'nonsense' }), 1 / 45, 120)[0].tier, 'med', 'an unknown start is med');
});

test('probe: warmup and bad frames are ignored, a stall restarts the window, a device that keeps stalling is low', () => {
  const p = createProbe(); feed(p, 1 / 60, 50); p.frame(0.5); eq(feed(p, 1 / 60, 109).length, 0, 'a stall restarts the measuring'); eq(feed(p, 1 / 60, 1).map((r) => r.tier), ['high'], 'and it completes 110 frames after the stall');
  eq([p.frame(NaN), p.frame(-1)], [null, null], 'NaN and negative are ignored');
  const q = createProbe(); const out = [q.frame(0.4), q.frame(0.4), q.frame(0.4), q.frame(0.4)]; eq([out[2], out[3].tier, out[3].done, out[3].fps], [null, 'low', true, 0], 'four stalls: low');
  ok(near(trimmedFps([...Array(9).fill(0.016), 1]), 62.5), 'the slowest 10% is ignored'); eq([trimmedFps([]), trimmedFps([0.02])], [0, 50], 'edge cases');
});

test('dust: one Points object, count follows the tier, motes stay in the room, night is dimmer and cooler, reduced motion is slower', () => {
  const d = createDust({ rand: lcg() }); const pt = d.points; const pos = pt.geometry.attributes.position;
  eq([pt.visible, pt.geometry.drawRange.count, pt.frustumCulled, pt.name], [false, 0, false, 'dust'], 'starts hidden, never culled');
  d.setCount(9999); eq([d.count(), pt.geometry.drawRange.count, pt.visible], [DUST_MAX, DUST_MAX, true], 'clamped to the maximum'); d.setCount(TIERS.med.dust); eq(pt.geometry.drawRange.count, 120, 'med count'); d.setCount(0); eq(pt.visible, false, 'zero hides it');
  d.setCount(DUST_MAX); const before = Float32Array.from(pos.array); for (let i = 0; i < 900; i++) d.update(1 / 60);
  let moved = 0; let inside = true; for (let i = 0; i < DUST_MAX; i++) { const x = pos.array[i * 3]; const y = pos.array[i * 3 + 1]; const z = pos.array[i * 3 + 2]; if (Math.abs(x - before[i * 3]) > 0.001) moved++; if (x * x + z * z > 4.31 * 4.31 || y < 0.29 || y > 3.51) inside = false; }
  ok(moved > DUST_MAX * 0.9 && inside, `15s later the motes have drifted (${moved}) and are still inside the room`); ok(pos.needsUpdate, 'the buffer is flagged for upload');
  const day = pt.material.opacity; d.setNight(true); for (let i = 0; i < 120; i++) d.update(1 / 60); ok(pt.material.opacity < day * 0.5 && pt.material.color.b > pt.material.color.r, 'night: dimmer and bluer'); d.setNight(false, true); d.update(0.0001); ok(near(pt.material.opacity, 0.55, 0.001), 'an instant switch to day');
  const a = createDust({ rand: lcg(3) }); const b = createDust({ rand: lcg(3) }); a.setCount(10); b.setCount(10); b.setReducedMotion(true); const a0 = a.points.geometry.attributes.position.array.slice(0, 30); const b0 = b.points.geometry.attributes.position.array.slice(0, 30);
  for (let i = 0; i < 60; i++) { a.update(1 / 60); b.update(1 / 60); } const dist = (arr, o) => arr.reduce((s, v, i) => s + Math.abs(v - o[i]), 0);
  ok(dist(b.points.geometry.attributes.position.array.slice(0, 30), b0) < dist(a.points.geometry.attributes.position.array.slice(0, 30), a0) * 0.35, 'reduced motion moves a quarter as far');
});

test('wisps: seat points follow the world layout, a spawn spirals up and fades out, the cap drops the oldest, off means off', () => {
  const s = (n) => seatPoint(n); ok(near(s(0).x, 0) && near(s(0).z, 2.45) && near(s(2).x, 2.45) && near(s(2).z, 0) && near(s(4).z, -2.45) && near(s(6).x, -2.45) && s(0).y === 1.15, 'slot 0 is +Z, slot 2 is +X, slot 4 is -Z, slot 6 is -X');
  const w = createWisps({ rand: lcg() }); const col = w.points.geometry.attributes.color.array; const pos = w.points.geometry.attributes.position.array;
  eq([w.points.visible, w.active(), w.points.frustumCulled], [false, 0, false], 'nothing to draw at first'); eq(w.spawn(2), true, 'spawn'); eq([w.points.visible, w.active()], [true, 1], 'one wisp'); w.update(0.1); w.update(1.0);
  ok(col.some((v) => v > 0.05) && Math.max(...Array.from({ length: 6 }, (_, i) => pos[i * 3 + 1])) > 1.15 + 0.15, 'visible, brighter than nothing, and rising above the head'); ok(Array.from(col.slice(6 * 3)).every((v) => v === 0), 'unused wisp slots are black (invisible when added)');
  for (let i = 0; i < 40; i++) w.update(0.1); eq([w.active(), w.points.visible, col.every((v) => v === 0)], [0, false, true], 'after about 4s it is gone and the object is hidden');
  for (let i = 0; i < 12; i++) w.spawn(i % 8); eq(w.active(), WISP_CAP, 'never more than the cap'); w.setMax(3); eq(w.active(), 3, 'a lower tier trims the oldest'); eq(w.spawn(1) && w.active(), 3, 'and spawning replaces the oldest'); w.setMax(0); eq([w.active(), w.spawn(1), w.points.visible], [0, false, false], 'setMax(0): no wisps');
  const fast = createWisps({ rand: lcg() }); const slow = createWisps({ rand: lcg() }); slow.setReducedMotion(true); fast.spawn(0); slow.spawn(0); for (let i = 0; i < 23; i++) { fast.update(0.1); slow.update(0.1); }
  eq([fast.active(), slow.active()], [1, 0], 'reduced motion: a short fade, gone at 2.3s while the normal one still lives');
});

test('glb check: a contract-conforming avatar passes, a rigid or incomplete one is told exactly what to fix', () => {
  const geo = (tris, indexed = true) => (indexed ? { index: { count: tris * 3 }, attributes: { position: { count: 99 } } } : { index: null, attributes: { position: { count: tris * 3 } } });
  const mk = (over = {}) => { const objs = [{ name: 'Body', isMesh: true, isSkinnedMesh: true, geometry: geo(9000), material: ['Skin', 'Outfit', 'Accent', 'Hair'].map((name) => ({ name })) }, ...BONES.map((name) => ({ name, isBone: true }))]; return { scene: { traverse: (fn) => objs.map(over.map || ((o) => o)).forEach(fn) }, animations: CLIPS.map((name) => ({ name })), ...over.top }; };
  const levels = (rows) => rows.map((r) => r.level);
  ok(levels(checkAvatar(mk(), 1e6)).every((l) => l === 'ok'), 'everything in order');
  const rigid = checkAvatar(mk({ map: (o) => (o.name === 'Body' ? { ...o, isSkinnedMesh: false } : o) }), 1e6); eq(rigid.filter((r) => r.level === 'fail').map((r) => r.text), ["'Body' is a skinned mesh (one mesh, one skeleton)"], 'a rigid Body is the one failure');
  const bad = checkAvatar(mk({ map: (o) => (o.isBone && o.name === 'Head' ? { ...o, name: 'Skull' } : o.name === 'Body' ? { ...o, material: [{ name: 'Skin' }] } : o), top: { animations: [{ name: 'idle' }] } }), 2e6);
  eq(levels(bad).filter((l) => l === 'fail').length, 5, 'three missing materials, a missing bone and a file over 1.5 MB fail'); ok(bad.some((r) => r.level === 'fail' && r.text.includes('Head')) && bad.some((r) => r.level === 'warn' && r.text.includes('nod')), 'the bone and the clips are named; missing clips only warn');
  eq([countTriangles(mk().scene), countTriangles({ traverse: (fn) => fn({ isMesh: true, geometry: geo(5, false) }) })], [9000, 5], 'triangles from indexed and plain geometry'); ok(checkAvatar(mk({ map: (o) => (o.name === 'Body' ? { ...o, geometry: geo(13000) } : o) }), 1e6).some((r) => r.level === 'fail' && r.text.includes('13000')), 'over 12k triangles fails');
  eq(checkAvatar({ scene: { traverse() {} } }, 0).filter((r) => r.level === 'fail').length > 3, true, 'an empty file fails clearly instead of throwing');
});
