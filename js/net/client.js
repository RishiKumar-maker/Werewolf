// Client (Phase 11): joins a room, mirrors the host's snapshots into a GameView, keeps its clock in step with the host, and reconnects
// with its token. Scene and UI use client.view exactly like the local view: me, state, on, send, now.
import { NET } from './config.js';
import { realClock } from './clock.js';
import { makeToken, normalizeCode, coded } from './protocol.js';
import { auditMessages } from './audit.js';
import { log } from '../core/log.js';

const FATAL = ['full', 'version', 'in_progress', 'no-room'];
export function safeStorage() { // tokens survive a reload; without storage they last for this page only
  const mem = new Map();
  let ls = null;
  try { ls = window.localStorage; ls.getItem('x'); } catch (e) { ls = null; }
  return { get: (k) => { try { return ls ? ls.getItem(k) : mem.get(k) ?? null; } catch (e) { return mem.get(k) ?? null; } }, set: (k, v) => { try { if (ls) ls.setItem(k, v); else mem.set(k, v); } catch (e) { mem.set(k, v); } } };
}

// one token per browser tab (reloads keep it, a second tab is a second player); without sessionStorage all tabs share one
const tabSuffix = () => { try { const w = window.sessionStorage; let t = w.getItem('blackwood.tab'); if (!t) { t = makeToken().slice(0, 8); w.setItem('blackwood.tab', t); } return `.${t}`; } catch (e) { return ''; } };

export function createClient({ net, name = 'Player', clock = realClock(), storage = safeStorage() }) {
  const me = { id: null, seat: -1, name };
  const subs = new Map();
  const statusSubs = [];
  const entries = []; // everything received, for the privacy audit
  const rtts = [];
  let status = 'idle';
  let reason = '';
  let conn = null;
  let code = '';
  let token = '';
  let pub = null;
  let priv = {};
  let lobby = null;
  let offset = 0;
  let lastRecv = 0;
  let cache = null;
  let stopBeat = null;
  let pending = null; // { resolve, reject, cancel } while waiting for the welcome
  let intentional = false;

  const emit = (type, ev) => (subs.get(type) || []).slice().forEach((fn) => { try { fn(ev, type); } catch (e) { log('error', 'client listener', e); } });
  const setStatus = (s, why = '') => { status = s; reason = why; statusSubs.forEach((f) => { try { f(s, why); } catch (e) { log('error', 'status listener', e); } }); };
  const lobbyPlayers = () => ((lobby && lobby.members) || []).map((m, i) => ({ id: m.id, name: m.name, seat: i, alive: true, connected: m.connected }));
  const view = {
    get me() { return me; },
    get state() { return cache || (cache = pub ? { ...pub, private: priv } : { phase: 'LOBBY', day: 0, players: lobbyPlayers(), nominees: [], votedIds: [], defenseId: null, private: {} }); },
    on(type, fn) { if (!subs.has(type)) subs.set(type, []); subs.get(type).push(fn); return () => { const l = subs.get(type); const i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); }; },
    send(intent) { if (conn && conn.open && status === 'connected') conn.send({ t: 'intent', i: intent }); else emit('reject', { to: me.id, intent, reason: 'offline' }); },
    now: () => clock.now() + offset,
  };

  function onMessage(m) {
    if (!m || typeof m !== 'object') return;
    lastRecv = clock.now();
    entries.push({ at: lastRecv, msg: m });
    if (entries.length > 1000) entries.shift();
    switch (m.t) {
      case 'welcome': Object.assign(me, m.you); lobby = m.lobby; cache = null; if (pending) { pending.resolve(); } emit('lobby', lobby); break;
      case 'lobby': lobby = m.lobby; cache = null; emit('lobby', lobby); break;
      case 'snap': pub = m.pub; priv = m.priv || {}; cache = null; { const mine = (pub.players || []).find((p) => p.id === me.id); if (mine) me.seat = mine.seat; } emit('state', view.state); break;
      case 'ev': if (m.e && m.e.type) emit(m.e.type, m.e); break;
      case 'pev': if (m.e) emit('private', m.e); break;
      case 'reject': if (pending) { pending.reject(coded(m.reason)); } else emit('reject', { to: me.id, intent: m.intent ? { type: m.intent } : undefined, reason: m.reason }); break;
      case 'pong': { // the sample with the smallest round trip tells the host's clock best
        const rtt = clock.now() - m.ts;
        rtts.push({ rtt, off: m.hostNow + rtt / 2 - clock.now() });
        if (rtts.length > 5) rtts.shift();
        offset = rtts.reduce((a, b) => (b.rtt < a.rtt ? b : a)).off;
        break;
      }
      case 'kick': intentional = true; stopTimers(); setStatus(m.reason === 'host_left' ? 'lost' : 'kicked', m.reason); break;
      default: break;
    }
  }
  function stopTimers() { if (stopBeat) { stopBeat(); stopBeat = null; } }
  function attach(c) {
    conn = c;
    lastRecv = clock.now();
    c.on('message', (m) => { if (conn === c) onMessage(m); });
    c.on('close', () => { if (conn === c && !intentional && (status === 'connected' || status === 'connecting')) connectionLost(); });
  }
  function waitWelcome() {
    return new Promise((resolve, reject) => {
      const cancel = clock.after(NET.CONNECT_MS, () => { pending = null; reject(coded('timeout')); });
      pending = { resolve: () => { cancel(); pending = null; resolve(); }, reject: (e) => { cancel(); pending = null; reject(e); } };
    });
  }
  async function dial() { // one connection attempt: join, hello, wait for the welcome
    const c = await net.join(code);
    attach(c);
    const w = waitWelcome();
    c.send({ t: 'hello', v: NET.PROTOCOL_VERSION, name, token });
    try { await w; } catch (e) { try { c.close(); } catch (x) { /* gone */ } throw e; }
  }
  function beat() {
    stopTimers();
    stopBeat = clock.every(NET.PING_MS, () => {
      if (status !== 'connected') return;
      if (clock.now() - lastRecv > NET.TIMEOUT_MS) { connectionLost(); return; }
      if (conn && conn.open) conn.send({ t: 'ping', ts: clock.now() });
    });
    if (conn && conn.open) conn.send({ t: 'ping', ts: clock.now() });
  }
  async function connectionLost() {
    if (status === 'reconnecting' || intentional) return;
    setStatus('reconnecting');
    stopTimers();
    try { if (conn) conn.close(); } catch (e) { /* gone */ }
    for (let i = 0; i < NET.RECONNECT_TRIES && !intentional; i++) {
      await new Promise((r) => clock.after(NET.RECONNECT_MS, r));
      if (intentional) return;
      try { await dial(); setStatus('connected'); beat(); return; } catch (e) { if (FATAL.includes(e.code)) { setStatus('lost', e.code); return; } }
    }
    if (!intentional) setStatus('lost', 'timeout');
  }

  return {
    view, get status() { return status; }, get reason() { return reason; }, get lobby() { return lobby; }, get code() { return code; }, get log() { return entries; }, get offset() { return offset; },
    onStatus(f) { statusSubs.push(f); },
    ready(r) { if (conn && conn.open && status === 'connected') conn.send({ t: 'ready', r: !!r }); }, // lobby ready flag
    async connect(c) {
      code = normalizeCode(c);
      if (code.length !== NET.CODE_LENGTH) throw coded('no-room');
      const key = `blackwood.token.${code}${tabSuffix()}`;
      token = storage.get(key) || makeToken();
      storage.set(key, token);
      intentional = false;
      setStatus('connecting');
      try { await dial(); } catch (e) { setStatus('lost', e.code || 'network'); throw e; }
      setStatus('connected');
      beat();
    },
    audit() { return auditMessages(entries, { me: me.id }); },
    close() { intentional = true; stopTimers(); try { if (conn) conn.close(); } catch (e) { /* gone */ } setStatus('idle'); },
  };
}
