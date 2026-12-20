// Player view model: the ONLY file that knows the shape of the GameView state. Normalises it, caches private events, keeps the log.
import { S } from '../data/strings.js';
import { CONFIG } from '../data/config.js';

const EVENTS = ['state', 'phase', 'sign', 'phrase', 'text', 'nomination', 'nominationConfirmed', 'voted', 'voteReveal', 'death', 'shot', 'gameOver', 'private', 'reject'];
export const NIGHT_POWERS = Object.freeze(['kill', 'poison', 'protect', 'guard', 'check', 'watch', 'master']);
export const ROLE_POWER = Object.freeze({ Killer: 'kill', Poisoner: 'poison', Doctor: 'protect', Bodyguard: 'guard', Detective: 'check', Stalker: 'watch', Butler: 'master' }); // fallback when the state lists no powers
const SIGN_PHASES = ['DISCUSSION', 'ACCUSATION', 'DEFENSE', 'VOTE'];
const L = S.tm.log;
export const fmt = (tpl, vars) => String(tpl).replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));

export function createPv(view) {
  const subs = new Set();
  const rejects = new Set();
  const mem = { role: null, team: null, teammates: null, results: [], poisoned: false, ghost: [] }; // private events seen since this view started
  const lines = [];
  const cd = { sign: 0, talk: 0 };
  const sent = { night: '', vote: '', ready: '' }; // phase keys this player already answered
  const said = { id: null, n: 0 }; // phrases used while defending
  const seen = { dawn: [], reveal: null, over: null }; // for the flow cards: who died at this dawn, the last vote reveal, the game-over payload
  let queued = false;

  const st = () => view.state || {};
  const pr = () => st().private || {};
  const players = () => st().players || [];
  const find = (id) => players().find((p) => p.id === id);
  const key = () => `${st().phase}:${st().day}`;
  const nameOf = (id) => (find(id) ? find(id).name : String(id ?? ''));
  const slotOf = (id) => (find(id) ? find(id).seat : -1);
  const phraseText = (id, target) => fmt(S.phrases[id] || S.ghostPhrases[id] || String(id ?? ''), { target: nameOf(target) });
  const add = (text, kind = 'info') => { lines.push({ text, kind }); if (lines.length > 200) lines.shift(); };
  const kick = () => { if (queued) return; queued = true; Promise.resolve().then(() => { queued = false; subs.forEach((f) => { try { f(); } catch (e) { /* a view must not break the others */ } }); }); };

  function onPrivate(ev) {
    if (ev.type === 'role') { mem.role = ev.role; mem.team = ev.team; add(fmt(L.role, { role: S.tm.roles[ev.role] || ev.role, team: S.tm.teams[ev.team] || ev.team }), 'private'); }
    else if (ev.type === 'teammates') { mem.teammates = ev.teammates || []; add(fmt(L.partners, { names: mem.teammates.map((t) => nameOf(t.id)).join(', ') }), 'private'); }
    else if (ev.type === 'result') { mem.results.push({ night: ev.night, power: ev.power, target: ev.target, value: ev.value }); add(fmt(L[ev.power] || L.check, { night: ev.night, b: nameOf(ev.target), value: L.values[ev.value] || ev.value }), 'private'); }
    else if (ev.type === 'poisoned') { mem.poisoned = true; add(L.poisonedNote, 'private'); }
    else if (ev.type === 'ghost') { mem.ghost.push({ from: ev.from, text: phraseText(ev.phrase, ev.target), day: ev.day }); }
  }
  function onEvent(type, ev) {
    const a = nameOf(ev.id);
    if (type === 'phase') {
      add(fmt(L.phase, { phase: S.tm.phases[ev.phase] || ev.phase, day: ev.day }), 'phase');
      if (ev.phase === 'DAWN') seen.dawn = [];
      if (ev.phase === 'VOTE') seen.reveal = null;
      if (ev.phase === 'ROLE_REVEAL' || ev.phase === 'LOBBY') { seen.over = null; seen.dawn = []; seen.reveal = null; }
    }
    else if (type === 'sign') add(ev.sign === 'point' && ev.target ? fmt(L.point, { a, b: nameOf(ev.target) }) : fmt(L.sign, { a, sign: S.tm.signs[ev.sign] || ev.sign }), 'sign');
    else if (type === 'phrase' || type === 'text') {
      add(fmt(L.say, { a, msg: type === 'text' ? String(ev.msg ?? '') : phraseText(ev.phrase, ev.target) }), 'say');
      if (ev.id === view.me?.id && st().phase === 'DEFENSE') { said.n = said.id === st().defenseId ? said.n + 1 : 1; said.id = st().defenseId; }
    } else if (type === 'nomination') add(fmt(L.nomination, { a: nameOf(ev.by), b: a }), 'nomination');
    else if (type === 'nominationConfirmed') add(fmt(L.confirmed, { b: a }), 'nomination');
    else if (type === 'voted') add(fmt(L.voted, { a }), 'vote');
    else if (type === 'voteReveal') {
      seen.reveal = { votes: ev.votes || [], counts: ev.counts && typeof ev.counts === 'object' ? ev.counts : null, skip: Number.isFinite(ev.skip) ? ev.skip : 0, eliminated: ev.eliminated || null };
      const counts = ev.counts && typeof ev.counts === 'object' ? Object.entries(ev.counts).map(([id, n]) => `${nameOf(id)} ${n}`) : [];
      add(fmt(L.reveal, { votes: counts.join(', ') || '-', skip: Number.isFinite(ev.skip) ? ev.skip : 0 }), 'vote');
      add(ev.eliminated ? fmt(L.eliminated, { a: nameOf(ev.eliminated) }) : L.noElimination, 'vote');
    } else if (type === 'death') {
      add(fmt(L.death[ev.cause] || L.death.night, { a }), 'death');
      if (st().phase === 'DAWN' && !seen.dawn.includes(ev.id)) seen.dawn.push(ev.id); // the dawn card names everyone who died this dawn
    }
    else if (type === 'shot') add(fmt(L.shot, { a, b: nameOf(ev.target) }), 'death');
    else if (type === 'gameOver') { seen.over = { winner: ev.winner, winners: ev.winners || [], roles: ev.roles || null }; add(fmt(L.gameOver, { winner: S.tm.winner[ev.winner] || '' }), 'phase'); }
    else if (type === 'reject') {
      if (ev.to && ev.to !== view.me?.id) return;
      const t = ev.intent && ev.intent.type;
      if (sent[t] !== undefined) sent[t] = ''; // the engine refused it: input is needed again
      add(fmt(L.reject, { intent: t || '', reason: ev.reason }), 'reject');
      rejects.forEach((f) => f(ev.reason, t));
    }
  }
  EVENTS.forEach((type) => {
    view.on(type, (ev = {}) => { if (type === 'private') onPrivate(ev); else if (type !== 'state') onEvent(type, ev); kick(); });
  });

  function allowed() { // [{ kind, targets: ids|null }] from the private state; kind = power name or day action
    const raw = pr().allowed || st().allowed;
    const list = (raw || []).map((e) => (typeof e === 'string' ? { kind: e, targets: null } : { kind: e.power || e.type || e.kind || e.name, targets: Array.isArray(e.targets) ? e.targets.map((t) => (t && t.id) || t) : null })).filter((e) => e.kind);
    if (raw) return list;
    return fallback(); // no list at all in the state: derive the obvious options from role and phase
  }
  function fallback() {
    const p = st().phase, mine = pv.alive, others = players().filter((q) => q.alive !== false && q.id !== pv.me).map((q) => q.id);
    if (!mine) return [];
    const r = pv.role;
    if (p === 'NIGHT') return [{ kind: ROLE_POWER[r] || 'decoy', targets: ROLE_POWER[r] === 'protect' ? [...others, pv.me] : others }];
    if (p === 'ACCUSATION') return [{ kind: 'accuse', targets: others }, { kind: 'agree', targets: null }, ...(r === 'Sheriff' && !pr().sheriffUsed ? [{ kind: 'shoot', targets: others }] : [])];
    if (p === 'DISCUSSION' && r === 'Sheriff' && !pr().sheriffUsed) return [{ kind: 'shoot', targets: others }];
    if (p === 'VOTE') return [{ kind: 'vote', targets: (st().nominees || []).filter((n) => n.confirmed).map((n) => n.id) }];
    if (p === 'DEFENSE' && st().defenseId === pv.me) return [{ kind: 'endDefense', targets: null }];
    return [];
  }

  const pv = {
    get state() { return st(); },
    get me() { return (view.me && view.me.id) || null; },
    get mine() { return find(pv.me) || null; },
    get players() { return players().slice().sort((a, b) => a.seat - b.seat); },
    get alive() { return !!pv.mine && pv.mine.alive !== false; },
    get phase() { return st().phase || 'LOBBY'; },
    get day() { return st().day ?? 0; },
    get left() { const e = st().phaseEndsAt; return e ? Math.max(0, Math.ceil((e - view.now()) / 1000)) : null; },
    get role() { return pr().role || mem.role; },
    get team() { return pr().team || mem.team; },
    get teammates() { return pr().teammates || mem.teammates || []; },
    get results() { return pr().results || mem.results; },
    get poisoned() { return pr().poisoned ?? mem.poisoned; },
    get lastProtected() { return pr().lastProtected ?? null; },
    get master() { return pr().master ?? null; },
    get sheriffUsed() { return !!pr().sheriffUsed; },
    get ghost() { return pr().ghostLog || mem.ghost; },
    get lines() { return lines; },
    get dawnDeaths() { return Array.isArray(st().dawnDeaths) ? st().dawnDeaths : seen.dawn; },
    get reveal() { return seen.reveal; },
    get over() { // { winner, winners:[id], roles:{id:role} } once the game is over, from the event or the public state
      const roles = (seen.over && seen.over.roles) || st().roles || null;
      if (!seen.over && !st().winner && pv.phase !== 'GAME_OVER') return null;
      return { winner: (seen.over && seen.over.winner) || st().winner || null, winners: (seen.over && seen.over.winners) || st().winners || [], roles: Array.isArray(roles) ? Object.fromEntries(roles.map((r) => [r.id, r.role])) : roles || {} };
    },
    get nominees() { return st().nominees || []; },
    get defenseId() { return st().defenseId || null; },
    get votedIds() { return st().votedIds || []; },
    get isMedium() { return pv.role === 'Medium'; },
    get submitted() { const k = key(), p = pv.phase; return p === 'VOTE' ? pv.votedIds.includes(pv.me) || sent.vote === k : p === 'NIGHT' ? !!pr().ready || sent.night === k : p === 'ROLE_REVEAL' ? !!pr().ready || sent.ready === k : false; },
    get canSign() { return pv.alive && SIGN_PHASES.includes(pv.phase); },
    get canTalk() { return pv.alive && (['DISCUSSION', 'ACCUSATION'].includes(pv.phase) || (pv.phase === 'DEFENSE' && pv.defenseId === pv.me && pv.defenseLeft > 0)); },
    get defenseLeft() { return (CONFIG.defensePhrases ?? 3) - (said.id === st().defenseId ? said.n : 0); },
    get signLeft() { return Math.max(0, cd.sign - Date.now()); },
    get talkLeft() { return Math.max(0, cd.talk - Date.now()); },
    get needsInput() { // the tablet glows: ready at role reveal, night action, vote, or an accusation waiting for your Agree
      if (!pv.alive || pv.submitted) return false;
      const p = pv.phase;
      return p === 'ROLE_REVEAL' || p === 'NIGHT' || (p === 'VOTE' && pv.can('vote')) || (p === 'ACCUSATION' && pv.can('agree'));
    },
    allowed, nameOf, slotOf, phraseText,
    can: (kind) => allowed().some((e) => e.kind === kind),
    entry: (kind) => allowed().find((e) => e.kind === kind) || null,
    idOfSlot: (slot) => (players().find((p) => p.seat === slot) || {}).id ?? null,
    markSent(kind) { if (sent[kind] !== undefined) sent[kind] = key(); kick(); },
    markSign() { cd.sign = Date.now() + (CONFIG.signCooldown ?? 2) * 1000; kick(); },
    markTalk() { cd.talk = Date.now() + (CONFIG.textCooldown ?? 3) * 1000; kick(); },
    onChange(f) { subs.add(f); return () => subs.delete(f); },
    onReject(f) { rejects.add(f); return () => rejects.delete(f); },
    kick,
  };
  return pv;
}
