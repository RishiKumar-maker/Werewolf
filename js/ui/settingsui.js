// Settings panel (gear): name, quality, look sensitivity, UI scale, reduced motion, mute. Changes apply live and are saved at once.
import { S } from '../data/strings.js';
import { LIMITS } from '../core/settings.js';
import { h } from './h.js';

const T = S.flow.set;

export function createSettingsUi({ settings, apply = () => {} }) {
  const el = h('div', { class: 'fl-overlay fl-settings', hidden: true, attrs: { role: 'dialog' } });
  const put = (k, v) => { settings.set(k, v); apply(settings.all()); };
  const row = (label, ...ctl) => h('label', { class: 'set-row' }, h('span', { class: 'set-l', text: label }), ...ctl);
  const seg = (key, items) => h('div', { class: 'set-seg' }, items.map(([v, text]) => h('button', { class: `fl-btn${settings.get(key) === v ? ' on' : ''}`, type: 'button', on: { click: () => { put(key, v); build(); } } }, text)));
  const slider = (key, [lo, hi], step) => {
    const out = h('span', { class: 'set-v', text: settings.get(key).toFixed(2) });
    return h('div', { class: 'set-slider' }, h('input', { type: 'range', min: lo, max: hi, step, value: settings.get(key), on: { input: (e) => { put(key, Number(e.target.value)); out.textContent = settings.get(key).toFixed(2); } } }), out);
  };
  const flag = (key) => h('button', { class: `fl-btn${settings.get(key) ? ' on' : ''}`, type: 'button', attrs: { role: 'switch', 'aria-checked': String(settings.get(key)) }, text: settings.get(key) ? T.on : T.off, on: { click: () => { put(key, !settings.get(key)); build(); } } });
  function build() {
    const name = h('input', { class: 'fl-input', type: 'text', maxLength: LIMITS.name, value: settings.get('name'), attrs: { autocomplete: 'off' } });
    name.addEventListener('keydown', (e) => e.stopPropagation());
    name.addEventListener('change', () => { put('name', name.value); name.value = settings.get('name'); });
    el.replaceChildren(h('div', { class: 'fl-card fl-wide' }, h('h2', { class: 'fl-title', text: T.title }),
      row(T.name, name), row(T.quality, seg('quality', [['auto', T.auto], ['low', T.low], ['med', T.med], ['high', T.high]])),
      row(T.sensitivity, slider('sensitivity', LIMITS.sensitivity, 0.05)), row(T.uiScale, slider('uiScale', LIMITS.uiScale, 0.05)),
      row(T.reduced, flag('reducedMotion')), row(T.mute, flag('mute')),
      h('div', { class: 'fl-actions' }, h('button', { class: 'fl-btn fl-primary', type: 'button', text: T.done, on: { click: () => close() } }))));
  }
  function open() { build(); el.hidden = false; }
  function close() { el.hidden = true; }
  return { el, open, close, toggle() { if (el.hidden) open(); else close(); }, get isOpen() { return !el.hidden; } };
}
