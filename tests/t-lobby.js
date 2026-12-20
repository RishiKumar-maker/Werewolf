// Phase 12: the lobby ready flag (protocol + host + client), the 3D table layout, and the lobby UI end to end on mocks:
// host a room, join by code, bots fill and step aside, host-only settings, ready, kick, leave, start, errors, reconnect banner.
import { ok, eq, test } from './harness.js';
import { createLobby } from '../js/ui/lobby.js';
import { createLobbyTable } from '../js/ui/lobbytable.js';
import { validate } from '../js/net/protocol.js';
import { createHost } from '../js/net/host.js';
import { createClient } from '../js/net/client.js';
import { PACES } from '../js/ui/setup.js';
import { createMemoryNet, manualClock, fakeBots, flush } from './netmock.js';
import { fakeEngineApi } from './fakeengine.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const seatSlots = (n) => Array.from({ length: n }, (_, i) => Math.round((i * 8) / n));
const mem = () => { const m = new Map(); return { get: (k) => m.get(k) ?? null, set: (k, v) => m.set(k, v) }; };
const find = (root, sel, text) => [...root.querySelectorAll(sel)].find((e) => !text || e.textContent.trim().startsWith(text));
const click = (el) => { if (!el) throw new Error('missing element'); el.dispatchEvent(new MouseEvent('click', { bubbles: true })); };
const clip = (impl) => Object.defineProperty(navigator, 'clipboard', { value: impl, configurable: true });
const last = (a) => a[a.length - 1];

function make(net, name = 'You', o = {}) { // one lobby on mocks; calls records everything it asks of the stage, controls and the game UI
  const calls = { slots: [], players: [], local: [], night: [], show: [], adopt: [], start: 0, stop: 0, leave: 0 };
  const ui = document.createElement('div'); document.body.appendChild(ui);
  const game = document.createElement('div');
  const data = { name, setup: { players: 5, roles: null, pace: 'normal' } };
  const settings = { get: (k) => data[k], set: (k, v) => { data[k] = v; } };
  const stage = { setSlots: (s) => calls.slots.push(s), setNight: (n, i) => calls.night.push([n, i]), avatars: { setLocal() {} } };
  const ctl = { setPlayers: (p) => calls.players.push(p), setLocalSlot: (s) => calls.local.push(s) };
  const lobby = createLobby({ ui, game, stage, ctl, start: () => calls.start++, stop: () => calls.stop++, show: (n) => { calls.show.push(n); }, settings, net, loadApi: async () => fakeEngineApi, loadBots: async () => fakeBots(), seatSlots, adopt: (x) => calls.adopt.push(x), leave: () => calls.leave++, href: () => 'https://x.github.io/bw/', expose: false, storage: mem(), ...o });
  const L = { lobby, calls, ui, game, data, root: lobby.root, dlg: lobby.dialog.el, card: lobby.card.el, text: () => lobby.root.textContent, end() { lobby.leave(); ui.remove(); } };
  L.host = async () => { lobby.openHost(); await wait(150); const c = lobby.root.querySelector('.lb-code'); return c ? c.textContent : ''; };
  L.join = async (code, nm) => { lobby.openJoin(''); L.dlg.querySelector('.lb-codein').value = code; if (nm) L.dlg.querySelector('input').value = nm; L.dlg.querySelector('.lb-codein').dispatchEvent(new Event('input')); click(find(L.dlg, 'button', 'Join')); await wait(200); };
  return L;
}

test('protocol: ready is a boolean and nothing else', () => {
  eq(validate({ t: 'ready', r: true, x: 1 }), { ok: true, msg: { t: 'ready', r: true } }, 'accepted, extra fields dropped');
  for (const bad of [{ t: 'ready' }, { t: 'ready', r: 'yes' }, { t: 'ready', r: 1 }, { t: 'ready', r: null }]) ok(!validate(bad).ok, `refused ${JSON.stringify(bad)}`);
});

test('host: lobby ready flags, advisory, rate limited, lobby only, cleared by reset', async () => {
  const net = createMemoryNet(); const clock = manualClock();
  const host = createHost({ net, engineApi: fakeEngineApi, makeBot: fakeBots(), clock, name: 'Hal' }); await host.open();
  const a = createClient({ net, name: 'Eve', clock, storage: mem() }); await a.connect(host.code); await flush();
  const flags = () => host.lobbyState().members.map((m) => [m.name, m.ready]);
  eq(flags(), [['Hal', true], ['Eve', false]], 'the host is always ready, a new guest is not');
  a.ready(true); await flush(); eq([flags()[1][1], a.lobby.members[1].ready], [true, true], 'the guest sets ready, everyone hears it');
  const before = a.log.filter((e) => e.msg.t === 'lobby').length; for (let i = 0; i < 60; i++) a.ready(i % 2 === 1); await flush(); ok(a.log.filter((e) => e.msg.t === 'lobby').length - before <= 11, 'toggling is rate limited');
  a.ready(true); await clock.advance(2000); a.ready(true); await flush(); host.setBots(2); host.start(); await flush(); a.ready(false); await flush(); eq(flags()[1][1], true, 'ignored once the game runs');
  host.reset(); await flush(); eq(flags(), [['Hal', true], ['Eve', false]], 'back in the roster everyone but the host is not ready'); host.close();
});

test('3D table: the room sits where the game will seat it; fewer than 4 use a 4 seat table; identical syncs do nothing', () => {
  const calls = { slots: [], players: [], local: [] };
  const t = createLobbyTable({ stage: { setSlots: (s) => calls.slots.push(s) }, ctl: { setPlayers: (p) => calls.players.push(p), setLocalSlot: (s) => calls.local.push(s) }, seatSlots });
  const names = (n) => Array.from({ length: n }, (_, i) => ({ name: `P${i}`, you: i === 1 }));
  eq([t.sync(names(2)), t.sync(names(5)), t.sync(names(8)), t.sync([])], [[0, 2], [0, 2, 3, 5, 6], [0, 1, 2, 3, 4, 5, 6, 7], []], 'slots for 2, 5, 8 and nobody');
  eq([calls.local, last(calls.slots)], [[2, 2, 1], []], 'your own seat is the local one (the last call is the empty table)');
  eq(last(calls.players), [], 'no nameplates for an empty table'); const n = calls.slots.length; t.sync([]); eq(calls.slots.length, n, 'the same table again changes nothing');
  t.sync(names(5)); eq(last(calls.players).map((p) => [p.slot, p.name, p.alive]).slice(0, 2), [[0, 'P0', true], [2, 'P1', true]], 'nameplates carry slot, name, alive');
});

test('lobby: host a room (bots fill to 4), code, copy link (with and without a clipboard), 3D table', async () => {
  const net = createMemoryNet(); const H = make(net, 'Hal'); 
  const code = await H.host(); ok(/^[A-HJ-NP-Z2-9]{5}$/.test(code), `room code ${code}`);
  eq([H.lobby.active(), H.root.hidden, H.calls.show, H.calls.start, H.game.classList.contains('view3d')], [true, false, ['game'], 1, true], 'the lobby owns the game screen over a transparent 3D view');
  const rows = [...H.root.querySelectorAll('.lb-row')].map((r) => r.textContent); eq(rows.length, 4, 'you and three bots'); ok(rows[0].includes('#1') && rows[0].includes('Hal') && rows[0].includes('you, host'), `your row: ${rows[0]}`); ok(rows[1].includes('#3') && rows[1].includes('bot'), 'bots take the next seats');
  eq([last(H.calls.slots), last(H.calls.players).map((p) => p.name), last(H.calls.local), H.calls.night[0]], [[0, 2, 4, 6], ['Hal', 'Ada', 'Bram', 'Cora'], 0, [false, true]], 'the 3D table shows them');
  const got = []; clip({ writeText: async (t) => { got.push(t); } }); click(find(H.root, 'button', 'Copy link')); await wait(30); eq([got, find(H.root, 'button', 'Copied!') !== undefined], [[`https://x.github.io/bw/?join=${code}`], true], 'the share link points at this page with ?join=CODE');
  click(find(H.root, 'button', 'Copy code')); await wait(30); eq(got[1], code, 'the code alone'); clip({ writeText: async () => { throw new Error('denied'); } }); click(find(H.root, 'button', 'Copy link')); await wait(30);
  ok(H.root.querySelector('.lb-note').textContent.endsWith(`?join=${code}`) && !find(H.root, 'button', 'Copied!'), 'without a clipboard the link is shown to copy by hand'); H.end();
});

test('lobby: join by code, bots step aside, ready, host-only settings reach the guest, names are text only, no leaks', async () => {
  const net = createMemoryNet(); const H = make(net, 'Hal'); const C = make(net, 'Zed'); const code = await H.host();
  C.lobby.openJoin(`https://x.github.io/bw/?join=${code.toLowerCase()}`); eq([C.dlg.hidden, C.dlg.querySelector('.lb-codein').value, C.dlg.querySelector('input').value], [false, code, 'Zed'], 'a pasted join link fills the box, the saved name too'); click(find(C.dlg, 'button', 'Back'));
  await C.join(code.toLowerCase(), '<b>Zed</b>'); eq([C.lobby.active(), C.dlg.hidden, C.data.name], [true, true, '<b>Zed</b>'], 'joined; the name is remembered');
  ok(!C.root.querySelector('b') && C.text().includes('<b>Zed</b>'), 'names are shown as text, never as markup');
  eq([H.lobby.host.lobbyState().bots, [...H.root.querySelectorAll('.lb-row')].length, last(C.calls.local), last(C.calls.slots)], [2, 4, 2, [0, 2, 4, 6]], 'a guest takes a bot\'s place; the guest sits at seat 3 and sees the same table');
  ok(C.text().includes('Waiting for the host') && !find(C.root, 'button', 'Start game') && !C.root.querySelector('.set-roles') && !find(C.root, 'button', 'Remove'), 'the guest view is read-only');
  click(find(C.root, 'button', "I'm ready")); await wait(60); ok(H.text().includes('Ready 2 of 2') && C.text().includes('Not ready yet'), 'ready shows on both screens');
  click(find(H.root, 'button', 'Sheriff')); await wait(60); eq(H.lobby.host.lobbyState().settings.roles.Sheriff, false, 'the host toggles a role'); ok(find(C.root, '.lb-chip.off', 'Sheriff') && find(C.root, '.lb-chip.on', 'Doctor'), 'the guest sees it');
  click(find(H.root, 'button', 'Slow')); await wait(60); eq(H.lobby.host.lobbyState().settings.timerScale, PACES.slow, 'pace'); ok(find(C.root, '.lb-line', 'Slow'), 'the guest sees the pace');
  click(find(H.root, 'button', 'More')); await wait(60); eq([H.lobby.host.lobbyState().bots, last(H.calls.slots)], [3, [0, 2, 3, 5, 6]], 'More: up to 5 players, 3 bots, a 5 seat table'); click(find(H.root, 'button', 'Fewer')); click(find(H.root, 'button', 'Fewer')); await wait(30); eq([find(H.root, 'button', 'Fewer').disabled, H.lobby.host.lobbyState().bots], [true, 2], 'never below 4');
  ok(find(C.root, '.lb-chip', 'Killer'), 'all 10 roles are listed'); eq(H.root.querySelectorAll('.set-roles button').length, 10, 'ten role toggles for the host');
  const audit = C.lobby.client.audit(); ok(audit.ok, `privacy audit: ${JSON.stringify(audit.leaks)}`); C.end(); H.end();
});

test('lobby: start hands the same game to both sides; the lobby steps aside; closing the host tells the guest', async () => {
  const net = createMemoryNet(); const H = make(net, 'Hal'); const C = make(net, 'Zed'); const code = await H.host(); await C.join(code);
  ok(!find(H.root, 'button', 'Start game').disabled, 'the host can start with 4 at the table'); click(find(H.root, 'button', 'Start game')); await wait(300);
  eq([H.calls.adopt.length, C.calls.adopt.length, H.calls.adopt[0].net, C.calls.adopt[0].net], [1, 1, true, true], 'both sides hand over'); eq([H.calls.adopt[0].view.state.phase, C.calls.adopt[0].view.state.phase, H.calls.adopt[0].view.state.players.length], ['ROLE_REVEAL', 'ROLE_REVEAL', 4], 'one running game, 4 players');
  eq([H.lobby.active(), C.lobby.active(), H.root.hidden, C.root.hidden, H.calls.stop], [false, false, true, true, 0], 'the lobby is gone and the renderer keeps running for the game');
  ok(C.lobby.client.audit().ok, 'the audit stays clean during the game'); H.calls.adopt[0].dispose(); await wait(100);
  eq([C.calls.leave, C.card.hidden, C.card.textContent.startsWith('The host left. The game is over.')], [1, false, true], 'the guest is told and returns through the loop'); C.calls.adopt[0].dispose(); C.end(); H.end();
});

test('lobby: errors are clear (wrong code, started game, no bots, server down) and nothing is left half open', async () => {
  const net = createMemoryNet(); const C = make(net, 'Zed');
  await C.join('ZZZZZ'); eq([C.dlg.hidden, C.dlg.querySelector('.fl-error').textContent], [false, 'No room with that code. Check it and try again.'], 'unknown room, the dialog stays');
  await C.join('ab'); eq(C.dlg.querySelector('.fl-error').textContent, 'No room with that code. Check it and try again.', 'a malformed code'); click(find(C.dlg, 'button', 'Back'));
  const H = make(net, 'Hal'); const code = await H.host(); click(find(H.root, 'button', 'Start game')); await wait(150); await C.join(code); eq(C.dlg.querySelector('.fl-error').textContent, 'That game has already started.', 'cannot join a running game'); eq(C.lobby.active(), false, 'and no lobby opens'); H.calls.adopt[0].dispose(); H.end();
  const N = make(createMemoryNet(), 'Nia', { loadBots: async () => null }); await N.host(); click(find(N.root, 'button', 'Start game')); await wait(50); eq([N.root.querySelector('.fl-error').textContent, N.lobby.active()], ['Bots are not available here.', true], 'start without bots'); N.end();
  const down = { host: async () => { throw Object.assign(new Error('x'), { code: 'server' }); }, join: net.join }; const D = make(down, 'Dee'); await D.host(); eq([D.card.hidden, D.card.textContent.startsWith('Could not reach the matchmaking server'), D.lobby.active()], [false, true, false], 'server down'); click(find(D.card, 'button', 'OK')); eq(D.card.hidden, true, 'OK closes the card'); await D.host(); ok(!D.card.hidden, 'and Host can be tried again'); D.end(); C.end();
});

test('lobby: kick, leave, close the room (asks once), Cancel while opening', async () => {
  const net = createMemoryNet(); const H = make(net, 'Hal'); const C = make(net, 'Zed'); const D = make(net, 'Dan'); const code = await H.host(); await C.join(code); await D.join(code);
  eq(H.lobby.host.lobbyState().members.map((m) => m.name), ['Hal', 'Zed', 'Dan'], 'three people'); const row = find(H.root, '.lb-row', '#3'); ok(row && row.textContent.includes('Zed'), 'seat numbers are the nameplate numbers'); click(find(find(H.root, '.lb-row', '#3'), 'button', 'Remove')); await wait(80);
  eq([C.lobby.active(), C.card.textContent.startsWith('The host removed you.'), C.calls.show.pop(), C.calls.stop, C.game.classList.contains('view3d'), H.lobby.host.lobbyState().members.length], [false, true, 'menu', 1, false, 2], 'the removed guest is told and back on the menu');
  click(find(D.root, 'button', 'Leave')); await wait(60); eq([D.lobby.active(), H.lobby.host.lobbyState().members.length, find(H.root, 'button', 'Close room').textContent], [false, 1, 'Close room'], 'a guest leaves at once');
  await C.join(code); click(find(H.root, 'button', 'Close room')); ok(find(H.root, 'button', 'Yes, close it') && H.text().includes('Close the room? Everyone is removed.'), 'the host is asked once'); click(find(H.root, 'button', 'Yes, close it')); await wait(80);
  eq([H.lobby.active(), H.calls.show.pop(), C.card.textContent.startsWith('The host left. The game is over.')], [false, 'menu', true], 'the room is closed for everyone'); D.end(); C.end(); H.end();
  const S1 = make(createMemoryNet(), 'Sol'); await S1.host(); click(find(S1.root, 'button', 'Close room')); eq(S1.lobby.active(), false, 'a host alone leaves without asking'); S1.end();
  let release = null; const slow = { host: () => new Promise((r) => { release = r; }), join: net.join }; const W = make(slow, 'Wil'); W.lobby.openHost(); await wait(30); ok(!W.card.hidden && W.card.textContent.startsWith('Opening the room...'), 'a wait card'); click(find(W.card, 'button', 'Cancel'));
  release({ code: 'ABCDE', onConnection() {}, close() {} }); await wait(50); eq([W.lobby.active(), W.card.hidden], [false, true], 'a cancelled room never opens'); W.end();
});

test('lobby: the reconnect banner shows while the connection is re-made', async () => {
  const net = createMemoryNet(); const H = make(net, 'Hal'); const C = make(net, 'Zed'); const code = await H.host(); await C.join(code);
  net.cut(net.pairs[0].client); await wait(60); ok(C.text().includes('Reconnecting...'), 'the banner appears'); await wait(2400); ok(!C.text().includes('Reconnecting...') && C.lobby.active(), 'and goes away after the retry'); eq(H.lobby.host.lobbyState().members.length, 2, 'the host has both again'); C.end(); H.end();
  ok(window.__errors.length === 0, `no logged errors: ${window.__errors.join(' | ')}`);
});
