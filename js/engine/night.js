// Night rules (spec 5.5): submissions, dawn resolution, poison notice, allowed targets.
import { PHASES as P } from '../data/config.js';
import { ROLES, POWERS, isEvil } from '../data/roles.js';
import { killPlayer } from './deaths.js';

const OK = Object.freeze({ ok: true });
const fail = (reason) => ({ ok: false, reason });
const powerOf = (p) => (ROLES[p.role] ? ROLES[p.role].power : null);

// intent { type:'night', power, target|null }. 'rest' or a null target = rest. No-power roles are decoys.
function submit(ctx, p, intent) {
  const { st } = ctx;
  if (st.phase !== P.NIGHT) return fail('wrong_phase');
  if (st.ready.has(p.id)) return fail('duplicate'); // st.ready doubles as "submitted" at night (private only)
  const power = intent.power;
  const target = intent.target === undefined ? null : intent.target;
  const own = powerOf(p);
  if (power === 'rest') {
    if (target !== null) return fail('bad_target');
    st.ready.add(p.id);
    return OK;
  }
  if (own ? power !== own : !(POWERS.includes(power) || power === 'decoy')) return fail('bad_power');
  if (target !== null) {
    const t = ctx.byId.get(target);
    if (!t || !t.alive) return fail('bad_target');
    if (t === p && own && power !== 'protect') return fail('bad_target');
    if (own === 'protect' && target === p.priv.lastProtected) return fail('repeat_target');
  }
  st.ready.add(p.id);
  if (own && target !== null) st.night.actions.push({ id: p.id, power: own, target }); // decoys leave no trace
  return OK;
}

function result(ctx, to, power, target, value) {
  if (!ctx.byId.get(to).alive) return;
  const r = { night: ctx.st.day, power, target, value };
  ctx.byId.get(to).priv.results.push(r);
  ctx.emitPrivate(to, 'result', r);
}

// DAWN: resolution order from spec 5.5 steps 1-5. Step 6 is the death events plus st.dawnDeaths. Step 7 runs at DAWN end.
function resolve(ctx) {
  const { st } = ctx;
  const acts = st.night.actions;
  const by = (power) => acts.filter((a) => a.power === power);
  const protectedIds = new Set(by('protect').map((a) => a.target));
  const died = (id) => { if (killPlayer(ctx, id, 'night')) st.dawnDeaths.push(id); };

  const picks = by('kill').map((a) => a.target); // two Killers may differ: seeded random pick, one kill per night
  const victim = picks.length > 1 ? ctx.rng.pick(picks) : (picks[0] ?? null);
  if (victim !== null && !protectedIds.has(victim)) {
    const guard = by('guard').find((g) => g.target === victim && ctx.byId.get(g.id).alive);
    if (!guard) died(victim);
    else if (!protectedIds.has(guard.id)) died(guard.id);
  }
  st.players.forEach((p) => { // poison due: poisoned on an earlier night dies now unless protected tonight (the cure)
    if (!p.alive || !p.priv.poison || p.priv.poison.night >= st.day) return;
    if (protectedIds.has(p.id)) { p.priv.poison = null; p.priv.poisoned = false; } else died(p.id);
  });
  by('poison').forEach((a) => { // new poison ignores protection
    const t = ctx.byId.get(a.target);
    if (t && t.alive && !t.priv.poison) t.priv.poison = { night: st.day };
  });
  st.players.forEach((p) => {
    if (powerOf(p) === 'protect') p.priv.lastProtected = (acts.find((a) => a.id === p.id) || { target: null }).target;
  });
  const used = (id) => acts.some((a) => a.id === id);
  by('check').forEach((a) => result(ctx, a.id, 'check', a.target, isEvil(ctx.byId.get(a.target).role) ? 'evil' : 'not_evil'));
  by('watch').forEach((a) => result(ctx, a.id, 'watch', a.target, used(a.target) ? 'used' : 'stayed'));
  by('master').forEach((a) => { ctx.byId.get(a.id).priv.master = a.target; });
}

function notice(ctx) { // start of the day: newly poisoned players feel unwell
  const { st } = ctx;
  st.players.forEach((p) => {
    if (p.alive && p.priv.poison && p.priv.poison.night === st.day && !p.priv.poisoned) {
      p.priv.poisoned = true;
      ctx.emitPrivate(p.id, 'poisoned', { night: st.day });
    }
  });
}

function allowed(ctx, p) {
  const { st } = ctx;
  if (st.phase !== P.NIGHT || !p.alive || st.ready.has(p.id)) return [];
  const others = st.players.filter((o) => o.alive && o !== p).map((o) => o.id);
  const own = powerOf(p);
  if (!own) return [{ power: 'decoy', targets: others }];
  if (own === 'protect') {
    const t = st.players.filter((o) => o.alive && o.id !== p.priv.lastProtected).map((o) => o.id);
    return [{ power: own, targets: t }];
  }
  return [{ power: own, targets: others }];
}

export function installNight(ctx) {
  ctx.intents.night = submit;
  ctx.hooks.enter[P.NIGHT] = (c) => { c.st.night = { actions: [] }; c.st.dawnDeaths = []; };
  ctx.hooks.enter[P.DAWN] = resolve;
  ctx.hooks.enter[P.DISCUSSION] = notice;
  ctx.hooks.allowers.push(allowed);
}
