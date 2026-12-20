// Composition root of the 3D scene: room + table + seats + lights. Later phases (camera, avatars, binding) hang off this.
import { seatSlots } from '../engine/draw.js';
import { buildTextures } from './assets.js';
import { createRoom } from './room.js';
import { createTable } from './table.js';
import { createSeats } from './seats.js';
import { createLights } from './lights.js';
import { createAvatars } from './avatar.js';
import { createBubbles } from './bubbles.js';

export function createStage({ renderer, scene, camera }, assets = { textures: {}, models: {} }) {
  const tex = buildTextures(assets);
  const room = createRoom(tex, assets);
  const table = createTable(tex, assets);
  const seats = createSeats(assets);
  const lights = createLights(scene, { shadows: !!(renderer && renderer.shadowMap && renderer.shadowMap.enabled) });
  const avatars = createAvatars(assets);
  const bubbles = createBubbles({ scene });
  scene.add(room.group, table.group, seats.group, avatars.group);
  const updaters = [];
  lights.onTween((day) => { table.setDay(day); room.setNight(1 - day); });
  room.onFlash = lights.flash;
  let slots = [];
  let t = 0;
  const stage = {
    scene, camera, room, table, seats, lights, avatars, bubbles,
    get slots() { return slots.slice(); },
    get night() { return lights.night; },
    setPlayers(n) { // seats follow seatSlots(n); empty slots lose chair, plate and candle
      slots = seatSlots(Math.min(8, Math.max(1, n)));
      seats.setSeats(slots);
      table.setSeats(slots);
      avatars.setSeats(slots);
      return slots.slice();
    },
    setNight(b, instant = false) { lights.setNight(b, instant); },
    setDead(slot, dead = true) { seats.setDead(slot, dead); table.setCandleLit(slot, !dead); avatars.get(slot).setDead(dead); },
    onUpdate(fn) { updaters.push(fn); },
    flash(v = 1) { room.flash(v); },
    update(dt) { t += dt; room.update(dt, t); table.update(dt, t); lights.update(dt, t); avatars.update(dt); bubbles.update(dt); updaters.forEach((fn) => fn(dt, t)); },
  };
  stage.setPlayers(5);
  lights.setNight(false, true);
  return stage;
}
