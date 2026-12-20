// Temporary 3D scene controls (shown with ?scene=1): day/night, lightning, player count, your seat, camera helpers,
// selection readout. The real HUD and dock replace this in Phase 9.
import { S } from '../data/strings.js';
import { el, btn, row } from './dom.js';

export function mountSceneDebug(root, stage, ctl, params) {
  const camera = stage.camera;
  let n = params.players;
  let local = 0;
  const count = el('span', 'tm-lbl', String(n));
  const mine = el('span', 'tm-lbl', '#1');
  const status = el('div', 'tm-line sd-status');
  const last = { e: S.sd.none };
  const plate = (s) => (s === null || s === undefined ? S.sd.none : `#${s + 1}`);
  const show = () => { status.textContent = S.sd.status.replace('{h}', plate(ctl.picking.state.hover)).replace('{s}', plate(ctl.picking.state.pending)).replace('{e}', last.e); };
  const dayBtn = btn(S.sd.night, () => {
    stage.setNight(!stage.night);
    dayBtn.textContent = stage.night ? S.sd.day : S.sd.night;
  });

  function sync() {
    const slots = stage.setPlayers(n);
    if (!slots.includes(local)) local = slots[0];
    ctl.setPlayers(slots.map((slot, i) => ({ slot, name: S.botNames[i % S.botNames.length], alive: true })));
    ctl.setLocalSlot(local);
    count.textContent = String(n);
    mine.textContent = plate(local);
  }
  function view(mode) { // overview and top are free debug cameras: the look-only rig steps aside
    camera.up.set(0, 1, 0);
    if (mode === 'seat') { ctl.rig.setEnabled(true); ctl.rig.fit(); ctl.rig.center(); return; }
    ctl.rig.setEnabled(false);
    if (mode === 'overview') { camera.position.set(0, 5.4, 6.4); camera.lookAt(0, 0.6, 0); camera.fov = 50; }
    else { camera.up.set(0, 0, -1); camera.position.set(0, 7.6, 0); camera.lookAt(0, 0, 0); camera.fov = 48; }
    camera.updateProjectionMatrix();
  }
  const players = (d) => { n = Math.min(8, Math.max(1, n + d)); sync(); };
  const seat = (d) => { const s = stage.slots; local = s[(s.indexOf(local) + d + s.length) % s.length]; sync(); };
  const ping = () => {
    const others = stage.slots.filter((s) => s !== local);
    if (others.length) ctl.indicators.flag(others[Math.floor(Math.random() * others.length)], 3);
  };

  const panel = el('div', 'sd-panel');
  const body = el('div', 'sd-body');
  body.append(
    row(dayBtn, btn(S.sd.flash, () => stage.flash(1)), btn(S.sd.ping, ping)),
    row(el('span', 'tm-lbl', S.sd.players), btn('-', () => players(-1)), count, btn('+', () => players(1))),
    row(el('span', 'tm-lbl', S.sd.local), btn('<', () => seat(-1)), mine, btn('>', () => seat(1))),
    row(btn(S.sd.center, () => ctl.rig.center()), btn(S.sd.confirm, () => ctl.picking.confirm()), btn(S.sd.cancel, () => ctl.picking.cancel())),
    row(btn(S.sd.seat, () => view('seat')), btn(S.sd.overview, () => view('overview')), btn(S.sd.top, () => view('top'))),
    status,
  );
  const toggle = btn(S.sd.controls, () => { body.hidden = !body.hidden; });
  body.hidden = window.innerHeight < 500; // phones in landscape: start collapsed, the scene needs the room
  panel.append(toggle, body);
  root.appendChild(panel);

  const log = (name) => (v) => { last.e = `${name}${v === undefined || v === null ? '' : ` ${plate(v)}`}`; show(); };
  const pk = ctl.picking;
  pk.on('hover', () => show());
  pk.on('select', () => show());
  pk.on('tap', log(S.sd.tap));
  pk.on('confirm', log(S.sd.confirmed));
  pk.on('cancel', log(S.sd.cancelled));
  pk.on('tablet', log(S.sd.tablet));
  sync();
  show();
  return { view, players, seat };
}
