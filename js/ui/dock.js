// Right-edge dock (6.3, thumb zone): signs, the phase's quick actions, Confirm / Cancel while choosing, Center and Tablet.
import { S } from '../data/strings.js';
import { h, clear } from './h.js';
import { icon } from './icons.js';

export function createDock(ctx) {
  const { pv, flow, actions } = ctx;
  const el = h('div', { class: 'dock' });
  let sig = '';
  const btn = (ic, label, fn, cls = '', disabled = false, title = '') => h('button', { class: `dk-btn ${cls}`.trim(), title: title || label, disabled, on: { click: fn } }, icon(ic), h('span', { class: 'dk-l', text: label }));

  function update() {
    const quick = actions.quick();
    const choosing = !!flow.armed || flow.pending != null;
    const s = [pv.phase, pv.day, pv.alive, pv.submitted, pv.canSign, pv.signLeft > 0, flow.armed && flow.armed.id, flow.pending, quick.map((d) => `${d.id}${d.enabled}`).join()].join('|');
    if (s === sig) return;
    sig = s;
    clear(el);
    if (pv.canSign) el.append(btn('raiseHand', S.ui.signs, () => ctx.wheel.toggle(), '', pv.signLeft > 0));
    quick.forEach((d) => el.append(btn(d.icon, d.label, () => d.go(), `${d.primary ? 'primary' : ''}${flow.armed && flow.armed.id === d.id ? ' on' : ''}`, !d.enabled, d.why)));
    if (choosing) el.append(btn('check', S.ui.confirm, () => flow.confirm(), 'ok'), btn('close', S.ui.cancel, () => flow.cancel(), 'no'));
    el.append(h('div', { class: 'dk-pair' }, btn('center', S.ui.center, () => ctx.center()), btn('tablet', S.ui.tablet, () => ctx.tablet.toggle())));
  }
  return { el, update };
}
