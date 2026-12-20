// Seance tab (the dead and a living Medium): the ghost channel; only the dead can whisper.
import { S } from '../../data/strings.js';
import { h } from '../h.js';
import { actionBtn, cached, note, section, seatPicker } from './shared.js';

export function mountSeance(ctx) {
  const { pv, actions } = ctx;
  const body = h('div', { class: 'tab-sec' });
  const picker = seatPicker(ctx);
  const el = h('div', { class: 'tab-body' }, body, picker.el);
  const build = cached(body, () => [pv.alive, pv.ghost.length, ctx.flow.armed && ctx.flow.armed.id].join('|'), (e) => {
    e.append(note(S.ui.seanceHint));
    e.append(section('', pv.ghost.length ? pv.ghost.map((g) => note(`${pv.nameOf(g.from)}: ${g.text}`)) : note(S.ui.seanceEmpty)));
    if (!pv.alive) e.append(section(S.tm.whisper, h('div', { class: 'tgrid tgrid-2' }, actions.ghosts().map((d) => actionBtn(ctx, d)))));
  });
  return { el, update() { build(); picker.update(); } };
}
