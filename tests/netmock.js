// Test doubles for the network layer: an in-memory twin of the PeerJS transport (same interface, JSON copies, microtask delivery,
// cut / mute / close-the-room helpers), a manual clock, and a fake bot factory.
export const flush = () => new Promise((r) => setTimeout(r, 0));
const code = (c, m) => Object.assign(new Error(m || c), { code: c });

export function manualClock(start = 1000000) {
  let t = start;
  const timers = [];
  const add = (o) => { timers.push(o); return () => { const i = timers.indexOf(o); if (i >= 0) timers.splice(i, 1); }; };
  return {
    now: () => t,
    every: (ms, fn) => add({ at: t + ms, ms, fn }),
    after: (ms, fn) => add({ at: t + ms, ms: 0, fn }),
    async advance(ms, step = 100) { // runs due timers in order, letting messages settle between steps
      const end = t + ms;
      while (t < end) {
        t = Math.min(end, t + step);
        for (const o of timers.slice().sort((a, b) => a.at - b.at)) { // a repeating timer catches up when the step is longer than its period
          for (let n = 0; n < 20 && timers.includes(o) && o.at <= t; n++) { if (o.ms) o.at += o.ms; else timers.splice(timers.indexOf(o), 1); o.fn(); }
        }
        await flush();
      }
    },
  };
}

export function createMemoryNet() {
  const rooms = new Map();
  const pairs = [];
  function endpoint(id) {
    const subs = { message: [], close: [], error: [] };
    const e = { id, open: true, peer: null, muted: false, subs, on: (k, fn) => subs[k].push(fn), deliver: (m) => { if (e.open && !e.muted) subs.message.slice().forEach((fn) => fn(m)); }, shut: () => { if (!e.open) return; e.open = false; queueMicrotask(() => subs.close.slice().forEach((fn) => fn())); } };
    e.send = (o) => { if (e.open && !e.muted && e.peer && !e.peer.muted) { const copy = JSON.parse(JSON.stringify(o)); queueMicrotask(() => e.peer.deliver(copy)); } };
    e.close = () => { const p = e.peer; e.shut(); if (p) queueMicrotask(() => p.shut()); };
    return e;
  }
  return {
    pairs,
    async host(c) {
      if (rooms.has(c)) throw code('id-taken');
      const room = { handlers: [], list: [] };
      rooms.set(c, room);
      return { code: c, onConnection: (fn) => room.handlers.push(fn), close() { rooms.delete(c); room.list.forEach((p) => p.server.close()); } };
    },
    async join(c) {
      const room = rooms.get(c);
      if (!room) throw code('no-room');
      const client = endpoint('client');
      const server = endpoint('server');
      client.peer = server; server.peer = client;
      const pair = { client, server };
      pairs.push(pair); room.list.push(pair);
      room.handlers.forEach((fn) => fn(server));
      return client;
    },
    cut: (conn) => { const p = pairs.find((x) => x.client === conn || x.server === conn); if (p) { p.client.shut(); p.server.shut(); } }, // the network drops
    partition: (conn, on = true) => { const p = pairs.find((x) => x.client === conn || x.server === conn); if (p) { p.client.muted = on; p.server.muted = on; } }, // silence, no close event
  };
}

export function fakeBots() { // makeBot double: records every bot, its events and its updates
  const made = [];
  const make = ({ id, name, seat, port }) => { const b = { id, name, seat, port, kind: 'bot', pub: [], priv: [], updates: 0, onPublic(ev) { b.pub.push(ev); }, onPrivate(ev) { b.priv.push(ev); }, update() { b.updates++; } }; made.push(b); return b; };
  make.made = made;
  return make;
}
