// Action tab: the night picker (a power or the identical decoy, plus Rest), the Sheriff's shot, and private results.
import { S } from '../../data/strings.js';
import { h } from '../h.js';
import { actionBtn, cached, note, section, seatPicker } from './shared.js';
import { fmt } from '../pv.js';

export function mountAction(ctx) {
  const { pv, actions } = ctx;
  const body = h('div', { class: 'tab-sec' });
  const picker = seatPicker(ctx);
  const el = h('div', { class: 'tab-body' }, body, picker.el);
  const build = cached(body, () => [pv.phase, pv.day, pv.alive, pv.submitted, pv.sheriffUsed, ctx.flow.armed && ctx.flow.armed.id, actions.night().map((d) => d.id).join(), actions.shoot().length, pv.results.length].join('|'), (e) => {
    const night = actions.night();
    if (night.length) e.append(section(S.tm.phases.NIGHT, note(S.ui.chooseNight), h('div', { class: 'tgrid' }, night.map((d) => actionBtn(ctx, d))), pv.submitted ? note(S.ui.done, 'ok') : null));
    const shoot = actions.shoot();
    if (shoot.length || (pv.role === 'Sheriff' && pv.alive)) e.append(section(S.tm.powers.shoot, note(pv.sheriffUsed ? S.ui.shotUsed : S.ui.shootOnce), h('div', { class: 'tgrid' }, shoot.map((d) => actionBtn(ctx, d)))));
    if (pv.results.length) e.append(section(S.tm.results, pv.results.map((r) => note(fmt(S.tm.log[r.power] || S.tm.log.check, { night: r.night, b: pv.nameOf(r.target), value: S.tm.log.values[r.value] || r.value })))));
    if (!night.length && !shoot.length && !pv.results.length) e.append(note(pv.alive ? S.tm.idle : S.tm.deadNote));
  });
  return { el, update() { build(); picker.update(); } };
}
