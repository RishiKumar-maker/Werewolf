// URL params: debug, players, role, seed, fast, speed, reveal, quality, scene.
const q = new URLSearchParams(window.location.search);
const flag = (k) => q.get(k) === '1';
const int = (k, lo, hi, d) => {
  const v = parseInt(q.get(k), 10);
  return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
};
const oneOf = (k, list) => (list.includes(q.get(k)) ? q.get(k) : null);

const debug = flag('debug');
const roleRaw = q.get('role') || '';
const speed = int('speed', 1, 4, 1);

export const params = Object.freeze({
  debug,
  players: int('players', 4, 8, 5),
  role: debug && /^[A-Za-z]{3,12}$/.test(roleRaw) ? roleRaw : null,
  seed: /^\d{1,10}$/.test(q.get('seed') || '') ? Number(q.get('seed')) >>> 0 : null,
  fast: flag('fast'),
  speed: [1, 2, 4].includes(speed) ? speed : 1,
  reveal: flag('reveal'),
  quality: oneOf('quality', ['low', 'med', 'high']),
  scene: flag('scene'),
});
