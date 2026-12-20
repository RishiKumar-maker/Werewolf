// The in-game UI (Phase 9): HUD + dock + tablet + sign wheel + role card over a GameView, with the full keyboard map (6.7).
import { S } from '../data/strings.js';
import { log } from '../core/log.js';
import { h, loadCss } from './h.js';
import { createPv } from './pv.js';
import { createFlow } from './flow.js';
import { createActions } from './actions.js';
import { createHud } from './hud.js';
import { createDock } from './dock.js';
import { createTablet } from './tablet.js';
import { createWheel } from './signwheel.js';
import { createRoleCard } from './rolecard.js';
import { createCards } from './cards.js';
import { createGameOver } from './gameover.js';
import { createPause } from './pausemenu.js';
import { createSettingsUi } from './settingsui.js';
import { applySettings } from './applysettings.js';
import { settings } from '../core/settings.js';
import { mountRole } from './tabs/role.js';
import { mountAction } from './tabs/action.js';
import { mountSigns } from './tabs/signs.js';
import { mountTable } from './tabs/table.js';
import { mountPhrases } from './tabs/phrases.js';
import { mountPlayers } from './tabs/players.js';
import { mountLog } from './tabs/log.js';
import { mountSeance } from './tabs/seance.js';

function centerCamera(ctl) { // the camera's own C key does the work; call it directly when the rig offers it
  const r = ctl.rig || {};
  const fn = ['center', 'recenter', 'reset'].find((n) => typeof r[n] === 'function');
  if (fn) { r[fn](); return; }
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'c' }));
  window.dispatchEvent(new KeyboardEvent('keyup', { key: 'c' }));
}

export function mountGameUi({ ui, view, stage, ctl, pv: given, onExit = () => {}, hooks = {} }) {
  loadCss('ui.css');
  loadCss('tablet.css');
  loadCss('flow.css');
  let live = true;
  const pv = given || createPv(view); // watch.js creates it early so no private event is missed
  const root = h('div', { class: 'gameui' });
  const ctx = { pv, view, stage, ctl, onExit, hooks, toast: (t) => ctx.hud.toast(t), openMenu: () => ctx.pause.open() };
  ctx.flow = createFlow({ ctl, toast: ctx.toast, getDefault: () => ctx.actions.defaultTarget() });
  ctx.actions = createActions({ pv, view, flow: ctx.flow, toast: ctx.toast });
  ctx.center = () => centerCamera(ctl);
  ctx.openTab = (id) => ctx.tablet.open(id);
  ctx.hud = createHud(ctx);
  ctx.dock = createDock(ctx);
  ctx.wheel = createWheel(ctx);
  const mods = { role: mountRole(ctx), action: mountAction(ctx), signs: mountSigns(ctx), table: mountTable(ctx), phrases: mountPhrases(ctx), players: mountPlayers(ctx), log: mountLog(ctx), seance: mountSeance(ctx) };
  ctx.tablet = createTablet(ctx, mods);
  const peek = createRoleCard(ctx, { overlay: true });
  const settingsUi = hooks.openSettings ? null : createSettingsUi({ settings, apply: (s) => applySettings(s, hooks.applyCtx ? hooks.applyCtx() : { stage, ctl }) });
  ctx.pause = createPause({ onLeave: hooks.onLeave || onExit, onSettings: hooks.openSettings || (() => settingsUi.open()), pause: hooks.pause });
  ctx.cards = createCards(ctx);
  ctx.over = createGameOver(ctx, { onAgain: hooks.onAgain, onMenu: hooks.onMenu || onExit });
  root.append(ctx.hud.el, ctx.dock.el, peek.el, ctx.wheel.el, ctx.tablet.el, ctx.cards.el, ctx.over.el, ctx.pause.el);
  if (settingsUi) root.append(settingsUi.el);
  ui.appendChild(root);

  function refresh() {
    if (!live) return;
    try {
      ctx.hud.update(); ctx.dock.update(); ctx.tablet.update(); ctx.wheel.update(); peek.update(); ctx.cards.update(); ctx.over.update();
      root.classList.toggle('tablet-open', ctx.tablet.isOpen);
      stage.table.setTabletGlow(pv.needsInput ? 1 : 0); // the 3D tablet glows when input is needed
    } catch (e) { log('error', 'game ui', e); }
  }
  pv.onChange(refresh);
  ctx.flow.onChange(refresh);
  pv.onReject((reason) => ctx.toast(S.ui.reasons[reason] || String(reason || '').replace(/_/g, ' ')));
  const tick = setInterval(refresh, 250);
  if (ctl.rig && ctl.rig.on) ctl.rig.on('down', () => { if (live && pv.mine) ctx.tablet.open(); }); // looking down at the table opens the tablet
  ctl.picking.on('tablet', () => { if (live) ctx.tablet.open(); }); // so does tapping the 3D tablet

  const typing = (e) => e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
  const onKey = (e) => {
    if (!live || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    if (k === 'Escape') { // closes the topmost thing, then clears a pending choice
      if (settingsUi && settingsUi.isOpen) settingsUi.close(); else if (ctx.pause.isOpen) ctx.pause.close(); else if (ctx.wheel.isOpen) ctx.wheel.close(); else if (ctx.tablet.isOpen) ctx.tablet.close(); else if (peek.held) peek.peek(false); else ctx.flow.cancel();
      return;
    }
    if (typing(e)) return;
    if (k === 't' || k === 'T') { ctx.tablet.toggle(); e.preventDefault(); }
    else if (k === 's' || k === 'S') { ctx.wheel.toggle(); e.preventDefault(); }
    else if (k === 'Enter') { if (ctx.flow.pending != null || ctx.flow.armed) ctx.flow.confirm(); e.preventDefault(); }
    else if (k === ' ') { if (!e.repeat) peek.peek(true); e.preventDefault(); }
  };
  const onUp = (e) => { if (e.key === ' ') peek.peek(false); };
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onUp);
  refresh();

  return {
    ctx, pv, refresh,
    dispose() {
      live = false;
      clearInterval(tick);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onUp);
      ctx.flow.dispose();
      try { stage.table.setTabletGlow(0); } catch (e) { /* the scene may be gone already */ }
      root.remove();
    },
  };
}
