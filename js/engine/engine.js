// Pure game engine: no DOM, no Three.js, no networking, no timers of its own.
// Intents are objects: { type: 'vote', target: 'p2' }. Rules modules register handlers in ctx.intents. Player ids are strings.
import { PHASES as P, MIN_PLAYERS, MAX_PLAYERS, mergeSettings } from '../data/config.js';
import { ROLES, isEvil } from '../data/roles.js';
import { createRng, randomSeed } from './rng.js';
import { seatSlots, drawRoles } from './draw.js';
import { createEmitter } from './events.js';
import { createPhases } from './phases.js';
import { publicState, privateState, debugState } from './views.js';
import { installWin } from './win.js';
import { installNight } from './night.js';
import { installDay } from './day.js';
import { installComms } from './comms.js';

const OK = Object.freeze({ ok: true });
const fail = (reason) => ({ ok: false, reason });

const newPriv = () => ({
  results: [], sheriffUsed: false, poisoned: false, lastProtected: null, master: null, ghostLog: [],
});

function normalize(list) {
  if (!Array.isArray(list) || list.length < 1 || list.length > MAX_PLAYERS) throw new Error('engine: need 1-8 players');
  const slots = seatSlots(list.length);
  const ids = new Set();
  const seats = new Set();
  return list.map((p, i) => {
    const seat = Number.isInteger(p.seat) ? p.seat : slots[i];
    if (typeof p.id !== 'string' || !p.id || ids.has(p.id) || seat < 0 || seat > 7 || seats.has(seat)) throw new Error(`engine: bad player ${i}`);
    ids.add(p.id);
    seats.add(seat);
    const name = String(p.name ?? '').trim().slice(0, 16) || 'Player';
    return { id: p.id, name, seat, colorIndex: seat, alive: true, connected: true, role: null, team: null, priv: newPriv() };
  });
}

export function createEngine({ players, settings, seed, now } = {}) {
  const clock = typeof now === 'function' ? now : () => Date.now();
  const cfg = mergeSettings(settings);
  const useSeed = Number.isFinite(seed) ? seed >>> 0 : randomSeed();
  const list = normalize(players);
  const emitter = createEmitter();
  const st = {
    seed: useSeed, phase: P.LOBBY, phaseStartedAt: 0, phaseEndsAt: null, now: clock(), day: 0, players: list,
    ready: new Set(), nominees: [], defenseQueue: [], defenseIndex: -1, defenseId: null,
    votes: [], votedIds: [], winner: null, winners: [],
    night: { actions: [] }, nominators: [], dawnDeaths: [], defenseSpoken: 0,
  };
  const ctx = {
    st, settings: cfg, rng: createRng(useSeed), clock, byId: new Map(list.map((p) => [p.id, p])),
    emit: (type, data) => emitter.emit(type, data || {}),
    emitPrivate: (to, type, data) => emitter.emit(type, { ...data, to }),
    hooks: {
      enter: Object.create(null), checkWin: () => null, tick: null, allowers: [],
      allowed: (c, p) => c.hooks.allowers.flatMap((f) => f(c, p)),
    },
    intents: Object.create(null),
  };
  ctx.phases = createPhases(ctx);
  installWin(ctx);
  installNight(ctx);
  installDay(ctx);
  installComms(ctx);

  function start() { // host action (not a player intent): LOBBY -> ROLE_REVEAL
    if (st.phase !== P.LOBBY) return fail('already_started');
    if (list.length < MIN_PLAYERS) return fail('need_players');
    st.now = Math.max(st.now, clock());
    const roles = drawRoles(list.length, cfg.roles, ctx.rng);
    list.forEach((p, i) => {
      p.role = roles[i];
      p.team = ROLES[p.role].team;
    });
    const evil = list.filter((p) => isEvil(p.role));
    list.forEach((p) => ctx.emitPrivate(p.id, 'role', { role: p.role, team: p.team }));
    evil.forEach((p) => {
      const teammates = evil.filter((o) => o !== p).map((o) => ({ id: o.id, role: o.role }));
      ctx.emitPrivate(p.id, 'teammates', { teammates });
    });
    ctx.phases.enter(P.ROLE_REVEAL);
    return OK;
  }

  function run(playerId, intent) {
    const p = ctx.byId.get(playerId);
    if (!p) return fail('unknown_player');
    if (!intent || typeof intent.type !== 'string') return fail('bad_intent');
    const handler = ctx.intents[intent.type];
    if (!handler) return fail('unknown_intent');
    if (st.phase === P.LOBBY || st.phase === P.GAME_OVER) return fail('wrong_phase');
    if (!p.alive && intent.type !== 'ghost') return fail('dead');
    return handler(ctx, p, intent) || OK;
  }

  function dispatch(playerId, intent) {
    st.now = Math.max(st.now, clock());
    const res = run(playerId, intent);
    if (!res.ok) ctx.emit('reject', { to: playerId, intent: intent && intent.type, reason: res.reason });
    return res;
  }

  function tick(nowMs) { // the only way time moves
    if (!Number.isFinite(nowMs)) return;
    st.now = Math.max(st.now, nowMs);
    if (st.phase === P.LOBBY || st.phase === P.GAME_OVER) return;
    if (ctx.hooks.tick) ctx.hooks.tick(ctx, st.now);
    if (st.phaseEndsAt !== null && st.now >= st.phaseEndsAt) ctx.phases.advance();
  }

  return {
    start, dispatch, tick, on: emitter.on, off: emitter.off,
    publicState: () => publicState(st),
    privateState: (id) => privateState(ctx, id),
    debugState: () => debugState(ctx),
    get errors() { return emitter.errors; },
    _ctx: ctx, // tests and Phase 3 wiring only
  };
}
