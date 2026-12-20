// Phase 11, part 1: protocol and validation, lobby, joining, privacy of snapshots and events, intents, rate limit, audit.
import { ok, eq, test } from './harness.js';
import { NET } from '../js/net/config.js';
import { makeCode, normalizeCode, isCode, cleanName, cleanText, validate, createRateLimiter, makeToken, cleanIntent } from '../js/net/protocol.js';
import { createHost } from '../js/net/host.js';
import { createClient } from '../js/net/client.js';
import { auditMessages } from '../js/net/audit.js';
import { createMemoryNet, manualClock, fakeBots, flush } from './netmock.js';
import { fakeEngineApi } from './fakeengine.js';

const mem = () => { const m = new Map(); return { get: (k) => m.get(k) ?? null, set: (k, v) => m.set(k, v) }; };
export async function rig({ clients = 2, bots = 0, start = true, hostOpts = {}, clientClock = null } = {}) {
  const net = createMemoryNet(); const clock = manualClock(); const makeBot = fakeBots(); const stores = [];
  const host = createHost({ net, engineApi: fakeEngineApi, makeBot, name: 'Hal', clock, ...hostOpts }); const code = await host.open();
  const cs = []; for (let i = 0; i < clients; i++) { stores.push(mem()); const c = createClient({ net, name: `Eve${i}`, clock: clientClock || clock, storage: stores[i] }); await c.connect(code); cs.push(c); }
  await flush(); host.setBots(bots); await flush();
  if (start) { host.start(); await clock.advance(200); }
  return { net, clock, host, cs, code, makeBot, stores };
}

test('protocol: room codes, names, text, tokens', () => {
  let seed = 1; const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; const codes = new Set();
  for (let i = 0; i < 200; i++) { const c = makeCode(rand); codes.add(c); ok(c.length === 5 && [...c].every((ch) => NET.ALPHABET.includes(ch)), `code ${c}`); } ok(codes.size > 150, 'codes vary');
  eq([normalizeCode('ab c-d2e9'), normalizeCode('o0i1'), isCode('ABCD2'), isCode('abcd2'), isCode('ABCD')], ['ABCD2', '', true, false, false], 'normalize and isCode (no I, O, 0, 1)');
  eq([cleanName('  A\u0007da\u202e   L  '), cleanName(''), cleanName('x'.repeat(40)).length], ['Ada L', 'Player', 16], 'names'); eq(cleanText('a\u0000b\n\n c'.repeat(40)).length, 80, 'text is cleaned and cut to 80');
  const t = makeToken(); ok(/^[0-9a-f]{24}$/.test(t) && t !== makeToken(), 'tokens are random hex');
});

test('protocol: validate accepts only well-formed messages and keeps only known fields', () => {
  const tok = 'abcdefgh12345678'; eq(validate({ t: 'hello', v: 1, name: ' Eve\u0007 ', token: tok }), { ok: true, msg: { t: 'hello', v: 1, name: 'Eve', token: tok } }, 'hello is cleaned');
  for (const bad of [null, 5, [], { t: 'nope' }, { t: 'hello', v: '1', token: tok }, { t: 'hello', v: 1, token: 'short' }, { t: 'ping' }, { t: 'intent' }, { t: 'intent', i: { type: 'start' } }, { t: 'intent', i: { type: 'vote', target: 5 } }, { t: 'intent', i: { type: 'text', msg: 5 } }, { t: 'intent', i: { type: 'sign', sign: 'x'.repeat(40) } }]) ok(!validate(bad).ok, `refused ${JSON.stringify(bad)}`);
  eq(validate({ t: 'ping', ts: 12 }), { ok: true, msg: { t: 'ping', ts: 12 } }, 'ping');
  const i = validate(JSON.parse('{"t":"intent","i":{"type":"vote","target":"b1","from":"h0","__proto__":{"admin":true},"extra":1}}')).msg.i; eq([i, i.admin, i.from], [{ type: 'vote', target: 'b1' }, undefined, undefined], 'extra fields and prototype tricks never reach the engine');
  eq(cleanIntent({ type: 'text', msg: 'hi\u0000 \n there ' }), { type: 'text', msg: 'hi there' }, 'text sanitized'); eq(validate({ t: 'intent', i: { type: 'text', msg: 'x'.repeat(5000) } }).reason, 'too_big', 'oversized messages are refused'); eq(cleanIntent({ type: 'night', power: 'kill', target: null }), { type: 'night', target: null, power: 'kill' }, 'a null target is fine');
});

test('protocol: the rate limiter allows a burst of 10 and refills at 10 per second', () => {
  let t = 0; const l = createRateLimiter(10, () => t); const got = []; for (let i = 0; i < 15; i++) got.push(l.allow()); eq(got.filter(Boolean).length, 10, 'ten at once'); t += 500; eq([l.allow(), l.allow(), l.allow(), l.allow(), l.allow(), l.allow()], [true, true, true, true, true, false], 'half a second refills five');
});

test('lobby: join by code (any case), welcome, lobby broadcasts, duplicate names, frees the seat at once, bad codes', async () => {
  const net = createMemoryNet(); const clock = manualClock(); const host = createHost({ net, engineApi: fakeEngineApi, name: 'Hal', clock }); const code = await host.open();
  ok(isCode(code), 'a valid room code'); const a = createClient({ net, name: 'Eve', clock, storage: mem() }); await a.connect(code.toLowerCase()); await flush();
  eq([a.status, a.view.me.id, a.lobby.code, a.lobby.members.map((m) => m.name)], ['connected', 'h1', code, ['Hal', 'Eve']], 'welcome and lobby'); const b = createClient({ net, name: 'Eve', clock, storage: mem() }); await b.connect(code); await flush();
  eq([b.view.me.name, a.lobby.members.map((m) => m.name)], ['Eve 2', ['Hal', 'Eve', 'Eve 2']], 'a duplicate name is numbered, the others hear about it'); eq(b.view.state.phase, 'LOBBY', 'before the game: a lobby state');
  b.close(); await flush(); eq(a.lobby.members.map((m) => m.name), ['Hal', 'Eve'], 'leaving frees the seat at once'); let err = null; try { await createClient({ net, clock, storage: mem() }).connect('ZZZZZ'); } catch (e) { err = e; } eq(err && err.code, 'no-room', 'unknown room'); host.close();
});

test('lobby: wrong protocol version and a full room are refused; a taken room code is regenerated', async () => {
  const net = createMemoryNet(); const clock = manualClock(); let n = 0; const rand = () => (n++ < 5 ? 0 : 0.5); const first = await net.host('AAAAA'); ok(first, 'the code AAAAA is taken');
  const host = createHost({ net, engineApi: fakeEngineApi, clock, rand }); const code = await host.open(); ok(code !== 'AAAAA' && isCode(code), `a new code after the conflict: ${code}`);
  const conn = await net.join(code); const got = []; conn.on('message', (m) => got.push(m)); conn.send({ t: 'hello', v: 99, name: 'Old', token: 'abcdefgh12345678' }); await flush(); await clock.advance(100); eq(got.map((m) => [m.t, m.reason]), [['reject', 'version']], 'refused for the version');
  const cs = []; for (let i = 0; i < 7; i++) { const c = createClient({ net, name: `P${i}`, clock, storage: mem() }); await c.connect(code); cs.push(c); } let full = null; try { await createClient({ net, name: 'Late', clock, storage: mem() }).connect(code); } catch (e) { full = e; } eq(full && full.code, 'full', 'host plus 7 is the limit of 8 humans');
});

test('game: every client gets its own role only; bots hear only their own private events; the audit passes before and after game over', async () => {
  const r = await rig({ clients: 2, bots: 2 }); const [a, b] = r.cs;
  eq([r.host.phase, a.view.state.phase, b.view.state.phase, a.view.state.players.length], ['game', 'ROLE_REVEAL', 'ROLE_REVEAL', 5], 'five players: host, two clients, two bots');
  eq([a.view.state.private.role, b.view.state.private.role, a.view.me.seat, b.view.me.seat], ['Accomplice', 'Detective', 1, 2], 'own private state only');
  eq([a.view.state.private.teammates, b.view.state.private.teammates], [[{ id: 'h0', role: 'Killer' }], []], 'evil teammates know each other, nobody else knows anything'); ok(a.audit().ok && b.audit().ok, 'audit: no leaks so far');
  const bot = r.makeBot.made[0]; ok(bot.priv.length > 0 && bot.priv.every((e) => e.to === bot.id) && bot.pub.some((e) => e.type === 'phase'), 'a bot hears public events and only its own private ones'); ok(r.makeBot.made.every((x) => x.updates > 0), 'bots think on every tick');
  ok(a.log.filter((e) => e.msg.t === 'pev' && e.msg.e.type === 'role').length === 1, 'exactly one role event reached this client');
  for (const c of [a, b]) c.view.send({ type: 'ready' }); r.host.view.send({ type: 'ready' }); r.makeBot.made.forEach((x) => x.port.dispatch({ type: 'ready' })); await r.clock.advance(300); eq(a.view.state.phase, 'NIGHT', 'all ready: night');
  await r.clock.advance(60000, 500); eq([a.view.state.phase, Object.keys(a.view.state.roles || {}).length], ['GAME_OVER', 5], 'game over: now the roles are public'); const au = a.audit(); ok(au.ok && au.over, `audit still passes (${JSON.stringify(au.leaks[0] || '')})`); ok(b.view.state.winner === 'good', 'everyone sees the winner');
});

test('audit: catches leaked roles, teams and secret fields; allows own and evil teammates; secrets are secret again in the next game', () => {
  const snap = (players, extra = {}, priv = { role: 'Civilian', teammates: [] }) => ({ at: 0, msg: { t: 'snap', pub: { phase: 'NIGHT', players, ...extra }, priv } });
  const P = [{ id: 'me', name: 'A' }, { id: 'x', name: 'B' }];
  eq(auditMessages([snap(P)], { me: 'me' }).ok, true, 'clean'); eq(auditMessages([{ at: 0, msg: { t: 'lobby', lobby: { settings: { roles: { Killer: true, Doctor: false } }, members: [] } } }], { me: 'me' }).ok, true, 'the lobby\'s role toggles are public settings, not secrets');
  eq(auditMessages([snap([P[0], { ...P[1], role: 'Killer' }])], { me: 'me' }).leaks.map((l) => l.why), ['role of x'], 'a role on another player');
  eq(auditMessages([snap(P, { roles: { x: 'Killer' } })], { me: 'me' }).ok, false, 'a roles map before game over'); eq(auditMessages([snap([P[0], { ...P[1], team: 'evil' }])], { me: 'me' }).ok, false, 'a team on another player'); eq(auditMessages([snap(P, { seed: 5 })], { me: 'me' }).ok, false, 'a secret field');
  eq(auditMessages([snap(P, {}, { role: 'Killer', teammates: [{ id: 'x', role: 'Accomplice' }] }), snap([P[0], { ...P[1], role: 'Accomplice' }], {}, { role: 'Killer', teammates: [{ id: 'x', role: 'Accomplice' }] })], { me: 'me' }).ok, true, 'a teammate may be seen as evil');
  eq(auditMessages([snap(P, {}, { role: 'Civilian' }), snap(P, {}, { role: 'Killer' })], { me: 'me' }).ok, false, 'my own role must not change within a game');
  const over = { at: 0, msg: { t: 'snap', pub: { phase: 'GAME_OVER', players: P, roles: { me: 'Civilian', x: 'Killer' } }, priv: { role: 'Civilian' } } };
  eq(auditMessages([over], { me: 'me' }).ok, true, 'roles are fine at game over'); const again = [over, { at: 1, msg: { t: 'ev', e: { type: 'phase', phase: 'ROLE_REVEAL' } } }, snap([P[0], { ...P[1], role: 'Killer' }], {}, { role: 'Civilian' })];
  eq(auditMessages(again, { me: 'me' }).ok, false, 'a new game: leaks count again');
});

test('intents: the id comes from the connection, extra fields are dropped, texts are sanitized, rate limited, refusals arrive once', async () => {
  const r = await rig({ clients: 2, bots: 1 }); const [a] = r.cs; const eng = r.host.engine; const events = []; a.view.on('reject', (e) => events.push(e));
  a.view.send({ type: 'sign', sign: 'nod', from: 'h0', player: 'h0' }); await r.clock.advance(100); eq(eng.dispatched.filter((d) => d.type === 'sign').map((d) => [d.by, d.from, d.player]), [['h1', undefined, undefined]], 'dispatched as the connection owner, extras dropped');
  const raw = r.net.pairs[0].client; raw.send({ t: 'intent', i: { type: 'ready', id: 'h0' } }); raw.send({ t: 'hello', v: 1, name: 'Mallory', token: 'zzzzzzzz9999' }); raw.send({ t: 'nonsense' }); await r.clock.advance(100);
  eq(eng.dispatched.filter((d) => d.type === 'ready').map((d) => d.by), ['h1'], 'a forged id is ignored'); eq(r.host.members.filter((m) => m.kind === 'remote').length, 2, 'a second hello on a live connection adds nothing');
  r.host.view.send({ type: 'ready' }); a.view.send({ type: 'vote', target: 'h0' }); await r.clock.advance(100); eq(events.filter((e) => e.intent).map((e) => [e.reason, e.intent.type]), [['bad_phase', 'vote']], 'one refusal, once (the engine event and the return value are merged)'); ok(events.some((e) => e.reason === 'bad_message'), 'a malformed message is refused too');
  await r.clock.advance(60000, 500); a.view.send({ type: 'text', msg: `${'x'.repeat(60)}\u0007\n${'y'.repeat(60)}` }); await r.clock.advance(100);
  const text = eng.dispatched.find((d) => d.type === 'text'); ok(text === undefined || (text.msg.length <= 80 && !/[\u0000-\u001f]/.test(text.msg)), 'text reaches the engine clean and short (when the phase allows it)');
  const r2 = await rig({ clients: 1, bots: 3 }); const c = r2.cs[0]; const rej = []; c.view.on('reject', (e) => rej.push(e.reason)); await r2.clock.advance(11000); r2.host.view.send({ type: 'ready' });
  for (let i = 0; i < 30; i++) c.view.send({ type: 'sign', sign: 'nod' }); await r2.clock.advance(100); const signs = r2.host.engine.dispatched.filter((d) => d.type === 'sign' && d.by === 'h1').length; ok(signs <= 10 && signs >= 1, `at most 10 intents per second (${signs})`); ok(rej.includes('rate'), 'the rest are refused with "rate"');
});
