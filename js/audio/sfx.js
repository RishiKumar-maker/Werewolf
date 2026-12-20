// Phase 15: the sound engine. Web Audio, created by the first tap, with mute and volume. It never throws and is silent when a file is
// missing: only names listed in assets/sounds/manifest.json are ever fetched, so a game without sound files makes no failed requests.
import { log } from '../core/log.js';
import { AMBIENCE, SOUND_EXT, SOUND_INFO, SOUND_NAMES } from '../data/soundmap.js';

const MAX_VOICES = 16;
const FADE = 1.2; // seconds for ambience beds to fade
const KEEP = 30; // history entries kept

export function createSfx({ base = 'assets/sounds/', getMuted = () => false, win = window, fetchFn = null, autoSync = true, now = () => Date.now() } = {}) {
  const Ctor = win.AudioContext || win.webkitAudioContext;
  const fetcher = fetchFn || ((u) => win.fetch(u));
  let ctx = null;
  let master = null;
  let sfxBus = null;
  let ambBus = null;
  let manifest = null; // Set of names that have a file; null until manifest.json was read
  const buffers = new Map(); // name -> AudioBuffer | 'loading' | 'bad'
  const layers = new Map(); // ambience bed name -> { src, g }
  const lastAt = new Map();
  const hist = [];
  const subs = [];
  const warned = new Set();
  let volume = 0.8;
  let forced = false; // setMuted() on top of the saved mute setting
  let amb = 'off';
  let voices = 0;
  let timer = 0;
  let applied = null;
  const isMuted = () => forced || !!getMuted();
  const quiet = (p) => { if (p && p.catch) p.catch(() => {}); };

  function record(name, result) {
    hist.push({ name, result, t: now() });
    if (hist.length > KEEP) hist.shift();
    subs.forEach((f) => { try { f(); } catch (e) { /* a listener must not break audio */ } });
  }
  function sync() { // master gain follows mute and volume (the settings change without a callback, so this runs about twice a second)
    if (!master) return;
    const g = isMuted() ? 0 : volume;
    if (g === applied) return;
    applied = g;
    master.gain.setTargetAtTime(g, ctx.currentTime, 0.03);
  }
  const onVis = () => { if (ctx) quiet(win.document.hidden ? ctx.suspend() : ctx.resume()); };

  async function load(name) {
    if (buffers.has(name) || !ctx) return;
    buffers.set(name, 'loading');
    try {
      const r = await fetcher(`${base}${name}.${SOUND_EXT}`);
      if (!r || r.ok === false) throw new Error('not found');
      const ab = await r.arrayBuffer();
      buffers.set(name, await new Promise((res, rej) => { const p = ctx.decodeAudioData(ab, res, rej); quiet(p); }));
    } catch (e) {
      buffers.set(name, 'bad');
      if (!warned.has(name)) { warned.add(name); log('warn', `sound ${name} could not be loaded`); }
    }
  }
  async function loadManifest() {
    try {
      const r = await fetcher(`${base}manifest.json`);
      const j = r && r.ok !== false ? await r.json() : null;
      manifest = new Set((j && Array.isArray(j.sounds) ? j.sounds : []).filter((n) => SOUND_NAMES.includes(n)));
    } catch (e) { manifest = new Set(); }
    await Promise.all([...manifest].map(load));
    applyAmbience();
  }

  function fadeOut(name) {
    const L = layers.get(name);
    layers.delete(name);
    if (!L) return;
    try { L.g.gain.setTargetAtTime(0, ctx.currentTime, FADE / 3); } catch (e) { /* closing */ }
    win.setTimeout(() => { try { L.src.stop(); L.src.disconnect(); L.g.disconnect(); } catch (e) { /* already stopped */ } }, FADE * 1000);
  }
  function applyAmbience() {
    if (!ctx || ctx.state === 'closed') return;
    const want = new Map((AMBIENCE[amb] || []).map((l) => [l.name, l.volume]));
    [...layers.keys()].forEach((n) => { if (!want.has(n)) fadeOut(n); });
    want.forEach((vol, name) => {
      const L = layers.get(name);
      if (L) { L.g.gain.setTargetAtTime(vol, ctx.currentTime, FADE / 3); return; }
      const buf = buffers.get(name);
      if (buf && typeof buf === 'object') {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const g = ctx.createGain();
        g.gain.value = 0;
        src.connect(g);
        g.connect(ambBus);
        src.start();
        g.gain.setTargetAtTime(vol, ctx.currentTime, FADE / 3);
        layers.set(name, { src, g });
      } else if (!buf && manifest && manifest.has(name)) load(name).then(applyAmbience);
    });
  }

  function tryPlay(name, opts) {
    const info = SOUND_INFO[name];
    if (!info) return 'unknown';
    if (isMuted()) return 'muted';
    if (!ctx || ctx.state !== 'running') return 'locked';
    if (!manifest) return 'loading';
    if (!manifest.has(name)) return 'missing';
    const buf = buffers.get(name);
    if (buf === 'bad') return 'missing';
    if (!buf || buf === 'loading') { load(name); return 'loading'; }
    const t = now();
    if (t - (lastAt.get(name) ?? -1e9) < info.cooldown || voices >= MAX_VOICES) return 'busy';
    lastAt.set(name, t);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = info.volume * (opts.volume === undefined ? 1 : opts.volume);
    src.connect(g);
    g.connect(sfxBus);
    voices++;
    src.onended = () => { voices--; try { src.disconnect(); g.disconnect(); } catch (e) { /* gone */ } };
    src.start(ctx.currentTime + (opts.delay || 0));
    return 'played';
  }

  return {
    unlock() { // call inside a tap: browsers only let audio start from a user gesture
      if (ctx) { if (ctx.state === 'suspended') quiet(ctx.resume()); return true; }
      if (!Ctor) return false;
      try {
        ctx = new Ctor();
        master = ctx.createGain(); sfxBus = ctx.createGain(); ambBus = ctx.createGain();
        sfxBus.connect(master); ambBus.connect(master); master.connect(ctx.destination);
        applied = null;
        sync();
        const s = ctx.createBufferSource(); // iOS wants a sound started inside the tap
        s.buffer = ctx.createBuffer(1, 1, 22050);
        s.connect(ctx.destination);
        s.start(0);
        quiet(ctx.resume());
        if (autoSync) timer = win.setInterval(sync, 400);
        if (win.document) win.document.addEventListener('visibilitychange', onVis);
        loadManifest();
        return true;
      } catch (e) { log('warn', 'audio could not start', e); ctx = null; return false; }
    },
    play(name, opts = {}) { // true when a sound started; every request is also written to history()
      let result;
      try { result = tryPlay(name, opts); } catch (e) { result = 'error'; log('warn', 'sfx play', e); }
      record(name, result);
      return result === 'played';
    },
    setAmbience(state) { // 'off' | 'menu' | 'day' | 'night'
      amb = AMBIENCE[state] ? state : 'off';
      record(`ambience:${amb}`, ctx && ctx.state === 'running' ? 'set' : 'pending');
      try { applyAmbience(); } catch (e) { log('warn', 'sfx ambience', e); }
      return amb;
    },
    setVolume(v) { volume = Math.max(0, Math.min(1, Number.isFinite(v) ? v : volume)); sync(); },
    getVolume: () => volume,
    setMuted(b) { forced = !!b; sync(); },
    isMuted,
    sync,
    history: () => hist.slice(),
    onPlay(fn) { subs.push(fn); return () => { const i = subs.indexOf(fn); if (i >= 0) subs.splice(i, 1); }; },
    status: () => ({ support: !!Ctor, state: ctx ? ctx.state : 'locked', files: manifest ? [...manifest] : null, total: SOUND_NAMES.length, ambience: amb, layers: [...layers.keys()], muted: isMuted(), volume, voices }),
    dispose() {
      win.clearInterval(timer);
      if (win.document) win.document.removeEventListener('visibilitychange', onVis);
      [...layers.keys()].forEach(fadeOut);
      if (ctx) { quiet(ctx.close()); ctx = null; master = null; }
    },
  };
}
