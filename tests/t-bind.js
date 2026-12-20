// Scene binding: GameView events and state drive the stage (fake view, stage and controls record every call).
import { ok, eq, test } from './harness.js';
import { createBinding } from '../js/scene/bind.js';

const SEATS = [0, 2, 3, 5, 6];
function world() {
  const calls = [], timers = [], updaters = [], handlers = {};
  const rec = (name) => (...a) => { calls.push([name, ...a]); };
  const av = (s) => ({ play: (n, o) => { calls.push(['play', s, n, o && o.target]); return true; }, release: () => calls.push(['release', s]) });
  const avs = [...Array(8).keys()].map(av);
  const stage = {
    avatars: { get: (s) => avs[s] }, bubbles: { items: [...Array(8).keys()].map((slot) => ({ slot })), show: (s, o) => { calls.push(['bubble', s, o]); return !!(o.text || o.sign); }, hide: rec('hide') },
    fx: { pointRay: rec('ray'), shot: rec('shot'), slam: rec('slam'), lightning: rec('lightning'), hideRays: rec('hideRays'), after: (secs, fn) => timers.push({ secs, fn }) },
    votes: { cover: rec('cover'), reveal: rec('reveal'), clear: rec('votesClear'), setLocal: rec('votesLocal') }, lights: { setSpot: rec('spot') },
    setNight: rec('night'), setDead: rec('dead'), setSlots: rec('slots'), reset: rec('reset'),
    onUpdate: (fn) => { updaters.push(fn); return () => updaters.splice(updaters.indexOf(fn), 1); },
  };
  const ctl = { setPlayers: rec('players'), setLocalSlot: rec('local'), labels: { setAlive: rec('alive'), setRole: rec('role') }, indicators: { flag: rec('flag') } };
  const players = SEATS.map((seat, i) => ({ id: `p${i}`, name: `N${i}`, seat, alive: true, connected: true }));
  const view = {
    me: { id: 'p0' }, state: { phase: 'ROLE_REVEAL', players, nominees: [], votedIds: [], defenseId: null }, clock: 1000, now: () => view.clock,
    on(type, fn) { (handlers[type] = handlers[type] || []).push(fn); return () => handlers[type].splice(handlers[type].indexOf(fn), 1); },
    emit(type, ev) { (handlers[type] || []).slice().forEach((fn) => fn(ev, type)); },
    go(phase, extra = {}) { Object.assign(view.state, { phase }, extra); view.emit('phase', { phase }); },
  };
  const get = (name) => calls.filter((c) => c[0] === name).map((c) => c.slice(1));
  const tick = (secs) => { for (let i = 0; i < Math.round(secs / 0.05); i++) updaters.slice().forEach((u) => u(0.05)); };
  const flush = () => { timers.splice(0).forEach((x) => x.fn()); };
  return { calls, timers, updaters, handlers, stage, ctl, view, players, get, tick, flush, bind: () => createBinding({ view, stage, ctl }) };
}

test('bind: builds the table from the players, camera seat from view.me, starts in daylight without lightning', () => {
  const w = world(); w.bind();
  eq(w.get('slots'), [[SEATS]], 'seats come from the players'); eq(w.get('reset').length, 1, 'reset once');
  eq(w.get('players')[0][0].map((p) => [p.slot, p.name, p.alive]), SEATS.map((s, i) => [s, `N${i}`, true]), 'nameplates');
  eq([w.get('local'), w.get('votesLocal')], [[[0]], [[0]]], 'you sit at seat 0'); eq([w.get('night'), w.get('lightning').length], [[[false, true]], 0], 'instant daylight, no dawn flash on bind');
  const spectator = world(); spectator.view.me = null; spectator.bind(); eq(spectator.get('local'), [[0]], 'a bot-only game watches from the first seat');
  const other = world(); other.view.me = { id: 'p3' }; other.bind(); eq(other.get('local'), [[5]], 'a human at another seat');
});

test('bind: night = lights out and heads down for the living; dawn = lights up, release, lightning once', () => {
  const w = world(); w.players[2].alive = false; const b = w.bind(); const hides = w.get('hide').length; w.view.go('NIGHT');
  eq(w.get('night').pop(), [true, false], 'night, animated'); eq(w.get('play').filter((c) => c[1] === 'headsDown').map((c) => c[0]).sort(), [0, 2, 5, 6], 'only living players put their heads down');
  eq([w.get('hideRays').length, w.get('hide').length - hides], [1, 8], 'rays and all eight bubbles are cleared for the night');
  w.view.go('DAWN'); eq(w.get('night').pop(), [false, false], 'daylight'); eq(w.get('release').map((c) => c[0]).sort(), [0, 2, 5, 6], 'living players wake'); eq(w.get('lightning').length, 1, 'one flash at dawn');
  w.view.go('DISCUSSION'); eq(w.get('lightning').length, 1, 'no more flashes'); eq(b.phase, 'DISCUSSION', 'phase tracked');
});

test('bind: deaths slump at once; shot and guilt deaths wait for the flash; a missing death event is caught from the state', () => {
  const w = world(); w.bind(); w.view.emit('death', { id: 'p1', cause: 'night' }); eq(w.get('dead'), [[2, true]], 'seat 2 dies'); eq(w.get('alive'), [[2, false]], 'nameplate struck');
  w.view.emit('death', { id: 'p1' }); eq(w.get('dead').length, 1, 'never twice');
  w.view.emit('shot', { id: 'p3', target: 'p4' }); w.view.emit('death', { id: 'p4', cause: 'shot' }); eq([w.get('shot'), w.get('dead').length, w.timers.length], [[[5, 6]], 1, 1], 'shot effect starts, the death is queued');
  w.tick(0.1); w.flush(); eq(w.get('dead').pop(), [6, true], 'death shown after the wait');
  w.players[3].alive = false; w.view.state.players = w.players; w.view.emit('state', w.view.state); w.tick(1.0); eq(w.get('dead').length, 2, 'not yet'); w.tick(0.4); eq(w.get('dead').pop(), [5, true], 'state-only death shown after 1.2s');
  w.view.emit('death', { id: 'nobody' }); w.view.emit('death', {}); eq(w.get('dead').length, 3, 'unknown ids ignored');
});

test('bind: signs animate, show bubbles, point draws a ray, slam shakes, speaking off-screen flags the seat (never your own)', () => {
  const w = world(); w.bind(); w.view.emit('sign', { id: 'p2', sign: 'point', target: 'p4' });
  eq([w.get('play').pop(), w.get('ray'), w.get('bubble').pop()], [[3, 'point', 6], [[3, 6]], [3, { sign: 'point', target: 6 }]], 'point: clip, ray, bubble with the seat number');
  w.view.emit('sign', { id: 'p1', sign: 'nod' }); eq([w.get('play').pop(), w.get('ray').length], [[2, 'nod', undefined], 1], 'nod has no target and no ray');
  w.view.emit('sign', { id: 'p1', sign: 'slam' }); eq(w.get('slam').length, 1, 'slam shakes the table');
  w.view.emit('sign', { id: 'p0', sign: 'shrug' }); eq(w.get('flag').map((c) => c[0]), [3, 2, 2], 'flags for p2, p1, p1 but not for yourself (seat 0)');
  w.view.emit('death', { id: 'p1' }); const before = w.calls.length; w.view.emit('sign', { id: 'p1', sign: 'nod' }); eq(w.calls.length, before, 'the dead do not sign');
});

test('bind: phrases fill in {target}, free text becomes a bubble, unknown phrases and players are ignored', () => {
  const w = world(); w.bind(); w.view.emit('phrase', { id: 'p1', phrase: 'suspect', target: 'p3' }); eq(w.get('bubble').pop(), [2, { text: 'I suspect N3.' }], 'templated phrase');
  w.view.emit('phrase', { id: 'p1', phrase: 'notme' }); eq(w.get('bubble').pop()[1], { text: "It wasn't me!" }, 'plain phrase'); w.view.emit('text', { id: 'p3', msg: 'hello there' }); eq(w.get('bubble').pop(), [5, { text: 'hello there' }], 'free text');
  const n = w.get('bubble').length, f = w.get('flag').length; w.view.emit('phrase', { id: 'ghost', phrase: 'agree' }); eq(w.get('bubble').length, n, 'nothing is drawn for an unknown player');
  w.view.emit('phrase', { id: 'p1', phrase: 'nonsense' }); eq(w.get('flag').length, f, 'an unknown phrase shows nothing and flags nothing');
});

test('bind: accusation points and gasps, the pending nominee is spotlit until confirmed or expired, the defender is spotlit and flagged once', () => {
  const w = world(); w.bind(); w.view.go('ACCUSATION'); const nom = { id: 'p3', confirmed: false, expiresAt: 1000 + 10000 };
  w.view.state.nominees = [nom]; w.view.emit('nomination', { id: 'p3', by: 'p1', expiresAt: nom.expiresAt });
  eq([w.get('ray').pop(), w.get('play').filter((c) => c[1] === 'point' || c[1] === 'gasp')], [[2, 5], [[2, 'point', 5], [5, 'gasp', undefined]]], 'accuser points, nominee gasps');
  w.tick(0.3); eq(w.get('spot').pop(), [5], 'spotlight on the nominee'); nom.confirmed = true; w.tick(0.3); eq(w.get('spot').pop(), [null], 'off once confirmed');
  w.view.state.nominees = [{ id: 'p4', confirmed: false, expiresAt: 1000 + 5000 }]; w.tick(0.3); eq(w.get('spot').pop(), [6], 'a new pending nominee'); w.view.clock = 9000; w.tick(0.3); eq(w.get('spot').pop(), [null], 'off when it lapses');
  w.view.go('DEFENSE', { defenseId: 'p3' }); eq([w.get('spot').pop(), w.get('flag').filter((c) => c[0] === 5).length], [[5], 2], 'defense spotlight on the accused, flagged once more for the defense');
  const flags = w.get('flag').length; w.tick(1); eq(w.get('flag').length, flags, 'flagged once per defender'); w.view.go('VOTE'); eq(w.get('spot').pop(), [null], 'no spotlight while voting');
});

test('bind: covered tokens follow votedIds; the reveal maps ids to seats; tokens stay through VOTE_RESULT and clear afterwards', () => {
  const w = world(); w.bind(); w.view.go('VOTE', { votedIds: ['p1', 'p4'] }); w.tick(0.3); eq(w.get('cover').pop(), [[2, 6]], 'covered tokens for the voters only');
  w.view.state.votedIds = ['p1', 'p4', 'ghost']; w.tick(0.3); eq(w.get('cover').pop(), [[2, 6]], 'unknown voters ignored');
  w.view.emit('voteReveal', { votes: [{ id: 'p1', target: 'p3' }, { id: 'p4', target: 'skip' }, { id: 'p2', target: 'p3' }], counts: { p3: 3 }, skip: 1, eliminated: 'p3' });
  eq(w.get('reveal'), [[{ votes: [{ voter: 2, target: 5 }, { voter: 6, target: -1 }, { voter: 3, target: 5 }], counts: { 5: 3 }, skip: 1 }]], 'seats, skip = -1, engine counts');
  const clears = w.get('votesClear').length; w.view.go('VOTE_RESULT'); eq(w.get('votesClear').length, clears, 'tokens stay while the result is shown'); w.view.go('NIGHT'); eq(w.get('votesClear').length, clears + 1, 'cleared for the night');
});

test('bind: game over shows the roles and cheers the winners; a new game on the same table starts fresh; dispose detaches', () => {
  const w = world(); const b = w.bind(); w.view.emit('death', { id: 'p1' });
  w.view.state.roles = { p0: 'Killer', p1: 'Doctor', p2: 'Civilian', p3: 'Civilian', p4: 'Detective' }; w.view.emit('gameOver', { winner: 'evil', winners: ['p0', 'p1'], roles: w.view.state.roles });
  eq(w.get('role').map((c) => [c[0], c[1]]), [[0, 'Killer'], [2, 'Doctor'], [3, 'Civilian'], [5, 'Civilian'], [6, 'Detective']], 'role under every nameplate'); eq(w.get('play').filter((c) => c[1] === 'thumbsUp').map((c) => c[0]), [0], 'only living winners cheer');
  w.view.go('GAME_OVER'); eq(w.get('role').length, 5, 'roles are shown once');
  const resets = w.get('reset').length; w.view.go('ROLE_REVEAL'); eq([w.get('reset').length, w.get('slots').length], [resets + 1, 2], 'rebuilt for the next game'); w.view.emit('death', { id: 'p1' }); eq(w.get('dead').length, 2, 'seat 2 can die again');
  b.dispose(); eq([w.updaters.length, Object.values(w.handlers).every((l) => l.length === 0)], [0, true], 'ticker and listeners removed'); const n = w.calls.length; w.view.emit('sign', { id: 'p1', sign: 'nod' }); eq(w.calls.length, n, 'silent after dispose');
});

test('bind: a failing scene call is logged, not thrown, and later events still work; state arriving before any phase event is enough', () => {
  const w = world(); w.stage.bubbles.show = () => { throw new Error('boom'); }; w.bind();
  w.view.emit('sign', { id: 'p1', sign: 'nod' }); w.view.emit('death', { id: 'p2' }); ok(w.get('dead').length === 1, 'the next event still ran');
  const v = world(); v.view.state.phase = 'NIGHT'; v.bind(); eq([v.get('night').pop(), v.get('play').filter((c) => c[1] === 'headsDown').length], [[true, true], 5], 'binding mid-game at night: instant night, heads down');
});
