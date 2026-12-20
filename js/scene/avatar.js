// Avatars: one per seat, same API whether it is the procedural figure or an avatar.glb (spec 7.2). Clips: idle, nod, shake, shrug,
// gasp, thumbsUp, thumbsDown, raiseHand, point, slam, shoot, headsDown, slump. One-shots return to idle; headsDown and slump are held.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { createProcAvatar, lookFor } from './avatarProc.js';
import { createAnimator, CLIP_NAMES, restHeadCenter } from './anim.js';
import { seatAngle, SEAT_R, SEAT_Y } from './seats.js';
import { log } from '../core/log.js';

export const HELD = Object.freeze(['headsDown', 'slump']);
const GRAY = new THREE.Color(0x6a6a6a);

export function seatFrame(slot) { // avatar space -> world: origin = seat point, +Z faces the table centre
  const a = seatAngle(slot);
  return { x: SEAT_R * Math.sin(a), y: SEAT_Y, z: SEAT_R * Math.cos(a), yaw: a + Math.PI };
}
export function toWorld(v, f) {
  const c = Math.cos(f.yaw), s = Math.sin(f.yaw);
  return { x: v[0] * c + v[2] * s + f.x, y: v[1] + f.y, z: -v[0] * s + v[2] * c + f.z };
}
export const headWorld = (slot) => toWorld(restHeadCenter(), seatFrame(slot)); // where a seat's head sits at rest (aim target)

function procImpl(slot, group, frame) {
  const p = createProcAvatar(slot);
  group.add(p.root);
  const anim = createAnimator(p.bones, { seed: slot + 1, frame });
  return {
    kind: 'proc', clips: new Set(CLIP_NAMES), bones: p.bones, tips: p.tips, meshes: p.meshes, look: p.look,
    play: (n, o) => anim.play(n, o), update: (dt) => anim.update(dt), lock: (b) => anim.lock(b), pointRay: () => anim.pointRay(),
    get name() { return anim.name; }, get held() { return anim.held; }, get locked() { return anim.locked; }, get pose() { return anim.pose; },
    setTint(hex) { p.material.color.set(hex); },
    setHeadVisible(b) { p.meshes.head.visible = b; },
  };
}

function glbImpl(slot, group, frame, model) {
  const root = cloneSkinned(model);
  const look = lookFor(slot);
  const colors = { Skin: look.skin, Outfit: look.outfit, Accent: look.accent, Hair: look.hair };
  const mats = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    const own = (m) => { const c = m.clone(); if (colors[m.name] !== undefined) c.color.set(colors[m.name]); c.userData.base = c.color.clone(); mats.push(c); return c; };
    o.material = Array.isArray(o.material) ? o.material.map(own) : own(o.material);
    o.castShadow = o.name === 'Body';
  });
  group.add(root);
  const mixer = new THREE.AnimationMixer(root);
  const clips = new Map(((model.userData && model.userData.animations) || []).map((c) => [c.name, c]));
  const actions = new Map();
  let cur = null, name = 'idle', locked = false, aimTarget = null, aimW = 0;
  const bone = (n) => root.getObjectByName(n);
  const warned = new Set();
  function action(n) {
    if (!actions.has(n)) {
      const a = mixer.clipAction(clips.get(n));
      if (n === 'idle') a.setLoop(THREE.LoopRepeat, Infinity); else { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
      actions.set(n, a);
    }
    return actions.get(n);
  }
  const impl = {
    kind: 'glb', clips: new Set(clips.keys()), bones: {}, tips: {}, meshes: {}, look,
    play(n, o = {}) {
      if (locked && !o.force) return false;
      if (!clips.has(n)) {
        if (!warned.has(n)) { warned.add(n); log('warn', `avatar.glb has no clip ${n}`); }
        if (n === 'idle' || !clips.has('idle')) return false;
        n = 'idle';
      }
      const next = action(n);
      next.reset().fadeIn(0.25).play();
      if (cur && cur !== next) cur.fadeOut(0.25);
      cur = next;
      name = n;
      aimTarget = n === 'point' || n === 'shoot' ? o.target || null : null;
      return true;
    },
    update(dt) {
      mixer.update(dt);
      const spine = bone('Spine');
      aimW += ((aimTarget ? 1 : 0) - aimW) * Math.min(1, dt * 8);
      if (spine && aimTarget && aimW > 0.01) { // turn the torso toward the target on top of the clip
        const dx = aimTarget.x - frame.x, dz = aimTarget.z - frame.z, c = Math.cos(frame.yaw), s = Math.sin(frame.yaw);
        spine.rotation.y += Math.max(-1, Math.min(1, Math.atan2(dx * c - dz * s, dx * s + dz * c))) * aimW;
      }
    },
    lock(b) { locked = !!b; },
    pointRay() {
      const hand = bone('RightHand') || root;
      root.updateMatrixWorld(true);
      const o = hand.getWorldPosition(new THREE.Vector3());
      const t = aimTarget || { x: o.x, y: o.y, z: o.z + 1 };
      const d = Math.hypot(t.x - o.x, t.y - o.y, t.z - o.z) || 1;
      return { origin: { x: o.x, y: o.y, z: o.z }, tip: { x: o.x, y: o.y, z: o.z }, dir: { x: (t.x - o.x) / d, y: (t.y - o.y) / d, z: (t.z - o.z) / d } };
    },
    setTint(hex) { const k = new THREE.Color(hex).r < 0.9 ? 0.85 : 0; mats.forEach((m) => { if (m.color) m.color.copy(m.userData.base).lerp(GRAY, k); }); },
    setHeadVisible(b) { const h = bone('Head'); if (h) h.scale.setScalar(b ? 1 : 0.001); },
    get name() { return name; }, get held() { return HELD.includes(name) && !!cur && cur.time >= cur.getClip().duration - 1e-3; }, get locked() { return locked; },
  };
  mixer.addEventListener('finished', (e) => { if (e.action === cur && !HELD.includes(name)) impl.play('idle'); });
  impl.play('idle');
  return impl;
}

export function createAvatar(slot, assets = {}) {
  const frame = seatFrame(slot);
  const group = new THREE.Group();
  group.position.set(frame.x, frame.y, frame.z);
  group.rotation.y = frame.yaw;
  const model = assets.models && assets.models.avatar;
  let impl = null;
  if (model) {
    try { impl = glbImpl(slot, group, frame, model); } catch (e) { log('warn', 'avatar.glb unusable, using the procedural avatar', e); group.children.slice().forEach((c) => group.remove(c)); }
  }
  if (!impl) impl = procImpl(slot, group, frame);
  let headHidden = false;
  const avatar = {
    slot, group, frame,
    get kind() { return impl.kind; }, get clips() { return impl.clips; }, get bones() { return impl.bones; }, get tips() { return impl.tips; },
    get meshes() { return impl.meshes; }, get look() { return impl.look; }, get name() { return impl.name; }, get held() { return impl.held; },
    get locked() { return impl.locked; }, get headHidden() { return headHidden; }, get pose() { return impl.pose || null; },
    play(name, o = {}) { // o.target: a seat number or a world point {x,y,z} (point / shoot)
      const t = typeof o.target === 'number' ? headWorld(o.target) : o.target;
      return impl.play(name, { ...o, target: t });
    },
    release() { return impl.play('idle'); },
    setDead(dead) { // slump and stay slumped until revived
      if (dead) { impl.lock(false); impl.play('slump', { force: true }); impl.lock(true); impl.setTint(0x777777); }
      else { impl.lock(false); impl.play('idle', { force: true }); impl.setTint(0xffffff); }
    },
    setHeadVisible(b) { headHidden = !b; impl.setHeadVisible(b); }, // the local player does not see their own head
    pointRay: () => impl.pointRay(),
    update: (dt) => impl.update(dt),
  };
  return avatar;
}

export function createAvatars(assets = {}) {
  const group = new THREE.Group();
  const list = [];
  for (let s = 0; s < 8; s++) { const a = createAvatar(s, assets); list.push(a); group.add(a.group); }
  return {
    group, list,
    get: (s) => list[s],
    setSeats(slots) { list.forEach((a, s) => { a.group.visible = slots.includes(s); }); },
    setLocal(slot) { list.forEach((a, s) => a.setHeadVisible(s !== slot)); },
    playAll(name, o) { list.forEach((a) => { if (a.group.visible) a.play(name, o); }); },
    update(dt) { list.forEach((a) => { if (a.group.visible) a.update(dt); }); },
  };
}
