// Seat layout (shared constants) and the eight chairs. Slot 0 is at +Z, slots grow toward +X; slots come from seatSlots(n).
import * as THREE from 'three';
import { part, merge } from './build.js';

export const TABLE_R = 1.9; // octagon circumradius
export const TABLE_Y = 0.75; // table top height
export const SEAT_R = 2.45; // seat point radius
export const SEAT_Y = 0.46; // seat point height
export const CAM_R = 2.55; // eye radius (6.1)
export const CAM_Y = 1.25; // eye height (6.1)
export const seatAngle = (slot) => (slot * Math.PI) / 4; // measured from +Z toward +X
export const polar = (r, slot, y = 0) => new THREE.Vector3(r * Math.sin(seatAngle(slot)), y, r * Math.cos(seatAngle(slot)));
export const seatPose = (slot) => ({
  angle: seatAngle(slot), seat: polar(SEAT_R, slot, SEAT_Y), eye: polar(CAM_R, slot, CAM_Y), yaw: seatAngle(slot) + Math.PI,
});

const GRAY = new THREE.Color(0x555555);
const box = (w, h, d, x, y, z) => part(new THREE.BoxGeometry(w, h, d), x, y, z);

function chairGeometry() { // origin on the floor under the seat centre, front is +Z
  const frame = [
    box(0.05, 0.44, 0.05, -0.2, 0.22, 0.2), box(0.05, 0.44, 0.05, 0.2, 0.22, 0.2),
    box(0.05, 1.18, 0.05, -0.2, 0.59, -0.2), box(0.05, 1.18, 0.05, 0.2, 0.59, -0.2),
    box(0.46, 0.06, 0.46, 0, 0.43, 0), box(0.46, 0.08, 0.05, 0, 1.15, -0.2), box(0.4, 0.05, 0.04, 0, 0.74, -0.2),
  ];
  const cushion = [box(0.4, 0.06, 0.4, 0, 0.49, 0), box(0.34, 0.46, 0.04, 0, 0.93, -0.18)];
  return { frame: merge(frame), cushion: merge(cushion) };
}

function ownMaterials(root) { // per-chair materials so one chair can fade without the others
  const own = (m) => {
    const c = m.clone();
    if (c.color) c.userData.base = c.color.clone();
    return c;
  };
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.material = Array.isArray(o.material) ? o.material.map(own) : own(o.material);
    o.castShadow = true;
  });
}

export function createSeats(assets = {}) {
  const group = new THREE.Group();
  const chairs = [];
  const geo = chairGeometry();
  for (let s = 0; s < 8; s++) {
    const chair = new THREE.Group();
    if (assets.models && assets.models.chair) chair.add(assets.models.chair.clone(true));
    else {
      chair.add(new THREE.Mesh(geo.frame, new THREE.MeshStandardMaterial({ color: 0x3a2415, roughness: 0.75 })));
      chair.add(new THREE.Mesh(geo.cushion, new THREE.MeshStandardMaterial({ color: 0x5b1f2a, roughness: 0.95 })));
    }
    ownMaterials(chair);
    if (!(assets.models && assets.models.chair)) chair.children[1].castShadow = false; // the cushion rides inside the frame's shadow
    chair.position.copy(polar(SEAT_R, s, 0));
    chair.rotation.y = seatAngle(s) + Math.PI; // local +Z faces the table centre
    chair.userData.slot = s;
    chairs.push(chair);
    group.add(chair);
  }
  return {
    group, chairs,
    setSeats(slots) { chairs.forEach((c, s) => { c.visible = slots.includes(s); }); },
    setDead(slot, dead) { // desaturate the chair of a dead player
      chairs[slot].traverse((o) => {
        if (!o.isMesh) return;
        [].concat(o.material).forEach((m) => { if (m.userData.base) m.color.copy(m.userData.base).lerp(GRAY, dead ? 0.85 : 0); });
      });
    },
  };
}
