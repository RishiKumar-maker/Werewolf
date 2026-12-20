// Binds a GameView to the 3D scene (7.1): day/night by phase, heads down, deaths, signs and bubbles, point rays, accusation and defense
// spotlights, vote tokens, the Sheriff shot, off-screen indicators. It reads only public state, so it works the same online.
import { S } from '../data/strings.js';
import { log } from '../core/log.js';

const EVENTS = ['sign', 'phrase', 'text', 'nomination', 'death', 'shot', 'voteReveal', 'gameOver'];
const SHOT_HOLD = 0.9; // a shot's deaths wait this long so the flash comes first
const DEAD_LAG = 1.2; // state says dead but no death event arrived: show it anyway
const FLAG_SECS = 3; // off-screen chevron time
const POLL = 0.25; // state-derived visuals (spotlight, covered tokens) are re-checked this often

export function createBinding({ view, stage, ctl }) {
  const ids = new Map(); // player id -> seat slot
  const names = new Map();
  const dead = new Set(); // slots already shown dead
  const deadSince = new Map(); // slot -> time the state first said dead
  const hold = new Map(); // slot -> time until which its death waits
  const offs = [];
  let live = true;
  let t = 0;
  let acc = 0;
  let sig = '';
  let phase = null;
  let sawPhase = false; // once 'phase' events arrive they are the truth; state only fills in before that
  let local = 0;
  let spot = -1;
  let defended = '';
  let over = false;

  const pub = () => view.state || {};
  const slot = (id) => (typeof id === 'string' && ids.has(id) ? ids.get(id) : -1);
  const avatar = (s) => (s >= 0 ? stage.avatars.get(s) : null);
  const alive = () => (pub().players || []).filter((p) => p.alive !== false && !dead.has(p.seat));
  const flag = (s) => { if (s >= 0 && s !== local) ctl.indicators.flag(s, FLAG_SECS); };
  const now = () => (typeof view.now === 'function' ? view.now() : Date.now());

  function kill(s) {
    if (s < 0 || dead.has(s)) return;
    dead.add(s);
    stage.setDead(s, true);
    ctl.labels.setAlive(s, false);
    stage.bubbles.hide(s);
  }
  function die(s) { // a death event; deaths from a shot wait for the flash
    const wait = (hold.get(s) || 0) - t;
    if (wait > 0) stage.fx.after(wait, () => { if (live) kill(s); }); else kill(s);
  }

  function rebuild(list) { // new table: seats, nameplates, camera seat, everyone alive again
    ids.clear(); names.clear(); dead.clear(); deadSince.clear(); hold.clear();
    spot = -1; defended = ''; over = false;
    list.forEach((p) => { ids.set(p.id, p.seat); names.set(p.id, p.name); });
    stage.setSlots(list.map((p) => p.seat));
    stage.reset();
    const me = view.me ? slot(view.me.id) : -1;
    local = me >= 0 ? me : Math.min(...list.map((p) => p.seat)); // a bot-only game watches from the first seat
    ctl.setPlayers(list.map((p) => ({ slot: p.seat, name: p.name, alive: p.alive !== false })));
    ctl.setLocalSlot(local);
    stage.votes.setLocal(local);
    list.forEach((p) => { if (p.alive === false) kill(p.seat); });
  }

  function finish(src) { // roles under the nameplates, winners cheer
    const roles = src.roles || {};
    const entries = Array.isArray(roles) ? roles.map((r) => [r.id, r.role]) : Object.entries(roles);
    if (over || !entries.length) return;
    over = true;
    entries.forEach(([id, role]) => { const s = slot(id); if (s >= 0) ctl.labels.setRole(s, S.tm.roles[role] || String(role)); });
    (src.winners || []).forEach((id) => { const s = slot(id); if (s >= 0 && !dead.has(s)) avatar(s).play('thumbsUp'); });
  }

  function enter(next) {
    const first = phase === null;
    const prev = phase;
    phase = next;
    const list = pub().players || [];
    if (!first && list.length && (next === 'ROLE_REVEAL' || next === 'LOBBY')) rebuild(list); // a new game on the same table
    const night = next === 'NIGHT';
    stage.setNight(night, first);
    if (night) { stage.fx.hideRays(); stage.bubbles.items.forEach((it) => stage.bubbles.hide(it.slot)); }
    alive().forEach((p) => { const a = avatar(p.seat); if (night) a.play('headsDown'); else if (prev === 'NIGHT') a.release(); });
    if (prev === 'NIGHT' && !night) stage.fx.lightning(); // dawn
    if (next !== 'VOTE_RESULT') stage.votes.clear(); // fresh tray for VOTE, tokens stay through VOTE_RESULT
    if (next === 'GAME_OVER') finish(pub());
  }

  function reconcile() { // visuals that follow the public state
    const p = pub();
    const list = p.players || [];
    if (!list.length) return;
    const key = list.map((q) => `${q.id}:${q.seat}`).join('|');
    if (key !== sig) { sig = key; rebuild(list); }
    if (p.phase && p.phase !== phase && (!sawPhase || phase === null)) enter(p.phase);
    list.forEach((q) => { // deaths whose event never arrived
      if (q.alive !== false) return;
      if (!deadSince.has(q.seat)) deadSince.set(q.seat, t);
      if (t - deadSince.get(q.seat) >= DEAD_LAG) kill(q.seat);
    });
    let want = -1; // spotlight: the accused while defending, a pending nominee while accusing
    if (p.phase === 'DEFENSE' && p.defenseId) want = slot(p.defenseId);
    else if (p.phase === 'ACCUSATION') { const n = (p.nominees || []).find((x) => !x.confirmed && x.expiresAt > now()); if (n) want = slot(n.id); }
    if (want !== spot) { spot = want; stage.lights.setSpot(want >= 0 ? want : null); }
    if (p.phase === 'DEFENSE' && p.defenseId && p.defenseId !== defended) { defended = p.defenseId; flag(want); } else if (p.phase !== 'DEFENSE') defended = '';
    if (p.phase === 'VOTE') stage.votes.cover((p.votedIds || []).map(slot).filter((s) => s >= 0)); // covered tokens only, never for whom
  }

  const phraseText = (ev) => (S.phrases[ev.phrase] || (typeof ev.text === 'string' ? ev.text : '')).replace('{target}', names.get(ev.target) || '');
  const handlers = {
    sign(ev) {
      const s = slot(ev.id);
      const a = avatar(s);
      const to = slot(ev.target);
      if (!a || dead.has(s)) return;
      const target = to >= 0 ? to : undefined;
      a.play(ev.sign, { target });
      stage.bubbles.show(s, { sign: ev.sign, target });
      if (ev.sign === 'point' && to >= 0) stage.fx.pointRay(s, to);
      if (ev.sign === 'slam') stage.fx.slam();
      flag(s);
    },
    phrase(ev) { const s = slot(ev.id); if (s >= 0 && !dead.has(s) && stage.bubbles.show(s, { text: phraseText(ev) })) flag(s); },
    text(ev) { const s = slot(ev.id); if (s >= 0 && !dead.has(s) && stage.bubbles.show(s, { text: String(ev.msg || '') })) flag(s); },
    nomination(ev) { // ev.id is the nominee, ev.by the accuser
      const by = slot(ev.by);
      const to = slot(ev.id);
      if (by < 0 || to < 0) return;
      if (!dead.has(by)) { avatar(by).play('point', { target: to }); stage.bubbles.show(by, { sign: 'point', target: to }); stage.fx.pointRay(by, to); }
      if (!dead.has(to)) avatar(to).play('gasp');
      flag(by);
      flag(to);
    },
    death(ev) { die(slot(ev.id)); },
    shot(ev) {
      const from = slot(ev.id);
      const to = slot(ev.target);
      if (from < 0 || to < 0) return;
      hold.set(from, t + SHOT_HOLD);
      hold.set(to, t + SHOT_HOLD);
      stage.fx.shot(from, to);
      flag(from);
    },
    voteReveal(ev) { // all tokens leave the tray together; counts come from the engine (the Butler counts double)
      const counts = {};
      if (ev.counts && typeof ev.counts === 'object') Object.entries(ev.counts).forEach(([id, n]) => { const s = slot(id); if (s >= 0 && Number.isFinite(n)) counts[s] = n; });
      const votes = (ev.votes || []).map((v) => ({ voter: slot(v.id), target: v.target === 'skip' || v.target == null ? -1 : slot(v.target) }));
      stage.votes.reveal({ votes, counts, skip: Number.isFinite(ev.skip) ? ev.skip : null });
    },
    gameOver(ev) { finish(ev.roles ? ev : pub()); },
  };

  const on = (type, fn) => {
    const off = view.on(type, (ev, ty) => { if (!live) return; try { fn(ev || {}, ty); } catch (e) { log('error', `bind ${type}`, e); } });
    if (typeof off === 'function') offs.push(off);
  };
  on('state', () => reconcile());
  on('phase', (ev) => { sawPhase = true; reconcile(); if (ev.phase && ev.phase !== phase) enter(ev.phase); });
  EVENTS.forEach((type) => on(type, handlers[type]));
  const stopTick = stage.onUpdate((dt) => {
    t += dt;
    acc += dt;
    if (acc < POLL || !live) return;
    acc = 0;
    try { reconcile(); } catch (e) { log('error', 'bind poll', e); }
  });
  reconcile();

  return {
    get phase() { return phase; },
    dispose() { live = false; stopTick(); offs.forEach((off) => { try { off(); } catch (e) { /* already detached */ } }); },
  };
}
