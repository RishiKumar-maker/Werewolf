// Role table. team: 'evil' | 'good' | 'neutral'. power: night power id or null.
const def = (team, power, extra) => Object.freeze({ team, power, ...extra });

export const ROLES = Object.freeze({
  Killer: def('evil', 'kill', { slot2: 30 }),
  Poisoner: def('evil', 'poison', { slot2: 40 }),
  Accomplice: def('evil', null, { slot2: 30 }),
  Stalker: def('neutral', 'watch', { chance: 0.35 }),
  Detective: def('good', 'check', { chance: 0.8 }),
  Doctor: def('good', 'protect', { chance: 0.7 }),
  Sheriff: def('good', null, { chance: 0.5 }),
  Bodyguard: def('good', 'guard', { chance: 0.4 }),
  Medium: def('good', null, { chance: 0.4 }),
  Butler: def('good', 'master', { chance: 0.3 }),
  Civilian: def('good', null, {}),
});

export const ROLE_NAMES = Object.freeze(Object.keys(ROLES));
export const TOGGLE_ROLES = Object.freeze(ROLE_NAMES.filter((r) => r !== 'Civilian'));
export const SPECIALS = Object.freeze(['Detective', 'Doctor', 'Sheriff', 'Bodyguard', 'Medium', 'Stalker', 'Butler']);
export const POWERS = Object.freeze(['kill', 'poison', 'protect', 'guard', 'check', 'watch', 'master']);

export const teamOf = (role) => (ROLES[role] ? ROLES[role].team : null);
export const isEvil = (role) => teamOf(role) === 'evil';
export const isKillCapable = (role) => role === 'Killer' || role === 'Poisoner';
