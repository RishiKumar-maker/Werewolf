// Player settings (name, quality, look sensitivity, UI scale, reduced motion, mute, last solo setup) kept in localStorage.
// Every read and write is guarded and every value is validated, so a broken or hand-edited store can never break the game.
const KEY = 'blackwood.settings.v1';
const QUALITY = ['auto', 'low', 'med', 'high'];
const PACE = ['quick', 'normal', 'slow'];
export const LIMITS = Object.freeze({ sensitivity: [0.5, 2], uiScale: [0.8, 1.4], players: [4, 8], name: 16 });
const num = (v, [lo, hi], d) => (v !== '' && v !== null && Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Number(v))) : d);
const cleanName = (v, d) => { const n = String(v ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, LIMITS.name); return n || d; };

function prefersReduced() { try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } }
export const DEFAULTS = () => ({ name: 'You', quality: 'auto', sensitivity: 1, uiScale: 1, reducedMotion: prefersReduced(), mute: false, setup: { players: 5, roles: null, pace: 'normal' } });

function clean(key, v, d) { // one validator per key: returns a safe value or the default
  switch (key) {
    case 'name': return cleanName(v, d);
    case 'quality': return QUALITY.includes(v) ? v : d;
    case 'sensitivity': return num(v, LIMITS.sensitivity, d);
    case 'uiScale': return num(v, LIMITS.uiScale, d);
    case 'reducedMotion': case 'mute': return typeof v === 'boolean' ? v : d;
    case 'setup': {
      const s = v && typeof v === 'object' ? v : {};
      const roles = s.roles && typeof s.roles === 'object' && !Array.isArray(s.roles) ? Object.fromEntries(Object.entries(s.roles).filter(([, b]) => typeof b === 'boolean')) : null;
      return { players: Math.round(num(s.players, LIMITS.players, d.players)), roles, pace: PACE.includes(s.pace) ? s.pace : d.pace };
    }
    default: return undefined;
  }
}

export function createSettings(storage) {
  const subs = new Set();
  let data = DEFAULTS();
  try {
    const raw = storage && storage.getItem(KEY);
    const saved = raw ? JSON.parse(raw) : null;
    if (saved && typeof saved === 'object') for (const k of Object.keys(data)) data[k] = clean(k, saved[k], data[k]);
  } catch (e) { /* unreadable store: keep the defaults */ }
  const save = () => { try { if (storage) storage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* private mode or full: settings last for this session only */ } };
  return {
    get: (k) => data[k],
    all: () => JSON.parse(JSON.stringify(data)),
    set(k, v) {
      if (!(k in data)) return false;
      data = { ...data, [k]: clean(k, v, k === 'setup' ? DEFAULTS().setup : data[k]) };
      save();
      subs.forEach((f) => { try { f(k, data[k]); } catch (e) { /* a listener must not break the others */ } });
      return true;
    },
    reset() { data = DEFAULTS(); save(); subs.forEach((f) => { try { f('*', null); } catch (e) { /* ignore */ } }); },
    onChange(f) { subs.add(f); return () => subs.delete(f); },
  };
}
let store = null;
try { store = window.localStorage; } catch (e) { store = null; }
export const settings = createSettings(store);
