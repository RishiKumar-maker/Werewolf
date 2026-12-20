// Sign wheel (6.4): radial menu with the 9 signs; tap a slot or flick toward it. Point asks for a seat, then Confirm.
import { S } from '../data/strings.js';
import { h, clear } from './h.js';
import { icon } from './icons.js';

const STEP = 360 / 9;

export function createWheel(ctx) {
  const { pv, actions } = ctx;
  const ring = h('div', { class: 'wheel-ring' });
  const el = h('div', { class: 'wheel', hidden: true, attrs: { role: 'dialog' } }, ring);
  let isOpen = false;
  let sig = '';
  let list = [];
  let from = null;
  function choose(d) { if (!d.enabled) { ctx.toast(d.why || S.ui.noSigns); return; } close(); d.go(); }
  function build() {
    const s = `${pv.phase}|${pv.alive}|${pv.signLeft > 0}`;
    if (s === sig) return;
    sig = s;
    list = actions.signs();
    clear(ring);
    list.forEach((d, i) => ring.append(h('button', { class: `wheel-slot${d.enabled ? '' : ' off'}`, title: d.label, attrs: { style: `--a:${i * STEP}deg` }, on: { click: () => choose(d) } }, icon(d.icon), h('span', { text: d.label }))));
    ring.append(h('button', { class: 'wheel-mid', title: S.ui.close, on: { click: () => close() } }, icon('close')));
  }
  ring.addEventListener('pointerdown', (e) => { from = { x: e.clientX, y: e.clientY }; });
  ring.addEventListener('pointerup', (e) => { // a flick out of the centre picks the slot in that direction
    if (!from) return;
    const dx = e.clientX - from.x, dy = e.clientY - from.y;
    from = null;
    if (Math.hypot(dx, dy) < 40) return;
    const a = (Math.atan2(dx, -dy) * 180) / Math.PI;
    const d = list[Math.round(((a + 360) % 360) / STEP) % list.length];
    if (d) choose(d);
  });
  el.addEventListener('click', (e) => { if (e.target === el) close(); });
  function open() { if (!pv.canSign) { ctx.toast(S.ui.noSigns); return; } build(); isOpen = true; el.hidden = false; }
  function close() { isOpen = false; el.hidden = true; from = null; }
  return { el, open, close, toggle() { if (isOpen) close(); else open(); }, update() { if (isOpen) { if (!pv.canSign) close(); else build(); } }, get isOpen() { return isOpen; } };
}
