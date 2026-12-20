// Composition root of the 3D scene: room + table + seats + lights + avatars + bubbles + vote tokens + effects.
import { seatSlots } from '../engine/draw.js';
import { buildTextures } from './assets.js';
import { createRoom } from './room.js';
import { createTable } from './table.js';
import { createSeats } from './seats.js';
import { createLights } from './lights.js';
import { createAvatars } from './avatar.js';
import { createBubbles } from './bubbles.js';
import { createVotes } from './votes.js';
import { createFx } from './fx.js';

export function createStage({ renderer, scene, camera }, assets = { textures: {}, models: {} }) {
  const tex = buildTextures(assets);
  const room = createRoom(tex, assets);
  const table = createTable(tex, assets);
  const seats = createSeats(assets);
  const lights = createLights(scene, { shadows: !!(renderer && renderer.shadowMap && renderer.shadowMap.enabled) });
  const avatars = createAvatars(assets);
  const bubbles = createBubbles({ scene });
  const votes = createVotes({ scene });
  const fx = createFx({ scene, avatars, table, tex, flash: (v) => room.flash(v) });
  scene.add(room.group, table.group, seats.group, avatars.group);
  const updaters = [];
  lights.onTween((day) => { table.setDay(day); room.setNight(1 - day); });
  room.onFlash = lights.flash;
  let slots = [];
  let t = 0;
  const stage = {
    scene, camera, room, table, seats, lights, avatars, bubbles, votes, fx,
    get slots() { return slots.slice(); },
    get night() { return lights.night; },
    setPlayers(n) { return stage.setSlots(seatSlots(Math.min(8, Math.max(1, n)))); }, // seats follow seatSlots(n)
    setSlots(list) { // explicit seat slots (the engine's player seats); empty slots lose chair, plate and candle
      slots = list.slice().sort((a, b) => a - b);
      seats.setSeats(slots);
      table.setSeats(slots);
      avatars.setSeats(slots);
      return slots.slice();
    },
    setNight(b, instant = false) { lights.setNight(b, instant); },
    setDead(slot, dead = true) { seats.setDead(slot, dead); table.setCandleLit(slot, !dead); avatars.get(slot).setDead(dead); },
    reset() { // a quiet, lit table: everyone alive, no tokens, rays, bubbles, spotlight or pending effects
      votes.clear();
      fx.clear();
      bubbles.items.forEach((it) => bubbles.hide(it.slot));
      lights.setSpot(null);
      slots.forEach((s) => stage.setDead(s, false));
      lights.setNight(false, true);
    },
    setReducedMotion(b) { votes.setReduced(b); fx.setReduced(b); },
    onUpdate(fn) { updaters.push(fn); return () => { const i = updaters.indexOf(fn); if (i >= 0) updaters.splice(i, 1); }; },
    flash(v = 1) { room.flash(v); },
    update(dt) { t += dt; room.update(dt, t); table.update(dt, t); lights.update(dt, t); avatars.update(dt); bubbles.update(dt); fx.update(dt); votes.update(dt); updaters.slice().forEach((fn) => fn(dt, t)); },
  };
  stage.setPlayers(5);
  lights.setNight(false, true);
  return stage;
}
