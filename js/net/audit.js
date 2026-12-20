// Privacy audit (Phase 11): scans everything a client received for other players' secrets. Roles of others may only appear once the game is over.
// Allowed before that: my own role (priv, role event), my teammates' roles (evil teammates know each other).
const SECRET_KEYS = ['seed', 'rng', 'debug', 'debugState', 'roles'];

export function auditMessages(entries, { me }) {
  const leaks = [];
  const mates = new Set();
  let myRole = null;
  let over = false;
  entries.forEach((entry, index) => {
    const m = entry.msg;
    if (!m || typeof m !== 'object') return;
    if (over && ((m.t === 'ev' && m.e && m.e.type === 'phase' && m.e.phase === 'ROLE_REVEAL') || (m.t === 'snap' && m.pub && m.pub.phase === 'ROLE_REVEAL'))) { over = false; myRole = null; mates.clear(); } // a new game: secrets are secret again
    if ((m.t === 'snap' && m.pub && m.pub.phase === 'GAME_OVER') || (m.t === 'ev' && m.e && m.e.type === 'gameOver')) over = true;
    if (m.t === 'snap' && m.priv) {
      (m.priv.teammates || []).forEach((t) => mates.add(t.id));
      if (m.priv.role) { if (myRole && m.priv.role !== myRole && !over) leaks.push({ index, path: 'priv.role', why: `my role changed from ${myRole} to ${m.priv.role}` }); myRole = myRole || m.priv.role; }
    }
    if (m.t === 'pev' && m.e) { if (m.e.type === 'role') myRole = myRole || m.e.role; if (m.e.type === 'teammates') (m.e.teammates || []).forEach((t) => mates.add(t.id)); }
    if (over) return;
    const walk = (v, path, own) => {
      if (!v || typeof v !== 'object') return;
      if (Array.isArray(v)) { v.forEach((x, i) => walk(x, `${path}[${i}]`, own)); return; }
      const mine = v.id === me || mates.has(v.id);
      if ('role' in v && v.id !== undefined && !mine) leaks.push({ index, path: `${path}.role`, why: `role of ${v.id}` });
      if ('role' in v && v.id === undefined && !own) leaks.push({ index, path: `${path}.role`, why: 'a role outside my own private data' });
      if ('team' in v && v.id !== undefined && !mine) leaks.push({ index, path: `${path}.team`, why: `team of ${v.id}` });
      SECRET_KEYS.forEach((k) => { if (k in v) leaks.push({ index, path: `${path}.${k}`, why: `secret field ${k}` }); });
      Object.entries(v).forEach(([k, x]) => { if (k !== 'settings') walk(x, `${path}.${k}`, own); }); // lobby settings (which roles may appear) are public by design
    };
    const own = (m.t === 'snap' && ['priv']) || (m.t === 'pev' && ['e']) || [];
    Object.entries(m).forEach(([k, x]) => walk(x, `${m.t}.${k}`, own.includes(k) || (m.t === 'welcome' && k === 'you')));
  });
  return { ok: leaks.length === 0, leaks, checked: entries.length, over };
}
