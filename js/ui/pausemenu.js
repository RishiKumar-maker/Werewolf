// Pause / leave menu (Phase 10): Resume, Settings, Leave game (asks first). hooks.pause(bool) stops a local game's clock when the session can.
import { S } from '../data/strings.js';
import { h } from './h.js';

const F = S.flow;

export function createPause({ onLeave = () => {}, onSettings = () => {}, pause = () => {} } = {}) {
  const el = h('div', { class: 'fl-overlay fl-pause', hidden: true, attrs: { role: 'dialog' } });
  let asking = false;
  const btn = (text, fn, cls = '') => h('button', { class: `fl-btn ${cls}`.trim(), type: 'button', text, on: { click: fn } });
  function build() {
    el.replaceChildren(h('div', { class: 'fl-card' }, h('h2', { class: 'fl-title', text: asking ? F.leave : F.pause }),
      asking ? h('p', { class: 'fl-note', text: F.leaveAsk }) : null,
      h('div', { class: 'fl-actions fl-col' }, asking ? [btn(F.leaveYes, () => { close(); onLeave(); }, 'fl-danger'), btn(F.leaveNo, () => { asking = false; build(); }, 'fl-primary')]
        : [btn(F.resume, () => close(), 'fl-primary'), btn(F.settings, () => onSettings()), btn(F.leave, () => { asking = true; build(); })])));
  }
  function open() { asking = false; build(); el.hidden = false; pause(true); }
  function close() { if (el.hidden) return; el.hidden = true; asking = false; pause(false); }
  return { el, open, close, toggle() { if (el.hidden) open(); else close(); }, get isOpen() { return !el.hidden; } };
}
