// startLocalGame (Phase 10 part 2): adapts to different createLocalSession shapes, validates the table, cleans up failed attempts, explains failures.
import { ok, eq, test } from './harness.js';
import { startLocalGame, declaredKeys } from '../js/session/start.js';

const OPTS = { players: 6, name: 'Eve', settings: { roles: { Killer: true }, fast: false, timerScale: 1 } };
function fake(count, { phase = 'ROLE_REVEAL', onStart = null, startsOnSend = false } = {}) {
  const events = { stopped: 0, started: 0, sent: [], paused: [] };
  const state = { phase, players: Array.from({ length: count }, (_, i) => ({ id: i ? `b${i}` : 'you', name: i ? `Bot ${i}` : 'Eve', seat: i, alive: true })) };
  const view = { state, on() {}, send(i) { events.sent.push(i); if (startsOnSend && i.type === 'start') state.phase = 'ROLE_REVEAL'; } };
  const session = { view, stop() { events.stopped++; }, pause(b) { events.paused.push(['pause', b]); }, resume() { events.paused.push(['resume']); } };
  if (onStart) session[onStart] = () => { events.started++; state.phase = 'ROLE_REVEAL'; };
  return { session, view, events };
}

test('start: reads the declared option names and passes only what the session asks for', async () => {
  const seen = []; const f = fake(6);
  const r = await startLocalGame(OPTS, { local: { createLocalSession({ players, settings, seed, name }) { seen.push({ players, settings, seed, name }); return f.session; } } });
  eq([seen.length, seen[0].players, seen[0].name, seen[0].settings.roles.Killer, typeof seen[0].seed], [1, 6, 'Eve', true, 'number'], 'one call, your table size, name, roles and a seed'); eq([r.view === f.view, r.session === f.session], [true, true], 'returns the session and its view');
});

test('start: finds the right count meaning (bots only), disposes a wrongly sized table, supports async', async () => {
  const made = []; const botsOnly = { async createLocalSession({ bots }) { const f = fake(bots + 1); made.push(f); return f.session; } };
  const r = await startLocalGame(OPTS, { local: botsOnly }); eq([r.view.state.players.length, made.length], [6, 1], '"bots" gets n-1 so the table has n (async session)');
  const made2 = []; const off = { createLocalSession({ players }) { const f = fake(players + 1); made2.push(f); return f.session; } }; // "players" counts the bots only
  const r2 = await startLocalGame(OPTS, { local: off }); eq([r2.view.state.players.length, made2.length, made2[0].events.stopped, made2[1].events.stopped], [6, 2, 1, 0], 'the first table (7) was refused and stopped, the second (6) kept');
});

test('start: positional shape, GameView from createGameView, and a session that waits for a start call', async () => {
  const seen = []; const pos = { createLocalSession(count, o) { if (typeof count !== 'number') throw new Error('count first'); seen.push([count, !!o]); return fake(count).session; } };
  const r = await startLocalGame(OPTS, { local: pos }); eq([r.view.state.players.length, seen.length], [6, 1], 'createLocalSession(count, options)');
  const f = fake(6); delete f.session.view; const gv = { createGameView: (s) => { ok(s === f.session, 'the session is passed on'); return f.view; } };
  eq((await startLocalGame(OPTS, { local: { createLocalSession: () => f.session }, gameview: gv })).view === f.view, true, 'view from createGameView');
  const w = fake(6, { phase: 'LOBBY', onStart: 'begin' }); await startLocalGame(OPTS, { local: { createLocalSession: () => w.session } }); eq([w.events.started, w.view.state.phase], [1, 'ROLE_REVEAL'], 'session.begin() starts the game');
  const s = fake(6, { phase: 'LOBBY', startsOnSend: true }); await startLocalGame(OPTS, { local: { createLocalSession: () => s.session } }); eq([s.events.sent, s.view.state.phase], [[{ type: 'start' }], 'ROLE_REVEAL'], 'otherwise a start intent is sent');
});

test('start: explains failures, cleans up, and the handle can pause, resume and dispose', async () => {
  const sessions = []; const never = { createLocalSession() { const f = fake(6, { phase: 'LOBBY' }); sessions.push(f); return f.session; } };
  let err = null; try { await startLocalGame(OPTS, { local: never }); } catch (e) { err = e; }
  ok(err && /stayed in LOBBY/.test(err.attempts[0]) && /ways to call createLocalSession failed/.test(err.message), `a clear message with the attempts: ${err && err.message}`); ok(sessions.length >= 1 && sessions.every((s) => s.events.stopped === 1), 'every failed attempt was stopped');
  let err2 = null; try { await startLocalGame(OPTS, { local: { startFoo() {} } }); } catch (e) { err2 = e; } ok(/exports no createLocalSession \(it exports: startFoo\)/.test(err2.message), 'a missing export is named');
  let err3 = null; try { await startLocalGame(OPTS, { local: { createLocalSession() { throw new Error('engine says no'); } } }); } catch (e) { err3 = e; } ok(/engine says no/.test(err3.message), 'the reason of the last failure is shown');
  const f = fake(6); const h = await startLocalGame(OPTS, { local: { createLocalSession: () => f.session } }); eq([h.pause(true), h.pause(false)], [true, true], 'pause / resume are mapped'); eq(f.events.paused, [['pause', true], ['resume']], 'pause(true) then resume()');
  h.dispose(); eq(f.events.stopped, 1, 'dispose stops the session'); const bare = { view: fake(6).view }; const hb = await startLocalGame(OPTS, { local: { createLocalSession: () => bare } }); eq([hb.pause(true), hb.pause(false)], [false, false], 'no pause support is reported, never faked'); hb.dispose(); ok(true, 'dispose without a stop method is harmless');
});

test('declaredKeys: reads destructured option names from several function forms', () => {
  eq(declaredKeys(function f({ a, b = 1, c: d }) {}), ['a', 'b', 'c'], 'function'); eq(declaredKeys(({ x, y }) => 1), ['x', 'y'], 'arrow'); eq(declaredKeys(async ({ players } = {}) => 1), ['players'], 'async with a default');
  eq(declaredKeys((opts) => 1), null, 'a plain parameter'); eq(declaredKeys(function g(n, o) {}), null, 'positional'); eq(declaredKeys(null), null, 'not a function');
});
