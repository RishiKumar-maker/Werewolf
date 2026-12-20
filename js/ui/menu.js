// Phase 14: the main menu, drawn over the live 3D backdrop: Play Solo, Host Game, Join Game, How to Play, Settings, Credits.
// The old placeholder content of the menu screen is replaced. before(name) / after(name) are screen-change hooks (boot.js listen()).
import { S } from '../data/strings.js';
import { h, loadCss } from './h.js';

const M = S.menu;

export function createMenu({ screen, backdrop, howto, actions }) {
  loadCss('flow.css');
  loadCss('menu.css');
  const btn = (text, cls, fn) => h('button', { class: `fl-btn mn-btn ${cls}`.trim(), type: 'button', text, on: { click: fn } });
  const close = btn(M.close, 'fl-primary', () => { credits.hidden = true; });
  const credits = h('div', { class: 'fl-overlay mn-credits', hidden: true }, h('div', { class: 'fl-card' }, h('h2', { class: 'fl-title', text: S.title }), h('p', { class: 'fl-line', text: M.credits1 }), h('p', { class: 'fl-line', text: M.credits2 }), h('p', { class: 'fl-line', text: M.credits3 }), h('div', { class: 'fl-actions' }, close)));
  const list = h('nav', { class: 'mn-list', attrs: { 'aria-label': S.title } },
    btn(M.solo, 'fl-primary', () => actions.solo()),
    btn(M.host, '', () => actions.host()),
    btn(M.join, '', () => actions.join()),
    btn(M.howto, '', () => howto.open()),
    btn(M.settings, '', () => actions.settings()),
    btn(M.credits, '', () => { credits.hidden = false; }));
  const root = h('div', { class: 'mn-root' }, h('div', { class: 'mn-head' }, h('h1', { class: 'mn-title', text: S.title }), h('p', { class: 'mn-tag', text: S.tagline })), list);
  screen.classList.add('mn-screen'); // transparent: the 3D table shows through
  screen.replaceChildren(root, credits);
  return {
    root, list, credits,
    before(name) { if (name !== 'menu') { backdrop.exit(); credits.hidden = true; howto.close(); } }, // called before the next screen shows
    after(name) { if (name === 'menu') backdrop.enter(); }, // called once the menu is showing (the renderer starts here)
    update(dt) { backdrop.update(dt); },
  };
}
