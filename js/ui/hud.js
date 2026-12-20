// HUD (6.3): top bar (menu, role icon, phase, counter, timer), a prompt/toast line, and the collapsible player strip on the left edge.
import { S } from '../data/strings.js';
import { h, clear } from './h.js';
import { icon, seatChip } from './icons.js';
import { fmt } from './pv.js';

const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function createHud(ctx) {
  const { pv, flow } = ctx;
  let toastText = '';
  let toastUntil = 0;
  let open = false;
  let sig = '';
  const role = h('button', { class: 'hud-btn hud-role', on: { click: () => ctx.openTab('role') } });
  const phase = h('span', { class: 'hud-phase' });
  const count = h('span', { class: 'hud-count' });
  const timer = h('span', { class: 'hud-timer' });
  const top = h('div', { class: 'hud-top' }, h('button', { class: 'hud-btn', title: S.ui.menu, on: { click: () => ctx.openMenu() } }, icon('menu')), role, phase, count, timer);
  const msg = h('div', { class: 'hud-msg', hidden: true });
  const strip = h('div', { class: 'strip' });
  const el = h('div', { class: 'hud' }, top, msg, strip);

  function message() { // toast > armed prompt > pending seat > waiting status
    if (Date.now() < toastUntil) return toastText;
    const p = flow.pending;
    if (flow.armed) return p == null ? fmt(S.ui.prompt, { action: flow.armed.label }) : fmt(S.ui.pending, { name: pv.nameOf(pv.idOfSlot(p)) });
    if (p != null) return fmt(S.ui.pending, { name: pv.nameOf(pv.idOfSlot(p)) });
    if (!pv.mine) return S.ui.spectating;
    if (!pv.alive) return S.tm.deadNote;
    if (pv.submitted) return pv.phase === 'VOTE' ? S.ui.voted : pv.phase === 'NIGHT' ? S.ui.done : S.ui.waiting;
    return '';
  }
  function buildStrip() {
    clear(strip);
    strip.append(h('button', { class: 'strip-toggle', title: S.tm.players, on: { click: () => { open = !open; sig = ''; update(); } } }, icon('users')));
    const nom = pv.nominees.filter((n) => n.confirmed).map((n) => n.id);
    pv.players.forEach((p) => {
      const flags = [p.alive === false ? S.tm.flags.dead : '', nom.includes(p.id) ? S.tm.flags.nominee : '', pv.defenseId === p.id ? S.tm.flags.defense : '', pv.phase === 'VOTE' && pv.votedIds.includes(p.id) ? S.tm.flags.voted : ''].filter(Boolean).join(', ');
      strip.append(h('button', { class: `strip-row${p.alive === false ? ' dead' : ''}${p.id === pv.me ? ' me' : ''}`, title: `#${p.seat + 1} ${p.name}`, on: { click: () => flow.select(p.seat) } },
        seatChip(p.seat, p.alive !== false), open ? h('span', { class: 'strip-name' }, p.name + (p.id === pv.me ? ` (${S.tm.youTag})` : ''), flags ? h('small', { text: flags }) : null) : null));
    });
    strip.classList.toggle('open', open);
  }
  function update() {
    const night = pv.phase === 'NIGHT';
    phase.textContent = S.tm.phases[pv.phase] || pv.phase;
    count.textContent = pv.day > 0 && !['LOBBY', 'ROLE_REVEAL', 'GAME_OVER'].includes(pv.phase) ? fmt(night ? S.ui.night : S.ui.dayN, { n: pv.day }) : '';
    timer.textContent = pv.left == null ? '' : mmss(pv.left);
    clear(role);
    role.hidden = !pv.role;
    if (pv.role) { role.append(icon(pv.role)); role.title = `${S.ui.role}: ${S.tm.roles[pv.role] || pv.role}`; }
    const m = message();
    msg.hidden = !m;
    msg.textContent = m;
    const s = [pv.players.map((p) => `${p.id}${p.seat}${p.alive}`).join(), pv.nominees.map((n) => `${n.id}${n.confirmed}`).join(), pv.defenseId, pv.phase === 'VOTE' ? pv.votedIds.join() : '', open].join('|');
    if (s !== sig) { sig = s; buildStrip(); }
  }
  return { el, update, toast(text) { if (text === toastText && Date.now() < toastUntil) return; toastText = text; toastUntil = Date.now() + 3000; update(); setTimeout(update, 3100); } };
}
