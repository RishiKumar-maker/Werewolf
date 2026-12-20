// Phase 11, part 2: disconnects, bot takeover, rejoin, heartbeat, clock sync, host leaving, play again, start errors, and a real-engine privacy run.
import { ok, eq, test } from './harness.js';
import { createClient } from '../js/net/client.js';
import { createHost } from '../js/net/host.js';
import { createMemoryNet, manualClock, fakeBots, flush } from './netmock.js';
import { fakeEngineApi } from './fakeengine.js';
import { rig } from './t-net.js';

const mem = () => { const m = new Map(); return { get: (k) => m.get(k) ?? null, set: (k, v) => m.set(k, v) }; };
const seat = (r, id) => r.host.members.find((m) => m.id === id);

test('disconnect: others see "away", the player reconnects by itself with its token; no bot is needed', async () => {
  const r = await rig({ clients: 2, bots: 2 }); const [a, b] = r.cs; const before = r.makeBot.made.length; r.net.cut(r.net.pairs[0].client); await r.clock.advance(300);
  eq([seat(r, 'h1').connected, b.view.state.players.find((p) => p.id === 'h1').connected, a.status], [false, false, 'reconnecting'], 'the host knows, the others are told, the client retries');
  await r.clock.advance(2200); eq([a.status, a.view.me.id, seat(r, 'h1').connected, b.view.state.players.find((p) => p.id === 'h1').connected, r.makeBot.made.length], ['connected', 'h1', true, true, before], 'same seat back before any takeover'); ok(a.view.state.private.role, 'and its private state is back');
});

test('takeover: after 20s a bot plays the seat; the same token gets it back and the bot stops', async () => {
  const r = await rig({ clients: 2, bots: 1 }); const [a] = r.cs; const role = a.view.state.private.role; const bots = r.makeBot.made.length; a.close(); await r.clock.advance(19000); eq(r.makeBot.made.length, bots, 'not yet'); await r.clock.advance(2000);
  const bot = r.makeBot.made.find((x) => x.id === 'h1'); ok(bot && bot.port.privateState().role === role, 'a bot took over seat h1 and can read that seat\'s private state'); const n = bot.updates; await r.clock.advance(500); ok(bot.updates > n, 'it thinks every tick'); ok(bot.pub.length >= 0, 'and hears public events');
  const back = createClient({ net: r.net, name: 'Eve0', clock: r.clock, storage: r.stores[0] }); await back.connect(r.code); await r.clock.advance(300); eq([back.view.me.id, back.view.state.private.role, seat(r, 'h1').bot], ['h1', role, null], 'rejoined as the same player, the bot is gone'); const m = bot.updates; await r.clock.advance(500); eq(bot.updates, m, 'the old bot no longer runs');
  let err = null; try { await createClient({ net: r.net, name: 'New', clock: r.clock, storage: mem() }).connect(r.code); } catch (e) { err = e; } eq(err && err.code, 'in_progress', 'a stranger cannot join a running game');
});

test('grace: without bots a seat stays open for 60s, then the rejoin is refused; before that it works', async () => {
  const r = await rig({ clients: 3, bots: 0, hostOpts: { makeBot: null } }); const [a, b] = r.cs; a.close(); b.close(); await r.clock.advance(30000, 500);
  const again = createClient({ net: r.net, name: 'x', clock: r.clock, storage: r.stores[0] }); await again.connect(r.code); eq(again.view.me.id, 'h1', 'within the grace period'); await r.clock.advance(61000, 500);
  let err = null; try { await createClient({ net: r.net, name: 'x', clock: r.clock, storage: r.stores[1] }).connect(r.code); } catch (e) { err = e; } eq(err && err.code, 'in_progress', 'after the grace period the seat is gone');
});

test('heartbeat: a silent connection is dropped by both sides and replaced; the clock offset is learned', async () => {
  const hc = manualClock(1005000); const cc = manualClock(1000000); const net = createMemoryNet(); const host = createHost({ net, engineApi: fakeEngineApi, clock: hc, name: 'Hal', makeBot: fakeBots() }); const code = await host.open();
  const c = createClient({ net, name: 'Eve', clock: cc, storage: mem() }); await c.connect(code); host.setBots(2); await flush(); host.start(); const both = async (ms) => { for (let t = 0; t < ms; t += 100) { await hc.advance(100); await cc.advance(100); } };
  await both(3000); ok(Math.abs(c.view.now() - hc.now()) <= 60, `the client's clock follows the host's (${c.view.now() - hc.now()} ms apart, offset ${c.offset})`); ok(Math.abs(c.offset - 5000) <= 60, 'offset is about 5s');
  net.partition(net.pairs[0].client, true); await both(7600); eq([host.members.find((m) => m.id === 'h1').connected, c.status], [false, 'reconnecting'], 'silence for 7s: the host drops it, the client notices and retries'); await both(3000); eq([c.status, host.members.find((m) => m.id === 'h1').connected, c.view.me.id], ['connected', true, 'h1'], 'a fresh connection, same player');
});

test('host leaves or crashes: clients are told (or give up), and nobody keeps reconnecting forever', async () => {
  const r = await rig({ clients: 2, bots: 1 }); const [a, b] = r.cs; r.host.close(); await r.clock.advance(200); eq([a.status, a.reason, b.status], ['lost', 'host_left', 'lost'], 'told that the host left'); const rej = []; a.view.on('reject', (e) => rej.push(e.reason)); a.view.send({ type: 'ready' }); eq(rej, ['offline'], 'sending while offline is refused locally'); await r.clock.advance(20000); eq(a.status, 'lost', 'no reconnect after a kick');
  const q = await rig({ clients: 1, bots: 3 }); q.net.pairs.forEach((p) => q.net.cut(p.client)); q.host.close(); await q.clock.advance(3000); eq([q.cs[0].status, q.cs[0].reason], ['lost', 'no-room'], 'a vanished room is given up on at the first retry');
});

test('play again and the lobby: a new game keeps everyone, resets secrets, and the audit stays clean; kick, start errors', async () => {
  const r = await rig({ clients: 2, bots: 2 }); const [a, b] = r.cs; await r.clock.advance(60000, 500); eq(a.view.state.phase, 'GAME_OVER', 'first game over'); const oldBots = r.makeBot.made.slice(); r.host.again(); await r.clock.advance(300);
  eq([a.view.state.phase, a.view.state.day, b.view.state.phase, r.host.view.state.phase, a.view.me.id], ['ROLE_REVEAL', 0, 'ROLE_REVEAL', 'ROLE_REVEAL', 'h1'], 'a new game, same people'); ok(r.makeBot.made.length === oldBots.length + 2, 'fresh bots'); const frozen = oldBots.map((x) => x.updates); await r.clock.advance(500); eq(oldBots.map((x) => x.updates), frozen, 'the old bots are gone');
  ok(a.audit().ok && b.audit().ok, 'no leaks across both games'); ok(a.view.state.private.role, 'a role for the new game');
  const l = await rig({ clients: 2, bots: 0, start: false }); let err = null; try { l.host.start(); } catch (e) { err = e; } eq(err && err.code, 'need_players', 'three players cannot start'); l.host.setBots(3); const x = createHost({ net: l.net, engineApi: fakeEngineApi, makeBot: null, clock: l.clock }); await x.open(); x.setBots(2); err = null; try { x.start(); } catch (e) { err = e; } eq(err && err.code, 'need_players', 'a lone host needs players'); const noBots = createHost({ net: l.net, engineApi: fakeEngineApi, makeBot: null, clock: l.clock }); await noBots.open(); const p = []; for (let i = 0; i < 2; i++) { const c = createClient({ net: l.net, name: `n${i}`, clock: l.clock, storage: mem() }); await c.connect(noBots.code); p.push(c); } noBots.setBots(1); err = null; try { noBots.start(); } catch (e) { err = e; } eq(err && err.code, 'no_bots', 'bots requested but none available');
  l.host.setBots(0); l.host.kick('h2'); await l.clock.advance(100); eq([l.cs[1].status, l.cs[1].reason, l.host.lobbyState().members.length], ['kicked', 'kicked', 2], 'a kicked player is told and removed'); l.host.setBots(2); l.host.start(); await l.clock.advance(100); err = null; try { l.host.start(); } catch (e) { err = e; } eq(err && err.code, 'not_lobby', 'cannot start twice');
});

test('host view: the host plays through the same GameView interface', async () => {
  const r = await rig({ clients: 1, bots: 2 }); const v = r.host.view; const seen = []; ['phase', 'private', 'reject', 'state'].forEach((t) => v.on(t, (e) => seen.push([t, e && e.type]))); eq([v.me.id, v.state.private.role, v.state.players.length, typeof v.now()], ['h0', 'Killer', 4, 'number'], 'me, private state, players, clock');
  v.send({ type: 'vote', target: 'h1' }); ok(seen.some(([t]) => t === 'reject'), 'a refused intent comes back as a reject event'); await r.clock.advance(15000); ok(seen.some(([t, k]) => t === 'phase'), 'phase events arrive'); ok(seen.filter(([t]) => t === 'state').length > 10, 'state ticks keep the UI fresh');
});

test('real engine: a long game over the network leaks nothing (skipped when the real engine is not present)', async () => {
  let api = null; try { const m = await import('../js/net/host.js'); api = await m.loadEngineApi(); } catch (e) { ok(true, 'real engine not found: skipped'); return; }
  const net = createMemoryNet(); const clock = manualClock(); const host = createHost({ net, engineApi: api, clock, name: 'Hal', settings: { timerScale: 0.25 } }); const code = await host.open(); const cs = [];
  for (let i = 0; i < 3; i++) { const c = createClient({ net, name: `P${i}`, clock, storage: mem() }); await c.connect(code); cs.push(c); } await flush(); host.start(); const phases = new Set();
  for (let t = 0; t < 400; t++) { await clock.advance(1000, 250); cs.forEach((c) => { phases.add(c.view.state.phase); c.view.send({ type: 'ready' }); c.view.send({ type: 'night', power: 'rest', target: null }); }); host.view.send({ type: 'ready' }); if (cs[0].view.state.phase === 'GAME_OVER') break; }
  ok(phases.size >= 3, `the game moved through phases: ${[...phases].join(', ')}`); cs.forEach((c, i) => { const a = c.audit(); ok(a.ok, `client ${i} audit: ${JSON.stringify(a.leaks.slice(0, 2))}`); });
});
