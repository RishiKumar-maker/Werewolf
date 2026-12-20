// Phase 14: How to Play. Swipeable cards (CSS scroll snap, so a finger or a trackpad just works) plus arrows, dots and keys:
// the goal, the night and day cycle, the signs, and every role with its power (texts from strings.js, powers from S.ui.roleDesc).
import { S } from '../data/strings.js';
import { h, loadCss } from './h.js';

const T = S.howto;
const EVIL = ['Killer', 'Poisoner', 'Accomplice'];
const GROUPS = [
  [T.rolesA, ['Killer', 'Poisoner', 'Accomplice', 'Stalker']],
  [T.rolesB, ['Detective', 'Medium', 'Doctor', 'Bodyguard']],
  [T.rolesC, ['Sheriff', 'Butler', 'Civilian']],
];
const team = (r) => (EVIL.includes(r) ? 'evil' : r === 'Stalker' ? 'neutral' : 'good');
const txt = (tag, cls, text) => h(tag, { class: cls, text });
const fill = (s, v) => Object.entries(v).reduce((t, [k, x]) => t.replace(`{${k}}`, String(x)), s);
const card = (title, ...kids) => h('section', { class: 'ht-card', attrs: { 'aria-label': title } }, txt('h3', 'ht-h', title), ...kids);

function cards() {
  const out = [
    card(T.goalTitle, ...T.goal.map((l) => txt('p', 'ht-p', l))),
    card(T.cycleTitle, h('ol', { class: 'ht-steps' }, ...T.cycle.map(([n, d]) => h('li', {}, txt('b', '', n), txt('span', '', ` ${d}`))))),
    card(T.signsTitle, txt('p', 'ht-p', T.signsIntro), h('div', { class: 'ht-signs' }, ...T.signs.map(([n, d]) => h('div', { class: 'ht-sign' }, txt('b', '', n), txt('span', '', d))))),
  ];
  GROUPS.forEach(([title, roles]) => out.push(card(title, ...roles.map((r) => h('div', { class: 'ht-role' }, h('div', {}, txt('b', '', S.tm.roles[r]), txt('span', `ht-team ${team(r)}`, S.tm.teams[team(r)])), txt('span', 'ht-desc', S.ui.roleDesc[r]))))));
  return out;
}

export function createHowTo({ ui, reduced = () => false }) {
  loadCss('flow.css');
  loadCss('menu.css');
  const pages = cards();
  const track = h('div', { class: 'ht-track', attrs: { tabindex: '0', 'aria-label': T.title } }, ...pages);
  const dots = pages.map(() => h('span', { class: 'ht-dot' }));
  const label = h('span', { class: 'ht-page', attrs: { 'aria-live': 'polite' } });
  const btn = (text, cls, fn) => h('button', { class: `fl-btn ${cls}`.trim(), type: 'button', text, on: { click: fn } });
  const prev = btn('<', 'ht-nav', () => go(index() - 1));
  const next = btn('>', 'ht-nav', () => go(index() + 1));
  prev.title = T.prev; prev.setAttribute('aria-label', T.prev);
  next.title = T.next; next.setAttribute('aria-label', T.next);
  const closeBtn = btn(T.close, '', () => close());
  const panel = h('div', { class: 'fl-card ht-panel' }, h('div', { class: 'ht-top' }, txt('h2', 'fl-title', T.title), label, closeBtn), track, h('div', { class: 'ht-foot' }, prev, h('div', { class: 'ht-dots' }, ...dots), next));
  const el = h('div', { class: 'fl-overlay ht-overlay', hidden: true }, panel);
  ui.appendChild(el);
  const index = () => Math.max(0, Math.min(pages.length - 1, Math.round(track.scrollLeft / (track.clientWidth || 1))));
  function mark() {
    const i = index();
    dots.forEach((d, k) => d.classList.toggle('on', k === i));
    label.textContent = fill(T.page, { n: i + 1, m: pages.length });
    prev.disabled = i === 0;
    next.disabled = i === pages.length - 1;
  }
  function go(i, instant = false) {
    const k = Math.max(0, Math.min(pages.length - 1, i));
    track.scrollTo({ left: k * track.clientWidth, behavior: instant || reduced() ? 'auto' : 'smooth' });
    mark();
  }
  function close() { el.hidden = true; }
  track.addEventListener('scroll', mark, { passive: true });
  track.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'ArrowRight') { e.preventDefault(); go(index() + 1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); go(index() - 1); } else if (e.key === 'Escape') close();
  });
  el.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  return {
    el, track, pages, close, go, index,
    open() { el.hidden = false; go(0, true); mark(); try { closeBtn.focus(); } catch (e) { /* focus is a convenience */ } },
  };
}
