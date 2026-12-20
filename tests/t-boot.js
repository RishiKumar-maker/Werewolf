// wireGame (Phase 10 part 2): the real flow on mocks - menu gear, Start -> setup -> game -> pause -> game over -> play again -> menu.
import { ok, eq, test } from './harness.js';
import { wireGame } from '../js/ui/boot.js';
import { createSettings } from '../js/core/settings.js';
import { mockView, mockScene, flush } from './uimock.js';
import { q, qa, byText, click } from './uikit.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const store = (init = {}) => { const m = { ...init }; return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = String(v); } }; };
const text = (sel) => (q(sel) ? q(sel).textContent : null);

function boot({ legacy = false, fail = false, saved } = {}) {
  const { stage, ctl } = mockScene(); const ui = document.getElementById('ui'); const log = { show: [], tmOpen: 0, tmClose: 0, begin: [], disposed: 0, paused: [], start: 0, stop: 0 }; const views = []; const st = { fail };
  const tm = { open() { log.tmOpen++; }, close() { log.tmClose++; } };
  const begin = async (o) => { log.begin.push(o); if (st.fail) throw new Error('engine refused'); const view = mockView({ phase: 'ROLE_REVEAL' }); views.push(view); return { view, dispose() { log.disposed++; }, pause(b) { log.paused.push(b); } }; };
  const w = wireGame({ ui, hud: document.createElement('div'), game: document.createElement('div'), stage, ctl, tm, start() { log.start++; }, stop() { log.stop++; }, show: (n) => log.show.push(n), getCore: () => ({}), params: { seed: 7, speed: 2 }, settings: createSettings(store(saved)), legacy, begin });
  return { w, log, views, st, end() { w.watch.show('menu'); w.loop.dispose(); ui.replaceChildren(); } };
}

test('boot: the menu has a settings gear; Start opens the solo setup instead of text mode; saved settings are applied at boot', async () => {
  const b = boot({ saved: { 'blackwood.settings.v1': JSON.stringify({ uiScale: 1.3, reducedMotion: true }) } });
  eq([document.documentElement.style.getPropertyValue('--ui-scale'), document.documentElement.classList.contains('reduce-motion')], ['1.3', true], 'UI scale and reduced motion applied at boot');
  b.w.onShow('menu'); const gear = q('.fl-gear'); eq([gear.hidden, b.log.tmClose], [false, 1], 'the gear shows on the menu'); click(gear); eq(q('.fl-settings').hidden, false, 'the gear opens the settings panel'); click(byText('.fl-settings .fl-btn', 'Done'));
  b.w.onShow('game'); eq([gear.hidden, q('.fl-setup').hidden, b.log.tmOpen], [true, false, 0], 'Start: setup screen, no text-mode lobby, no gear'); b.end(); document.documentElement.style.removeProperty('--ui-scale'); document.documentElement.classList.remove('reduce-motion');
});

test('boot: setup -> game -> pause/resume -> leave; the session is paused, disposed and the menu comes back', async () => {
  const b = boot(); b.w.onShow('game'); click(byText('.fl-setup .fl-primary', 'Start')); await wait(300);
  eq([b.log.begin.length, b.log.begin[0].players, b.log.begin[0].name, b.log.begin[0].seed, b.log.begin[0].speed, Object.keys(b.log.begin[0].settings.roles).length], [1, 5, 'You', 7, 2, 10], 'startGame gets the table, name, roles, and the debug seed and speed');
  eq([text('.hud-phase'), q('.fl-setup').hidden, b.log.start], ['Role reveal', true, 1], 'the game is on screen and the renderer runs'); click(q('.hud-btn[title="Menu"]')); eq(b.log.paused, [true], 'opening the menu pauses the session'); click(byText('.fl-pause .fl-btn', 'Resume')); eq(b.log.paused, [true, false], 'Resume continues it');
  click(q('.hud-btn[title="Menu"]')); click(byText('.fl-pause .fl-btn', 'Leave game')); click(byText('.fl-pause .fl-btn', 'Leave')); await wait(60); eq([b.log.disposed, b.log.show.pop(), qa('.gameui').length, b.w.loop.state], [1, 'menu', 0, 'home'], 'leaving disposes the session and shows the menu'); b.end();
});

test('boot: the full loop - solo game, game over, Play again (a fresh session, same table), game over, Menu', async () => {
  const b = boot(); b.w.onShow('game'); click(byText('.fl-setup .fl-btn', '+')); click(byText('.fl-setup .fl-primary', 'Start')); await wait(300);
  const over = async (v) => { v.emit('gameOver', { winner: 'evil', winners: ['b1'], roles: { you: 'Civilian', b1: 'Killer', b2: 'Civilian', b3: 'Civilian', b4: 'Doctor' } }); v.go('GAME_OVER', {}); await wait(60); };
  await over(b.views[0]); eq([q('.fl-over').hidden, text('.fl-banner-line')], [false, 'Evil wins!'], 'game over screen'); click(byText('.fl-over .fl-btn', 'Play again')); await wait(300);
  eq([b.log.begin.map((o) => o.players), b.log.disposed, qa('.gameui').length, text('.hud-phase')], [[6, 6], 1, 1, 'Role reveal'], 'the old session is gone, a new one with the same size runs, one UI');
  await over(b.views[1]); click(byText('.fl-over .fl-btn', 'Menu')); await wait(60); eq([b.log.disposed, b.log.show.pop(), qa('.gameui').length], [2, 'menu', 0], 'Menu: session disposed, menu shown, nothing left behind'); b.end();
});

test('boot: a session that fails to start is explained on the setup screen and can be retried; ?tm=1 keeps text mode', async () => {
  const b = boot({ fail: true }); b.w.onShow('game'); click(byText('.fl-setup .fl-primary', 'Start')); await wait(100);
  eq([text('.fl-error'), b.w.loop.state, q('.fl-setup').hidden], ['Could not start the game: engine refused', 'setup', false], 'the reason is shown'); b.st.fail = false; click(byText('.fl-setup .fl-primary', 'Start')); await wait(300); eq([b.w.loop.state, qa('.gameui').length], ['playing', 1], 'retry works'); b.end();
  const t = boot({ legacy: true }); t.w.onShow('game'); eq([t.log.tmOpen, !!q('.fl-setup') && q('.fl-setup').hidden], [1, true], 'legacy: the text-mode lobby opens, no setup screen'); t.end();
});
