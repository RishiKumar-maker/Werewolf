// Phase 14: the live 3D backdrop behind the menu: an empty candlelit table in the rain, the camera drifting slowly around it.
// Entering saves the camera and hides the avatars; leaving restores both, so the game or lobby that follows starts clean.
import { log } from '../core/log.js';

const R = 3.9; // camera orbit radius (the seats are at 2.45, the walls at 5)
const Y = 2.0;
const SPEED = 0.06; // radians per second: a full turn in about 105s

export function createBackdrop({ core, stage, ctl, start, stop, reduced = () => false, rand = Math.random }) {
  let on = false;
  let t = 0;
  let nextBolt = 0;
  let saved = null;
  const call = (fn) => { try { fn(); } catch (e) { log('error', 'menu backdrop', e); } };
  const avatars = (v) => call(() => { if (stage.avatars && stage.avatars.group) stage.avatars.group.visible = v; });
  return {
    active: () => on,
    enter() {
      if (on) return;
      on = true;
      t = 0;
      nextBolt = 8 + rand() * 10;
      const c = core.camera;
      saved = { p: c.position.clone(), q: c.quaternion.clone() };
      call(() => { if (stage.reset) stage.reset(); });
      call(() => stage.setPlayers(8)); // eight empty chairs, eight lit candles
      call(() => stage.setNight(true, true)); // moonlight, rain on the windows
      call(() => ctl.setPlayers([])); // no nameplates
      avatars(false);
      start();
      this.update(0);
    },
    exit() {
      if (!on) return;
      on = false;
      stop();
      if (saved) { core.camera.position.copy(saved.p); core.camera.quaternion.copy(saved.q); saved = null; }
      avatars(true);
    },
    update(dt) {
      if (!on) return;
      const calm = reduced(); // reduced motion: one fixed view, no lightning
      if (!calm) t += dt;
      const a = calm ? 0.6 : t * SPEED;
      const c = core.camera;
      c.position.set(Math.sin(a) * R, Y + (calm ? 0 : Math.sin(t * 0.21) * 0.12), Math.cos(a) * R);
      c.lookAt(0, 0.95, 0);
      if (!calm && t >= nextBolt) {
        nextBolt = t + 12 + rand() * 14;
        call(() => { if (stage.fx && stage.fx.lightning) stage.fx.lightning(); });
      }
    },
  };
}
