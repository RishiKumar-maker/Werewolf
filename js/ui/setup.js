// Single-player setup screen (Phase 10): player count (you + bots), which special roles may appear, pace. Start hands the choice to the loop.
import { S } from '../data/strings.js';
import { LIMITS } from '../core/settings.js';
import { h } from './h.js';

const F = S.flow;
export const PACES = Object.freeze({ quick: 0.6, normal: 1, slow: 1.5 }); // timerScale per pace preset (engine settings.timerScale)
export const SPECIAL_ROLES = Object.freeze(Object.keys(S.tm.roles).filter((r) => r !== 'Civilian')); // the 10 roles a host may switch off

export function createSetup({ settings, onStart = () => {}, onBack = () => {} }) {
  const el = h('div', { class: 'fl-overlay fl-setup', hidden: true, attrs: { role: 'dialog' } });
  let st = null;
  let error = '';
  let busy = false;
  const save = () => settings.set('setup', st);
  const roleOn = (r) => st.roles ? st.roles[r] !== false : true;
  function build() {
    const [lo, hi] = LIMITS.players;
    el.replaceChildren(h('div', { class: 'fl-card fl-wide' }, h('h2', { class: 'fl-title', text: F.setup }),
      h('div', { class: 'set-row' }, h('span', { class: 'set-l', text: F.players }), h('div', { class: 'set-step' },
        h('button', { class: 'fl-btn', type: 'button', title: F.minus, disabled: busy || st.players <= lo, text: '-', on: { click: () => { st.players = Math.max(lo, st.players - 1); save(); build(); } } }),
        h('strong', { class: 'set-n', text: String(st.players) }),
        h('button', { class: 'fl-btn', type: 'button', title: F.plus, disabled: busy || st.players >= hi, text: '+', on: { click: () => { st.players = Math.min(hi, st.players + 1); save(); build(); } } }),
        h('span', { class: 'fl-note', text: F.bots.replace('{n}', String(st.players - 1)) }))),
      h('div', { class: 'set-row' }, h('span', { class: 'set-l', text: F.pace }), h('div', { class: 'set-seg' }, Object.keys(PACES).map((p) => h('button', { class: `fl-btn${st.pace === p ? ' on' : ''}`, type: 'button', disabled: busy, text: F[p], on: { click: () => { st.pace = p; save(); build(); } } })))),
      h('div', { class: 'set-row set-col' }, h('span', { class: 'set-l', text: F.roles }), h('div', { class: 'set-roles' }, SPECIAL_ROLES.map((r) => h('button', { class: `fl-btn fl-role${roleOn(r) ? ' on' : ''}`, type: 'button', disabled: busy, attrs: { role: 'switch', 'aria-checked': String(roleOn(r)) }, text: S.tm.roles[r] || r,
        on: { click: () => { st.roles = { ...(st.roles || {}), [r]: !roleOn(r) }; save(); build(); } } })))),
      error ? h('p', { class: 'fl-error', text: error }) : null,
      h('div', { class: 'fl-actions' }, h('button', { class: 'fl-btn fl-primary', type: 'button', disabled: busy, text: busy ? F.starting : F.start, on: { click: () => go() } }), h('button', { class: 'fl-btn', type: 'button', disabled: busy, text: F.back, on: { click: () => onBack() } }))));
  }
  function options() { // what the loop passes to startGame
    return { players: st.players, name: settings.get('name'), settings: { roles: Object.fromEntries(SPECIAL_ROLES.map((r) => [r, roleOn(r)])), fast: false, timerScale: PACES[st.pace] } };
  }
  async function go() { busy = true; error = ''; build(); try { await onStart(options()); } catch (e) { error = F.startFail.replace('{msg}', String((e && e.message) || e)); } busy = false; if (!el.hidden) build(); }
  function open() { st = { ...settings.get('setup') }; error = ''; busy = false; build(); el.hidden = false; }
  function close() { el.hidden = true; }
  return { el, open, close, options: () => (st ? options() : null), get isOpen() { return !el.hidden; }, fail(msg) { error = F.startFail.replace('{msg}', msg); busy = false; if (!el.hidden) build(); } };
}
