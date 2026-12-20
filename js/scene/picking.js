// Invisible capsule hitboxes per seat (work before avatars exist), hover/tap raycasting, and the select -> confirm store with ring highlights.
import * as THREE from 'three';
import { polar, SEAT_R } from './seats.js';

const DRAG_PX = 8; // movement beyond this is a drag, not a tap
const TAP_MS = 600;

function ringTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 34, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255,214,140,0)');
  grad.addColorStop(0.55, 'rgba(255,214,140,0.95)');
  grad.addColorStop(1, 'rgba(255,170,60,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createPicking({ scene, camera, canvas, tablet = null }) {
  const group = new THREE.Group();
  scene.add(group);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const boxes = [];
  const rings = new THREE.Group();
  const ringMat = (color, opacity) => new THREE.SpriteMaterial({ map: ringTexture(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false });
  const selMat = ringMat(0xffd28a, 1);
  const hoverMat = ringMat(0xffffff, 0.35);
  const selRing = new THREE.Sprite(selMat);
  const hoverRing = new THREE.Sprite(hoverMat);
  [selRing, hoverRing].forEach((r) => { r.visible = false; rings.add(r); });
  for (let s = 0; s < 8; s++) {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.6, 4, 8), hitMat);
    m.position.copy(polar(SEAT_R - 0.05, s, 0.95));
    m.userData.slot = s;
    boxes.push(m);
    group.add(m);
  }
  group.add(rings);
  let tabletBox = null;
  if (tablet) {
    tabletBox = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.32), hitMat);
    tabletBox.position.set(0, 0.05, 0);
    tabletBox.userData.tablet = true;
    tablet.add(tabletBox);
  }

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const subs = {};
  let active = [];
  let selectable = null; // null = every occupied seat
  const st = { hover: null, focus: null, pending: null };
  const emit = (type, v) => (subs[type] || []).slice().forEach((fn) => fn(v));
  const isSelectable = (s) => active.includes(s) && (selectable === null || selectable.includes(s));

  function place(ring, slot, scale) {
    ring.visible = slot !== null;
    if (slot === null) return;
    ring.position.copy(polar(SEAT_R - 0.1, slot, 1.0));
    ring.scale.set(scale, scale, 1);
  }
  const showRings = () => { place(selRing, st.pending, 1.25); place(hoverRing, st.hover !== null && st.hover !== st.pending ? st.hover : null, 1.05); };

  const api = {
    group, boxes, tabletBox, state: st,
    on(type, fn) { (subs[type] = subs[type] || []).push(fn); return () => { subs[type] = subs[type].filter((f) => f !== fn); }; },
    setSlots(slots) { active = slots.slice(); if (st.pending !== null && !active.includes(st.pending)) api.cancel(); if (st.hover !== null && !active.includes(st.hover)) api.setHover(null); },
    setSelectable(slots) { selectable = slots ? slots.slice() : null; if (st.pending !== null && !isSelectable(st.pending)) api.cancel(); },
    isSelectable,
    has: (slot) => active.includes(slot),
    pickAt(cx, cy) { // -> { type: 'seat', slot } | { type: 'tablet' } | null
      const r = canvas.getBoundingClientRect();
      ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
      camera.updateMatrixWorld(true);
      group.updateMatrixWorld(true);
      if (tablet) tablet.updateMatrixWorld(true);
      raycaster.setFromCamera(ndc, camera);
      const targets = boxes.filter((b) => active.includes(b.userData.slot)).concat(tabletBox ? [tabletBox] : []);
      const hit = raycaster.intersectObjects(targets, false)[0];
      if (!hit) return null;
      return hit.object.userData.tablet ? { type: 'tablet' } : { type: 'seat', slot: hit.object.userData.slot };
    },
    setHover(slot) {
      if (slot === st.hover) return;
      st.hover = slot;
      showRings();
      emit('hover', slot);
    },
    select(slot) { // pending selection; Confirm / Enter then acts on it (6.2)
      if (slot === null) { api.cancel(); return true; }
      if (!isSelectable(slot)) return false;
      st.pending = slot;
      st.focus = slot;
      showRings();
      emit('select', slot);
      return true;
    },
    confirm() {
      if (st.pending === null) return null;
      const s = st.pending;
      emit('confirm', s);
      st.pending = null;
      showRings();
      emit('select', null);
      return s;
    },
    cancel() {
      if (st.pending === null) return;
      st.pending = null;
      showRings();
      emit('cancel');
      emit('select', null);
    },
    setFocus(slot) { st.focus = slot; },
    update(dt, t) { selMat.opacity = 0.75 + 0.25 * Math.sin(t * 5); },
    _emit: emit,
  };
  return api;
}

const inField = (e) => e.ctrlKey || e.metaKey || e.altKey || (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName));

// DOM side: hover (mouse/pen), tap detection, Enter = confirm, Esc = cancel. `now` is injectable for tests.
export function bindPickingInput(picking, canvas, now = () => performance.now()) {
  let press = null;
  const down = (e) => { press = { id: e.pointerId, x: e.clientX, y: e.clientY, t: now() }; };
  const move = (e) => {
    if (e.pointerType === 'touch' || (e.buttons && e.buttons !== 0)) return;
    const hit = picking.pickAt(e.clientX, e.clientY);
    picking.setHover(hit && hit.type === 'seat' ? hit.slot : null);
    canvas.style.cursor = hit ? 'pointer' : '';
  };
  const up = (e) => {
    const p = press;
    press = null;
    if (!p || p.id !== e.pointerId) return;
    if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > DRAG_PX || now() - p.t > TAP_MS) return;
    const hit = picking.pickAt(e.clientX, e.clientY);
    if (!hit) return;
    picking._emit(hit.type === 'tablet' ? 'tablet' : 'tap', hit.type === 'tablet' ? undefined : hit.slot);
  };
  const leave = () => picking.setHover(null);
  const kd = (e) => {
    if (inField(e)) return;
    if (e.key === 'Enter') picking.confirm();
    else if (e.key === 'Escape') picking.cancel();
  };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointerleave', leave);
  window.addEventListener('keydown', kd);
  return () => {
    canvas.removeEventListener('pointerdown', down);
    canvas.removeEventListener('pointermove', move);
    canvas.removeEventListener('pointerup', up);
    canvas.removeEventListener('pointerleave', leave);
    window.removeEventListener('keydown', kd);
  };
}
