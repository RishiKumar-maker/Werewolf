// Procedural fallback avatar: a seated figure of 6 merged, vertex-coloured meshes (torso, head, 2 upper arms, 2 forearms)
// on named bone groups. One material per avatar, so 6 draw calls per seat.
import * as THREE from 'three';
import { merge } from './build.js';
import { COLORS, SKINS, HAIRS, HAIR_STYLES, ACCENT } from '../data/palette.js';
import { JOINTS, TIP } from './anim.js';

const shade = (hex, k) => { // '#rrggbb' -> darker number
  const n = parseInt(hex.slice(1), 16);
  const c = (v) => Math.round(v * k);
  return (c((n >> 16) & 255) << 16) | (c((n >> 8) & 255) << 8) | c(n & 255);
};
export function lookFor(slot) { // 8 recolors: outfit = the seat colour, plus skin, hair colour and hair style per seat
  return { outfit: shade(COLORS[slot], 0.78), skin: parseInt(SKINS[slot].slice(1), 16), hair: parseInt(HAIRS[slot].slice(1), 16), accent: parseInt(ACCENT.slice(1), 16), style: HAIR_STYLES[slot] };
}

function tint(geo, hex) { // bake a colour into the geometry (vertex colours, linear)
  const c = new THREE.Color(hex);
  const n = geo.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(a, 3));
  return geo;
}
const box = (w, h, d, x, y, z, hex) => tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex);
const ball = (r, x, y, z, hex, ws = 8, hs = 6) => tint(new THREE.SphereGeometry(r, ws, hs).translate(x, y, z), hex);
const tube = (r0, r1, h, x, y, z, hex, seg = 8) => tint(new THREE.CylinderGeometry(r0, r1, h, seg).translate(x, y, z), hex);

const torsoGeo = (L) => merge([
  box(0.38, 0.5, 0.22, 0, 0.26, 0, L.outfit), box(0.42, 0.1, 0.2, 0, 0.46, 0, L.outfit), box(0.34, 0.14, 0.24, 0, 0.04, 0, L.outfit),
  tube(0.05, 0.055, 0.09, 0, 0.545, 0.01, L.skin), tube(0.085, 0.09, 0.03, 0, 0.52, 0.01, L.accent, 10), box(0.04, 0.3, 0.02, 0, 0.3, 0.115, L.accent),
]);
function headGeo(L) { // pivot = neck, face looks toward +Z, centre 0.12 above the pivot
  const parts = [
    ball(0.11, 0, 0.12, 0, L.skin, 14, 10), box(0.022, 0.03, 0.03, 0, 0.115, 0.11, L.skin),
    ball(0.012, -0.04, 0.14, 0.098, 0x1a1210, 6, 4), ball(0.012, 0.04, 0.14, 0.098, 0x1a1210, 6, 4),
    ball(0.024, -0.108, 0.12, 0, L.skin, 6, 4), ball(0.024, 0.108, 0.12, 0, L.skin, 6, 4),
    tint(new THREE.SphereGeometry(0.118, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55).translate(0, 0.135, -0.005), L.hair),
  ];
  if (L.style === 'long') parts.push(box(0.23, 0.24, 0.06, 0, 0.06, -0.09, L.hair));
  if (L.style === 'bun') parts.push(ball(0.05, 0, 0.27, -0.03, L.hair));
  return merge(parts);
}
const upperGeo = (L) => merge([tube(0.045, 0.042, 0.27, 0, -0.135, 0, L.outfit), ball(0.058, 0, 0, 0, L.outfit)]);
const lowerGeo = (L, inner) => merge([ // forearm, cuff, hand and a thumb (points up when the fist is raised)
  tube(0.042, 0.038, 0.22, 0, -0.11, 0, L.outfit), tube(0.044, 0.044, 0.02, 0, -0.23, 0, L.accent), ball(0.05, 0, -0.28, 0, L.skin),
  tint(new THREE.CylinderGeometry(0.014, 0.011, 0.07, 6).rotateX(Math.PI / 2).translate(inner, -0.275, 0.05), L.skin),
]);

export function createProcAvatar(slot) {
  const L = lookFor(slot);
  const root = new THREE.Group();
  const bones = {};
  const node = (name, parent) => {
    const g = new THREE.Group();
    g.name = name;
    g.position.set(...JOINTS[name]);
    parent.add(g);
    bones[name] = g;
    return g;
  };
  const hips = node('hips', root);
  const spine = node('spine', hips);
  const chest = node('chest', spine);
  const head = node('head', chest);
  const lUp = node('lUpper', chest);
  const rUp = node('rUpper', chest);
  node('lLower', lUp);
  node('rLower', rUp);
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const mesh = (geo, parent, cast = false) => { const m = new THREE.Mesh(geo, material); m.castShadow = cast; parent.add(m); return m; };
  const meshes = {
    torso: mesh(torsoGeo(L), spine, true), head: mesh(headGeo(L), head),
    lUpper: mesh(upperGeo(L), lUp), rUpper: mesh(upperGeo(L), rUp),
    lLower: mesh(lowerGeo(L, -0.03), bones.lLower), rLower: mesh(lowerGeo(L, 0.03), bones.rLower),
  };
  const tips = { l: new THREE.Group(), r: new THREE.Group() }; // fingertip markers (FK checks, FX anchors)
  tips.l.position.set(...TIP);
  tips.r.position.set(...TIP);
  bones.lLower.add(tips.l);
  bones.rLower.add(tips.r);
  return { root, bones, meshes, tips, material, look: L };
}
