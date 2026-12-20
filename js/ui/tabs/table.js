// Table tab: the public actions of the day (Accuse, Agree, Vote, Skip, Ready, End defense) plus who is accused and who has voted.
import { S } from '../../data/strings.js';
import { h } from '../h.js';
import { seatChip } from '../icons.js';
import { actionBtn, cached, note, section, seatPicker } from './shared.js';
import { fmt } from '../pv.js';

export function mountTable(ctx) {
  const { pv, actions } = ctx;
  const body = h('div', { class: 'tab-sec' });
  const picker = seatPicker(ctx);
  const el = h('div', { class: 'tab-body' }, body, picker.el);
  const nomSig = () => pv.nominees.map((n) => `${n.id}${n.confirmed}`).join();
  const build = cached(body, () => [pv.phase, pv.day, pv.alive, pv.submitted, pv.sheriffUsed, ctx.flow.armed && ctx.flow.armed.id, nomSig(), pv.defenseId, pv.votedIds.length, actions.quick().map((d) => `${d.id}${d.enabled}`).join()].join('|'), (e) => {
    const list = pv.phase === 'VOTE' ? actions.vote() : [...actions.ready(), ...actions.readyToAccuse(), ...actions.accuse(), ...actions.agree(), ...actions.endDefense(), ...actions.vote()];
    e.append(section(S.tm.phases[pv.phase] || pv.phase, list.length ? h('div', { class: 'tgrid' }, list.map((d) => actionBtn(ctx, d))) : note(pv.alive ? S.tm.idle : S.tm.deadNote)));
    if (pv.phase === 'VOTE') e.append(note(fmt(S.ui.votesIn, { n: pv.votedIds.length, total: pv.players.filter((p) => p.alive !== false).length })));
    if (pv.phase === 'VOTE' && pv.submitted) e.append(note(S.ui.voteChange, 'ok'));
    const noms = pv.nominees;
    e.append(section(S.ui.nominees, noms.length ? noms.map((n) => h('p', { class: 'kv' }, seatChip(pv.slotOf(n.id)), ` ${pv.nameOf(n.id)}`, h('small', { text: ` ${n.confirmed ? (pv.defenseId === n.id ? S.ui.defending : S.tm.flags.nominee) : S.ui.pending10}` }))) : note(S.ui.noNominees)));
  });
  return { el, update() { build(); picker.update(); } };
}
