// Temporary text-mode: buttons for every intent the player may send right now.
import { S } from '../data/strings.js';
import { SIGNS } from '../data/signs.js';
import { PHRASES, GHOST_PHRASES } from '../data/phrases.js';
import { el, btn, row, select } from './dom.js';

const NIGHT_POWERS = ['kill', 'poison', 'protect', 'guard', 'check', 'watch', 'master', 'decoy'];
const SIGN_PHASES = ['DISCUSSION', 'ACCUSATION', 'DEFENSE', 'VOTE'];

function intentFor(power, target) {
  if (NIGHT_POWERS.includes(power)) return { type: 'night', power, target };
  if (power === 'agree' || power === 'endDefense') return { type: power };
  return { type: power, target }; // shoot, accuse, vote
}
function section(label) {
  const d = el('div', 'tm-sec');
  d.appendChild(el('div', 'tm-h', label));
  return d;
}

function talkPanels(view, state, root, targets) {
  const send = (i) => view.send(i);
  const id = view.me.id;
  const signs = section(S.tm.signs);
  const r = row();
  SIGNS.filter((s) => !s.target).forEach((s) => r.appendChild(btn(S.tm.signs[s.id], () => send({ type: 'sign', sign: s.id }))));
  const pt = select(targets);
  r.append(pt, btn(S.tm.point, () => send({ type: 'sign', sign: 'point', target: pt.value })));
  signs.appendChild(r);
  root.appendChild(signs);
  const talk = ['DISCUSSION', 'ACCUSATION'].includes(state.phase) || (state.phase === 'DEFENSE' && state.defenseId === id);
  if (!talk) return;
  const ph = section(S.tm.phrases);
  const pick = select(PHRASES.map((p) => [p.id, S.phrases[p.id]]));
  const who = select(targets);
  const input = el('input', 'tm-in');
  input.maxLength = 80;
  input.placeholder = S.tm.typeHere;
  ph.appendChild(row(pick, who, btn(S.tm.say, () => {
    const def = PHRASES.find((p) => p.id === pick.value);
    send({ type: 'phrase', id: pick.value, target: def.target ? who.value : undefined });
  })));
  ph.appendChild(row(input, btn(S.tm.send, () => { send({ type: 'text', msg: input.value }); input.value = ''; })));
  root.appendChild(ph);
}

export function buildActions(view, state, nameOf) {
  const root = el('div', 'tm-actions');
  const id = view.me.id;
  const me = state.players.find((p) => p.id === id);
  const priv = state.private;
  const send = (i) => view.send(i);
  const targets = state.players.filter((p) => p.alive && p.id !== id).map((p) => [p.id, p.name]);
  if (!me || state.phase === 'GAME_OVER' || state.phase === 'LOBBY') return root;
  if (!me.alive) {
    const g = section(S.tm.whisper);
    g.appendChild(el('div', 'tm-line', S.tm.deadNote));
    const pick = select(GHOST_PHRASES.map((p) => [p.id, S.ghostPhrases[p.id]]));
    const who = select(targets);
    g.appendChild(row(pick, who, btn(S.tm.whisper, () => {
      const def = GHOST_PHRASES.find((p) => p.id === pick.value);
      send({ type: 'ghost', id: pick.value, target: def.target ? who.value : undefined });
    })));
    root.appendChild(g);
    return root;
  }
  const main = section(S.tm.actions);
  let count = 0;
  const add = (node) => { main.appendChild(node); count += 1; };
  if (state.phase === 'ROLE_REVEAL' && !priv.ready) add(row(btn(S.tm.ready, () => send({ type: 'ready' }))));
  if (state.phase === 'DISCUSSION' && !priv.ready) add(row(btn(S.tm.readyToAccuse, () => send({ type: 'readyToAccuse' }))));
  priv.allowed.forEach((a) => {
    const r = row();
    if (a.targets.length) r.appendChild(el('span', 'tm-lbl', `${S.tm.powers[a.power] || a.power}:`));
    else r.appendChild(btn(S.tm.powers[a.power] || a.power, () => send(intentFor(a.power, null))));
    a.targets.forEach((t) => r.appendChild(btn(t === 'skip' ? S.tm.skip : nameOf(t), () => send(intentFor(a.power, t)))));
    add(r);
  });
  if (state.phase === 'NIGHT' && priv.allowed.length) add(row(btn(S.tm.rest, () => send({ type: 'night', power: 'rest', target: null }))));
  if (!count) main.appendChild(el('div', 'tm-line', S.tm.idle));
  root.appendChild(main);
  if (SIGN_PHASES.includes(state.phase)) talkPanels(view, state, root, targets);
  return root;
}
