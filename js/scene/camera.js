// First-person look-only camera (spec 6.1): fixed eye at the local seat, yaw +/-80, pitch -40..+15, damped, snap to a seat in 0.5s.
import { polar, seatAngle, CAM_R, CAM_Y } from './seats.js';
import { on as onViewport } from '../core/viewport.js';

const DEG = Math.PI / 180;
export const YAW_LIMIT = 80;
export const PITCH_MIN = -40;
export const PITCH_MAX = 15;
export const HFOV = 95;
export const DEFAULT_PITCH = -Math.atan((CAM_Y - 0.85) / CAM_R) / DEG; // looks at the table centre, about -8.9
const DAMP = 0.12;
const SNAP = 0.5;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (k) => k * k * (3 - 2 * k);
const wrap = (a) => ((((a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;

export function createCameraRig(camera) {
  let slot = 0;
  let yaw = 0, pitch = DEFAULT_PITCH; // current, degrees; yaw > 0 looks right
  let ty = 0, tp = DEFAULT_PITCH; // targets
  let tween = null;
  let sens = 1, reduced = false, enabled = true, down = false;
  const keys = { left: false, right: false, up: false, down: false };
  const subs = {};
  camera.rotation.order = 'YXZ';

  const emit = (type, v) => (subs[type] || []).forEach((fn) => fn(v));
  function apply() {
    if (!enabled) return;
    camera.position.copy(polar(CAM_R, slot, CAM_Y));
    camera.rotation.y = seatAngle(slot) - yaw * DEG;
    camera.rotation.x = pitch * DEG;
    camera.rotation.z = 0;
  }
  function fit() { // vertical FOV from the aspect for a 95 degree horizontal view, clamped 55..75
    const v = (2 * Math.atan(Math.tan((HFOV * DEG) / 2) / camera.aspect)) / DEG;
    camera.fov = clamp(v, 55, 75);
    camera.updateProjectionMatrix();
  }
  const hfovDeg = () => (2 * Math.atan(Math.tan((camera.fov * DEG) / 2) * camera.aspect)) / DEG;
  function startTween(y1, p1) {
    const dur = reduced ? 0.15 : SNAP;
    tween = { t: 0, dur, y0: yaw, p0: pitch, y1, p1 };
    ty = y1;
    tp = p1;
  }

  const rig = {
    camera,
    get slot() { return slot; },
    get yaw() { return yaw; },
    get pitch() { return pitch; },
    get target() { return { yaw: ty, pitch: tp }; },
    get snapping() { return tween !== null; },
    get sensitivity() { return sens; },
    get enabled() { return enabled; },
    get lookingDown() { return down; },
    hfov: hfovDeg,
    fit,
    on(type, fn) { (subs[type] = subs[type] || []).push(fn); },
    setEnabled(b) { enabled = !!b; if (enabled) apply(); },
    setSensitivity(v) { sens = clamp(v, 0.3, 3); },
    setReducedMotion(b) { reduced = !!b; },
    setLocalSlot(s) { slot = s; yaw = ty = 0; pitch = tp = DEFAULT_PITCH; tween = null; apply(); },
    setKey(name, v) { if (name in keys) keys[name] = !!v; },
    look(dYaw, dPitch) { // drag and key input; cancels a running snap
      if (!enabled) return;
      tween = null;
      ty = clamp(ty + dYaw, -YAW_LIMIT, YAW_LIMIT);
      tp = clamp(tp + dPitch, PITCH_MIN, PITCH_MAX);
    },
    center() { if (enabled) startTween(0, DEFAULT_PITCH); },
    snapTo(s) { // ease toward the avatar in seat s
      if (!enabled) return;
      if (s === slot) { startTween(0, DEFAULT_PITCH); return; }
      const eye = polar(CAM_R, slot, CAM_Y);
      const head = polar(2.45, s, 1.1);
      const dx = head.x - eye.x, dy = head.y - eye.y, dz = head.z - eye.z;
      const heading = Math.atan2(-dx, -dz);
      startTween(clamp(wrap(seatAngle(slot) - heading) / DEG, -YAW_LIMIT, YAW_LIMIT), clamp(Math.atan2(dy, Math.hypot(dx, dz)) / DEG, PITCH_MIN, PITCH_MAX));
    },
    toCameraSpace(p) { // x right, y up, z forward (positive in front of the camera)
      const a = camera.rotation.x, f = camera.rotation.y;
      const dx = p.x - camera.position.x, dy = p.y - camera.position.y, dz = p.z - camera.position.z;
      return {
        x: dx * Math.cos(f) - dz * Math.sin(f),
        y: dx * Math.sin(a) * Math.sin(f) + dy * Math.cos(a) + dz * Math.sin(a) * Math.cos(f),
        z: -dx * Math.cos(a) * Math.sin(f) + dy * Math.sin(a) - dz * Math.cos(a) * Math.cos(f),
      };
    },
    inView(p, margin = 1) {
      const c = rig.toCameraSpace(p);
      if (c.z <= 0.05) return false;
      const tv = Math.tan((camera.fov * DEG) / 2);
      return Math.abs(c.x) / (c.z * tv * camera.aspect) <= margin && Math.abs(c.y) / (c.z * tv) <= margin;
    },
    update(dt) {
      if (!enabled) return;
      if (tween) {
        tween.t += dt;
        const k = smooth(Math.min(1, tween.t / tween.dur));
        yaw = lerp(tween.y0, tween.y1, k);
        pitch = lerp(tween.p0, tween.p1, k);
        if (tween.t >= tween.dur) tween = null;
      } else {
        ty = clamp(ty + ((keys.right ? 1 : 0) - (keys.left ? 1 : 0)) * 70 * sens * dt, -YAW_LIMIT, YAW_LIMIT);
        tp = clamp(tp + ((keys.up ? 1 : 0) - (keys.down ? 1 : 0)) * 50 * sens * dt, PITCH_MIN, PITCH_MAX);
        const a = 1 - Math.pow(1 - (reduced ? 0.4 : DAMP), dt * 60); // frame-rate independent damping
        yaw += (ty - yaw) * a;
        pitch += (tp - pitch) * a;
      }
      apply();
      const nowDown = pitch < (down ? -26 : -30); // looking at the tablet: Phase 9 opens the panel
      if (nowDown !== down) { down = nowDown; emit('down', down); }
    },
  };
  onViewport('resize', fit);
  apply();
  return rig;
}

const typing = (e) => e.ctrlKey || e.metaKey || e.altKey || (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName));
const KEYMAP = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ArrowUp: 'up', ArrowDown: 'down' };

// DOM side: drag to look (grab the world), arrows / A D to look, C to centre.
export function bindCameraInput(rig, canvas) {
  let drag = null;
  const down = (e) => {
    if (drag || (e.pointerType === 'mouse' && e.button !== 0)) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* synthetic or lost pointer */ }
  };
  const move = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dpp = rig.hfov() / Math.max(1, canvas.clientWidth); // degrees per pixel: content follows the finger
    rig.look(-(e.clientX - drag.x) * dpp * rig.sensitivity, (e.clientY - drag.y) * dpp * rig.sensitivity);
    drag.x = e.clientX;
    drag.y = e.clientY;
  };
  const up = (e) => { if (drag && e.pointerId === drag.id) drag = null; };
  const kd = (e) => {
    if (typing(e)) return;
    if (e.key === 'c' || e.key === 'C') { rig.center(); return; }
    if (KEYMAP[e.key]) { rig.setKey(KEYMAP[e.key], true); e.preventDefault(); }
  };
  const ku = (e) => { if (KEYMAP[e.key]) rig.setKey(KEYMAP[e.key], false); };
  const blur = () => ['left', 'right', 'up', 'down'].forEach((k) => rig.setKey(k, false));
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  window.addEventListener('keydown', kd);
  window.addEventListener('keyup', ku);
  window.addEventListener('blur', blur);
  return () => {
    canvas.removeEventListener('pointerdown', down);
    canvas.removeEventListener('pointermove', move);
    canvas.removeEventListener('pointerup', up);
    canvas.removeEventListener('pointercancel', up);
    window.removeEventListener('keydown', kd);
    window.removeEventListener('keyup', ku);
    window.removeEventListener('blur', blur);
  };
}
