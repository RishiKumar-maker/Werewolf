// Entry point: wires core modules together.
import { S } from './data/strings.js';
import { initLog, log } from './core/log.js';
import { params } from './core/debug.js';
import { initViewport, on } from './core/viewport.js';
import { initRenderer, start, stop, setPaused, setFrameHook, getCore } from './core/renderer.js';
import { initScreens, show, onShow, setBootText, getScreen } from './core/screens.js';
import { mountTextMode } from './ui/textmode.js';
import { loadAssets } from './scene/assets.js';
import { createStage } from './scene/stage.js';
import { createControls } from './scene/controls.js';
import { mountSceneDebug } from './ui/scenedebug.js';
import { mountAvatarDebug } from './ui/avatardebug.js';
import { wireGame } from './ui/boot.js';
import { settings } from './core/settings.js';
import { createLobby } from './ui/lobby.js';
import { createMenu } from './ui/menu.js';
import { createSfx } from './audio/sfx.js';
import { bindUi, bindCues, bindView, bindScreens, bindTablet } from './audio/hooks.js';
import { mountSfxLog } from './ui/sfxlog.js';
import { createBackdrop } from './ui/menubackdrop.js';
import { createHowTo } from './ui/howto.js';
import { createQuality } from './scene/tiers.js';
import { mountPerf } from './ui/perf.js';
import { createPeerTransport } from './net/transport.js';
import { loadEngineApi } from './net/host.js';
import { loadBotFactory } from './net/bots.js';
import { seatSlots } from './engine/draw.js';

async function boot() {
  initLog();
  document.title = S.title;
  const ui = document.getElementById('ui');
  initScreens(ui);
  show('boot');
  on('portrait', setPaused);
  const tm = mountTextMode(getScreen('game'), params, () => show('menu'));
  const legacy = new URLSearchParams(location.search).has('tm'); // ?tm=1 keeps the old text-mode lobby instead of the solo setup screen
  let wired = null; // set once the stage exists; until then (or if it failed) only ?scene=1 runs the loop
  let joinCode = ''; // ?join=CODE opens the join dialog with the code filled in
  let lobby = null;
  let menu = null; // the Phase 14 menu: its backdrop moves the camera after the controls have updated it
  onShow((name) => {
    if (wired) { wired.onShow(name); return; }
    if (name === 'game') tm.open(); else tm.close();
    if (name === 'scene') start(); else stop();
  });
  initViewport();
  if (!initRenderer(document.getElementById('game'))) {
    setBootText(S.errNoWebgl);
    return;
  }
  try { // a scene problem must not take the text-mode game down with it
    const stage = createStage(getCore(), await loadAssets());
    const hud = document.createElement('div'); // holds the off-screen chevrons; shown with the 3D view
    hud.className = 'hud3d';
    hud.hidden = true;
    ui.appendChild(hud);
    const ctl = createControls({ stage, canvas: document.getElementById('game'), root: hud });
    setFrameHook((dt) => { stage.update(dt); ctl.update(dt); if (menu) menu.update(dt); });
    mountSceneDebug(getScreen('scene'), stage, ctl, params);
    mountAvatarDebug(getScreen('scene'), stage);
    let quality = null; // quality tiers, dust, wisps, bloom (Phase 13); a failure here must not stop the game
    try { quality = createQuality({ core: getCore(), stage, settings, params }); } catch (e) { log('error', 'quality', e); }
    wired = wireGame({ ui, hud, game: getScreen('game'), stage, ctl, tm, start, stop, show, getCore, params, settings, legacy });
    const q = new URLSearchParams(location.search);
    if (quality && q.has('perf')) mountPerf({ ui, quality, stage });
    lobby = createLobby({ ui, game: getScreen('game'), stage, ctl, start, stop, show, settings, net: createPeerTransport(), loadApi: loadEngineApi, loadBots: loadBotFactory, seatSlots, adopt: wired.adopt, leave: () => wired.loop.leave() });
    wired.setGuard(lobby.active);
    try { // sound hooks (Phase 15): the engine is silent until sound files are listed in assets/sounds/manifest.json
      const sfx = createSfx({ getMuted: () => !!settings.get('mute') });
      let offView = () => {};
      on('firsttap', () => sfx.unlock());
      bindUi(document, sfx);
      bindCues(stage, sfx);
      wired.listen(bindScreens(sfx));
      wired.onView((view) => { offView(); offView = bindView(view, sfx); bindTablet(document, sfx); });
      if (new URLSearchParams(location.search).has('sfx')) mountSfxLog({ ui, sfx });
      if (params.debug) window.__sfx = sfx;
    } catch (e) { log('error', 'sound hooks', e); }
    try { // the designed menu replaces the placeholder menu and the gear
      const reduced = () => !!settings.get('reducedMotion');
      const backdrop = createBackdrop({ core: getCore(), stage, ctl, start, stop, reduced });
      menu = createMenu({ screen: getScreen('menu'), backdrop, howto: createHowTo({ ui, reduced }), actions: { solo: () => show('game'), host: () => lobby.openHost(), join: () => lobby.openJoin(''), settings: () => wired.loop.openSettings() } });
      wired.listen(menu.before);
      wired.listen(menu.after, true);
      wired.gear.remove();
    } catch (e) { log('error', 'menu', e); menu = null; } // the old menu and the gear stay if this fails
    if (q.get('join')) joinCode = q.get('join');
    if (params.debug) { window.__core = getCore(); window.__stage = stage; window.__ctl = ctl; window.__lobby = lobby; window.__quality = quality; window.__menu = menu; }
  } catch (e) { log('error', 'stage', e); }
  log('info', 'boot ok', params);
  show(params.scene ? 'scene' : 'menu');
  if (joinCode && lobby && !params.scene) lobby.openJoin(joinCode);
}

boot().catch((e) => {
  log('error', 'boot failed', e);
  try { setBootText(S.errGeneric); show('boot'); } catch (e2) { /* nothing else to do */ }
});
