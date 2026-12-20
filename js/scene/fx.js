// Effects: 2s point rays that follow the fingertip, the Sheriff shot, table shake for slam, lightning, and a tiny timer queue.
import * as THREE from 'three';
import { createPointRay } from './pointray.js';
import { headWorld } from './avatar.js';
import { log } from '../core/log.js';

const RAY_SECS = 2; // 6.4: the point ray lasts about 2s
const RAY_ALPHA = 0.55;
const SHOT_AT = 0.45; // the shoot clip recoils 0.45s in
const MUZZLE_SECS = 0.2;
const BEAM_SECS = 0.16;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export function createFx({ scene, avatars, table, tex = {}, flash = () => {} }) {
  const rays = Array.from({ length: 8 }, (_, slot) => ({ slot, pr: createPointRay(scene), on: false, t: 0, secs: RAY_SECS, target: -1 }));
  const beam = createPointRay(scene);
  beam.mesh.scale.x = 4; // a thicker, brighter ray for the shot (show() only sets the length)
  beam.mesh.scale.y = 4;
  beam.mesh.material.color.set(0xfff2c0);
  const muzzle = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: 0xffe2a0, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }));
  muzzle.visible = false;
  scene.add(muzzle);
  const timers = [];
  const cues = [];
  const shake = { amp: 0, secs: 0, t: 0 };
  let reduced = false;
  let clock = 0;
  let beamT = BEAM_SECS;
  let muzzleT = MUZZLE_SECS;

  const emit = (name) => cues.forEach((fn) => { try { fn(name); } catch (e) { log('error', 'fx cue', e); } });
  const stopShake = () => { shake.secs = 0; table.group.position.set(0, 0, 0); };
  const hideRays = () => rays.forEach((r) => { r.on = false; r.pr.hide(); });

  const api = {
    rays, beam, muzzle,
    setReduced(b) { reduced = !!b; if (reduced) stopShake(); },
    onCue(fn) { cues.push(fn); }, // fn(name): 'thunder' | 'shot' | 'slam'
    after(secs, fn) { timers.push({ t: secs, fn }); },
    pointRay(from, to, secs = RAY_SECS) { // the avatar must be playing 'point'; the ray follows the fingertip and ends at the target's head
      const r = rays[from];
      if (r && to >= 0) Object.assign(r, { on: true, t: 0, secs, target: to });
    },
    slam() { api.shake(0.006, 0.3); emit('slam'); },
    shake(amp = 0.006, secs = 0.3) { if (!reduced) Object.assign(shake, { amp, secs, t: 0 }); },
    lightning() { flash(1); emit('thunder'); },
    shot(from, to) { // Sheriff: raise the arm, then flash, beam and a jolt at the recoil
      const a = avatars.get(from);
      if (!a || to < 0) return;
      a.play('shoot', { target: to });
      api.after(reduced ? 0.2 : SHOT_AT, () => {
        const ray = a.pointRay();
        const tip = ray.tip || ray.origin;
        const head = headWorld(to);
        const d = dist(tip, head) || 1;
        muzzle.position.set(tip.x, tip.y, tip.z);
        muzzle.visible = true;
        muzzleT = 0;
        beam.show({ origin: tip, dir: { x: (head.x - tip.x) / d, y: (head.y - tip.y) / d, z: (head.z - tip.z) / d } }, d);
        beam.mesh.material.opacity = 0.95;
        beamT = 0;
        flash(0.5);
        api.shake(0.012, 0.3);
        emit('shot');
        const v = avatars.get(to);
        if (v) v.play('gasp'); // refused when the target is already dead (locked)
      });
    },
    hideRays,
    clear() { hideRays(); beam.hide(); beamT = BEAM_SECS; muzzle.visible = false; muzzleT = MUZZLE_SECS; timers.length = 0; stopShake(); },
    update(dt) {
      clock += dt;
      timers.forEach((x) => { x.t -= dt; });
      timers.filter((x) => x.t <= 0).forEach((x) => {
        timers.splice(timers.indexOf(x), 1);
        try { x.fn(); } catch (e) { log('error', 'fx timer', e); }
      });
      rays.forEach((r) => {
        if (!r.on) return;
        r.t += dt;
        const a = avatars.get(r.slot);
        if (r.t >= r.secs || !a || !a.group.visible || a.name !== 'point') { r.on = false; r.pr.hide(); return; }
        const alpha = RAY_ALPHA * Math.min(clamp01((r.t - 0.3) / 0.3), clamp01((r.secs - r.t) / 0.3)); // wait for the arm, fade at the end
        if (alpha <= 0.01) { r.pr.hide(); return; }
        const ray = a.pointRay();
        const tip = ray.tip || ray.origin;
        r.pr.show({ origin: tip, dir: ray.dir }, Math.max(0.3, dist(tip, headWorld(r.target)) - 0.18));
        r.pr.mesh.material.opacity = alpha;
      });
      if (beamT < BEAM_SECS) { beamT += dt; const k = 1 - beamT / BEAM_SECS; if (k <= 0) beam.hide(); else beam.mesh.material.opacity = 0.95 * k; }
      if (muzzleT < MUZZLE_SECS) {
        muzzleT += dt;
        const k = 1 - muzzleT / MUZZLE_SECS;
        muzzle.visible = k > 0;
        muzzle.material.opacity = Math.max(0, k);
        muzzle.scale.setScalar(0.12 + 0.5 * Math.max(0, k));
      }
      if (shake.secs > 0) {
        shake.t += dt;
        const k = 1 - shake.t / shake.secs;
        if (k <= 0) stopShake(); else table.group.position.set(Math.sin(clock * 90) * shake.amp * k, 0, Math.cos(clock * 77) * shake.amp * k);
      }
    },
  };
  return api;
}
