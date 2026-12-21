// Phase 13: applies a quality tier (pixel ratio, shadows, bloom, dust, wisps) to the live renderer and scene, and picks one by itself
// ("auto") with an FPS probe. Uses only documented hooks: getCore(), stage.onUpdate, stage.setNight / setDead / reset, settings.get.
import * as THREE from 'three';
import { log } from '../core/log.js';
import { TIERS, createProbe, effectiveTier, isTier, pixelRatioFor } from '../core/quality.js';
import { createDust } from './dust.js';
import { createWisps } from './wisps.js';
import { createBloom } from './bloom.js';

const SHADOW = { basic: THREE.BasicShadowMap, pcf: THREE.PCFShadowMap, soft: THREE.PCFSoftShadowMap };

export function createQuality({ core, stage, settings = null, params = {}, bloomLoader = null }) {
  const { renderer, scene } = core;
  const dust = createDust();
  const wisps = createWisps();
  const bloom = createBloom(core, bloomLoader ? { load: bloomLoader } : {});
  scene.add(dust.points);
  scene.add(wisps.points);
  let tier = 'med';
  let setting = null; // the last setting acted on (null = not yet)
  let probe = null;
  let probed = null; // the tier the probe settled on
  let held = null; // the perf tool pins a tier
  let ratio = 0;
  let shadowKey = '';
  let fps = 0;
  let acc = 0; // settings are re-read every 0.5s of frames
  const recent = [];

  function setShadows(t) { // toggling the shadow map or changing its type needs every material recompiled
    renderer.shadowMap.enabled = t.shadows;
    renderer.shadowMap.type = SHADOW[t.shadowType];
    scene.traverse((o) => {
      if (o.isDirectionalLight && o.shadow) { // the moon is the only light that casts
        o.castShadow = t.shadows;
        if (o.shadow.mapSize.x !== t.shadowSize) {
          o.shadow.mapSize.set(t.shadowSize, t.shadowSize);
          if (o.shadow.map) { o.shadow.map.dispose(); o.shadow.map = null; }
        }
      }
      const m = o.material;
      if (m) (Array.isArray(m) ? m : [m]).forEach((x) => { x.needsUpdate = true; });
    });
  }
  function fixRatio() { // renderer.js resets the ratio on every resize and rotation, and applySettings triggers one, so the tier's cap is re-checked
    const want = pixelRatioFor(tier, typeof window !== 'undefined' ? window.devicePixelRatio : 1);
    const cur = typeof renderer.getPixelRatio === 'function' ? renderer.getPixelRatio() : ratio;
    if (cur !== want || want !== ratio) { ratio = want; if (cur !== want) renderer.setPixelRatio(want); }
  }
  function apply(next) {
    const t = TIERS[next];
    tier = next;
    fixRatio();
    const key = `${t.shadows}|${t.shadowType}|${t.shadowSize}`;
    if (key !== shadowKey) { shadowKey = key; setShadows(t); }
    bloom.setEnabled(t.bloom);
    dust.setCount(t.dust);
    wisps.setMax(t.wisps);
  }
  function sync() { // settings are read twice a second (no change callback is needed) and only while frames are drawn
    fixRatio();
    const s = settings ? settings.get('quality') : 'auto';
    const rm = settings ? !!settings.get('reducedMotion') : false;
    dust.setReducedMotion(rm);
    wisps.setReducedMotion(rm);
    const key = `${params.quality || ''}|${s}`;
    if (held || key === setting) return;
    setting = key;
    if (isTier(params.quality) || isTier(s)) { probe = null; apply(effectiveTier(s, null, params.quality)); return; } // an explicit choice
    probe = probed ? null : createProbe({ start: 'med' }); // auto: probe once per page load, then keep the result
    apply(probed || 'med');
  }
  function frame(dt) {
    recent.push(dt);
    if (recent.length > 30) recent.shift();
    fps = recent.reduce((a, b) => a + b, 0) / recent.length;
    fps = fps > 0 ? 1 / fps : 0;
    dust.update(dt);
    wisps.update(dt);
    acc += dt;
    if (acc >= 0.5) { acc = 0; sync(); }
    if (!probe || held) return;
    const r = probe.frame(dt);
    if (!r) return;
    apply(r.tier);
    log('info', `quality probe: ${r.tier} at ${Math.round(r.fps)} fps${r.done ? ' (final)' : ''}`);
    if (r.done) { probed = r.tier; probe = null; }
  }
  // the stage calls these from bind.js: day/night for the dust, and a wisp the first time a seat dies in this game
  const deadSlots = new Set();
  const wrap = (name, fn) => { const o = stage[name]; if (typeof o === 'function') stage[name] = (...a) => { const out = o.apply(stage, a); fn(...a); return out; }; };
  wrap('setNight', (night, instant) => dust.setNight(night, instant));
  wrap('setDead', (slot, dead) => { if (dead && !deadSlots.has(slot)) { deadSlots.add(slot); wisps.spawn(slot); } else if (!dead) deadSlots.delete(slot); });
  wrap('reset', () => deadSlots.clear());
  const off = typeof stage.onUpdate === 'function' ? stage.onUpdate(frame) : (log('warn', 'quality: stage.onUpdate is missing, no probe, dust or wisps'), () => {});
  sync(); // the saved setting applies before the first frame (auto starts on med while the probe runs)

  return {
    dust, wisps, bloom,
    tier: () => tier,
    hold(t) { held = t || null; if (held) apply(held); else { setting = null; acc = 0.5; } }, // the perf tool pins a tier; hold(null) gives control back
    stats() { // renderer.info numbers; with bloom on, draw calls and triangles are those of the scene pass (shadows included)
      const i = renderer.info;
      const s = bloom.sceneInfo();
      return { tier, setting: setting || '', fps, calls: s ? s.calls : i.render.calls, triangles: s ? s.triangles : i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures, pixelRatio: ratio, bloom: bloom.active(), dust: dust.count(), wisps: wisps.active() };
    },
    dispose() { off(); bloom.dispose(); scene.remove(dust.points); scene.remove(wisps.points); dust.dispose(); wisps.dispose(); },
  };
}
