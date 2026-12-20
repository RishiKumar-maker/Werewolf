// Exactly four lights (spec 7.1): hemisphere ambient, warm lamp with flicker, cool moon with shadow, spot for defense.
import * as THREE from 'three';
import { polar, SEAT_R } from './seats.js';
import { LAMP_Y } from './table.js';

const TWEEN = 1.5; // seconds, day <-> night
const col = (h) => new THREE.Color(h);
const SKY = [col(0x7a6650), col(0x1c2a48)];
const GROUND = [col(0x20160f), col(0x07080e)];
const BG = [col(0x120d0a), col(0x05070d)];
const smooth = (k) => k * k * (3 - 2 * k);
const lerp = (a, b, k) => a + (b - a) * k;

export function createLights(scene, { shadows = true } = {}) {
  const hemi = new THREE.HemisphereLight(SKY[0], GROUND[0], 0.55);
  const lamp = new THREE.PointLight(0xffb066, 16, 0, 2);
  lamp.position.set(0, LAMP_Y - 0.1, 0);
  const moon = new THREE.DirectionalLight(0x8fa8ff, 0.08);
  moon.position.set(1.5, 6.5, -6);
  moon.castShadow = shadows;
  if (shadows) {
    moon.shadow.mapSize.set(1024, 1024);
    const c = moon.shadow.camera;
    c.left = -4.5; c.right = 4.5; c.top = 4.5; c.bottom = -4.5; c.near = 1; c.far = 18;
    c.updateProjectionMatrix();
    moon.shadow.bias = -0.0005;
    moon.shadow.normalBias = 0.02;
  }
  const spot = new THREE.SpotLight(0xffe2b0, 0, 10, 0.38, 0.6, 1.5);
  scene.add(hemi, lamp, moon, spot, spot.target);

  let k = 0; // night amount 0..1
  let goal = 0;
  let flashV = 0;
  let spotK = 0;
  let spotGoal = 0;
  const listeners = [];
  const notify = () => listeners.forEach((fn) => fn(1 - smooth(k)));

  function apply(t) {
    const s = smooth(k);
    hemi.intensity = lerp(0.55, 0.3, s) + flashV * 0.5;
    hemi.color.copy(SKY[0]).lerp(SKY[1], s);
    hemi.groundColor.copy(GROUND[0]).lerp(GROUND[1], s);
    const flicker = 1 + 0.05 * Math.sin(t * 13) + 0.03 * Math.sin(t * 7.7 + 1) + 0.02 * Math.sin(t * 23);
    lamp.intensity = 16 * (1 - s) * flicker;
    moon.intensity = lerp(0.08, 1.05, s) + flashV * 2.2;
    if (scene.background && scene.background.isColor) scene.background.copy(BG[0]).lerp(BG[1], s);
    spot.intensity = 60 * smooth(spotK);
  }

  return {
    hemi, lamp, moon, spot,
    get night() { return goal === 1; },
    get amount() { return k; },
    onTween(fn) { listeners.push(fn); notify(); },
    setNight(b, instant = false) {
      goal = b ? 1 : 0;
      if (instant) { k = goal; notify(); apply(0); }
    },
    setSpot(slot) { // null = off
      if (slot === null || slot === undefined) { spotGoal = 0; return; }
      spotGoal = 1;
      spot.position.copy(polar(1.0, slot, 3.4));
      spot.target.position.copy(polar(SEAT_R, slot, 0.9));
    },
    flash(v = 1) { flashV = Math.max(flashV, v); },
    update(dt, t) {
      let changed = false;
      if (k !== goal) {
        k = goal > k ? Math.min(goal, k + dt / TWEEN) : Math.max(goal, k - dt / TWEEN);
        changed = true;
      }
      if (spotK !== spotGoal) spotK = spotGoal > spotK ? Math.min(spotGoal, spotK + dt / 0.4) : Math.max(spotGoal, spotK - dt / 0.4);
      if (flashV > 0) flashV = Math.max(0, flashV - dt * 3);
      apply(t);
      if (changed) notify();
    },
  };
}
