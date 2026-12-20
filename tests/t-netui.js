// Phase 11 (kept in Phase 16): how a network game is adopted by the game UI. Host, join, start and the privacy audit are covered by t-lobby.js.
import { eq, test } from './harness.js';
import { wireGame } from '../js/ui/boot.js';
import { createSettings } from '../js/core/settings.js';
import { mockView, mockScene } from './uimock.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const store = () => { const m = {}; return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = String(v); } }; };
const ui = () => document.getElementById('ui');
const find = (root, sel, text) => [...root.querySelectorAll(sel)].find((e) => !text || e.textContent.trim().startsWith(text));
const click = (el) => { if (!el) throw new Error('missing element'); el.dispatchEvent(new MouseEvent('click', { bubbles: true })); };

test('boot: a network game is adopted without the solo setup; Play again goes through its host; Menu disposes it', async () => {
  const { stage, ctl } = mockScene(); const log = { show: [], disposed: 0, again: 0 }; const view = mockView({ phase: 'ROLE_REVEAL' });
  const w = wireGame({ ui: ui(), hud: document.createElement('div'), game: document.createElement('div'), stage, ctl, tm: { open() {}, close() {} }, start() {}, stop() {}, show: (n) => { log.show.push(n); w.onShow(n); }, getCore: () => ({}), params: {}, settings: createSettings(store()), begin: async () => { throw new Error('solo must not start'); } });
  w.adopt({ view, net: true, dispose: () => log.disposed++, pause: () => false, again: () => log.again++ }); await wait(300);
  eq([log.show, !!document.querySelector('.gameui'), document.querySelector('.fl-setup') && document.querySelector('.fl-setup').hidden], [['game'], true, true], 'the game UI is up and the solo setup stays closed');
  view.emit('gameOver', { winner: 'good', winners: ['you'], roles: { you: 'Civilian', b1: 'Killer', b2: 'Civilian', b3: 'Civilian', b4: 'Doctor' } }); view.go('GAME_OVER', {}); await wait(80);
  click(find(document, '.fl-over .fl-btn', 'Play again')); eq([log.again, log.disposed], [1, 0], 'Play again restarts through the host handle, not a solo game'); click(find(document, '.fl-over .fl-btn', 'Menu')); await wait(60);
  eq([log.disposed, log.show.pop(), !!document.querySelector('.gameui')], [1, 'menu', false], 'Menu disposes the network game and shows the menu'); w.loop.dispose(); ui().replaceChildren();
});
