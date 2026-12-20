// Phase 12: the 3D table behind the lobby. Everyone in the room sits where the game will seat them (same order and seatSlots as host.start()).
import { NET } from '../net/config.js';
import { log } from '../core/log.js';

export function createLobbyTable({ stage, ctl, seatSlots }) {
  let last = '';
  const call = (fn) => { try { fn(); } catch (e) { log('error', 'lobby table', e); } };
  return {
    // entries: [{ name, you? }] in seating order (people, then bots) -> the slot of each; fewer than 4 use the first seats of a 4 seat table
    sync(entries) {
      const n = entries.length;
      const slots = n ? seatSlots(Math.max(n, NET.MIN_PLAYERS)).slice(0, n) : [];
      const key = JSON.stringify([slots, entries.map((e) => [e.name, !!e.you])]);
      if (key === last) return slots;
      last = key;
      call(() => stage.setSlots(slots));
      call(() => ctl.setPlayers(entries.map((e, i) => ({ slot: slots[i], name: e.name, alive: true }))));
      const me = entries.findIndex((e) => e.you);
      if (me >= 0) {
        call(() => ctl.setLocalSlot(slots[me]));
        call(() => { if (stage.avatars && stage.avatars.setLocal) stage.avatars.setLocal(slots[me]); });
      }
      return slots;
    },
    day() { call(() => stage.setNight(false, true)); }, // the warm lamp-lit look
    clear() { last = ''; call(() => stage.setSlots([])); call(() => ctl.setPlayers([])); },
  };
}
