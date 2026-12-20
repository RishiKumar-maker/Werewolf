// Applies settings to the live game: UI scale, reduced motion (tweens, shake), look sensitivity, render quality. Missing hooks are skipped.
const PIXEL_CAP = { low: 1, med: 1.5, high: 2 };

function applyQuality(q, core) {
  const r = core && core.renderer;
  if (!r || q === 'auto' || !PIXEL_CAP[q]) return; // auto keeps what the renderer chose at start
  const shadows = q !== 'low';
  try {
    if (r.setPixelRatio) r.setPixelRatio(Math.min((typeof devicePixelRatio === 'number' && devicePixelRatio) || 1, PIXEL_CAP[q]));
    if (r.shadowMap) r.shadowMap.enabled = shadows;
    if (core.scene && core.scene.traverse) {
      core.scene.traverse((o) => {
        if (o.isLight && 'castShadow' in o) { if (o.userData.shadowWanted === undefined) o.userData.shadowWanted = o.castShadow; o.castShadow = shadows && o.userData.shadowWanted; }
        const mats = o.material ? [].concat(o.material) : [];
        mats.forEach((m) => { m.needsUpdate = true; }); // shadow programs change when shadows toggle
      });
    }
    window.dispatchEvent(new Event('resize')); // refit the canvas to the new pixel ratio
  } catch (e) { /* quality is cosmetic */ }
}

export function applySettings(s, { stage, ctl, core, doc = document } = {}) {
  const root = doc.documentElement;
  root.style.setProperty('--ui-scale', String(s.uiScale));
  root.classList.toggle('reduce-motion', !!s.reducedMotion);
  if (stage && stage.setReducedMotion) stage.setReducedMotion(!!s.reducedMotion);
  const rig = ctl && ctl.rig;
  if (rig && rig.setReducedMotion) rig.setReducedMotion(!!s.reducedMotion);
  if (rig && rig.setSensitivity) rig.setSensitivity(s.sensitivity);
  applyQuality(s.quality, core);
}
