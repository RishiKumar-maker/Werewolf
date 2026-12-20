// Debug panel (debug=1): role, reveal, skip/force phase, speed, seed, bots, diagnostics, simulate.
import { S } from '../data/strings.js';
import { ROLE_NAMES } from '../data/roles.js';
import { getLog } from '../core/log.js';
import { simulate } from '../session/sim.js';
import { el, btn, row, select } from './dom.js';

export function mountDebugPanel(app, params) {
  const toggle = btn(S.dbg.title, () => { panel.hidden = !panel.hidden; }, 'btn btn-sm dbg-toggle');
  const panel = el('div', 'dbg-panel');
  panel.hidden = true;
  const live = () => app.session && app.session.engine;
  const role = select(ROLE_NAMES.map((r) => [r, S.tm.roles[r]]));
  const reveal = el('input');
  reveal.type = 'checkbox';
  reveal.checked = !!params.reveal;
  reveal.addEventListener('change', () => app.setReveal(reveal.checked));
  const seed = el('input', 'tm-in');
  seed.type = 'number';
  seed.placeholder = S.dbg.seed;
  const botCount = el('span', 'tm-lbl');
  const status = el('div', 'tm-line');
  const out = el('textarea', 'tm-in dbg-out');
  out.readOnly = true;
  out.hidden = true;

  const refreshBots = () => { botCount.textContent = app.session ? String(app.session.botCount) : ''; };
  function bots(delta) {
    const s = app.session;
    if (!s) return;
    if (s.started) app.restart({ botCount: Math.max(0, Math.min(7, s.botCount + delta)) });
    else { if (delta > 0) s.addBot(); else s.removeBot(); app.showLobby(); }
    refreshBots();
  }
  function diagnostics() {
    const s = app.session;
    return JSON.stringify({
      time: new Date().toISOString(), params, seed: s ? s.seed : null,
      device: { ua: navigator.userAgent, w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio, touch: 'ontouchstart' in window },
      log: getLog(), errors: s ? s.errors : [], state: live() ? s.engine.debugState() : null,
    }, null, 1);
  }
  async function copy() {
    out.value = diagnostics();
    try { await navigator.clipboard.writeText(out.value); status.textContent = S.dbg.copied; out.hidden = true; }
    catch (e) { status.textContent = S.dbg.manual; out.hidden = false; out.select(); }
  }
  function runSim() {
    status.textContent = S.dbg.simBusy;
    setTimeout(() => { out.value = JSON.stringify(simulate(20), null, 1); out.hidden = false; status.textContent = ''; }, 30);
  }
  const speedBtns = [1, 2, 4].map((n) => btn(`x${n}`, () => { if (app.session) app.session.setSpeed(n); }));

  panel.append(
    el('div', 'tm-h', S.dbg.title),
    row(el('span', 'tm-lbl', S.dbg.role), role, btn(S.dbg.set, () => {
      const s = app.session;
      if (live()) s.engine.debug.setRole(s.humanId, role.value); else if (s) s.setForceRole(role.value);
    })),
    row(reveal, el('span', 'tm-lbl', S.dbg.reveal)),
    row(btn(S.dbg.skip, () => live() && app.session.engine.debug.skip()),
      btn(S.dbg.night, () => live() && app.session.engine.debug.force('NIGHT')),
      btn(S.dbg.day, () => live() && app.session.engine.debug.force('DISCUSSION'))),
    row(el('span', 'tm-lbl', S.dbg.speed), ...speedBtns),
    row(seed, btn(S.dbg.restart, () => app.restart({ seed: seed.value === '' ? undefined : Number(seed.value) }))),
    row(el('span', 'tm-lbl', S.dbg.bots), btn(S.dbg.minus, () => bots(-1)), botCount, btn(S.dbg.plus, () => bots(1))),
    row(btn(S.dbg.copy, copy), btn(S.dbg.sim, runSim)),
    status, out,
  );
  document.body.append(toggle, panel);
  return {
    show() { toggle.hidden = false; refreshBots(); },
    hide() { toggle.hidden = true; panel.hidden = true; },
    refresh: refreshBots,
  };
}
