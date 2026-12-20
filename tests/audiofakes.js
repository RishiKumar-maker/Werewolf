// Test helpers for Phase 15: a fake window with a recording AudioContext, fetch and timers (no sound is made).
export const tick = () => new Promise((r) => setTimeout(r, 0));
export function fakeWin({ files = {}, state = 'suspended', stuck = false, bad = new Set(), noCtor = false } = {}) {
  const log = { ctxs: [], gains: [], sources: [], fetched: [], timers: [], decoded: [] };
  class Param { constructor() { this.value = 1; this.targets = []; } setTargetAtTime(v, t, c) { this.value = v; this.targets.push([v, t, c]); } }
  class Node { constructor() { this.out = []; } connect(n) { this.out.push(n); } disconnect() { this.out = []; } }
  class Gain extends Node { constructor() { super(); this.gain = new Param(); log.gains.push(this); } }
  class Source extends Node { constructor() { super(); this.loop = false; this.started = null; this.stopped = false; this.buffer = null; log.sources.push(this); } start(t) { this.started = t === undefined ? 0 : t; if (!this.loop) Promise.resolve().then(() => { if (this.onended) this.onended(); }); } stop() { this.stopped = true; } }
  class Ctx {
    constructor() { this.state = state; this.currentTime = 0; this.destination = new Node(); log.ctxs.push(this); }
    createGain() { return new Gain(); }
    createBufferSource() { return new Source(); }
    createBuffer() { return { silent: true }; }
    resume() { if (!stuck) this.state = 'running'; return Promise.resolve(); }
    suspend() { this.state = 'suspended'; return Promise.resolve(); }
    close() { this.state = 'closed'; return Promise.resolve(); }
    decodeAudioData(ab, ok, no) { const name = log.lastFetch; if (bad.has(name)) no(new Error('bad data')); else { log.decoded.push(name); ok({ name, bytes: ab.byteLength }); } return Promise.resolve(); }
  }
  const fetchFn = async (url) => {
    log.fetched.push(url);
    const n = url.split('/').pop(); log.lastFetch = n.replace(/\.mp3$/, '');
    if (!(n in files)) return { ok: false, status: 404 };
    const f = files[n];
    return { ok: true, json: async () => f, arrayBuffer: async () => new ArrayBuffer(typeof f === 'number' ? f : 8) };
  };
  let id = 0;
  const win = { fetch: fetchFn, AudioContext: noCtor ? undefined : Ctx, document: { hidden: false, addEventListener() {}, removeEventListener() {} }, setTimeout: (fn, ms) => { log.timers.push({ fn, ms, id: ++id }); return id; }, setInterval: () => ++id, clearInterval() {}, clearTimeout() {} };
  return { win, log, fetchFn, runTimers() { const t = log.timers.splice(0); t.forEach((x) => x.fn()); return t.length; } };
}
export function makeWav(seconds = 0.05, rate = 22050) { // a short 440 Hz sine, 16-bit mono
  const n = Math.round(seconds * rate); const b = new ArrayBuffer(44 + n * 2); const v = new DataView(b); const s = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
  s(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.sin((i / rate) * 440 * 2 * Math.PI) * 8000, true);
  return b;
}
