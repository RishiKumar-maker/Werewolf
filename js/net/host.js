// Host (Phase 11): runs the engine and the secret state, accepts connections, tells every client only what it may know.
// Clients send intents; the id of the acting player always comes from the connection. Bots fill seats and take over for players who left.
import { NET } from './config.js';
import { CONFIG } from '../data/config.js';
import { S } from '../data/strings.js';
import { realClock } from './clock.js';
import { makeCode, validate, createRateLimiter, cleanName, coded } from './protocol.js';
import { createProxy } from './proxy.js';
import { createHostView } from './hostview.js';
import { log } from '../core/log.js';

export async function loadEngineApi() { // the real engine; tests pass their own
  const [e, d] = await Promise.all([import('../engine/engine.js'), import('../engine/draw.js')]);
  return { createEngine: e.createEngine, seatSlots: d.seatSlots };
}

export function createHost({ net, engineApi, makeBot = null, name = 'Host', clock = realClock(), rand = Math.random, settings: initial = {}, takeoverMs = (CONFIG.botTakeoverAfter ?? 20) * 1000, graceMs = (CONFIG.reconnectGrace ?? 60) * 1000 }) {
  const host = { id: 'h0', name: cleanName(name, 'Host'), kind: 'host', connected: true, seat: -1, ready: true };
  const members = [host];
  const lobbySubs = [];
  let phase = 'closed'; // closed | lobby | game | over
  let engine = null;
  let server = null;
  let code = '';
  let botCount = 0;
  let nextId = 1;
  let settings = { ...initial };
  let stopTick = null;
  const byId = (id) => members.find((m) => m.id === id);
  const humans = () => members.filter((m) => m.kind !== 'bot');
  const send = (m, msg) => { if (m.conn && m.connected) { try { m.conn.send(msg); } catch (e) { log('error', 'send failed', e); } } };
  const portFor = (id) => ({ dispatch: (i) => engine.dispatch(id, i), publicState: () => engine.publicState(), privateState: () => engine.privateState(id), now: clock.now });

  function publicFor() { // the public snapshot plus the connection flags only the host can know
    const p = engine.publicState();
    return { ...p, players: (p.players || []).map((pl) => { const m = byId(pl.id); return { ...pl, connected: !m || m.kind === 'bot' || m.connected }; }) };
  }
  const lobbyPlayers = () => humans().map((m, i) => ({ id: m.id, name: m.name, seat: i, alive: true, connected: m.connected }));
  const view = createHostView({
    me: host, now: clock.now, dispatch: (i) => (engine ? engine.dispatch(host.id, i) : { ok: false, reason: 'not_started' }),
    build: () => (engine ? { ...publicFor(), private: engine.privateState(host.id) } : { phase: 'LOBBY', day: 0, players: lobbyPlayers(), nominees: [], votedIds: [], defenseId: null, private: {} }),
  });
  const lobbyState = () => ({ code, phase, hostId: host.id, members: humans().map(({ id, name, kind, connected, ready }) => ({ id, name, kind, connected, ready: !!ready })), bots: botCount, settings, min: NET.MIN_PLAYERS, max: NET.MAX_PLAYERS });
  const lobbyChanged = () => { const l = lobbyState(); humans().forEach((m) => send(m, { t: 'lobby', lobby: l })); lobbySubs.forEach((f) => { try { f(l); } catch (e) { log('error', 'lobby listener', e); } }); view.touch(); };

  function sendSnap(m, force) { // privacy filter: public state + THIS player's private state, nothing else
    if (!engine || !m.connected) return;
    const snap = { t: 'snap', pub: publicFor(), priv: engine.privateState(m.id) };
    const s = JSON.stringify(snap);
    if (!force && s === m.lastSnap) return;
    m.lastSnap = s;
    send(m, snap);
  }
  const flushSnaps = (force) => members.forEach((m) => { if (m.kind === 'remote') sendSnap(m, force); });

  function deliver(m, ev, isPrivate) {
    const { type, ...payload } = ev;
    if (m.kind === 'host') { view.deliver(type, payload); return; }
    if (m.bot) { try { (isPrivate ? m.bot.onPrivate : m.bot.onPublic)?.call(m.bot, ev); } catch (e) { log('error', 'bot event', e); } }
    if (m.kind === 'remote' && m.connected) { if (isPrivate) m.proxy.onPrivate(ev); else m.proxy.onPublic(ev); }
  }
  function route(payload, type) { // engine.on('*'): events with `to` go to that player only
    const ev = { type, ...payload };
    if (payload && payload.to !== undefined) { const m = byId(payload.to); if (m) deliver(m, ev, true); } else members.forEach((m) => deliver(m, ev, false));
    if (type === 'phase') flushSnaps(true);
    if (type === 'gameOver') phase = 'over';
  }

  function lost(m) { // connection gone: the lobby frees the seat at once, a game keeps it for the bot takeover / rejoin
    m.connected = false;
    m.lostAt = clock.now();
    m.lastSnap = null;
    if (phase === 'lobby') { members.splice(members.indexOf(m), 1); lobbyChanged(); } else view.touch();
  }
  function takeover(m) {
    if (!makeBot) return;
    m.bot = makeBot({ id: m.id, name: m.name, seat: m.seat, port: portFor(m.id), seed: Math.floor(rand() * 4294967296) });
    if (m.bot) log('info', `bot took over ${m.id}`);
  }
  function setReady(m, r) { // lobby ready flag: advisory, rate limited, remote players only
    if (phase !== 'lobby' || m.kind !== 'remote' || m.ready === r || !m.limiter.allow()) return;
    m.ready = r;
    lobbyChanged();
  }
  function refuse(conn, reason) { try { conn.send({ t: 'reject', reason }); } catch (e) { /* closing anyway */ } clock.after(20, () => conn.close()); }

  function hello(conn, msg) {
    if (msg.v !== NET.PROTOCOL_VERSION) { refuse(conn, 'version'); return null; }
    const known = members.find((m) => m.kind === 'remote' && m.token === msg.token);
    if (known) { // same token: a rejoin (a bot may hold the seat), or a reload while the old connection is still open
      const tooLate = phase !== 'lobby' && !known.connected && !known.bot && clock.now() - known.lostAt > graceMs;
      if (tooLate) { refuse(conn, 'in_progress'); return null; }
      if (known.conn && known.conn !== conn) { const old = known.conn; known.conn = null; try { old.close(); } catch (e) { /* gone */ } }
      Object.assign(known, { conn, connected: true, lastSeen: clock.now(), lastSnap: null, bot: null });
      send(known, { t: 'welcome', you: { id: known.id, seat: known.seat ?? -1, name: known.name }, lobby: lobbyState() });
      sendSnap(known, true);
      lobbyChanged();
      return known;
    }
    if (phase !== 'lobby') { refuse(conn, 'in_progress'); return null; }
    if (humans().length + botCount >= NET.MAX_PLAYERS) { if (botCount > 0) botCount -= 1; else { refuse(conn, 'full'); return null; } }
    let n = cleanName(msg.name);
    for (let k = 2; humans().some((h) => h.name === n); k++) n = `${cleanName(msg.name).slice(0, NET.NAME_MAX - 3)} ${k}`;
    const m = { id: `h${nextId++}`, name: n, kind: 'remote', token: msg.token, conn, connected: true, lastSeen: clock.now(), lastSnap: null, seat: -1, ready: false };
    const limiter = createRateLimiter(NET.INTENTS_PER_SEC, clock.now);
    m.limiter = limiter;
    m.proxy = createProxy({ member: m, send: (x) => send(m, x), dispatch: (id, i) => (engine && phase === 'game' ? engine.dispatch(id, i) : { ok: false, reason: 'not_started' }), limiter, now: clock.now });
    members.push(m);
    send(m, { t: 'welcome', you: { id: m.id, seat: -1, name: m.name }, lobby: lobbyState() });
    lobbyChanged();
    return m;
  }
  function onConnection(conn) {
    let m = null;
    const hold = clock.after(NET.HELLO_MS, () => { if (!m) conn.close(); });
    conn.on('message', (raw) => {
      const v = validate(raw);
      if (!v.ok) { if (!m) { refuse(conn, v.reason); } else send(m, { t: 'reject', reason: v.reason }); return; }
      const msg = v.msg;
      if (msg.t === 'hello') { if (!m) { m = hello(conn, msg); hold(); } return; }
      if (!m || m.conn !== conn) return; // not introduced, or replaced by a newer connection
      m.lastSeen = clock.now();
      if (msg.t === 'ping') send(m, { t: 'pong', ts: msg.ts, hostNow: clock.now() });
      else if (msg.t === 'intent') m.proxy.receive(msg.i);
      else if (msg.t === 'ready') setReady(m, msg.r);
    });
    conn.on('close', () => { if (m && m.conn === conn && m.connected) lost(m); });
  }

  function tick() {
    const now = clock.now();
    if (engine) {
      try { engine.tick(now); } catch (e) { log('error', 'engine tick', e); }
      members.forEach((m) => { if (m.bot) { try { m.bot.update(now); } catch (e) { log('error', 'bot update', e); } } });
    }
    members.slice().forEach((m) => {
      if (m.kind !== 'remote') return;
      if (m.connected && now - m.lastSeen > NET.TIMEOUT_MS) { const c = m.conn; lost(m); try { c.close(); } catch (e) { /* gone */ } }
      else if (!m.connected && phase !== 'lobby' && !m.bot && now - m.lostAt >= takeoverMs) takeover(m);
    });
    flushSnaps(false);
    view.touch();
  }

  function start() {
    if (phase !== 'lobby') throw coded('not_lobby');
    const humansIn = humans();
    const total = humansIn.length + botCount;
    if (total < NET.MIN_PLAYERS) throw coded('need_players', S.net.err.need_players);
    if (botCount > 0 && !makeBot) throw coded('no_bots', S.net.err.no_bots);
    const bots = Array.from({ length: botCount }, (_, i) => ({ id: `b${i + 1}`, name: S.net.botNames[i % S.net.botNames.length], kind: 'bot', connected: true }));
    const roster = [...humansIn, ...bots];
    const slots = engineApi.seatSlots(total);
    roster.forEach((p, i) => { p.seat = slots[i]; });
    members.push(...bots);
    engine = engineApi.createEngine({ players: roster.map((p) => ({ id: p.id, name: p.name, seat: p.seat })), settings, seed: Math.floor(rand() * 4294967296), now: clock.now });
    bots.forEach((b) => { b.bot = makeBot({ id: b.id, name: b.name, seat: b.seat, port: portFor(b.id), seed: Math.floor(rand() * 4294967296) }); });
    engine.on('*', route);
    phase = 'game';
    members.forEach((m) => { m.lastSnap = null; if (m.kind === 'remote') send(m, { t: 'welcome', you: { id: m.id, seat: m.seat, name: m.name }, lobby: lobbyState() }); });
    engine.start();
    flushSnaps(true);
    view.touch();
  }
  function reset() { // back to the roster: bots and absent players leave, everyone else stays
    engine = null;
    phase = 'lobby';
    for (let i = members.length - 1; i >= 0; i--) { const m = members[i]; if (m.kind === 'bot' || (m.kind === 'remote' && !m.connected)) members.splice(i, 1); else m.bot = null; }
    members.forEach((m) => { m.lastSnap = null; m.seat = -1; if (m.kind === 'remote') m.ready = false; });
    lobbyChanged();
  }

  const api = {
    get code() { return code; }, get phase() { return phase; }, get view() { return view; }, get engine() { return engine; }, get members() { return members; },
    lobbyState, onLobby(f) { lobbySubs.push(f); },
    async open() {
      for (let i = 0; i < 6 && !server; i++) {
        const c = makeCode(rand);
        try { server = await net.host(c); code = c; } catch (e) { if (e.code !== 'id-taken') throw e; }
      }
      if (!server) throw coded('id-taken');
      server.onConnection(onConnection);
      phase = 'lobby';
      stopTick = clock.every(NET.SNAP_MS, tick);
      lobbyChanged();
      return code;
    },
    setBots(n) { botCount = Math.max(0, Math.min(NET.MAX_PLAYERS - humans().length, Math.round(n) || 0)); lobbyChanged(); },
    setSettings(s) { settings = { ...settings, ...s }; lobbyChanged(); },
    kick(id) { const m = byId(id); if (!m || m.kind !== 'remote') return; send(m, { t: 'kick', reason: 'kicked' }); const c = m.conn; m.connected = false; if (phase === 'lobby') { members.splice(members.indexOf(m), 1); lobbyChanged(); } try { c.close(); } catch (e) { /* gone */ } },
    start, reset, again() { reset(); start(); },
    close() { if (stopTick) stopTick(); members.forEach((m) => { if (m.kind === 'remote' && m.connected) { send(m, { t: 'kick', reason: 'host_left' }); try { m.conn.close(); } catch (e) { /* gone */ } } }); if (server) server.close(); phase = 'closed'; engine = null; },
  };
  return api;
}
