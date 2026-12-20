// Phase names, default timers (seconds), tunables and default host settings.
import { TOGGLE_ROLES } from './roles.js';

export const PHASES = Object.freeze({
  LOBBY: 'LOBBY', ROLE_REVEAL: 'ROLE_REVEAL', NIGHT: 'NIGHT', DAWN: 'DAWN', DISCUSSION: 'DISCUSSION',
  ACCUSATION: 'ACCUSATION', DEFENSE: 'DEFENSE', VOTE: 'VOTE', VOTE_RESULT: 'VOTE_RESULT', GAME_OVER: 'GAME_OVER',
});

export const DURATIONS = Object.freeze({
  ROLE_REVEAL: 15, NIGHT: 30, DAWN: 7, DISCUSSION: 90, ACCUSATION: 40, DEFENSE: 30, VOTE: 20, VOTE_RESULT: 7,
});

export const CONFIG = Object.freeze({
  maxNominees: 2, defensePhrases: 3, signCooldown: 2, signBubble: 3, textMax: 80, textCooldown: 3,
  nominationSecond: 10, revealRoleOnDeath: false, botTakeoverAfter: 20, reconnectGrace: 60,
});

export const FAST = Object.freeze({ scale: 0.25, min: 3 }); // fast=1: timers x0.25, 3s floor
export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 8;

export function defaultSettings() {
  const roles = {};
  TOGGLE_ROLES.forEach((r) => { roles[r] = true; });
  return { roles, fast: false, timerScale: 1 };
}

export function mergeSettings(s) {
  const d = defaultSettings();
  const o = s || {};
  return { ...d, ...o, roles: { ...d.roles, ...(o.roles || {}) } };
}
