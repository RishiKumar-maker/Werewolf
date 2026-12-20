// Mocks for the UI tests: a GameView with the PROGRESS.md shapes, fake controls (picking + rig) and a fake stage. No three.js needed.
export const NAMES = { you: 'Zed', b1: 'Ada', b2: 'Bram', b3: 'Cora', b4: 'Dex' };
const SEATS = { you: 0, b1: 2, b2: 3, b3: 5, b4: 6 };
export const OTHERS = ['b1', 'b2', 'b3', 'b4'];
export const flush = () => new Promise((r) => setTimeout(r, 0));

export function mockView({ role = 'Detective', team = 'good', phase = 'ROLE_REVEAL', me = 'you', allowed = [] } = {}) {
  const handlers = {};
  const view = {
    me: me ? { id: me } : null, clock: 1e6, now: () => view.clock, sent: [],
    state: {
      phase, day: phase === 'ROLE_REVEAL' ? 0 : 1, phaseEndsAt: 1e6 + 15000, nominees: [], votedIds: [], defenseId: null,
      players: Object.keys(SEATS).map((id) => ({ id, name: NAMES[id], seat: SEATS[id], alive: true, connected: true })),
      private: me ? { role, team, teammates: [], ready: false, allowed, results: [] } : undefined, // a spectator has no private state
    },
    on(type, fn) { (handlers[type] = handlers[type] || []).push(fn); return () => handlers[type].splice(handlers[type].indexOf(fn), 1); },
    emit(type, ev = {}) { (handlers[type] || []).slice().forEach((f) => f(ev, type)); },
    send(intent) { view.sent.push(intent); return { ok: true }; },
    go(phase, { priv = {}, ...rest } = {}) { // the engine moves to a new phase: state first, then the event
      Object.assign(view.state, { phase, phaseEndsAt: view.clock + 30000 }, rest);
      if (view.state.private) Object.assign(view.state.private, priv);
      view.emit('phase', { phase, day: view.state.day });
    },
    kill(id) { view.state.players.find((p) => p.id === id).alive = false; view.emit('death', { id, cause: 'night' }); },
  };
  return view;
}

export function mockCtl(occupied = [0, 2, 3, 5, 6]) {
  const h = {};
  const picking = {
    state: { pending: null }, selectable: null,
    on(t, f) { (h[t] = h[t] || []).push(f); }, emit(t, ...a) { (h[t] || []).slice().forEach((f) => f(...a)); },
    has: (s) => occupied.includes(s),
    setSelectable(s) { picking.selectable = s; },
    select(s) { if (!occupied.includes(s) || (picking.selectable && !picking.selectable.includes(s))) return false; picking.state.pending = s; picking.emit('select', s); return true; },
    confirm() { const s = picking.state.pending; if (s == null) return false; picking.emit('confirm', s); picking.state.pending = null; return true; },
    cancel() { picking.state.pending = null; picking.emit('cancel'); },
  };
  const rig = { snaps: [], centered: 0, snapTo(s) { rig.snaps.push(s); }, center() { rig.centered++; }, on(t, f) { rig.down = f; } };
  return { picking, rig };
}
export const mockStage = () => ({ table: { glow: 0, setTabletGlow(v) { this.glow = v; } } });

// A scene stage + controls with everything bind.js and the game UI touch (calls are ignored), for the watch.js glue test.
export function mockScene() {
  const noop = () => {};
  const avatar = { play: noop, release: noop };
  const stage = {
    avatars: { get: () => avatar }, bubbles: { items: [], show: () => true, hide: noop },
    fx: { pointRay: noop, shot: noop, slam: noop, lightning: noop, hideRays: noop, after: noop },
    votes: { cover: noop, reveal: noop, clear: noop, setLocal: noop }, lights: { setSpot: noop },
    setNight: noop, setDead: noop, setSlots: noop, reset: noop, onUpdate: () => noop, table: { glow: 0, setTabletGlow(v) { this.glow = v; } },
  };
  const ctl = { ...mockCtl(), setPlayers: noop, setLocalSlot: noop, labels: { setAlive: noop, setRole: noop }, indicators: { flag: noop } };
  return { stage, ctl };
}
