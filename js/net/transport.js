// Transport (Phase 11): PeerJS (WebRTC over the free public signaling server) behind a tiny interface; the tests use an in-memory twin.
//   net.host(code) -> Promise<{ code, onConnection(fn(conn)), close() }>       net.join(code) -> Promise<conn>
//   conn = { id, open, send(obj), close(), on('message' | 'close' | 'error', fn) }      failures are Errors with .code (see S.net.err)
import { NET } from './config.js';
import { peerIdFor, coded } from './protocol.js';
import { log } from '../core/log.js';

const MAP = { 'unavailable-id': 'id-taken', 'peer-unavailable': 'no-room', network: 'network', webrtc: 'network', 'browser-incompatible': 'network', 'server-error': 'server', 'socket-error': 'server', 'socket-closed': 'server' };

export function loadPeer(doc = document, win = window) { // the pinned PeerJS script tag, added when the first room is hosted or joined
  if (win.Peer) return Promise.resolve(win.Peer);
  return new Promise((resolve, reject) => {
    const s = doc.createElement('script');
    const t = setTimeout(() => reject(coded('server', 'PeerJS did not load')), NET.CONNECT_MS);
    s.src = NET.PEER_SCRIPT;
    s.onload = () => { clearTimeout(t); win.Peer ? resolve(win.Peer) : reject(coded('server', 'PeerJS missing')); };
    s.onerror = () => { clearTimeout(t); reject(coded('server', 'PeerJS blocked')); };
    doc.head.appendChild(s);
  });
}

function wrap(raw, extraClose = () => {}) {
  const subs = { message: [], close: [], error: [] };
  const emit = (k, v) => subs[k].slice().forEach((fn) => { try { fn(v); } catch (e) { log('error', 'conn listener', e); } });
  raw.on('data', (d) => { let m = d; if (typeof d === 'string') { try { m = JSON.parse(d); } catch (e) { return; } } emit('message', m); });
  raw.on('close', () => emit('close'));
  raw.on('error', (e) => emit('error', e));
  return { id: raw.peer, get open() { return !!raw.open; }, send(o) { if (raw.open) raw.send(o); }, close() { try { raw.close(); } catch (e) { /* already closed */ } extraClose(); }, on(k, fn) { subs[k].push(fn); } };
}

export function createPeerTransport({ load = loadPeer } = {}) {
  const config = { iceServers: NET.iceServers };
  return {
    async host(code) {
      const Peer = await load();
      return new Promise((resolve, reject) => {
        const peer = new Peer(peerIdFor(code), { config });
        let ready = false;
        peer.on('open', () => { ready = true; resolve({ code, onConnection(fn) { peer.on('connection', (raw) => fn(wrap(raw))); }, close() { try { peer.destroy(); } catch (e) { /* gone */ } } }); });
        peer.on('error', (e) => { if (!ready) reject(coded(MAP[e.type] || 'network', e.message)); else log('error', 'peer', e); });
      });
    },
    async join(code) {
      const Peer = await load();
      return new Promise((resolve, reject) => {
        const peer = new Peer({ config });
        const fail = (c, m) => { clearTimeout(timer); try { peer.destroy(); } catch (e) { /* gone */ } reject(coded(c, m)); };
        const timer = setTimeout(() => fail('timeout'), NET.CONNECT_MS);
        peer.on('error', (e) => fail(MAP[e.type] || 'network', e.message));
        peer.on('open', () => {
          const raw = peer.connect(peerIdFor(code), { serialization: 'json', reliable: true });
          raw.on('open', () => { clearTimeout(timer); resolve(wrap(raw, () => { try { peer.destroy(); } catch (e) { /* gone */ } })); });
          raw.on('error', (e) => fail('network', e && e.message));
        });
      });
    },
  };
}
