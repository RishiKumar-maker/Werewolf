// Temporary 3D scene controls (shown with ?scene=1): day/night, lightning, player count, three camera views.
// js/scene/camera.js (Phase 6) replaces the camera part.
import { S } from '../data/strings.js';
import { on } from '../core/viewport.js';
import { polar, CAM_R, CAM_Y } from '../scene/seats.js';
import { el, btn, row } from './dom.js';

const HFOV = (95 * Math.PI) / 180; // first-person horizontal FOV (6.1)

export function mountSceneDebug(root, stage, camera, params) {
  let n = params.players;
  let view = 'seat';
  const count = el('span', 'tm-lbl', String(n));
  const dayBtn = btn(S.sd.night, () => {
    stage.setNight(!stage.night);
    dayBtn.textContent = stage.night ? S.sd.day : S.sd.night;
  });

  function fit() { // vertical FOV from aspect, clamped 55..75 in seat view
    if (view !== 'seat') return;
    const v = (2 * Math.atan(Math.tan(HFOV / 2) / camera.aspect) * 180) / Math.PI;
    camera.fov = Math.min(75, Math.max(55, v));
    camera.updateProjectionMatrix();
  }
  function setView(v) {
    view = v;
    camera.up.set(0, 1, 0);
    if (v === 'seat') { camera.position.copy(polar(CAM_R, 0, CAM_Y)); camera.lookAt(0, 0.85, 0); fit(); return; }
    if (v === 'overview') { camera.position.set(0, 5.4, 6.4); camera.lookAt(0, 0.6, 0); camera.fov = 50; }
    else { camera.up.set(0, 0, -1); camera.position.set(0, 7.6, 0); camera.lookAt(0, 0, 0); camera.fov = 48; }
    camera.updateProjectionMatrix();
  }
  const players = (d) => { n = Math.min(8, Math.max(1, n + d)); count.textContent = String(n); stage.setPlayers(n); };

  const panel = el('div', 'sd-panel');
  panel.append(
    row(dayBtn, btn(S.sd.flash, () => stage.flash(1))),
    row(el('span', 'tm-lbl', S.sd.players), btn('-', () => players(-1)), count, btn('+', () => players(1))),
    row(btn(S.sd.seat, () => setView('seat')), btn(S.sd.overview, () => setView('overview')), btn(S.sd.top, () => setView('top'))),
  );
  root.appendChild(panel);
  on('resize', fit);
  stage.setPlayers(n);
  setView('seat');
  return { setView, players };
}
