// Dining room shell (10 x 4 x 10 m): floor, rug, wallpaper over wainscot, ceiling, two storm windows, paintings, sideboard.
import * as THREE from 'three';
import { part, merge } from './build.js';

const SIZE = 10;
const H = 4;
const WAIN = 1.1;
// [x, z, yaw]: wall position and yaw; each wall plane faces into the room
const WALLS = [[0, -5, 0], [0, 5, Math.PI], [5, 0, -Math.PI / 2], [-5, 0, Math.PI / 2]];
const std = (o) => new THREE.MeshStandardMaterial(o);
// geometry in wall space (x along the wall, y up, z into the room) -> world
const onWall = (geo, w, x = 0, y = 0, z = 0) => part(geo.translate(x, y, z), w[0], 0, w[1], 0, w[2]);

export function createRoom(tex, assets = {}) {
  const group = new THREE.Group();
  const shell = new THREE.Group();
  group.add(shell);
  const add = (geo, mat, cast = false) => {
    const m = new THREE.Mesh(geo, mat);
    m.receiveShadow = true;
    m.castShadow = cast;
    shell.add(m);
    return m;
  };

  add(new THREE.PlaneGeometry(SIZE, SIZE).rotateX(-Math.PI / 2), std({ map: tex.floor, color: 0xcdb7a0, roughness: 0.55 }));
  add(new THREE.CircleGeometry(3.4, 48).rotateX(-Math.PI / 2).translate(0, 0.006, 0), std({ map: tex.rug, roughness: 1 }));
  add(new THREE.PlaneGeometry(SIZE, SIZE).rotateX(Math.PI / 2).translate(0, H, 0), std({ color: 0x1a1210, roughness: 1 }));
  add(merge(WALLS.map((w) => onWall(new THREE.PlaneGeometry(SIZE, H - WAIN), w, 0, WAIN + (H - WAIN) / 2, 0))), std({ map: tex.wallpaper, roughness: 0.9 }));
  add(merge(WALLS.map((w) => onWall(new THREE.PlaneGeometry(SIZE, WAIN), w, 0, WAIN / 2, 0.002))), std({ map: tex.trim, color: 0x8a6a58, roughness: 0.6 }));

  const trim = [];
  WALLS.forEach((w) => {
    trim.push(onWall(new THREE.BoxGeometry(SIZE, 0.07, 0.1), w, 0, WAIN, 0.05)); // chair rail
    trim.push(onWall(new THREE.BoxGeometry(SIZE, 0.18, 0.05), w, 0, 0.09, 0.025)); // baseboard
    trim.push(onWall(new THREE.BoxGeometry(SIZE, 0.14, 0.1), w, 0, H - 0.07, 0.05)); // crown
  });
  [-3.2, 0, 3.2].forEach((z) => trim.push(part(new THREE.BoxGeometry(SIZE, 0.22, 0.3), 0, H - 0.11, z))); // ceiling beams
  add(merge(trim), std({ color: 0x20130d, roughness: 0.5 }), true);

  // two tall windows in the north wall (the wall seat 0 faces): glass shows rain, frames, sills, curtains
  const N = WALLS[0];
  const glass = [];
  const frames = [];
  const curtains = [];
  [-2.2, 2.2].forEach((cx) => {
    glass.push(onWall(new THREE.PlaneGeometry(1.3, 2.3), N, cx, 2.35, 0.012));
    const f = (w, h, d, x, y, z) => frames.push(onWall(new THREE.BoxGeometry(w, h, d), N, cx + x, y, z));
    f(1.46, 0.08, 0.1, 0, 3.54, 0.05); f(1.46, 0.08, 0.1, 0, 1.16, 0.05);
    f(0.08, 2.46, 0.1, -0.69, 2.35, 0.05); f(0.08, 2.46, 0.1, 0.69, 2.35, 0.05);
    f(0.04, 2.3, 0.06, 0, 2.35, 0.04); f(1.3, 0.04, 0.06, 0, 2.35, 0.04);
    f(1.7, 0.06, 0.26, 0, 1.12, 0.13); f(2.5, 0.04, 0.04, 0, 3.7, 0.1);
    curtains.push(onWall(new THREE.BoxGeometry(0.4, 2.9, 0.14), N, cx - 1.0, 2.1, 0.1), onWall(new THREE.BoxGeometry(0.4, 2.9, 0.14), N, cx + 1.0, 2.1, 0.1));
  });
  const rainMat = new THREE.MeshBasicMaterial({ map: tex.rain, color: 0xffffff });
  add(merge(glass), rainMat);
  add(merge(frames), std({ color: 0x20130d, roughness: 0.5 }), true);
  add(merge(curtains), std({ color: 0x4a1620, roughness: 1 }), true);

  // paintings and a sideboard so no wall is bare
  const canvases = [];
  const gilt = [];
  [[WALLS[2], -2.4, 2.3, 1.3, 0.9], [WALLS[2], 2.4, 2.3, 1.3, 0.9], [WALLS[3], 0, 2.4, 1.8, 1.2], [WALLS[1], 0, 2.4, 1.6, 1.1]].forEach(([w, x, y, pw, ph]) => {
    canvases.push(onWall(new THREE.PlaneGeometry(pw, ph), w, x, y, 0.035));
    gilt.push(onWall(new THREE.BoxGeometry(pw + 0.14, ph + 0.14, 0.05), w, x, y, 0.025));
  });
  add(merge(canvases), std({ color: 0x2d3240, roughness: 0.9 }));
  add(merge(gilt), std({ color: 0x8a6a2c, metalness: 0.4, roughness: 0.5 }));
  add(merge([onWall(new THREE.BoxGeometry(2.6, 0.9, 0.55), WALLS[1], 0, 0.45, 0.3), onWall(new THREE.BoxGeometry(2.7, 0.05, 0.62), WALLS[1], 0, 0.925, 0.31)]), std({ color: 0x2b1a12, roughness: 0.55 }), true);

  if (assets.models && assets.models.room) { // optional room.glb replaces the whole procedural shell
    shell.visible = false;
    group.add(assets.models.room.clone(true));
  }

  let base = 0.95;
  let flashV = 0;
  let nextFlash = 12 + Math.random() * 18;
  const paintGlass = () => rainMat.color.setScalar(Math.min(4, base + flashV * 3));
  const api = {
    group, shell, rainMat, onFlash: null,
    setNight(k) { base = 0.95 - 0.6 * k; paintGlass(); },
    flash(v = 1) { flashV = Math.max(flashV, v); if (api.onFlash) api.onFlash(v); },
    update(dt) {
      tex.rain.offset.y -= dt * 0.9;
      nextFlash -= dt;
      if (nextFlash <= 0) { nextFlash = 12 + Math.random() * 20; api.flash(0.7 + Math.random() * 0.3); }
      if (flashV > 0) flashV = Math.max(0, flashV - dt * 3);
      paintGlass();
    },
  };
  api.setNight(0);
  return api;
}
