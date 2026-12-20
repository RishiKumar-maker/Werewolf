// Phase 12: the join dialog (name + room code) and one small card for waits and errors.
import { S } from '../data/strings.js';
import { normalizeCode, cleanName } from '../net/protocol.js';
import { h } from './h.js';

const L = S.lobby;
export const errText = (e) => S.net.err[(e && e.code) || e] || (e && e.message) || S.net.err.network;
const btn = (text, cls, fn) => h('button', { class: `fl-btn ${cls}`.trim(), type: 'button', text, on: { click: fn } });

export function createCard(ui) { // one overlay card: text plus buttons [{ label, fn?, primary? }] (default: OK)
  const el = h('div', { class: 'fl-overlay lb-card', hidden: true });
  ui.appendChild(el);
  const hide = () => { el.hidden = true; el.replaceChildren(); };
  return {
    el, hide,
    show(text, buttons = [{ label: L.ok, primary: true }]) {
      const acts = buttons.map((b) => btn(b.label, b.primary ? 'fl-primary' : '', () => { hide(); if (b.fn) b.fn(); }));
      el.replaceChildren(h('div', { class: 'fl-card' }, h('p', { class: 'fl-line', text }), h('div', { class: 'fl-actions' }, ...acts)));
      el.hidden = false;
    },
  };
}

const field = (label, input) => h('label', { class: 'lb-field' }, h('span', { class: 'set-l', text: label }), input);
const codeFrom = (v) => { const m = /join=([A-Za-z0-9]+)/.exec(v); return normalizeCode(m ? m[1] : v); }; // a pasted join link works too

// submit(name, code) -> Promise; a rejection is shown in the dialog, a success closes it
export function createJoinDialog({ ui, name, submit }) {
  const nameIn = h('input', { class: 'fl-input', type: 'text', maxLength: 16, value: '', attrs: { autocomplete: 'nickname', 'aria-label': L.name } });
  const codeIn = h('input', { class: 'fl-input lb-codein', type: 'text', maxLength: 200, placeholder: L.code, attrs: { autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', 'aria-label': L.code } });
  const msg = h('p', { class: 'fl-note', text: '' });
  let busy = false;
  const close = () => { el.hidden = true; };
  const go = btn(L.joinGo, 'fl-primary', () => run());
  const el = h('div', { class: 'fl-overlay lb-join', hidden: true }, h('div', { class: 'fl-card' }, h('h2', { class: 'fl-title', text: L.joinTitle }), field(L.name, nameIn), field(L.code, codeIn), msg, h('div', { class: 'fl-actions' }, go, btn(L.back, '', close))));
  ui.appendChild(el);
  async function run() {
    if (busy) return;
    busy = true; go.disabled = true; msg.className = 'fl-note'; msg.textContent = L.connecting;
    try { await submit(cleanName(nameIn.value, ''), codeIn.value); close(); } catch (e) { msg.className = 'fl-error'; msg.textContent = errText(e); }
    busy = false; go.disabled = false;
  }
  [nameIn, codeIn].forEach((i) => {
    i.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') run(); }); // typing must not trigger the game keys
    i.addEventListener('keyup', (e) => e.stopPropagation());
  });
  codeIn.addEventListener('input', () => { codeIn.value = codeFrom(codeIn.value); });
  return {
    el, close, nameIn, codeIn, run,
    open(code = '') {
      nameIn.value = name() || '';
      codeIn.value = codeFrom(code);
      msg.className = 'fl-note'; msg.textContent = '';
      el.hidden = false;
      try { (codeIn.value ? go : codeIn).focus(); } catch (e) { /* focus is only a convenience */ }
    },
  };
}
