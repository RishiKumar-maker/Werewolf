// Day rules (spec 5.6): accusation, agree, defense, vote tally, Sheriff shot.
import { CONFIG, PHASES as P } from '../data/config.js';
import { isEvil } from '../data/roles.js';
import { killPlayer } from './deaths.js';

const OK = Object.freeze({ ok: true });
const fail = (reason) => ({ ok: false, reason });
const living = (ctx) => ctx.st.players.filter((p) => p.alive);
const confirmedCount = (st) => st.nominees.filter((n) => n.confirmed).length;
const pending = (st) => st.nominees.find((n) => !n.confirmed);

function expire(ctx) { // unconfirmed nominations lapse after CONFIG.nominationSecond
  const { st } = ctx;
  st.nominees = st.nominees.filter((n) => n.confirmed || n.expiresAt > st.now);
}

function accuse(ctx, p, intent) { // one pending nomination at a time, one nomination per player per day
  const { st } = ctx;
  if (st.phase !== P.ACCUSATION) return fail('wrong_phase');
  expire(ctx);
  const t = ctx.byId.get(intent.target);
  if (!t || !t.alive || t === p) return fail('bad_target');
  if (st.nominators.includes(p.id)) return fail('already_nominated');
  if (confirmedCount(st) >= CONFIG.maxNominees) return fail('full');
  if (pending(st)) return fail('pending');
  if (st.nominees.some((n) => n.id === t.id)) return fail('target_taken');
  st.nominators.push(p.id);
  const n = { id: t.id, by: p.id, confirmed: false, confirmedAt: 0, expiresAt: st.now + CONFIG.nominationSecond * 1000 };
  st.nominees.push(n);
  ctx.emit('nomination', { id: t.id, by: p.id, expiresAt: n.expiresAt });
  return OK;
}

function agree(ctx, p) { // the first valid Agree confirms the pending nomination
  const { st } = ctx;
  if (st.phase !== P.ACCUSATION) return fail('wrong_phase');
  expire(ctx);
  const n = pending(st);
  if (!n) return fail('no_nomination');
  if (n.id === p.id || n.by === p.id) return fail('not_allowed');
  n.confirmed = true;
  n.confirmedAt = st.now;
  n.expiresAt = null;
  ctx.emit('nominationConfirmed', { id: n.id });
  if (confirmedCount(st) >= CONFIG.maxNominees) ctx.phases.advance();
  return OK;
}

function endDefense(ctx, p) {
  if (ctx.st.phase !== P.DEFENSE) return fail('wrong_phase');
  if (ctx.st.defenseId !== p.id) return fail('not_allowed');
  ctx.phases.advance();
  return OK;
}

function vote(ctx, p, intent) { // target: a confirmed nominee id or 'skip'; may change until the reveal
  const { st } = ctx;
  if (st.phase !== P.VOTE) return fail('wrong_phase');
  const t = intent.target;
  if (t !== 'skip' && !st.defenseQueue.includes(t)) return fail('bad_target');
  const v = st.votes.find((x) => x.id === p.id);
  if (v) v.target = t;
  else {
    st.votes.push({ id: p.id, target: t });
    st.votedIds.push(p.id);
    ctx.emit('voted', { id: p.id });
  }
  if (st.votedIds.length >= ctx.phases.alive().length) ctx.phases.advance();
  return OK;
}

function tally(ctx) { // VOTE_RESULT enter: weighted counts, strict winner over Skip, reveal, elimination
  const { st } = ctx;
  const voteOf = (id) => { const v = st.votes.find((x) => x.id === id); return v ? v.target : undefined; };
  const counts = new Map(st.defenseQueue.map((id) => [id, 0]));
  let skip = 0;
  st.votes.forEach((v) => {
    const voter = ctx.byId.get(v.id);
    if (!voter || !voter.alive) return;
    let w = 1;
    if (voter.role === 'Butler' && voter.priv.master) { // double only when it matches a living master's vote
      const m = ctx.byId.get(voter.priv.master);
      if (m && m.alive && voteOf(m.id) === v.target) w = 2;
    }
    if (v.target === 'skip') skip += w;
    else counts.set(v.target, counts.get(v.target) + w);
  });
  const top = Math.max(0, ...counts.values());
  const leaders = [...counts].filter((e) => e[1] === top).map((e) => e[0]);
  const eliminated = top > 0 && top > skip && leaders.length === 1 ? leaders[0] : null;
  ctx.emit('voteReveal', {
    votes: st.votes.map((v) => ({ id: v.id, target: v.target })), counts: Object.fromEntries(counts), skip, eliminated,
  });
  if (eliminated) killPlayer(ctx, eliminated, 'vote');
}

function shoot(ctx, p, intent) { // Sheriff: once per game, DISCUSSION or ACCUSATION
  const { st } = ctx;
  if (p.role !== 'Sheriff') return fail('not_allowed');
  if (p.priv.sheriffUsed) return fail('used');
  if (st.phase !== P.DISCUSSION && st.phase !== P.ACCUSATION) return fail('wrong_phase');
  const t = ctx.byId.get(intent.target);
  if (!t || !t.alive || t === p) return fail('bad_target');
  p.priv.sheriffUsed = true;
  ctx.emit('shot', { id: p.id, target: t.id });
  if (isEvil(t.role)) killPlayer(ctx, t.id, 'shot');
  else killPlayer(ctx, p.id, 'guilt');
  if (!ctx.phases.checkWin()) ctx.phases.recheck();
  return OK;
}

function allowed(ctx, p) {
  const { st } = ctx;
  if (!p.alive) return [];
  const out = [];
  const others = living(ctx).filter((o) => o !== p).map((o) => o.id);
  const day = st.phase === P.DISCUSSION || st.phase === P.ACCUSATION;
  if (p.role === 'Sheriff' && !p.priv.sheriffUsed && day) out.push({ power: 'shoot', targets: others });
  if (st.phase === P.ACCUSATION) {
    const pend = st.nominees.find((n) => !n.confirmed && n.expiresAt > st.now);
    const free = others.filter((id) => !st.nominees.some((n) => n.id === id));
    if (!pend && confirmedCount(st) < CONFIG.maxNominees && !st.nominators.includes(p.id)) out.push({ power: 'accuse', targets: free });
    if (pend && pend.id !== p.id && pend.by !== p.id) out.push({ power: 'agree', targets: [pend.id] });
  }
  if (st.phase === P.VOTE) out.push({ power: 'vote', targets: [...st.defenseQueue, 'skip'] });
  if (st.phase === P.DEFENSE && st.defenseId === p.id) out.push({ power: 'endDefense', targets: [] });
  return out;
}

export function installDay(ctx) {
  Object.assign(ctx.intents, { accuse, agree, endDefense, vote, shoot });
  ctx.hooks.enter[P.VOTE_RESULT] = tally;
  ctx.hooks.tick = (c) => { if (c.st.phase === P.ACCUSATION) expire(c); };
  ctx.hooks.allowers.push(allowed);
}
