// Flow cards (Phase 10): the role-reveal overlay, the dawn announcement, the defense banner and the vote-result card.
// Each one is derived from the player view and shows only during its own phase; a tap hides the dawn and vote cards early.
import { S } from '../data/strings.js';
import { h } from './h.js';
import { seatChip } from './icons.js';
import { createRoleCard } from './rolecard.js';
import { fmt } from './pv.js';

const F = S.flow;
const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function createCards(ctx) {
  const { pv, actions } = ctx;
  let dismissed = '';
  const key = () => `${pv.phase}:${pv.day}`;
  const who = (id) => h('span', { class: 'who' }, seatChip(pv.slotOf(id)), ` ${pv.nameOf(id)}`);
  const hide = () => { dismissed = key(); update(); };

  const card = createRoleCard(ctx);
  const ready = h('div', { class: 'fl-actions' });
  const reveal = h('div', { class: 'fl-overlay fl-reveal', hidden: true }, h('div', { class: 'fl-card' }, h('h2', { class: 'fl-title', text: F.yourRole }), card.el, ready));
  const dawn = h('div', { class: 'fl-overlay fl-dawn', hidden: true, on: { click: hide } });
  const defense = h('div', { class: 'fl-banner fl-defense', hidden: true });
  const result = h('div', { class: 'fl-overlay fl-result', hidden: true, on: { click: hide } });
  const el = h('div', { class: 'fl-cards' }, reveal, dawn, defense, result);
  const sigs = {};
  const fill = (box, sig, build) => { if (sigs[box.className] === sig) return; sigs[box.className] = sig; build(); };

  function updateReveal() {
    const on = pv.phase === 'ROLE_REVEAL' && !!pv.role && pv.alive;
    reveal.hidden = !on;
    if (!on) return;
    card.update();
    const d = actions.ready()[0];
    fill(ready, `${!!d && d.enabled}|${pv.left}`, () => ready.replaceChildren(d && d.enabled ? h('button', { class: 'fl-btn fl-primary', type: 'button', text: d.label, on: { click: () => d.go() } }) : h('p', { class: 'fl-note', text: F.waitOthers })));
  }
  function updateDawn() {
    const on = pv.phase === 'DAWN' && dismissed !== key();
    dawn.hidden = !on;
    if (!on) return;
    const dead = pv.dawnDeaths;
    fill(dawn, dead.join(), () => dawn.replaceChildren(h('div', { class: 'fl-card' }, h('h2', { class: 'fl-title', text: F.dawn }),
      dead.length ? dead.map((id) => h('p', { class: 'fl-line' }, who(id), ` ${F.dawnDead}`)) : h('p', { class: 'fl-line', text: F.nobody }))));
  }
  function updateDefense() {
    const on = pv.phase === 'DEFENSE' && !!pv.defenseId;
    defense.hidden = !on;
    if (!on) return;
    fill(defense, `${pv.defenseId}|${pv.left}`, () => defense.replaceChildren(h('strong', { text: fmt(F.defends, { name: pv.nameOf(pv.defenseId) }) }), pv.left == null ? null : h('span', { class: 'fl-time', text: ` ${mmss(pv.left)}` }),
      pv.defenseId === pv.me ? h('small', { text: F.defendYou }) : null));
  }
  function updateResult() {
    const on = pv.phase === 'VOTE_RESULT' && dismissed !== key();
    result.hidden = !on;
    if (!on) return;
    const r = pv.reveal;
    const tally = {};
    if (r) r.votes.forEach((v) => { if (v.target && v.target !== 'skip') tally[v.target] = (tally[v.target] || 0) + 1; });
    const ids = [...new Set([...pv.nominees.filter((n) => n.confirmed).map((n) => n.id), ...Object.keys((r && r.counts) || {}), ...Object.keys(tally)])];
    fill(result, `${ids.join()}|${r ? JSON.stringify([r.counts, r.skip, r.eliminated, tally]) : ''}`, () => result.replaceChildren(h('div', { class: 'fl-card' }, h('h2', { class: 'fl-title', text: F.votes }),
      ids.map((id) => h('p', { class: 'fl-line fl-row' }, who(id), h('b', { text: fmt(F.votesN, { n: r ? (r.counts && Number.isFinite(r.counts[id]) ? r.counts[id] : tally[id] || 0) : '?' }) }))),
      r && r.skip > 0 ? h('p', { class: 'fl-line fl-row' }, h('span', { text: F.skipRow }), h('b', { text: fmt(F.votesN, { n: r.skip }) })) : null,
      r ? h('p', { class: 'fl-line fl-outcome', text: r.eliminated ? fmt(F.eliminated, { name: pv.nameOf(r.eliminated) }) : F.noElim }) : null)));
  }
  function update() { updateReveal(); updateDawn(); updateDefense(); updateResult(); }
  return { el, update, hide };
}
