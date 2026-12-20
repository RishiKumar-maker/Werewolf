// Role card (6.3): face down, hold to peek, release to hide. Face up by default while roles are revealed.
import { S } from '../data/strings.js';
import { h, clear } from './h.js';
import { icon } from './icons.js';

export function createRoleCard(ctx, { overlay = false } = {}) {
  const { pv } = ctx;
  let held = false;
  const face = h('div', { class: 'rc-face' });
  const el = h('div', { class: `rc${overlay ? ' rc-overlay' : ''}`, attrs: { role: 'img' } }, face);
  const up = () => held || (!overlay && pv.phase === 'ROLE_REVEAL');
  function update() {
    clear(face);
    const r = pv.role;
    el.classList.toggle('up', !!r && up());
    el.hidden = overlay && !held;
    if (!r) { face.append(h('p', { class: 'rc-name', text: S.ui.spectating })); return; }
    if (!up()) { face.append(icon('card', 'rc-big'), h('p', { class: 'rc-name', text: S.ui.hidden }), h('p', { class: 'rc-hint', text: S.ui.holdPeekKey })); return; }
    face.append(icon(r, 'rc-big'), h('p', { class: 'rc-name', text: S.tm.roles[r] || r }), h('p', { class: `rc-team team-${pv.team}`, text: S.tm.teams[pv.team] || '' }), h('p', { class: 'rc-desc', text: S.ui.roleDesc[r] || '' }));
  }
  function peek(b) { if (held === b) return; held = b; update(); }
  if (!overlay) {
    ['pointerdown'].forEach((t) => el.addEventListener(t, (e) => { e.preventDefault(); peek(true); }));
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((t) => el.addEventListener(t, () => peek(false)));
  }
  return { el, update, peek, get held() { return held; } };
}
