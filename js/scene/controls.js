// Wires camera, picking, nameplates and indicators to the canvas: tap or keys 1-8 snap the camera and select a seat.
import { createCameraRig, bindCameraInput } from './camera.js';
import { createPicking, bindPickingInput } from './picking.js';
import { createLabels } from './labels.js';
import { createIndicators } from './indicators.js';

export function createControls({ stage, canvas, root }) {
  const rig = createCameraRig(stage.camera);
  const picking = createPicking({ scene: stage.scene, camera: stage.camera, canvas, tablet: stage.table.tablet });
  const labels = createLabels({ scene: stage.scene, camera: stage.camera });
  const indicators = createIndicators({ root, rig, onTap: (slot) => { rig.snapTo(slot); picking.select(slot); } });
  let t = 0;
  let localSlot = 0;

  function focus(slot) { // tap or number key: ease the camera toward that seat and make it the pending selection
    if (!picking.has(slot)) return; // empty seat
    rig.snapTo(slot);
    if (picking.select(slot)) picking.setFocus(slot);
  }
  picking.on('tap', focus);
  picking.on('hover', (s) => labels.setHover(s));
  const unbind = [bindCameraInput(rig, canvas), bindPickingInput(picking, canvas)];
  const onKey = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))) return;
    if (/^[1-8]$/.test(e.key)) focus(Number(e.key) - 1);
  };
  window.addEventListener('keydown', onKey);
  unbind.push(() => window.removeEventListener('keydown', onKey));

  return {
    rig, picking, labels, indicators,
    get localSlot() { return localSlot; },
    setLocalSlot(slot) { localSlot = slot; rig.setLocalSlot(slot); stage.table.setTabletSlot(slot); stage.avatars.setLocal(slot); },
    setPlayers(list) { // [{ slot, name, alive }] drives nameplates and which seats can be picked
      labels.setPlayers(list);
      picking.setSlots(list.map((p) => p.slot));
    },
    update(dt) {
      t += dt;
      rig.update(dt);
      picking.update(dt, t);
      labels.update(dt);
      indicators.update(dt);
    },
    dispose() { unbind.forEach((u) => u()); },
  };
}
