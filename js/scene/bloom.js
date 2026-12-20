// Phase 13: light bloom for the high tier. EffectComposer is loaded on demand (low and med never download it) and slipped in by wrapping
// renderer.render, so renderer.js and the loop never know. If anything fails the plain render carries on and bloom stays off.
import { log } from '../core/log.js';

const CDN = 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/postprocessing/'; // pinned, used when the import map has no three/addons/
const pick = async (name) => { try { return await import(`three/addons/postprocessing/${name}.js`); } catch (e) { return import(`${CDN}${name}.js`); } };

export async function loadBloomParts() {
  const THREE = await import('three');
  const [a, b, c, d] = await Promise.all(['EffectComposer', 'RenderPass', 'UnrealBloomPass', 'OutputPass'].map(pick));
  return { THREE, EffectComposer: a.EffectComposer, RenderPass: b.RenderPass, UnrealBloomPass: c.UnrealBloomPass, OutputPass: d.OutputPass };
}

export function createBloom(core, { load = loadBloomParts, strength = 0.45, radius = 0.6, threshold = 0.9 } = {}) {
  const r = core.renderer;
  const orig = r.render.bind(r);
  let want = false;
  let state = 'idle'; // idle | loading | ready | failed
  let comp = null;
  let tmp = null;
  let gen = 0; // bumped on every enable/disable so a slow earlier load cannot build a second composer
  let busy = false; // true while the composer renders: its own passes call renderer.render too
  let sceneInfo = null; // draw calls and triangles after the scene pass only
  let w = 0;
  let h = 0;
  let pr = 0;

  function fail(e) { want = false; state = 'failed'; log('warn', 'bloom off', e); release(); }
  function release() { if (comp) { try { if (comp.dispose) comp.dispose(); } catch (e) { /* already gone */ } comp = null; } }
  function build(P) {
    const { THREE, EffectComposer, RenderPass, UnrealBloomPass, OutputPass } = P;
    tmp = new THREE.Vector2();
    const size = r.getSize(tmp);
    const p = r.getPixelRatio();
    const target = new THREE.WebGLRenderTarget(Math.max(1, size.x * p), Math.max(1, size.y * p), { type: THREE.HalfFloatType, samples: 4 });
    comp = new EffectComposer(r, target);
    const rp = new RenderPass(core.scene, core.camera);
    const rpRender = rp.render.bind(rp);
    rp.render = (...a) => { rpRender(...a); sceneInfo = { calls: r.info.render.calls, triangles: r.info.render.triangles }; };
    comp.addPass(rp);
    comp.addPass(new UnrealBloomPass(new THREE.Vector2(size.x, size.y), strength, radius, threshold));
    comp.addPass(new OutputPass()); // tone mapping (ACES) and the sRGB conversion happen here
    w = 0; h = 0; pr = 0; // fit() sizes it on the first frame
  }
  function fit() {
    const size = r.getSize(tmp);
    const p = r.getPixelRatio();
    if (size.x === w && size.y === h && p === pr) return;
    w = size.x; h = size.y; pr = p;
    comp.setPixelRatio(p);
    comp.setSize(w, h);
  }
  r.render = (scene, camera) => {
    if (busy || !want || !comp || scene !== core.scene || camera !== core.camera) return orig(scene, camera);
    busy = true;
    try { fit(); r.info.autoReset = false; r.info.reset(); comp.render(); } catch (e) { fail(e); } finally { busy = false; r.info.autoReset = true; }
    return undefined;
  };
  return {
    active: () => want && state === 'ready',
    state: () => state,
    sceneInfo: () => (want && state === 'ready' ? sceneInfo : null),
    setEnabled(on) {
      if (!on) { gen++; want = false; release(); if (state !== 'failed') state = 'idle'; return; } // gen++ makes a load still in flight stale
      want = true;
      if (state !== 'idle') return;
      state = 'loading';
      const mine = ++gen;
      load().then((P) => { if (mine !== gen) return; build(P); state = 'ready'; }).catch((e) => { if (mine === gen) fail(e); });
    },
    dispose() { want = false; release(); r.render = orig; },
  };
}
