// Signs, quick phrases, short text and the ghost channel (spec 5.6, 6.4, 6.5).
import { CONFIG, PHASES as P } from '../data/config.js';
import { SIGNS } from '../data/signs.js';
import { PHRASES, GHOST_PHRASES } from '../data/phrases.js';

const OK = Object.freeze({ ok: true });
const fail = (reason) => ({ ok: false, reason });
const SIGN_PHASES = [P.DISCUSSION, P.ACCUSATION, P.DEFENSE, P.VOTE];
const TALK_PHASES = [P.DISCUSSION, P.ACCUSATION, P.DEFENSE];
const clean = (s) => s.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ')
  .replace(/\s+/g, ' ').trim().slice(0, CONFIG.textMax);

function liveTarget(ctx, p, id) { // another living player, or null
  const t = ctx.byId.get(id);
  return t && t.alive && t !== p ? t.id : null;
}

function sign(ctx, p, intent) {
  const { st } = ctx;
  if (!SIGN_PHASES.includes(st.phase)) return fail('wrong_phase');
  const def = SIGNS.find((s) => s.id === intent.sign);
  if (!def) return fail('bad_sign');
  let target = null;
  if (def.target) {
    target = liveTarget(ctx, p, intent.target);
    if (target === null) return fail('bad_target');
  }
  if (st.now < (p.signAt || 0)) return fail('cooldown');
  p.signAt = st.now + CONFIG.signCooldown * 1000;
  ctx.emit('sign', { id: p.id, sign: def.id, target });
  return OK;
}

function canTalk(ctx, p) { // reason string or null. Defense: only the accused, limited count.
  const { st } = ctx;
  if (!TALK_PHASES.includes(st.phase)) return 'wrong_phase';
  if (st.phase === P.DEFENSE) {
    if (st.defenseId !== p.id) return 'not_allowed';
    if (st.defenseSpoken >= CONFIG.defensePhrases) return 'limit';
  }
  return st.now < (p.talkAt || 0) ? 'cooldown' : null;
}

function spoke(ctx, p) {
  p.talkAt = ctx.st.now + CONFIG.textCooldown * 1000;
  if (ctx.st.phase === P.DEFENSE) ctx.st.defenseSpoken += 1;
}

function phrase(ctx, p, intent) {
  const def = PHRASES.find((x) => x.id === intent.id);
  const why = canTalk(ctx, p);
  if (why) return fail(why);
  if (!def) return fail('bad_phrase');
  let target = null;
  if (def.target) {
    target = liveTarget(ctx, p, intent.target);
    if (target === null) return fail('bad_target');
  }
  spoke(ctx, p);
  ctx.emit('phrase', { id: p.id, phrase: def.id, target });
  return OK;
}

function text(ctx, p, intent) {
  const why = canTalk(ctx, p);
  if (why) return fail(why);
  if (typeof intent.msg !== 'string') return fail('bad_text');
  const msg = clean(intent.msg);
  if (!msg) return fail('empty');
  spoke(ctx, p);
  ctx.emit('text', { id: p.id, msg });
  return OK;
}

function ghost(ctx, p, intent) { // dead players whisper; dead players and a living Medium hear
  const { st } = ctx;
  if (p.alive) return fail('not_dead');
  const def = GHOST_PHRASES.find((x) => x.id === intent.id);
  if (!def) return fail('bad_phrase');
  let target = null;
  if (def.target) {
    const t = ctx.byId.get(intent.target);
    if (!t || !t.alive) return fail('bad_target');
    target = t.id;
  }
  if (st.now < (p.talkAt || 0)) return fail('cooldown');
  p.talkAt = st.now + CONFIG.textCooldown * 1000;
  const msg = { from: p.id, phrase: def.id, target, day: st.day };
  st.players.filter((o) => !o.alive || o.role === 'Medium').forEach((o) => {
    o.priv.ghostLog.push(msg);
    if (o.priv.ghostLog.length > 100) o.priv.ghostLog.shift();
    ctx.emitPrivate(o.id, 'ghost', msg);
  });
  return OK;
}

export function installComms(ctx) {
  Object.assign(ctx.intents, { sign, phrase, text, ghost });
  ctx.hooks.enter[P.DEFENSE] = (c) => { c.st.defenseSpoken = 0; };
}
