// Seat layout and role draw (spec 5.1, 5.3).
import { ROLES, SPECIALS } from '../data/roles.js';

export const seatSlots = (n) => Array.from({ length: n }, (_, i) => Math.round((i * 8) / n));

// Returns n role names, shuffled. `enabled` is settings.roles (missing key = enabled).
export function drawRoles(n, enabled, rng) {
  const on = (r) => !enabled || enabled[r] !== false;
  const roles = ['Killer']; // evil slot 1 is always a Killer
  if (n >= 7) {
    const pool = ['Killer', 'Poisoner', 'Accomplice']
      .filter((r) => r === 'Killer' || on(r))
      .map((r) => [r, ROLES[r].slot2]);
    roles.push(rng.weighted(pool));
  }
  for (const r of rng.shuffle([...SPECIALS])) {
    if (roles.length >= n) break;
    if (on(r) && rng.chance(ROLES[r].chance)) roles.push(r);
  }
  while (roles.length < n) roles.push('Civilian');
  return rng.shuffle(roles);
}
