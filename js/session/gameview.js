// GameView: the only thing scene and UI talk to. This one wraps a local engine; the network one comes in Phase 11.
import { log } from '../core/log.js';

export function createGameView({ engine, meId, now }) {
  const subs = new Map();
  let state = null;
  let sig = '';
  const mine = engine.publicState().players.find((p) => p.id === meId);
  const me = Object.freeze({ id: meId, seat: mine ? mine.seat : -1, name: mine ? mine.name : '' });

  const emit = (type, ev) => (subs.get(type) || []).slice().forEach((fn) => {
    try { fn(ev); } catch (e) { log('error', `view ${type}`, e); }
  });

  function refresh() { // merged snapshot: public fields plus `private`; 'state' fires only on change
    const s = { ...engine.publicState(), private: engine.privateState(meId) };
    const k = JSON.stringify(s);
    if (k === sig) return;
    sig = k;
    state = Object.freeze(s);
    emit('state', state);
  }

  engine.on('*', (payload, type) => {
    if (payload.to !== undefined && payload.to !== meId) return; // private events for other seats never reach this view
    refresh();
    const priv = payload.to !== undefined;
    emit(priv && type !== 'reject' ? 'private' : type, { type, ...payload });
  });
  refresh();

  return {
    me,
    get state() { return state; },
    on(type, fn) {
      subs.set(type, [...(subs.get(type) || []), fn]);
      return () => subs.set(type, (subs.get(type) || []).filter((f) => f !== fn));
    },
    send(intent) { // fire and forget; the snapshot refreshes at once so buttons react immediately
      if (!intent || typeof intent !== 'object') return;
      engine.dispatch(meId, intent);
      refresh();
    },
    now,
    _refresh: refresh, // session ticker only
  };
}
