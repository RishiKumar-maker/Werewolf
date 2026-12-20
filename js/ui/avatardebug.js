// Temporary avatar test panel (?scene=1): play any of the 13 clips on one or all seats, aim point/shoot, night/dead poses, bubbles, ray.
import { S } from '../data/strings.js';
import { CLIP_NAMES } from '../scene/anim.js';
import { createPointRay } from '../scene/pointray.js';
import { el, btn, row, select } from './dom.js';

export function mountAvatarDebug(root, stage) {
  const seats = [...Array(8).keys()].map((s) => [String(s), `#${s + 1}`]);
  const seatSel = select(seats);
  const targetSel = select(seats);
  targetSel.value = '4';
  const all = el('input');
  all.type = 'checkbox';
  const ray = el('input');
  ray.type = 'checkbox';
  const info = el('div', 'tm-line sd-status');
  const pr = createPointRay(stage.scene);
  const one = () => Number(seatSel.value);
  const aim = (slot) => { const t = Number(targetSel.value); return t === slot ? (slot + 1) % 8 : t; };
  const each = (fn) => (all.checked ? stage.slots : [one()]).forEach(fn);
  const show = () => { const a = stage.avatars.get(one()); info.textContent = `${S.ad.seat} ${one() + 1}: ${a.name}${a.held ? ' (held)' : ''} | ${a.kind === 'glb' ? S.ad.model : S.ad.procedural}`; };

  const voteDemo = () => { // covered tokens appear, then everyone votes: odd seats for the target, every fourth skips
    const v = stage.votes;
    const slots = stage.slots;
    v.clear();
    v.cover(slots);
    stage.fx.after(1.5, () => v.reveal({ votes: slots.map((s, i) => ({ voter: s, target: i % 4 === 3 ? -1 : i % 2 ? (slots.includes(Number(targetSel.value)) ? Number(targetSel.value) : slots[1]) : slots[0] })) }));
  };
  const clipBtns = CLIP_NAMES.map((n) => btn(S.ad.clips[n], () => {
    each((s) => { stage.avatars.get(s).play(n, { target: aim(s) }); });
    show();
  }));
  const body = el('div', 'sd-body');
  body.append(
    row(el('span', 'tm-lbl', S.ad.seat), seatSel, el('span', 'tm-lbl', S.ad.target), targetSel, all, el('span', 'tm-lbl', S.ad.all)),
    row(...clipBtns),
    row(btn(S.ad.night, () => stage.slots.forEach((s) => stage.avatars.get(s).play('headsDown'))), btn(S.ad.day, () => stage.slots.forEach((s) => stage.avatars.get(s).release()))),
    row(btn(S.ad.dead, () => each((s) => stage.setDead(s, true))), btn(S.ad.revive, () => each((s) => stage.setDead(s, false)))),
    row(btn(S.ad.bubble, () => each((s) => stage.bubbles.show(s, { sign: 'point', target: aim(s) }))), ray, el('span', 'tm-lbl', S.ad.ray)),
    row(btn(S.ad.pointDemo, () => each((s) => { stage.avatars.get(s).play('point', { target: aim(s) }); stage.fx.pointRay(s, aim(s)); })), btn(S.ad.shotDemo, () => stage.fx.shot(one(), aim(one()))), btn(S.ad.slamDemo, () => stage.fx.slam())),
    row(btn(S.ad.voteDemo, voteDemo)),
    info,
  );
  const toggle = btn(S.ad.title, () => { body.hidden = !body.hidden; });
  body.hidden = window.innerHeight < 500;
  const panel = el('div', 'ad-panel');
  panel.append(toggle, body);
  root.appendChild(panel);

  stage.onUpdate(() => { // draw the aimed ray while the selected seat is pointing or shooting
    const a = stage.avatars.get(one());
    if (ray.checked && (a.name === 'point' || a.name === 'shoot') && a.group.visible) pr.show(a.pointRay()); else pr.hide();
    if (!body.hidden) show();
  });
  return { play: (n, slot = one()) => stage.avatars.get(slot).play(n, { target: aim(slot) }) };
}
