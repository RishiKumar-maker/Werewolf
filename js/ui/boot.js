// Glue between the boot sequence and the game loop (Phase 10): Start opens the solo setup, games are handed to the 3D view,
// a settings gear sits on the menu, saved settings are applied at boot. Everything is passed in, so it is testable without WebGL.
import { S } from '../data/strings.js';
import { startLocalGame } from '../session/start.js';
import { mountWatch } from './watch.js';
import { createLoop } from './loop.js';
import { icon } from './icons.js';
import { h } from './h.js';

const num = (v) => (Number.isFinite(v) ? v : undefined);

export function wireGame({ ui, hud, game, stage, ctl, tm, start, stop, show, getCore, params = {}, settings, legacy = false, begin = startLocalGame }) {
  const hooks = {}; // the loop's hooks, read by the game UI when it mounts
  const applyCtx = () => ({ stage, ctl, core: getCore() });
  const watch = mountWatch({ ui, hud, game, stage, ctl, tm, start, stop, onExit: () => show('menu'), hooks, applyCtx });
  let current = null; // the running local session
  let guard = () => false; // true while the multiplayer lobby owns the game screen (Phase 12)
  const listeners = []; // extra screen-change listeners, called before the screen changes (Phase 12 lobby, Phase 14 menu leaving)
  const viewListeners = []; // called with every game view once its UI is mounted (the sound hooks, Phase 15)
  const late = []; // and these after watch.show(), so they can start the renderer again (the menu backdrop)
  const loop = createLoop({
    ui, settings, applyCtx,
    startGame: async (o) => { current = await begin({ ...o, seed: num(params.seed), speed: num(params.speed) }); return current.view; },
    attach: (view) => { watch.useView(view); viewListeners.forEach((f) => f(view)); },
    detach: () => { watch.useView(null); if (current) { current.dispose(); current = null; } },
    onMenu: () => show('menu'),
    pause: (b) => { if (current) current.pause(b); },
  });
  Object.assign(hooks, loop.hooks);
  hooks.onAgain = () => (current && current.again ? current.again() : loop.playAgain()); // a network game restarts through its host
  loop.applyNow(); // saved UI scale, reduced motion, quality
  const gear = h('button', { class: 'fl-gear', type: 'button', title: S.flow.settings, hidden: true, on: { click: () => loop.openSettings() } }, icon('settings'));
  ui.appendChild(gear);
  function adopt(handle) { // a game that was started elsewhere (the network panel): { view, dispose(), pause(b), again(), net: true }
    watch.useView(null);
    if (current) current.dispose();
    current = handle;
    show('game');
    watch.useView(handle.view);
    viewListeners.forEach((f) => f(handle.view));
  }
  return {
    watch, loop, gear, adopt,
    setGuard(fn) { guard = fn; },
    onView(fn) { viewListeners.push(fn); },
    listen(fn, after = false) { (after ? late : listeners).push(fn); },
    onShow(name) { // called on every screen change
      listeners.forEach((f) => f(name));
      if (name === 'game') { if (guard()) { /* the lobby is showing */ } else if (legacy) tm.open(); else if (!(current && current.net)) loop.openSetup(); } else tm.close(); // ?tm=1 keeps the old text-mode lobby; a network game skips the solo setup
      gear.hidden = name !== 'menu';
      watch.show(name);
      late.forEach((f) => f(name));
    },
  };
}
