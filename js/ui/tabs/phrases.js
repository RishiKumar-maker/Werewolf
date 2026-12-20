// Phrases tab: quick phrases (the main way to speak) and a small free-text bar (80 characters, rate limited).
import { S } from '../../data/strings.js';
import { CONFIG } from '../../data/config.js';
import { h } from '../h.js';
import { actionBtn, cached, note, seatPicker } from './shared.js';
import { fmt } from '../pv.js';

export function mountPhrases(ctx) {
  const { pv, actions } = ctx;
  const grid = h('div', { class: 'tgrid tgrid-2' });
  const input = h('input', { class: 'tinput', type: 'text', maxLength: CONFIG.textMax ?? 80, placeholder: S.tm.typeHere, attrs: { autocomplete: 'off', enterkeyhint: 'send' } });
  const send = h('button', { class: 'tb tb-primary', on: { click: () => submit() } }, S.tm.send);
  const status = h('p', { class: 'tnote' });
  const picker = seatPicker(ctx);
  const bar = h('div', { class: 'tbar' }, input, send);
  const el = h('div', { class: 'tab-body' }, grid, bar, status, picker.el);
  function submit() { if (actions.sendText(input.value)) input.value = ''; }
  input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); submit(); } });
  const build = cached(grid, () => [pv.phase, pv.alive, pv.canTalk, pv.talkLeft > 0, pv.defenseLeft, ctx.flow.armed && ctx.flow.armed.id].join('|'), (e) => e.append(...actions.phrases().map((d) => actionBtn(ctx, d))));
  return {
    el,
    update() {
      build();
      picker.update();
      input.disabled = send.disabled = !pv.canTalk || pv.talkLeft > 0;
      status.textContent = pv.phase === 'DEFENSE' && pv.defenseId === pv.me ? fmt(S.ui.defenseLeft, { n: pv.defenseLeft }) : !pv.canTalk ? S.ui.noTalk : '';
    },
  };
}
