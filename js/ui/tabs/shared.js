// Pieces the tablet tabs share: action buttons, the seat picker (player chips + Confirm / Cancel) and small helpers.
import { S } from '../../data/strings.js';
import { h, clear } from '../h.js';
import { icon, seatChip } from '../icons.js';
import { fmt } from '../pv.js';

export function actionBtn(ctx, d, cls = '') {
  const on = ctx.flow.armed && ctx.flow.armed.id === d.id;
  return h('button', { class: `tb${d.primary ? ' tb-primary' : ''}${on ? ' on' : ''} ${cls}`.trim(), disabled: !d.enabled, title: d.why || d.label, on: { click: () => d.go() } },
    icon(d.icon), h('span', { class: 'tb-l', text: d.label }), d.why && !d.enabled ? h('small', { class: 'tb-why', text: d.why }) : null);
}
export const section = (title, ...kids) => h('section', { class: 'tsec' }, title ? h('h3', { class: 'tsec-h', text: title }) : null, ...kids);
export const note = (text, cls = '') => h('p', { class: `tnote ${cls}`.trim(), text });

export function seatPicker(ctx) { // shown only while an action waits for a target: player chips, then Confirm / Cancel inside the tablet
  const el = h('div', { class: 'picker', hidden: true });
  let sig = '';
  function update() {
    const { flow, pv } = ctx;
    const armed = flow.armed;
    const s = `${armed ? armed.id : ''}|${flow.pending}|${pv.players.map((p) => `${p.id}${p.alive}`).join()}`;
    if (s === sig) return;
    sig = s;
    clear(el);
    el.hidden = !armed && flow.pending == null;
    if (el.hidden) return;
    const ok = (slot) => !armed || !armed.targets || armed.targets.includes(slot);
    el.append(h('div', { class: 'picker-hint', text: armed ? fmt(S.ui.prompt, { action: armed.label }) : S.ui.pending.replace('{name}', pv.nameOf(pv.idOfSlot(flow.pending))) }),
      h('div', { class: 'picker-chips' }, pv.players.map((p) => h('button', { class: `chip-btn${flow.pending === p.seat ? ' sel' : ''}`, disabled: !ok(p.seat), on: { click: () => flow.select(p.seat) } }, seatChip(p.seat, p.alive !== false), h('span', { text: p.name })))),
      h('div', { class: 'picker-go' }, h('button', { class: 'tb tb-primary', disabled: flow.pending == null, on: { click: () => flow.confirm() } }, icon('check'), h('span', { class: 'tb-l', text: S.ui.confirm })),
        h('button', { class: 'tb', on: { click: () => flow.cancel() } }, icon('close'), h('span', { class: 'tb-l', text: S.ui.cancel }))));
  }
  return { el, update };
}

export function cached(el, sigFn, build) { // rebuild el only when its signature changes (a rebuild under a tapping finger loses the tap)
  let sig = null;
  return () => { const s = sigFn(); if (s === sig) return; sig = s; clear(el); build(el); };
}
