// Off-screen edge chevrons (6.6). Skeleton: flag(slot) shows a chevron with the seat number while that seat is outside the view; tapping snaps there.
// Phase 8 calls flag() when an off-screen player signs, accuses, speaks or is spotlighted.
import { el } from '../ui/dom.js';
import { polar, SEAT_R } from './seats.js';

const MARGIN = 38; // px from the screen edge

export function createIndicators({ root, rig, onTap, size = () => ({ w: window.innerWidth, h: window.innerHeight }) }) {
  const layer = el('div', 'ind-layer');
  root.appendChild(layer);
  const flagged = new Map(); // slot -> seconds left
  const nodes = new Map();

  function node(slot) {
    if (nodes.has(slot)) return nodes.get(slot);
    const b = el('button', 'ind');
    b.type = 'button';
    const arrow = el('span', 'ind-arrow');
    b.append(arrow, el('span', 'ind-num', String(slot + 1)));
    b.addEventListener('click', () => { flagged.delete(slot); b.hidden = true; if (onTap) onTap(slot); });
    layer.appendChild(b);
    const n = { b, arrow };
    nodes.set(slot, n);
    return n;
  }

  return {
    layer, nodes,
    flag(slot, secs = 2.5) { flagged.set(slot, secs); },
    clear() { flagged.clear(); nodes.forEach((n) => { n.b.hidden = true; }); },
    update(dt) {
      const { w, h } = size();
      flagged.forEach((left, slot) => {
        const n = node(slot);
        const head = polar(SEAT_R, slot, 1.3);
        if (left <= 0 || rig.inView(head, 0.92)) { // on screen (or expired): nothing to point at
          n.b.hidden = true;
          if (left <= 0) flagged.delete(slot);
          else flagged.set(slot, left - dt);
          return;
        }
        const c = rig.toCameraSpace(head);
        let ux = c.x, uy = -c.y; // screen space: y grows downward
        const len = Math.hypot(ux, uy);
        if (len < 1e-6) { ux = 1; uy = 0; } else { ux /= len; uy /= len; }
        const t = Math.min(Math.abs(ux) > 1e-6 ? (w / 2 - MARGIN) / Math.abs(ux) : Infinity, Math.abs(uy) > 1e-6 ? (h / 2 - MARGIN) / Math.abs(uy) : Infinity);
        n.b.hidden = false;
        n.b.style.left = `${w / 2 + ux * t}px`;
        n.b.style.top = `${h / 2 + uy * t}px`;
        n.arrow.style.transform = `rotate(${Math.atan2(uy, ux)}rad) translateX(30px)`;
        n.b.dataset.dir = `${ux.toFixed(2)},${uy.toFixed(2)}`;
        flagged.set(slot, left - dt);
      });
    },
  };
}
