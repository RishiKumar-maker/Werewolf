// Game-over screen (Phase 10): who won, every role revealed, the winners marked, Play Again and Menu. "Show table" hides it to look at the 3D room.
import { S } from '../data/strings.js';
import { h } from './h.js';
import { seatChip } from './icons.js';

const F = S.flow;

export function createGameOver(ctx, { onAgain = () => {}, onMenu = () => {} } = {}) {
  const { pv } = ctx;
  let hidden = false;
  let sig = '';
  const reopen = h('button', { class: 'fl-btn fl-reopen', type: 'button', hidden: true, text: F.results, on: { click: () => { hidden = false; update(); } } });
  const box = h('div', { class: 'fl-overlay fl-over', hidden: true });
  const el = h('div', { class: 'fl-cards' }, box, reopen);

  function build(o) {
    const won = pv.mine && (o.winners.includes(pv.me) || (pv.team && o.winner && pv.team === o.winner));
    const rows = pv.players.map((p) => {
      const role = o.roles[p.id];
      const win = o.winners.includes(p.id);
      return h('div', { class: `fl-prow${win ? ' win' : ''}${p.alive === false ? ' dead' : ''}${p.id === pv.me ? ' me' : ''}` }, seatChip(p.seat, p.alive !== false), h('span', { class: 'fl-pname', text: p.name }),
        h('span', { class: 'fl-prole', text: role ? S.tm.roles[role] || role : '' }), win ? h('span', { class: 'fl-win', text: F.winner }) : null);
    });
    box.replaceChildren(h('div', { class: 'fl-card fl-wide' }, h('h2', { class: 'fl-title', text: F.over }),
      h('p', { class: `fl-banner-line team-${o.winner}`, text: o.winner === 'evil' ? F.evilWins : F.goodWins }), pv.mine ? h('p', { class: 'fl-note', text: won ? F.youWon : F.youLost }) : null,
      h('div', { class: 'fl-plist' }, rows),
      h('div', { class: 'fl-actions' }, h('button', { class: 'fl-btn fl-primary', type: 'button', text: F.playAgain, on: { click: () => onAgain() } }), h('button', { class: 'fl-btn', type: 'button', text: F.hide, on: { click: () => { hidden = true; update(); } } }), h('button', { class: 'fl-btn', type: 'button', text: F.toMenu, on: { click: () => onMenu() } }))));
  }
  function update() {
    const o = pv.over;
    const on = !!o && pv.phase === 'GAME_OVER';
    box.hidden = !on || hidden;
    reopen.hidden = !on || !hidden;
    if (!on) { hidden = false; sig = ''; return; }
    const s = JSON.stringify([o.winner, o.winners, o.roles, pv.players.map((p) => `${p.id}${p.alive}`)]);
    if (s !== sig) { sig = s; build(o); }
  }
  return { el, update, get visible() { return !box.hidden; } };
}
