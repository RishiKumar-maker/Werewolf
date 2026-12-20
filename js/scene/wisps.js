// Phase 13: ghost wisps. When a player dies a pale trail of light spirals up from their seat. All wisps share one Points object (one draw call).
import * as THREE from 'three';
import { glowTexture } from './glowtex.js';

export const WISP_CAP = 8; // simultaneous wisps at most (the tier lowers it)
const TRAIL = 6; // sprites per wisp
const GAP = 0.1; // seconds between trail sprites
const LIFE = 3.2;
const RISE = 0.45; // metres per second
const SEAT_R = 2.45; // seat point radius (seats.js)
const HEAD_Y = 1.15; // about where a seated head is
const BASE = [0.72, 0.88, 1];

// world point above a seat: slot s sits at s*45 degrees from +Z toward +X (see PROGRESS, world layout)
export function seatPoint(slot) {
  const a = (slot * Math.PI) / 4;
  return { x: Math.sin(a) * SEAT_R, y: HEAD_Y, z: Math.cos(a) * SEAT_R };
}

export function createWisps({ rand = Math.random } = {}) {
  const N = WISP_CAP * TRAIL;
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({ map: glowTexture(), size: 0.16, sizeAttenuation: true, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 3;
  points.name = 'wisps';
  points.visible = false;
  const list = []; // { x, y, z, age, ph }
  let max = WISP_CAP;
  let slow = false;
  const life = () => (slow ? LIFE * 0.5 : LIFE); // reduced motion: a short fade instead of a long spiral
  return {
    points,
    active: () => list.length,
    setMax(n) { max = Math.max(0, Math.min(WISP_CAP, Math.round(n))); while (list.length > max) list.shift(); if (!list.length) points.visible = false; },
    setReducedMotion(b) { slow = !!b; },
    spawn(slot) { // false when wisps are switched off (low tier keeps 3)
      if (max < 1) return false;
      if (list.length >= max) list.shift();
      list.push({ ...seatPoint(slot), age: 0, ph: rand() * 6.283 });
      points.visible = true;
      return true;
    },
    update(dt) {
      if (!list.length) return;
      const L = life();
      for (let w = list.length - 1; w >= 0; w--) { list[w].age += dt; if (list[w].age > L + TRAIL * GAP) list.splice(w, 1); }
      col.fill(0);
      list.forEach((o, w) => {
        for (let i = 0; i < TRAIL; i++) {
          const t = o.age - i * GAP; // the trail follows its head
          const k = (w * TRAIL + i) * 3;
          if (t < 0 || t > L) { pos[k] = o.x; pos[k + 1] = o.y; pos[k + 2] = o.z; continue; }
          const p = t / L;
          const ang = o.ph + t * 2.2;
          const rad = 0.05 + 0.11 * p;
          pos[k] = o.x + Math.cos(ang) * rad;
          pos[k + 1] = o.y + RISE * L * 0.7 * p;
          pos[k + 2] = o.z + Math.sin(ang) * rad;
          const fade = Math.min(1, p * 6) * (1 - p) * (1 - (i / TRAIL) * 0.6);
          col[k] = BASE[0] * fade; col[k + 1] = BASE[1] * fade; col[k + 2] = BASE[2] * fade; // additive: darker = more transparent
        }
      });
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
      if (!list.length) points.visible = false;
    },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}
