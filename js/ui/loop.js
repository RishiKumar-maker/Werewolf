// Loop controller (Phase 10): home -> setup -> playing -> game over -> play again / menu, with no page reload.
// It owns the setup screen and the settings panel; starting and stopping a game is injected (startGame / attach / detach).
import { log } from '../core/log.js';
import { h, loadCss } from './h.js';
import { createSetup } from './setup.js';
import { createSettingsUi } from './settingsui.js';
import { applySettings } from './applysettings.js';

export function createLoop({ ui, settings, startGame, attach = () => {}, detach = () => {}, onMenu = () => {}, applyCtx = () => ({}), pause = () => {} }) {
  loadCss('flow.css');
  let state = 'home'; // home | setup | starting | playing
  let last = null; // the options of the last game, for Play Again
  let live = true;
  const layer = h('div', { class: 'fl-layer' });
  const setup = createSetup({ settings, onStart: (o) => start(o), onBack: () => leave() });
  const settingsUi = createSettingsUi({ settings, apply: (s) => applySettings(s, applyCtx()) });
  layer.append(setup.el, settingsUi.el);
  ui.appendChild(layer);

  async function start(opts) { // throws when the game cannot start; the caller shows the message
    if (state === 'starting' || !live) return;
    const before = state;
    state = 'starting';
    last = opts;
    try {
      detach(); // the previous game (UI + session), if any
      const view = await startGame(opts);
      if (!live) return;
      setup.close();
      attach(view);
      state = 'playing';
    } catch (e) {
      state = before === 'playing' ? 'setup' : before;
      log('error', 'start game', e);
      throw e;
    }
  }
  function leave() { detach(); setup.close(); state = 'home'; onMenu(); }
  const api = {
    get state() { return state; },
    get last() { return last; },
    openSetup() { state = 'setup'; setup.open(); },
    openSettings() { settingsUi.open(); },
    applyNow() { applySettings(settings.all(), applyCtx()); },
    async playAgain() { // same table size and roles, a new game
      if (!last) { api.openSetup(); return; }
      try { await start(last); } catch (e) { api.openSetup(); setup.fail(String((e && e.message) || e)); }
    },
    leave,
    hooks: { onAgain: () => api.playAgain(), onMenu: leave, onLeave: leave, openSettings: () => settingsUi.open(), pause },
    dispose() { live = false; layer.remove(); },
    setup, settingsUi,
  };
  return api;
}
