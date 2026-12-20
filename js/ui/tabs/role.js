// Role tab: the card (hold to peek) and what you privately know.
import { S } from '../../data/strings.js';
import { h } from '../h.js';
import { seatChip } from '../icons.js';
import { createRoleCard } from '../rolecard.js';
import { cached, note } from './shared.js';

export function mountRole(ctx) {
  const { pv } = ctx;
  const card = createRoleCard(ctx);
  const info = h('div', { class: 'role-info' });
  const el = h('div', { class: 'tab-body role-tab' }, card.el, info);
  const line = (label, ...v) => h('p', { class: 'kv' }, h('b', { text: `${label}: ` }), ...v);
  const who = (id) => h('span', { class: 'who' }, seatChip(pv.slotOf(id)), ` ${pv.nameOf(id)}`);
  const build = cached(info, () => [pv.role, pv.team, pv.teammates.map((t) => t.id).join(), pv.poisoned, pv.lastProtected, pv.master, pv.phase, pv.submitted, pv.players.length].join('|'), (e) => {
    if (!pv.role) { e.append(note(S.ui.spectating)); return; }
    e.append(line(S.tm.role, S.tm.roles[pv.role] || pv.role), line(S.tm.team, S.tm.teams[pv.team] || ''));
    if (pv.teammates.length) e.append(line(S.tm.partners, ...pv.teammates.map((t) => who(t.id))));
    if (pv.lastProtected) e.append(line(S.tm.lastProtected, who(pv.lastProtected)));
    if (pv.master) e.append(line(S.tm.master, who(pv.master)));
    if (pv.poisoned) e.append(note(S.tm.poisoned, 'warn'));
    if (pv.phase === 'ROLE_REVEAL') e.append(...ctx.actions.ready().map((d) => h('button', { class: 'tb tb-primary', disabled: !d.enabled, on: { click: () => d.go() } }, d.label)));
  });
  return { el, card, update() { card.update(); build(); } };
}
