// Phase 12: the lobby's game settings block (table size, pace, roles): buttons for the host, read-only text and chips for everyone else.
import { S } from '../data/strings.js';
import { h } from './h.js';
import { PACES, SPECIAL_ROLES } from './setup.js';

const L = S.lobby;
export const fill = (s, v) => Object.entries(v).reduce((t, [k, x]) => t.replace(`{${k}}`, String(x)), s);
export const paceOf = (scale) => Object.keys(PACES).find((k) => PACES[k] === scale) || 'normal';
export function btn(text, cls, fn, enabled = true) {
  const b = h('button', { class: `fl-btn ${cls}`.trim(), type: 'button', text, on: { click: fn } });
  b.disabled = !enabled;
  return b;
}
const sec = (label, ...kids) => h('div', { class: 'lb-sec' }, h('div', { class: 'lb-label', text: label }), ...kids);

// m: { isHost, target, min, max, total, bots[], settings: { roles, timerScale } }; a: { setTarget, setPace, setRole }
export function settingsBlock(m, a) {
  const roles = (m.settings && m.settings.roles) || {};
  const pace = paceOf(m.settings && m.settings.timerScale);
  const label = (k) => S.flow[k] || k;
  const out = [];
  if (m.isHost) {
    out.push(sec(L.botsTo, h('div', { class: 'set-step' }, btn(S.flow.minus, '', () => a.setTarget(m.target - 1), m.target > m.min), h('span', { class: 'set-n', text: String(m.target) }), btn(S.flow.plus, '', () => a.setTarget(m.target + 1), m.target < m.max))));
    out.push(sec(L.pace, h('div', { class: 'set-seg' }, ...Object.keys(PACES).map((k) => btn(label(k), k === pace ? 'on' : '', () => a.setPace(k))))));
    out.push(sec(L.roles, h('div', { class: 'set-roles' }, ...SPECIAL_ROLES.map((r) => {
      const on = roles[r] !== false;
      const b = btn(S.tm.roles[r], `fl-role${on ? ' on' : ''}`, () => a.setRole(r, !on));
      b.setAttribute('aria-pressed', String(on));
      b.title = S.ui.roleDesc[r];
      return b;
    }))));
  } else {
    out.push(sec(L.table, h('div', { class: 'lb-line', text: fill(L.tableInfo, { n: m.total, b: m.bots.length }) })));
    out.push(sec(L.pace, h('div', { class: 'lb-line', text: label(pace) })));
    out.push(sec(L.roles, h('div', { class: 'lb-chips' }, ...SPECIAL_ROLES.map((r) => h('span', { class: `lb-chip ${roles[r] !== false ? 'on' : 'off'}`, text: S.tm.roles[r], title: S.ui.roleDesc[r] })))));
    out.push(h('p', { class: 'fl-note', text: L.hostOnly }));
  }
  return h('div', { class: 'lb-settings' }, h('div', { class: 'lb-label lb-h', text: L.settings }), ...out);
}
