// Glue: shows the 3D scene behind the temporary text-mode game screen, binds it to the running game (Phase 8) and, in "game" mode,
// mounts the real in-game UI (Phase 9). A game that starts switches to "game" mode by itself; the View button flips back to text.
import { S } from '../data/strings.js';
import { log } from '../core/log.js';
import { createBinding } from '../scene/bind.js';
import { btn } from './dom.js';
import { createPv } from './pv.js';
import { mountGameUi } from './game.js';

const MODES = ['text', 'split', 'play']; // text = text mode only, split = 3D with the small text panels, play = 3D with the real HUD and tablet

export function mountWatch({ ui, hud, game, stage, ctl, tm, start, stop, onExit, hooks = {}, applyCtx }) {
  let cur = '';
  let mode = 'text';
  let running = false;
  let bound = null;
  let binding = null;
  let pv = null;
  let gameUi = null;
  let started = false; // this view already left the lobby once (and switched to game mode)
  let forced = null; // a view the loop handed over (Phase 10); it wins over whatever text mode exposes
  let timer = 0;
  const button = btn('', () => { mode = MODES[(MODES.indexOf(mode) + 1) % MODES.length]; sync(); });
  button.classList.add('watch-btn');
  button.hidden = true;
  ui.appendChild(button);

  function viewOf() { // the running game's GameView: text mode may expose it (view / getView() / session.view), or window.__game.view (debug=1)
    try {
      const pick = (x) => (typeof x === 'function' ? x.call(tm) : x);
      return forced || pick(tm.view) || pick(tm.getView) || (tm.session && tm.session.view) || (window.__game && window.__game.view) || null;
    } catch (e) { return null; }
  }
  function unmountUi() { if (gameUi) { try { gameUi.dispose(); } catch (e) { log('error', 'ui dispose', e); } gameUi = null; } game.classList.remove('view3d-only'); }
  function check() {
    const v = viewOf();
    if (v !== bound) {
      try { if (binding) binding.dispose(); } catch (e) { log('error', 'unbind', e); }
      unmountUi();
      bound = v;
      binding = null;
      pv = null;
      started = false;
      if (v) {
        try { binding = createBinding({ view: v, stage, ctl }); pv = createPv(v); } catch (e) { log('error', 'bind failed', e); }
      }
    }
    const phase = bound && bound.state && bound.state.phase;
    if (bound && phase && phase !== 'LOBBY' && !started) { started = true; if (mode !== 'play') { mode = 'play'; sync(); return; } }
    const playing = mode === 'play' && !!bound && !!phase && phase !== 'LOBBY' && !!pv;
    if (playing && !gameUi) { try { gameUi = mountGameUi({ ui, view: bound, stage, ctl, pv, onExit, hooks: { ...hooks, applyCtx } }); game.classList.add('view3d-only'); } catch (e) { log('error', 'game ui failed', e); } }
    if (!playing && gameUi) { unmountUi(); game.classList.remove('view3d-only'); }
  }
  function sync() {
    const want = cur === 'scene' || (cur === 'game' && mode !== 'text');
    game.classList.toggle('view3d', cur === 'game' && mode !== 'text');
    if (mode !== 'play') game.classList.remove('view3d-only');
    hud.hidden = !want; // the layer that holds the off-screen chevrons
    button.hidden = cur !== 'game';
    button.textContent = S.watch.label.replace('{mode}', S.watch[mode]);
    if (want !== running) { running = want; if (want) start(); else stop(); }
    if (cur === 'game' && !timer) timer = setInterval(check, 150);
    if (cur !== 'game') { if (timer) { clearInterval(timer); timer = 0; } unmountUi(); game.classList.remove('view3d-only'); }
    if (cur === 'game') check();
  }
  return {
    show(name) { cur = name; sync(); },
    useView(v) { forced = v || null; if (v) mode = 'play'; if (cur === 'game') sync(); }, // the loop hands over (or removes) the running game
    get mode() { return mode; },
  };
}
