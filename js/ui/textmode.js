// Temporary text-mode game screen (replaced by the 3D scene and HUD in later phases). Lobby -> game -> game over.
import { S } from '../data/strings.js';
import { createLocalSession } from '../session/local.js';
import { simulate } from '../session/sim.js';
import { el, btn, row } from './dom.js';
import { eventLine } from './tmlog.js';
import { buildActions } from './tmactions.js';
import { mountDebugPanel } from './debugpanel.js';

const LOG_EVENTS = ['phase', 'sign', 'phrase', 'text', 'nomination', 'nominationConfirmed', 'voted', 'voteReveal',
  'death', 'shot', 'private', 'reject', 'gameOver'];
const MAX_LOG = 200;

export function mountTextMode(root, params, onExit) {
  let session = null;
  let view = null;
  let subs = [];
  let clock = 0;
  let actSig = '';
  let reveal = !!params.reveal;
  let panel = null;
  const ui = {};

  const nameOf = (id) => {
    const list = view && view.state ? view.state.players : (session ? session.roster() : []);
    const p = list.find((x) => x.id === id);
    return p ? p.name : String(id);
  };
  function teardown() {
    subs.forEach((u) => u());
    subs = [];
    clearInterval(clock);
    clock = 0;
    if (session) session.stop();
    session = null;
    view = null;
  }
  function newSession(o = {}) {
    const prev = session ? session.botCount : params.players - 1;
    teardown();
    session = createLocalSession({
      seed: params.seed ?? undefined, botCount: prev, speed: params.speed, fast: params.fast, forceRole: params.role, ...o,
    });
    showLobby();
  }

  function showLobby(msg = '') {
    const box = el('div', 'tm-lobby');
    box.appendChild(el('h2', 'title', S.tm.lobbyTitle));
    session.roster().forEach((p) => box.appendChild(el('div', 'tm-line', p.kind === 'local' ? `${p.name} (${S.tm.youTag})` : p.name)));
    if (params.debug) box.appendChild(el('div', 'sub', S.tm.lobbyHint));
    box.appendChild(el('div', 'tm-line tm-warn', msg));
    box.appendChild(row(btn(S.tm.begin, begin, 'btn btn-primary'), btn(S.tm.back, () => onExit())));
    root.replaceChildren(box);
    if (panel) panel.refresh();
  }
  function begin() {
    const r = session.start();
    if (!r.ok) { showLobby(r.reason === 'need_players' ? S.tm.needPlayers : r.reason); return; }
    view = session.view;
    showGame();
  }

  function addLog(ev) {
    const line = eventLine(ev, nameOf);
    if (!line) return;
    ui.log.appendChild(el('div', 'tm-line', line));
    while (ui.log.childNodes.length > MAX_LOG) ui.log.firstChild.remove();
    ui.log.scrollTop = ui.log.scrollHeight;
  }
  function showGame() {
    ui.phase = el('span', 'tm-phase');
    ui.timer = el('span', 'tm-timer');
    const head = el('div', 'tm-head');
    head.append(ui.phase, ui.timer);
    if (params.debug) head.appendChild(el('span', 'tm-lbl', `seed ${session.seed}`));
    ui.players = el('div', 'tm-col');
    ui.you = el('div', 'tm-col');
    ui.acts = el('div', 'tm-col');
    ui.log = el('div', 'tm-log');
    const body = el('div', 'tm-body');
    body.append(ui.players, ui.you, ui.acts);
    const wrap = el('div', 'tm');
    wrap.append(head, body, ui.log);
    root.replaceChildren(wrap);
    actSig = '';
    subs.push(view.on('state', render));
    LOG_EVENTS.forEach((t) => subs.push(view.on(t, addLog)));
    const priv = view.state.private;
    addLog({ type: 'role', role: priv.role, team: priv.team });
    addLog({ type: 'teammates', teammates: priv.teammates });
    clock = setInterval(updateTimer, 250);
    render(view.state);
  }

  function roleMap(st) { // all roles only at GAME_OVER, or when reveal is on (debug)
    if (st.roles) return st.roles;
    if (!reveal || !session || !session.engine) return null;
    return Object.fromEntries(session.engine.debugState().players.map((p) => [p.id, p.role]));
  }
  function updateTimer() {
    const st = view && view.state;
    if (!st) return;
    const left = st.phaseEndsAt === null ? null : Math.max(0, Math.ceil((st.phaseEndsAt - view.now()) / 1000));
    ui.timer.textContent = left === null ? '' : `${left}${S.tm.secs}`;
  }
  function renderPlayers(st) {
    const roles = roleMap(st);
    ui.players.replaceChildren(el('div', 'tm-h', S.tm.players));
    st.players.forEach((p) => {
      const flags = [];
      if (p.id === view.me.id) flags.push(S.tm.youTag);
      if (!p.alive) flags.push(S.tm.flags.dead);
      if (st.nominees.some((n) => n.id === p.id)) flags.push(S.tm.flags.nominee);
      if (st.defenseId === p.id) flags.push(S.tm.flags.defense);
      if (st.votedIds.includes(p.id)) flags.push(S.tm.flags.voted);
      if (roles && roles[p.id]) flags.push(S.tm.roles[roles[p.id]]);
      ui.players.appendChild(el('div', p.alive ? 'tm-line' : 'tm-line tm-dead', `${p.seat + 1}. ${p.name}${flags.length ? ` [${flags.join(', ')}]` : ''}`));
    });
  }
  function renderYou(st) {
    const pr = st.private;
    ui.you.replaceChildren(el('div', 'tm-h', S.tm.you));
    const add = (t) => ui.you.appendChild(el('div', 'tm-line', t));
    add(`${S.tm.role}: ${S.tm.roles[pr.role]} (${S.tm.teams[pr.team]})`);
    if (pr.teammates.length) add(eventLine({ type: 'teammates', teammates: pr.teammates }, nameOf));
    if (pr.poisoned) add(S.tm.poisoned);
    if (pr.lastProtected) add(`${S.tm.lastProtected}: ${nameOf(pr.lastProtected)}`);
    if (pr.master) add(`${S.tm.master}: ${nameOf(pr.master)}`);
    pr.results.forEach((r) => add(eventLine({ type: 'result', ...r }, nameOf)));
  }
  function renderActions(st) {
    ui.acts.replaceChildren();
    if (st.phase === 'GAME_OVER') {
      ui.acts.appendChild(el('div', 'tm-h', S.tm.winner[st.winner]));
      ui.acts.appendChild(row(btn(S.tm.again, () => newSession({ seed: undefined })), btn(S.tm.back, () => onExit())));
      return;
    }
    ui.acts.appendChild(buildActions(view, st, nameOf));
  }
  function render(st) {
    ui.phase.textContent = `${S.tm.phases[st.phase]} · ${S.tm.day} ${st.day}`;
    renderPlayers(st);
    renderYou(st);
    const sig = JSON.stringify([st.phase, st.day, st.defenseId, st.private.allowed, st.private.ready, st.players.map((p) => p.alive), st.winner]);
    if (sig !== actSig) { actSig = sig; renderActions(st); }
    updateTimer();
  }

  const app = {
    get session() { return session; },
    restart: newSession,
    showLobby: () => showLobby(),
    setReveal(b) { reveal = !!b; if (view && view.state) render(view.state); },
  };
  if (params.debug) window.__game = { simulate, get session() { return session; }, get view() { return view; } };
  return {
    open() {
      if (params.debug) { if (!panel) panel = mountDebugPanel(app, params); panel.show(); }
      newSession({ seed: params.seed ?? undefined });
    },
    close() { teardown(); if (panel) panel.hide(); },
  };
}
