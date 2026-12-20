// Role announcements plus debug helpers (forced role, skip phase, force night/day). Used by engine.start and the debug panel.
import { PHASES as P } from '../data/config.js';
import { ROLES, isEvil } from '../data/roles.js';

export function announceRoles(ctx) { // private role + teammates events for every player
  const list = ctx.st.players;
  const evil = list.filter((p) => isEvil(p.role));
  list.forEach((p) => ctx.emitPrivate(p.id, 'role', { role: p.role, team: p.team }));
  evil.forEach((p) => {
    const teammates = evil.filter((o) => o !== p).map((o) => ({ id: o.id, role: o.role }));
    ctx.emitPrivate(p.id, 'teammates', { teammates });
  });
}

export function forceRole(ctx, id, role) { // swap with whoever holds `role`, else just overwrite
  const me = ctx.byId.get(id);
  if (!me || !ROLES[role]) return false;
  const other = ctx.st.players.find((p) => p !== me && p.role === role);
  if (other) { other.role = me.role; other.team = ROLES[other.role].team; }
  me.role = role;
  me.team = ROLES[role].team;
  return true;
}

export function createTools(ctx) {
  const live = () => ctx.st.phase !== P.LOBBY && ctx.st.phase !== P.GAME_OVER;
  return {
    skip() { if (live()) ctx.phases.advance(); },
    force(phase) { if (live() && (phase === P.NIGHT || phase === P.DISCUSSION)) ctx.phases.enter(phase); },
    setRole(id, role) {
      if (!live() || !forceRole(ctx, id, role)) return false;
      announceRoles(ctx);
      return true;
    },
  };
}
