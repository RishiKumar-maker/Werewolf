// Phase 13, part 2: bloom wrapper, the quality manager and the ?perf=1 overlay, all on fakes (no WebGL needed).
import { ok, eq, test } from './harness.js';
import { createBloom } from '../js/scene/bloom.js';
import { createQuality } from '../js/scene/tiers.js';
import { mountPerf } from '../js/ui/perf.js';

const tick = () => new Promise((r) => setTimeout(r, 0));
function fakeRenderer() {
  const r = { calls: [], shadowMap: { enabled: true, type: 0 }, ratios: [], size: [800, 450], pr: 1.5 };
  r.render = (s, c) => { r.calls.push(s); };
  r.setPixelRatio = (p) => { r.ratios.push(p); r.pr = p; };
  r.getSize = (v) => { v.x = r.size[0]; v.y = r.size[1]; return v; };
  r.getPixelRatio = () => r.pr;
  r.info = { autoReset: true, render: { calls: 7, triangles: 1234 }, memory: { geometries: 3, textures: 2 }, reset() { this.render.calls = 0; this.render.triangles = 0; } };
  return r;
}
function fakeParts(log = {}) { // the composer calls renderer.render from its own passes, like the real one
  class Pass { constructor(...a) { this.args = a; } }
  class RenderPass extends Pass { render(r) { r.render(this.args[0], this.args[1]); r.info.render.calls += 40; r.info.render.triangles += 5000; } }
  class UnrealBloomPass extends Pass { render(r) { r.info.render.calls += 12; r.render({ quad: 1 }, {}); } }
  class OutputPass extends Pass { render(r) { r.info.render.calls += 1; r.render({ quad: 2 }, {}); } }
  class EffectComposer { constructor(r, t) { this.r = r; this.t = t; this.passes = []; this.sizes = []; log.composers = (log.composers || 0) + 1; log.last = this; } addPass(p) { this.passes.push(p); } setPixelRatio(p) { this.pr = p; } setSize(w, h) { this.sizes.push([w, h]); } render() { if (log.throwOnRender) throw new Error('gpu'); this.passes.forEach((p) => p.render(this.r)); } dispose() { this.disposed = true; } }
  return { THREE: { Vector2: class { constructor(x = 0, y = 0) { this.x = x; this.y = y; } }, WebGLRenderTarget: class { constructor(w, h, o) { this.w = w; this.h = h; this.o = o; } }, HalfFloatType: 1 }, EffectComposer, RenderPass, UnrealBloomPass, OutputPass };
}

test('bloom: plain render until ready, composer after, recursion guard, scene pass numbers, resize, other scenes untouched', async () => {
  const r = fakeRenderer(); const core = { renderer: r, scene: { id: 'main' }, camera: { id: 'cam' } }; const log = {}; let release; const gate = new Promise((res) => { release = res; });
  const b = createBloom(core, { load: async () => { await gate; return fakeParts(log); } });
  r.render(core.scene, core.camera); eq([r.calls.length, b.active(), b.state()], [1, false, 'idle'], 'off: the normal render');
  b.setEnabled(true); b.setEnabled(true); eq(b.state(), 'loading', 'loading (asked twice, loaded once)'); r.render(core.scene, core.camera); eq(r.calls.length, 2, 'still the normal render while loading');
  release(); await tick(); eq([b.state(), b.active(), log.composers], ['ready', true, 1], 'ready');
  r.calls.length = 0; r.render(core.scene, core.camera); eq(r.calls.map((c) => c.id || (c.quad ? 'q' + c.quad : '?')), ['main', 'q1', 'q2'], 'scene pass, bloom pass, output pass (no endless recursion)');
  eq([r.info.autoReset, b.sceneInfo()], [true, { calls: 40, triangles: 5000 }], 'autoReset is restored; draw numbers are those of the scene pass');
  eq([log.last.pr, log.last.sizes, log.last.passes.length], [1.5, [[800, 450]], 3], 'sized once, three passes'); r.render(core.scene, core.camera); eq(log.last.sizes.length, 1, 'no resize without a change'); r.size = [640, 360]; r.render(core.scene, core.camera); eq(log.last.sizes, [[800, 450], [640, 360]], 'follows a resize');
  r.calls.length = 0; r.render({ id: 'other' }, core.camera); eq(r.calls.map((c) => c.id), ['other'], 'another scene is drawn plainly'); r.render(core.scene, { id: 'other cam' }); eq(r.calls.length, 2, 'and another camera');
  b.setEnabled(false); eq([log.last.disposed, b.active(), b.sceneInfo(), b.state()], [true, false, null, 'idle'], 'off frees the composer'); r.calls.length = 0; r.render(core.scene, core.camera); eq(r.calls.length, 1, 'plain again');
});

test('bloom: failures fall back to the plain render for good; a late load after a switch-off is ignored; dispose restores', async () => {
  let n = 0; const r = fakeRenderer(); const core = { renderer: r, scene: {}, camera: {} }; const b = createBloom(core, { load: async () => { n++; throw new Error('no addons'); } });
  b.setEnabled(true); await tick(); b.setEnabled(true); await tick(); eq([b.state(), n, b.active()], ['failed', 1, false], 'a failed load is not retried'); r.render(core.scene, core.camera); eq(r.calls.length, 1, 'plain render');
  const log = { throwOnRender: true }; const r2 = fakeRenderer(); const c2 = { renderer: r2, scene: {}, camera: {} }; const b2 = createBloom(c2, { load: async () => fakeParts(log) }); b2.setEnabled(true); await tick();
  r2.render(c2.scene, c2.camera); eq([b2.state(), r2.info.autoReset, log.last.disposed], ['failed', true, true], 'a composer that throws is switched off without breaking the frame'); r2.render(c2.scene, c2.camera); eq(r2.calls.length, 1, 'next frame is plain');
  const l3 = {}; const gates = []; const r3 = fakeRenderer(); const c3 = { renderer: r3, scene: {}, camera: {} }; const b3 = createBloom(c3, { load: () => new Promise((res) => gates.push(() => res(fakeParts(l3)))) });
  b3.setEnabled(true); b3.setEnabled(false); b3.setEnabled(true); eq(gates.length, 2, 'two loads in flight'); gates[0](); await tick(); eq(l3.composers, undefined, 'the stale load builds nothing'); gates[1](); await tick(); eq([l3.composers, b3.state()], [1, 'ready'], 'exactly one composer');
  const orig = fakeRenderer(); const oc = { renderer: orig, scene: {}, camera: {} }; const wrapped = orig.render; const b4 = createBloom(oc); ok(orig.render !== wrapped, 'render is wrapped'); b4.dispose(); orig.render(oc.scene, oc.camera); eq(orig.calls.length, 1, 'dispose gives the plain render back');
});

function rig(over = {}) { // a quality manager on fakes
  const renderer = fakeRenderer();
  const moon = { isDirectionalLight: true, castShadow: true, shadow: { mapSize: { x: 1024, y: 1024, set(a, b) { this.x = a; this.y = b; } }, map: { disposed: false, dispose() { this.disposed = true; } } } };
  const lamp = { isPointLight: true, castShadow: false, shadow: { mapSize: { x: 512, y: 512, set() {} }, map: null } };
  const mats = [{ needsUpdate: false }, { needsUpdate: false }, { needsUpdate: false }];
  const added = []; const scene = { add: (o) => added.push(o), remove: (o) => { added.splice(added.indexOf(o), 1); }, traverse(fn) { [this, moon, lamp, { material: mats[0] }, { material: [mats[1], mats[2]] }, ...added].forEach(fn); } };
  const calls = { night: [], dead: [], resets: 0, base: [] };
  const stage = { frame: null, setNight(n, i) { calls.night.push([n, i]); return 'n'; }, setDead(s, d) { calls.dead.push([s, d]); }, reset() { calls.resets++; }, onUpdate(fn) { stage.frame = fn; return () => { stage.frame = null; }; }, ...over.stage };
  const settings = { vals: { quality: 'high', reducedMotion: false }, get(k) { return this.vals[k]; } };
  const log = {}; const q = createQuality({ core: { renderer, scene, camera: {} }, stage, settings, params: over.params || {}, bloomLoader: async () => fakeParts(log) });
  return { q, renderer, scene, moon, lamp, mats, stage, settings, calls, added, log, run: (n, dt = 1 / 60) => { for (let i = 0; i < n; i++) stage.frame(dt); } };
}

test('tiers: applies the saved setting at once (pixel ratio, shadows, bloom, dust, wisps) and follows changes', async () => {
  Object.defineProperty(window, 'devicePixelRatio', { value: 3, configurable: true });
  const t = rig(); eq([t.renderer.shadowMap.enabled, t.renderer.shadowMap.type, t.renderer.ratios, t.q.tier()], [true, 2, [2], 'high'], 'the saved setting applies before any frame is drawn'); ok(t.added.includes(t.q.dust.points) && t.added.includes(t.q.wisps.points), 'dust and wisps are in the scene');
  t.run(1); await tick(); eq([t.q.tier(), t.renderer.ratios.slice(-1)[0], t.renderer.shadowMap.type, t.moon.castShadow, t.moon.shadow.mapSize.x, t.moon.shadow.map, t.q.dust.count(), t.q.stats().bloom], ['high', 2, 2, true, 2048, null, 260, true], 'high: ratio 2, soft shadows, 2048 map recreated, 260 motes, bloom'); ok(t.mats.every((m) => m.needsUpdate), 'materials are recompiled'); eq(t.lamp.castShadow, false, 'only the moon casts');
  t.settings.vals.quality = 'low'; t.run(1, 0.6); eq([t.q.tier(), t.renderer.ratios.slice(-1)[0], t.renderer.shadowMap.enabled, t.moon.castShadow, t.q.dust.count(), t.q.stats().bloom, t.log.last.disposed], ['low', 1, false, false, 40, false, true], 'low: no shadows, ratio 1, no bloom, 40 motes'); t.settings.vals.quality = 'low'; const n = t.renderer.ratios.length; t.run(30, 0.6); eq(t.renderer.ratios.length, n, 'nothing is re-applied without a change');
  const u = rig({ params: { quality: 'low' } }); u.run(1); eq(u.q.tier(), 'low', 'a ?quality= URL value beats the setting'); const rm = rig(); rm.settings.vals.reducedMotion = true; rm.run(1); ok(true, 'reduced motion is read without trouble');
});

test('tiers: auto runs the probe once (60fps: high, 30fps: low), hold pins a tier, wrapped stage calls feed dust and wisps', async () => {
  const a = rig(); a.settings.vals.quality = 'auto'; a.run(1, 0.5); eq(a.q.tier(), 'med', 'auto starts on med'); a.run(220); await tick(); eq([a.q.tier(), a.q.stats().setting], ['high', '|auto'], 'a steady 60fps ends on high');
  a.settings.vals.quality = 'low'; a.run(1, 0.6); eq(a.q.tier(), 'low', 'an explicit setting wins'); a.settings.vals.quality = 'auto'; a.run(1, 0.6); eq(a.q.tier(), 'high', 'back to auto reuses the probe result');
  const s = rig(); s.settings.vals.quality = 'auto'; s.run(1, 0.5); s.run(110, 1 / 30); eq(s.q.tier(), 'low', 'a steady 30fps ends on low');
  const h = rig(); h.run(1); h.q.hold('low'); h.settings.vals.quality = 'med'; h.run(2, 0.6); eq(h.q.tier(), 'low', 'held'); h.q.hold(null); h.run(1, 0.6); eq(h.q.tier(), 'med', 'released: the setting again');
  const w = rig(); w.run(1); eq(w.stage.setNight(true, false), 'n', 'the stage call still returns its value'); eq(w.calls.night, [[true, false]], 'and still runs'); for (let i = 0; i < 120; i++) w.stage.frame(1 / 60); ok(w.q.dust.points.material.opacity < 0.3, 'night reached the dust');
  w.stage.setDead(2, true); w.stage.setDead(2, true); eq([w.q.wisps.active(), w.calls.dead.length], [1, 2], 'one wisp per death, the stage call always runs'); w.stage.setDead(2, false); w.stage.setDead(2, true); eq(w.q.wisps.active(), 2, 'a revived and dead seat gets another'); w.stage.reset(); w.stage.setDead(2, true); eq([w.q.wisps.active(), w.calls.resets], [3, 1], 'reset forgets the dead');
  const st = w.q.stats(); eq([st.calls, st.triangles, st.geometries, st.textures, st.tier], [7, 1234, 3, 2, 'high'], 'renderer.info numbers (bloom has no scene pass yet)'); w.q.dispose(); eq([w.added.length, w.stage.frame], [0, null], 'dispose removes everything');
  const none = rig({ stage: { onUpdate: undefined } }); eq(none.q.tier(), 'high', 'a stage without onUpdate still gets the saved tier and does not break creation');
});

test('perf overlay: live numbers, avatar kind, tier test pins low/med/high in turn and writes a report', async () => {
  const held = []; let fps = 58; const quality = { stats: () => ({ tier: 'high', setting: 'auto', fps, calls: 96, triangles: 31200, geometries: 40, textures: 12, pixelRatio: 2, bloom: true, dust: 260, wisps: 0 }), hold: (t) => held.push(t) };
  const stage = { avatars: { list: [{ kind: 'glb' }] }, slots: [0, 2, 4, 6] }; const ui = document.createElement('div'); document.body.appendChild(ui); const timers = []; const clip = [];
  const win = { setInterval: (f) => timers.push(f) && timers.length, clearInterval() {}, navigator: { userAgent: 'TestPhone/1.0', clipboard: { writeText: async (t) => { clip.push(t); } } }, devicePixelRatio: 3, innerWidth: 844, innerHeight: 390 };
  const p = mountPerf({ ui, quality, stage, win, timing: { warm: 1, step: 1, n: 3 } }); const txt = p.el.textContent; ok(txt.includes('Tier: high (auto)') && txt.includes('Draw calls: 96') && txt.includes('Triangles: 31.2k') && txt.includes('Avatars: glb') && txt.includes('Seats: 4'), `live numbers: ${txt}`);
  await p.test(); eq(held, ['low', 'med', 'high', null], 'tiers pinned in turn, then released'); const rep = p.el.querySelector('.pf-report').textContent; ok(/low\s+fps 58/.test(rep) && /med\s+fps 58/.test(rep) && /high\s+fps 58/.test(rep) && rep.includes('calls 96') && rep.includes('TestPhone/1.0') && rep.includes('dpr 3') && rep.includes('844x390') && rep.includes('avatars glb'), `report: ${rep}`);
  fps = 0; await p.test(); ok(p.el.querySelector('.pf-report').textContent.includes('No frames are being drawn'), 'a note when nothing renders'); find(p.el, 'Copy report').click(); await tick(); ok(clip.length === 1 && clip[0].includes('Blackwood perf'), 'the report can be copied'); p.stop(); ui.remove();
});
const find = (root, text) => [...root.querySelectorAll('button')].find((b) => b.textContent.startsWith(text));
