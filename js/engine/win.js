// Win conditions (spec 5.7). Good is checked first. Returns null or { winner, winners }.
import { isEvil, isKillCapable, teamOf } from '../data/roles.js';

export function evaluateWin(st) {
  const live = st.players.filter((p) => p.alive);
  if (!live.some((p) => isKillCapable(p.role))) {
    return { winner: 'good', winners: st.players.filter((p) => teamOf(p.role) === 'good').map((p) => p.id) };
  }
  const evil = live.filter((p) => isEvil(p.role)).length;
  if (evil >= live.length - evil) { // Stalker counts as non-evil here
    const winners = st.players.filter((p) => isEvil(p.role) || (p.role === 'Stalker' && p.alive)).map((p) => p.id);
    return { winner: 'evil', winners };
  }
  return null;
}

export function installWin(ctx) {
  ctx.hooks.checkWin = (c) => evaluateWin(c.st);
}
