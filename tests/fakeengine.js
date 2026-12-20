// A small stand-in engine that follows the documented engine API (spec 8.2): createEngine, start, dispatch, tick, on('*'), publicState,
// privateState. Two evil players (a Killer and an Accomplice who know each other), a Detective, the rest Civilians. Tests the network layer, not the rules.
const DURATION = { ROLE_REVEAL: 10000, NIGHT: 10000, DAWN: 3000, DISCUSSION: 10000, VOTE: 10000 };
const NEXT = { ROLE_REVEAL: 'NIGHT', NIGHT: 'DAWN', DAWN: 'DISCUSSION', DISCUSSION: 'VOTE', VOTE: 'GAME_OVER' };

export function createFakeEngine({ players, now }) {
  const handlers = [];
  const dispatched = [];
  const st = { phase: 'LOBBY', day: 0, endsAt: 0, votedIds: [], winner: null, roles: null, ready: new Set() };
  const P = players.map((p, i) => ({ ...p, alive: true, role: i === 0 ? 'Killer' : i === 1 ? 'Accomplice' : i === 2 ? 'Detective' : 'Civilian', team: i < 2 ? 'evil' : 'good' }));
  const emit = (type, payload) => handlers.forEach((h) => h({ ...payload }, type));
  const get = (id) => P.find((p) => p.id === id);
  function enter(phase) {
    st.phase = phase; st.endsAt = now() + (DURATION[phase] || 0); st.ready.clear();
    if (phase === 'NIGHT') st.day += 1;
    if (phase === 'GAME_OVER') { st.winner = 'good'; st.roles = Object.fromEntries(P.map((p) => [p.id, p.role])); }
    emit('phase', { phase, day: st.day, phaseEndsAt: st.endsAt, defenseId: null });
    if (phase === 'GAME_OVER') emit('gameOver', { winner: 'good', winners: P.filter((p) => p.team === 'good').map((p) => p.id), roles: st.roles });
  }
  const engine = {
    dispatched,
    on(type, fn) { handlers.push(fn); },
    start() {
      st.day = 0;
      P.forEach((p) => emit('role', { to: p.id, role: p.role, team: p.team }));
      P.filter((p) => p.team === 'evil').forEach((p) => emit('teammates', { to: p.id, teammates: P.filter((q) => q.team === 'evil' && q.id !== p.id).map((q) => ({ id: q.id, role: q.role })) }));
      enter('ROLE_REVEAL');
    },
    dispatch(id, intent) {
      dispatched.push({ ...intent, by: id }); // `by` is the acting player (what the host passed), never a field of the intent
      const p = get(id);
      const no = (reason) => { emit('reject', { to: id, intent, reason }); return { ok: false, reason }; };
      if (!p || !p.alive) return no('dead');
      switch (intent.type) {
        case 'ready': if (st.phase !== 'ROLE_REVEAL') return no('bad_phase'); st.ready.add(id); if (st.ready.size === P.length) enter('NIGHT'); return { ok: true };
        case 'night': if (st.phase !== 'NIGHT') return no('bad_phase'); st.ready.add(id); return { ok: true };
        case 'sign': if (st.phase === 'NIGHT') return no('bad_phase'); emit('sign', { id, sign: intent.sign, target: intent.target }); return { ok: true };
        case 'text': if (st.phase !== 'DISCUSSION') return no('bad_phase'); emit('text', { id, msg: intent.msg }); return { ok: true };
        case 'vote': if (st.phase !== 'VOTE') return no('bad_phase'); if (!st.votedIds.includes(id)) st.votedIds.push(id); emit('voted', { id }); return { ok: true };
        default: return no('bad_phase');
      }
    },
    tick(t) { if (NEXT[st.phase] && t >= st.endsAt) enter(NEXT[st.phase]); },
    publicState() { return { phase: st.phase, phaseEndsAt: st.endsAt, day: st.day, players: P.map(({ id, name, seat, alive }) => ({ id, name, seat, alive, connected: true })), nominees: [], defenseId: null, votedIds: st.votedIds.slice(), winner: st.winner, ...(st.roles ? { roles: st.roles } : {}) }; },
    privateState(id) { const p = get(id); return { role: p.role, team: p.team, teammates: p.team === 'evil' ? P.filter((q) => q.team === 'evil' && q.id !== id).map((q) => ({ id: q.id, role: q.role })) : [], allowed: st.phase === 'NIGHT' ? [{ power: 'decoy', targets: P.filter((q) => q.id !== id).map((q) => q.id) }] : [], results: [], ready: st.ready.has(id), sheriffUsed: false, poisoned: false, lastProtected: null, master: null, ghostLog: [] }; },
    debugState() { return { P, st }; },
  };
  return engine;
}
export const fakeEngineApi = { createEngine: createFakeEngine, seatSlots: (n) => [...Array(n).keys()] };
