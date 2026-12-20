// Glue (watch.js): binds the running game, switches to game mode by itself once it leaves the lobby, mounts and unmounts the UI.
import { ok, eq, test } from './harness.js';
import { mountWatch } from '../js/ui/watch.js';
import { mockView, mockScene, flush } from './uimock.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const gameUi = () => document.querySelector('.gameui');

test('watch: a game that starts switches to game mode and mounts the UI; the View button cycles; leaving the screen cleans up', async () => {
  const view = mockView({ phase: 'LOBBY' }); const tm = { view }; const { stage, ctl } = mockScene();
  const game = document.createElement('div'); const hud = document.createElement('div'); const ui = document.getElementById('ui'); const calls = { start: 0, stop: 0, exit: 0 };
  const w = mountWatch({ ui, hud, game, stage, ctl, tm, start: () => calls.start++, stop: () => calls.stop++, onExit: () => calls.exit++ });
  w.show('game'); await wait(250); const button = ui.querySelector('.watch-btn');
  eq([button.hidden, button.textContent, w.mode, !!gameUi(), game.className], [false, 'View: text', 'text', false, ''], 'in the lobby: text mode, no game UI, the View button is there');
  view.go('ROLE_REVEAL'); await wait(300);
  eq([w.mode, !!gameUi(), game.classList.contains('view3d'), game.classList.contains('view3d-only'), hud.hidden, calls.start], ['play', true, true, true, false, 1], 'the game started: game mode, UI mounted, 3D running');
  eq([button.textContent, document.querySelector('.hud-phase').textContent], ['View: game', 'Role reveal'], 'the HUD shows the phase');
  button.click(); await wait(20); eq([w.mode, !!gameUi(), game.classList.contains('view3d-only'), calls.stop], ['text', false, false, 1], 'View -> text: UI gone, renderer stopped');
  button.click(); await wait(20); eq([w.mode, !!gameUi(), game.classList.contains('view3d'), game.classList.contains('view3d-only'), calls.start], ['split', false, true, false, 2], 'View -> 3D + text panels, no game UI');
  button.click(); await wait(200); eq([w.mode, !!gameUi()], ['play', true], 'View -> game: the UI is back for the running game');
  w.show('menu'); await wait(20); eq([!!gameUi(), button.hidden, calls.stop, hud.hidden], [false, true, 2, true], 'leaving the game screen unmounts everything');
});

test('watch: a new game (a new view) is bound again and returns to the lobby state first', async () => {
  const tm = { view: mockView({ phase: 'GAME_OVER' }) }; const { stage, ctl } = mockScene(); const game = document.createElement('div'); const ui = document.getElementById('ui');
  const w = mountWatch({ ui, hud: document.createElement('div'), game, stage, ctl, tm, start() {}, stop() {}, onExit() {} }); w.show('game'); await wait(300); eq(!!gameUi(), true, 'the finished game is shown');
  const buttons = ui.querySelectorAll('.watch-btn'); buttons[buttons.length - 1].click(); await wait(20); eq([w.mode, !!gameUi()], ['text', false], 'the player flipped to text mode');
  tm.view = mockView({ phase: 'LOBBY' }); await wait(300); eq(!!gameUi(), false, 'a new lobby: the old UI is gone'); tm.view.go('ROLE_REVEAL'); await wait(300); eq([w.mode, !!gameUi(), document.querySelector('.hud-phase').textContent], ['play', true, 'Role reveal'], 'the new game switches to game mode again and gets a fresh UI');
  w.show('menu'); await flush(); eq(!!gameUi(), false, 'cleaned up');
});
