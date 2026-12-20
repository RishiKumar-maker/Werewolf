// GameView for the host's own seat (Phase 11): the same interface as the local and the network view, over the running engine.
import { log } from '../core/log.js';

export function createHostView({ me, now, build, dispatch }) {
  const subs = new Map();
  let cache = null;
  const emit = (type, ev) => (subs.get(type) || []).slice().forEach((fn) => { try { fn(ev, type); } catch (e) { log('error', 'host view listener', e); } });
  const view = {
    me, now,
    get state() { return cache || (cache = build()); }, // rebuilt at most once per tick / event
    on(type, fn) { if (!subs.has(type)) subs.set(type, []); subs.get(type).push(fn); return () => { const l = subs.get(type); const i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); }; },
    send(intent) { const r = dispatch(intent); cache = null; if (r && r.ok === false) emit('reject', { to: me.id, intent, reason: r.reason }); emit('state', view.state); },
    deliver(type, payload) { // the host routes engine events for this seat here
      cache = null;
      if (payload && payload.to !== undefined) { if (type === 'reject') emit('reject', payload); else emit('private', { ...payload, type }); } else emit(type, payload);
    },
    touch() { cache = null; emit('state', view.state); },
  };
  return view;
}
