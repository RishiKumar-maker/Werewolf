// Phase 13: dust motes drifting in the lamp light. One Points object = one draw call; the count follows the quality tier.
import * as THREE from 'three';
import { glowTexture } from './glowtex.js';

export const DUST_MAX = 300;
const R = 4.3; // the cylinder the motes live in (the room is 10 x 10)
const Y0 = 0.3;
const Y1 = 3.5;
const DAY = { r: 1, g: 0.89, b: 0.69, a: 0.55 }; // warm lamp light
const NIGHT = { r: 0.67, g: 0.77, b: 1, a: 0.2 }; // faint moonlight

export function createDust({ rand = Math.random } = {}) {
  const pos = new Float32Array(DUST_MAX * 3);
  const m = []; // per mote: vy, sway amplitude, sway speed, phase
  for (let i = 0; i < DUST_MAX; i++) {
    const a = rand() * Math.PI * 2;
    const r = R * Math.sqrt(rand());
    pos[i * 3] = Math.cos(a) * r;
    pos[i * 3 + 1] = Y0 + rand() * (Y1 - Y0);
    pos[i * 3 + 2] = Math.sin(a) * r;
    m.push({ vy: -0.01 + rand() * 0.05, amp: 0.02 + rand() * 0.05, sp: 0.2 + rand() * 0.5, ph: rand() * 6.283 });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ map: glowTexture(), size: 0.045, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: DAY.a });
  mat.color.setRGB(DAY.r, DAY.g, DAY.b);
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false; // the motes move, so the start bounds would cull them
  points.renderOrder = 2;
  points.name = 'dust';
  let count = 0;
  let night = 0; // 0 day .. 1 night
  let target = 0;
  let slow = 1; // 0.25 with reduced motion
  let t = 0;
  geo.setDrawRange(0, 0);
  points.visible = false;
  return {
    points,
    count: () => count,
    setCount(n) { count = Math.max(0, Math.min(DUST_MAX, Math.round(n))); geo.setDrawRange(0, count); points.visible = count > 0; },
    setNight(b, instant) { target = b ? 1 : 0; if (instant) night = target; },
    setReducedMotion(b) { slow = b ? 0.25 : 1; },
    update(dt) {
      if (!count) return;
      t += dt * slow;
      const k = dt * slow;
      for (let i = 0; i < count; i++) {
        const o = m[i];
        const s = t * o.sp + o.ph;
        let x = pos[i * 3] + Math.sin(s) * o.amp * k;
        let y = pos[i * 3 + 1] + o.vy * k;
        let z = pos[i * 3 + 2] + Math.cos(s * 0.8) * o.amp * k;
        if (y > Y1) y = Y0; else if (y < Y0) y = Y1;
        if (x * x + z * z > R * R) { x = -x * 0.98; z = -z * 0.98; }
        pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
      }
      geo.attributes.position.needsUpdate = true;
      night += Math.max(-dt / 1.5, Math.min(dt / 1.5, target - night)); // 1.5s like the day/night tween
      mat.opacity = DAY.a + (NIGHT.a - DAY.a) * night;
      mat.color.setRGB(DAY.r + (NIGHT.r - DAY.r) * night, DAY.g + (NIGHT.g - DAY.g) * night, DAY.b + (NIGHT.b - DAY.b) * night);
    },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}
