// Phase machine: enter/advance, durations, early-end intents, win handoff.
// Rules (Phase 3) plug in through ctx.hooks.enter[PHASE], ctx.hooks.checkWin, ctx.hooks.tick.
import { PHASES as P, DURATIONS, FAST } from '../data/config.js';

const OK = Object.freeze({ ok: true });
const fail = (reason) => ({ ok: false, reason });

export function createPhases(ctx) {
  const { st, settings, emit } = ctx;
  const alive = () => st.players.filter((p) => p.alive);
  const readyAlive = () => alive().filter((p) => st.ready.has(p.id)).length;

  function duration(phase) { // ms; 0 = untimed
    const base = DURATIONS[phase];
    if (!base) return 0;
    let s = base * (settings.timerScale > 0 ? settings.timerScale : 1);
    if (settings.fast) s = Math.max(FAST.min, s * FAST.scale);
    return Math.round(s * 1000);
  }

  function enter(phase) {
    st.phase = phase;
    st.phaseStartedAt = st.now;
    st.phaseEndsAt = DURATIONS[phase] ? st.now + duration(phase) : null;
    st.ready.clear();
    if (phase !== P.DEFENSE) st.defenseId = null;
    if (phase === P.NIGHT) st.day += 1;
    if (phase === P.NIGHT || phase === P.ACCUSATION) { // fresh nomination slate
      st.nominees = [];
      st.nominators = [];
      st.defenseQueue = [];
      st.defenseIndex = -1;
    }
    if (phase === P.VOTE) {
      st.votes = [];
      st.votedIds = [];
    }
    const hook = ctx.hooks.enter[phase];
    if (hook) hook(ctx);
    emit('phase', { phase, day: st.day, phaseEndsAt: st.phaseEndsAt, defenseId: st.defenseId });
  }

  function finish(winner, winners = []) {
    st.winner = winner;
    st.winners = winners.slice();
    enter(P.GAME_OVER);
    const roles = Object.fromEntries(st.players.map((p) => [p.id, p.role]));
    emit('gameOver', { winner, winners: st.winners.slice(), roles });
  }

  function checkWin() { // true when the game is (now) over
    if (st.winner) return true;
    const r = ctx.hooks.checkWin(ctx);
    if (!r) return false;
    finish(r.winner, r.winners);
    return true;
  }

  function startDefense(i) {
    st.defenseIndex = i;
    st.defenseId = st.defenseQueue[i];
    enter(P.DEFENSE);
  }

  function afterAccusation() {
    const confirmed = st.nominees.filter((n) => n.confirmed);
    confirmed.sort((a, b) => (a.confirmedAt || 0) - (b.confirmedAt || 0));
    st.defenseQueue = confirmed.map((n) => n.id);
    if (st.defenseQueue.length) startDefense(0);
    else enter(P.NIGHT);
  }

  function advance() { // end the current phase now (timer, early end, or debug skip)
    switch (st.phase) {
      case P.ROLE_REVEAL: enter(P.NIGHT); break;
      case P.NIGHT: enter(P.DAWN); break;
      case P.DAWN: if (!checkWin()) enter(P.DISCUSSION); break;
      case P.DISCUSSION: enter(P.ACCUSATION); break;
      case P.ACCUSATION: afterAccusation(); break;
      case P.DEFENSE:
        if (st.defenseIndex + 1 < st.defenseQueue.length) startDefense(st.defenseIndex + 1);
        else enter(P.VOTE);
        break;
      case P.VOTE: enter(P.VOTE_RESULT); break;
      case P.VOTE_RESULT: if (!checkWin()) enter(P.NIGHT); break;
      default: break;
    }
  }

  function recheck() { // after a death: the Ready-to-accuse majority may now be met
    if (st.phase === P.DISCUSSION && readyAlive() * 2 > alive().length) advance();
  }

  function press(p, phase, done) { // shared "everyone presses Ready" helper
    if (st.phase !== phase) return fail('wrong_phase');
    if (st.ready.has(p.id)) return fail('duplicate');
    st.ready.add(p.id);
    if (done(readyAlive(), alive().length)) advance();
    return OK;
  }

  ctx.intents.ready = (c, p) => press(p, P.ROLE_REVEAL, (r, a) => r >= a);
  ctx.intents.readyToAccuse = (c, p) => press(p, P.DISCUSSION, (r, a) => r * 2 > a);

  return { enter, advance, finish, checkWin, recheck, duration, alive };
}
