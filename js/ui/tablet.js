// Tablet panel (6.3): slides up in 250ms, eight tabs, closes with X / swipe down / Esc / T; auto-opens for the night action and the vote (the role reveal is an overlay, cards.js).
import { S } from '../data/strings.js';
import { h } from './h.js';
import { icon } from './icons.js';

const TABS = [['role', 'card'], ['action', 'tablet'], ['signs', 'raiseHand'], ['table', 'gavel'], ['phrases', 'chat'], ['players', 'users'], ['log', 'log'], ['seance', 'ghost']];

export function createTablet(ctx, mods) {
  const { pv } = ctx;
  let current = 'role';
  let isOpen = false;
  let auto = false; // opened by the game, so it may close itself again when the phase moves on
  let lastKey = '';
  const buttons = {};
  const bar = h('div', { class: 'tb-tabs', attrs: { role: 'tablist' } });
  TABS.forEach(([id, ic]) => {
    buttons[id] = h('button', { class: 'tb-tab', title: S.ui.tabs[id], attrs: { role: 'tab' }, on: { click: () => { auto = false; show(id); } } }, icon(ic), h('span', { text: S.ui.tabs[id] }));
    bar.append(buttons[id]);
  });
  const head = h('div', { class: 'tb-head' }, bar, h('button', { class: 'tb-close', title: S.ui.close, on: { click: () => close() } }, icon('close')));
  const body = h('div', { class: 'tb-content' });
  const el = h('div', { class: 'tablet', attrs: { 'aria-hidden': 'true' } }, head, body);
  let y0 = null;
  head.addEventListener('pointerdown', (e) => { y0 = e.clientY; });
  head.addEventListener('pointerup', (e) => { if (y0 != null && e.clientY - y0 > 60) close(); y0 = null; });
  head.addEventListener('pointercancel', () => { y0 = null; });

  const visible = (id) => id !== 'seance' || (!!pv.mine && !pv.alive) || pv.isMedium;
  function show(id) {
    current = visible(id) ? id : 'role';
    body.replaceChildren(mods[current].el);
    update();
  }
  function open(id) { if (id) { current = visible(id) ? id : current; body.replaceChildren(mods[current].el); } isOpen = true; auto = false; el.classList.add('open'); el.setAttribute('aria-hidden', 'false'); update(); }
  function close() { isOpen = false; auto = false; el.classList.remove('open'); el.setAttribute('aria-hidden', 'true'); }
  function autoOpen(id) { open(id); auto = true; }
  function update() {
    const k = `${pv.phase}:${pv.day}`;
    if (k !== lastKey) { // a new phase
      lastKey = k;
      const p = pv.phase;
      if (p === 'NIGHT' && pv.alive) autoOpen('action');
      else if (p === 'VOTE' && pv.alive) autoOpen('table');
      else if (auto && isOpen) close();
    }
    TABS.forEach(([id]) => { buttons[id].hidden = !visible(id); buttons[id].classList.toggle('on', id === current); buttons[id].setAttribute('aria-selected', String(id === current)); });
    if (!visible(current)) { current = 'role'; body.replaceChildren(mods.role.el); }
    if (isOpen) mods[current].update();
  }
  body.replaceChildren(mods[current].el);
  return { el, open, close, update, toggle() { if (isOpen) close(); else open(); }, show, get isOpen() { return isOpen; }, get tab() { return current; } };
}
