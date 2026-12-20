// Octagon table, cloth, vote tray, hanging lamp, plates with seat numbers, candles, tablet mesh.
import * as THREE from 'three';
import { part, merge } from './build.js';
import { TABLE_R, TABLE_Y, polar, seatAngle } from './seats.js';

export const PLATE_R = 1.3;
export const CANDLE_R = 0.95;
export const TABLET_R = 1.62;
export const TRAY_Y = TABLE_Y + 0.062; // vote tokens rest here (Phase 8)
export const LAMP_Y = 2.45;
const OCT = Math.PI / 8; // rotates the prism so an edge (not a corner) faces seat 0

export function createTable(tex, assets = {}) {
  const group = new THREE.Group();
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); group.add(m); return m; };
  const models = assets.models || {};

  const top = add(new THREE.CylinderGeometry(TABLE_R, TABLE_R, 0.08, 8).translate(0, TABLE_Y - 0.04, 0), std({ map: tex.tableWood, color: 0xb59a86, roughness: 0.45 }));
  top.rotation.y = OCT;
  top.castShadow = true;
  top.receiveShadow = true;
  const under = add(merge([
    part(new THREE.CylinderGeometry(1.72, 1.55, 0.16, 8), 0, TABLE_Y - 0.16, 0, 0, OCT),
    part(new THREE.CylinderGeometry(0.3, 0.42, 0.5, 12), 0, 0.33, 0),
    part(new THREE.CylinderGeometry(0.95, 1.05, 0.06, 8), 0, 0.03, 0, 0, OCT),
  ]), std({ color: 0x24150e, roughness: 0.6 }));
  under.castShadow = true;
  add(part(new THREE.CylinderGeometry(0.98, 0.98, 0.006, 8), 0, TABLE_Y + 0.003, 0, 0, OCT), std({ color: 0x5e1a24, roughness: 1 }));
  add(new THREE.CylinderGeometry(0.46, 0.48, 0.045, 28).translate(0, TABLE_Y + 0.03, 0), std({ color: 0xc09a48, metalness: 0.35, roughness: 0.45 }));
  add(new THREE.CylinderGeometry(0.41, 0.41, 0.012, 28).translate(0, TABLE_Y + 0.054, 0), std({ color: 0x2a0d18, roughness: 1 }));

  // hanging lamp over the centre: iron frame, six candle flames, glow
  const iron = [part(new THREE.CylinderGeometry(0.008, 0.008, 1.55, 6), 0, 3.22, 0), part(new THREE.TorusGeometry(0.38, 0.018, 8, 24), 0, LAMP_Y, 0, Math.PI / 2), part(new THREE.SphereGeometry(0.06, 8, 6), 0, LAMP_Y, 0)];
  const flames = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    iron.push(part(new THREE.CylinderGeometry(0.02, 0.02, 0.14, 8), 0.38 * Math.sin(a), LAMP_Y + 0.08, 0.38 * Math.cos(a)));
    flames.push(part(new THREE.SphereGeometry(0.024, 6, 4), 0.38 * Math.sin(a), LAMP_Y + 0.19, 0.38 * Math.cos(a)));
  }
  [0, 1, 2].forEach((i) => iron.push(part(new THREE.BoxGeometry(0.76, 0.012, 0.012), 0, LAMP_Y, 0, 0, (i * Math.PI) / 3)));
  add(merge(iron), std({ color: 0x15100d, roughness: 0.5 }));
  const lampFlameMat = new THREE.MeshBasicMaterial({ color: 0xffd08a, transparent: true, toneMapped: false });
  const lampFlames = add(merge(flames), lampFlameMat);
  const glowMat = new THREE.SpriteMaterial({ map: tex.glow, color: 0xffa860, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false });
  const lampGlow = new THREE.Sprite(glowMat);
  lampGlow.position.set(0, LAMP_Y + 0.2, 0);
  group.add(lampGlow);

  // plates, candles (flame mesh + glow sprite) per slot
  const plates = [];
  const candles = [];
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffc46b, toneMapped: false });
  const candleBody = merge([part(new THREE.CylinderGeometry(0.022, 0.022, 0.17, 10), 0, 0.095, 0), part(new THREE.CylinderGeometry(0.055, 0.06, 0.012, 14), 0, 0.006, 0)]);
  const candleMat = std({ color: 0xe9dcc0, roughness: 0.7 });
  for (let s = 0; s < 8; s++) {
    const plate = new THREE.Mesh(new THREE.CircleGeometry(0.19, 32).rotateX(-Math.PI / 2), std({ map: tex.plate(s + 1), roughness: 0.4 }));
    plate.position.copy(polar(PLATE_R, s, TABLE_Y + 0.004));
    plate.rotation.y = seatAngle(s); // number reads upright from the seat
    plate.receiveShadow = true;
    plate.userData.seat = s + 1;
    group.add(plate);
    plates.push(plate);
    const c = new THREE.Group();
    c.position.copy(polar(CANDLE_R, s, TABLE_Y));
    if (models.candle) c.add(models.candle.clone(true));
    else c.add(new THREE.Mesh(candleBody, candleMat));
    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), flameMat);
    flame.position.set(0, 0.205, 0);
    const glow = new THREE.Sprite(glowMat);
    glow.position.set(0, 0.21, 0);
    c.add(flame, glow);
    group.add(c);
    candles.push({ group: c, flame, glow });
  }

  // tablet mesh in front of the local seat
  const tablet = new THREE.Group();
  const screenMat = std({ color: 0x0b1018, emissive: 0x4aa8ff, emissiveIntensity: 0, roughness: 0.3 });
  if (models.tablet) tablet.add(models.tablet.clone(true));
  else {
    tablet.add(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.012, 0.24).translate(0, 0.006, 0), std({ color: 0x1b1d22, roughness: 0.4 })));
    tablet.add(new THREE.Mesh(new THREE.PlaneGeometry(0.31, 0.21).rotateX(-Math.PI / 2).translate(0, 0.0125, 0), screenMat));
  }
  tablet.userData.kind = 'tablet';
  group.add(tablet);

  const seated = Array(8).fill(false);
  const lit = Array(8).fill(true);
  let day = 1;
  let glow = 0;
  const api = {
    group, top, plates, candles, tablet, lampFlames, lampGlow,
    setSeats(slots) {
      plates.forEach((p, s) => { seated[s] = slots.includes(s); p.visible = seated[s]; candles[s].group.visible = seated[s]; });
    },
    setDay(k) { // 1 = lamp and candles lit, 0 = all out
      day = k;
      lampFlameMat.opacity = k;
      lampFlames.visible = k > 0.01;
      lampGlow.visible = k > 0.01;
      lampGlow.scale.setScalar(1.5 * k);
    },
    setCandleLit(slot, on) { lit[slot] = on; if (!on) { candles[slot].flame.visible = false; candles[slot].glow.visible = false; } },
    setTabletSlot(slot) {
      tablet.position.copy(polar(TABLET_R, slot, TABLE_Y + 0.004));
      tablet.rotation.y = seatAngle(slot);
    },
    setTabletGlow(v) { glow = v; },
    update(dt, t) {
      candles.forEach((c, s) => {
        const on = seated[s] && lit[s] && day > 0.01;
        c.flame.visible = on;
        c.glow.visible = on;
        if (!on) return;
        const f = 0.5 * Math.sin(t * 11 + s * 1.7) + 0.5 * Math.sin(t * 17.3 + s * 3.1);
        c.flame.scale.set(day, day * (1.8 + 0.25 * f), day);
        c.glow.scale.setScalar(0.34 * day * (1 + 0.08 * f));
      });
      screenMat.emissiveIntensity = glow * (0.6 + 0.4 * Math.sin(t * 4));
    },
    screenMat,
  };
  api.setTabletSlot(0);
  return api;
}
