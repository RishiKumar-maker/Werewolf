// Network constants (Phase 11). botTakeoverAfter and reconnectGrace live in js/data/config.js (CONFIG); iceServers is the TURN slot for later.
export const NET = Object.freeze({
  PROTOCOL_VERSION: 1,
  ALPHABET: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', // no I, O, 0, 1
  CODE_LENGTH: 5,
  PEER_PREFIX: 'blackwood-',
  PEER_SCRIPT: 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js',
  iceServers: [], // e.g. [{ urls: 'turn:...', username: '...', credential: '...' }]
  MIN_PLAYERS: 4,
  MAX_PLAYERS: 8, // humans plus bots
  SNAP_MS: 100, // at most 10 snapshots per second per client
  PING_MS: 2000,
  TIMEOUT_MS: 7000, // silence this long means the other side is gone
  HELLO_MS: 5000, // a new connection must say hello within this
  CONNECT_MS: 12000,
  INTENTS_PER_SEC: 10,
  MAX_MSG_BYTES: 4096,
  NAME_MAX: 16,
  RECONNECT_TRIES: 6,
  RECONNECT_MS: 2000,
});
