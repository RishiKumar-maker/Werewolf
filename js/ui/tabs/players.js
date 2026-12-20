// Players tab: everyone at the table with seat number, shape, colour, name and state; tapping a row selects that seat.
import { S } from '../../data/strings.js';
import { h } from '../h.js';
import { seatChip } from '../icons.js';
import { cached } from './shared.js';

export function mountPlayers(ctx) {
  const { pv, flow } = ctx;
  const el = h('div', { class: 'tab-body' });
  const build = cached(el, () => [pv.players.map((p) => `${p.id}${p.alive}${p.connected}`).join(), pv.nominees.map((n) => `${n.id}${n.confirmed}`).join(), pv.defenseId, pv.phase === 'VOTE' ? pv.votedIds.join() : '', flow.pending].join('|'), (e) => {
    const nom = pv.nominees.filter((n) => n.confirmed).map((n) => n.id);
    pv.players.forEach((p) => {
      const tags = [p.id === pv.me ? S.tm.youTag : '', p.alive === false ? S.tm.flags.dead : '', nom.includes(p.id) ? S.tm.flags.nominee : '', pv.defenseId === p.id ? S.tm.flags.defense : '', pv.phase === 'VOTE' && pv.votedIds.includes(p.id) ? S.tm.flags.voted : ''].filter(Boolean);
      e.append(h('button', { class: `prow${p.alive === false ? ' dead' : ''}${flow.pending === p.seat ? ' sel' : ''}`, on: { click: () => flow.select(p.seat) } }, seatChip(p.seat, p.alive !== false), h('span', { class: 'prow-name', text: p.name }), h('small', { text: tags.join(', ') })));
    });
  });
  return { el, update: build };
}
