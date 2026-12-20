// Snapshot builders. publicState never holds roles until GAME_OVER (spec 5.8).
import { PHASES as P } from '../data/config.js';

const pubPlayer = (p) => ({
  id: p.id, name: p.name, seat: p.seat, colorIndex: p.colorIndex, alive: p.alive, connected: p.connected,
});

export function publicState(st) {
  const s = {
    phase: st.phase,
    phaseEndsAt: st.phaseEndsAt,
    day: st.day,
    players: st.players.map(pubPlayer),
    nominees: st.nominees.map((n) => ({ id: n.id, confirmed: !!n.confirmed, expiresAt: n.expiresAt ?? null })),
    defenseId: st.defenseId,
    votedIds: st.votedIds.slice(),
    winner: st.winner,
    dawnDeaths: st.dawnDeaths.slice(),
  };
  if (st.phase === P.GAME_OVER) {
    s.winners = st.winners.slice();
    s.roles = Object.fromEntries(st.players.map((p) => [p.id, p.role]));
  }
  return s;
}

export function privateState(ctx, id) {
  const p = ctx.byId.get(id);
  if (!p) return null;
  const mates = p.team === 'evil'
    ? ctx.st.players.filter((o) => o !== p && o.team === 'evil').map((o) => ({ id: o.id, role: o.role }))
    : [];
  return {
    role: p.role,
    team: p.team,
    teammates: mates,
    allowed: ctx.hooks.allowed(ctx, p),
    results: p.priv.results.slice(),
    sheriffUsed: p.priv.sheriffUsed,
    poisoned: p.priv.poisoned,
    lastProtected: p.priv.lastProtected,
    master: p.priv.master,
    ghostLog: p.priv.ghostLog.slice(),
    ready: ctx.st.ready.has(id),
  };
}

export function debugState(ctx) { // everything; only for debug=1 and tests
  const { st } = ctx;
  return JSON.parse(JSON.stringify({ ...st, ready: [...st.ready], settings: ctx.settings }));
}
