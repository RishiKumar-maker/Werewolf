// Signs tab: the nine signs as a grid (the same actions as the sign wheel), Point asks for a seat first.
import { h } from '../h.js';
import { actionBtn, cached, seatPicker } from './shared.js';

export function mountSigns(ctx) {
  const { pv, actions } = ctx;
  const grid = h('div', { class: 'tgrid tgrid-3' });
  const picker = seatPicker(ctx);
  const el = h('div', { class: 'tab-body' }, grid, picker.el);
  const build = cached(grid, () => [pv.phase, pv.alive, pv.signLeft > 0, ctx.flow.armed && ctx.flow.armed.id].join('|'), (e) => {
    const list = actions.signs();
    e.append(...list.map((d) => actionBtn(ctx, d)));
  });
  return { el, update() { build(); picker.update(); } };
}
