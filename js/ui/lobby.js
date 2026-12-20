// Phase 12: the multiplayer lobby. Hosts or joins a room, shows the room on the 3D table plus a side panel, and hands the started game to the UI.
// Everything outside the DOM comes in as a parameter (net, loaders, stage, controls, adopt...), so it runs on mocks as well as for real.
import { S } from '../data/strings.js';
import { NET } from '../net/config.js';
import { createHost } from '../net/host.js';
import { createClient } from '../net/client.js';
import { normalizeCode, isCode, cleanName, coded } from '../net/protocol.js';
import { log } from '../core/log.js';
import { h, loadCss } from './h.js';
import { PACES, SPECIAL_ROLES } from './setup.js';
import { createLobbyPanel } from './lobbyview.js';
import { createLobbyTable } from './lobbytable.js';
import { createCard, createJoinDialog, errText } from './lobbyjoin.js';

const L = S.lobby;
const pageUrl = () => `${location.origin}${location.pathname}`; // the site root, also from a sub-path like /repo/

export function createLobby({ ui, game, stage, ctl, start = () => {}, stop = () => {}, show, settings, net, loadApi, loadBots, seatSlots, adopt, leave = () => {}, href = pageUrl, expose = true, storage = undefined }) {
  loadCss('flow.css');
  loadCss('lobby.css');
  let host = null;
  let client = null;
  let isOpen = false; // the lobby is on screen (boot.js skips the solo setup while this is true)
  let adopted = false; // a started game was handed to the game UI
  let busy = false;
  let ticket = 0; // bumped by Cancel: a late answer from an abandoned attempt is dropped
  let target = NET.MIN_PLAYERS; // bots fill the table up to this many players
  let timer = 0;
  let copyTimer = 0;
  const ui$ = { error: '', note: '', copied: '', status: 'connected', confirmClose: false };
  const panel = createLobbyPanel();
  const root = h('div', { class: 'lb-root', hidden: true }, panel.el);
  ui.appendChild(root);
  const table = createLobbyTable({ stage, ctl, seatSlots });
  const card = createCard(ui);
  const dialog = createJoinDialog({ ui, name: () => settings.get('name'), submit: (name, code) => doJoin(name, code) });
  const lobbyOf = () => (host ? host.lobbyState() : client && client.lobby);
  const link = () => `${href()}?join=${host ? host.code : client.code}`;

  function refresh() {
    const l = lobbyOf();
    if (!isOpen || !l) return;
    const meId = host ? host.view.me.id : client.view.me.id;
    const bots = Array.from({ length: l.bots }, (_, i) => ({ name: S.net.botNames[i % S.net.botNames.length] }));
    const slots = table.sync([...l.members.map((p) => ({ name: p.name, you: p.id === meId })), ...bots]);
    panel.update({
      isHost: !!host, code: host ? host.code : client.code, canShare: typeof navigator !== 'undefined' && typeof navigator.share === 'function',
      members: l.members, hostId: l.hostId, meId, bots, slots, total: l.members.length + bots.length, min: l.min, max: l.max, target, settings: l.settings, ...ui$,
    }, actions);
  }
  function enter() { // the lobby takes the game screen: transparent over the 3D table, renderer running
    isOpen = true;
    show('game');
    game.classList.add('view3d', 'view3d-only');
    table.day();
    start();
    root.hidden = false;
    refresh();
  }
  function closeUi(full) { // full = leaving for the menu; otherwise a game is taking over the screen
    isOpen = false;
    root.hidden = true;
    clearTimeout(timer); clearTimeout(copyTimer);
    Object.assign(ui$, { error: '', note: '', copied: '', status: 'connected', confirmClose: false });
    if (full) { game.classList.remove('view3d', 'view3d-only'); table.clear(); stop(); }
  }
  function shutdown() { const h0 = host; const c0 = client; host = null; client = null; adopted = false; try { if (h0) h0.close(); if (c0) c0.close(); } catch (e) { log('error', 'lobby shutdown', e); } }
  function leaveLobby() { shutdown(); closeUi(true); show('menu'); }
  function dropped(text) { // the host left, we were removed or the connection is gone for good
    if (adopted) leave(); else { shutdown(); closeUi(true); show('menu'); }
    card.show(text);
  }
  function handOver(view, handle) { // the game started: the lobby gets out of the way, the game UI takes the view
    if (adopted) return;
    adopted = true;
    closeUi(false);
    adopt({ view, net: true, ...handle, dispose: () => { try { handle.dispose(); } finally { host = null; client = null; adopted = false; } } });
  }

  function onHostLobby(l) { // bots fill the table up to `target`; people who join push them out again
    if (!host) return;
    const want = Math.max(0, Math.min(NET.MAX_PLAYERS, target) - l.members.length);
    if (l.phase === 'lobby' && want !== l.bots) { host.setBots(want); return; }
    refresh();
  }
  function startHost() {
    ui$.error = '';
    try { host.start(); } catch (e) { ui$.error = errText(e); refresh(); return; }
    handOver(host.view, { dispose: () => host.close(), pause: () => false, again: () => { try { host.again(); } catch (e) { log('error', 'play again', e); } } });
  }
  async function copy(text) { // true when the clipboard took it
    try { await navigator.clipboard.writeText(text); return true; } catch (e) { return false; }
  }
  const copied = async (text, which) => {
    const ok = await copy(text);
    ui$.copied = ok ? which : ''; ui$.note = ok ? '' : text;
    refresh();
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => { ui$.copied = ''; refresh(); }, 1500);
  };
  const actions = {
    copyCode: () => copied(host ? host.code : client.code, 'code'),
    copyLink: () => copied(link(), 'link'),
    share: () => { try { navigator.share({ title: S.title, text: L.shareText, url: link() }).catch(() => {}); } catch (e) { log('error', 'share', e); } },
    ready: (r) => { if (client) client.ready(r); },
    kick: (id) => { if (host) host.kick(id); },
    setRole: (role, on) => host && host.setSettings({ roles: { ...(host.lobbyState().settings.roles || {}), [role]: on } }),
    setPace: (key) => host && host.setSettings({ timerScale: PACES[key] }),
    setTarget: (n) => { target = Math.max(NET.MIN_PLAYERS, Math.min(NET.MAX_PLAYERS, n)); if (host) onHostLobby(host.lobbyState()); },
    start: startHost,
    leave: () => { // a host with people in the room asks once; a click within 3s confirms
      if (host && !ui$.confirmClose && host.lobbyState().members.length > 1) { ui$.confirmClose = true; timer = setTimeout(() => { ui$.confirmClose = false; refresh(); }, 3000); refresh(); return; }
      leaveLobby();
    },
  };

  async function openHost() {
    if (isOpen || busy) return;
    const mine = ++ticket;
    busy = true;
    card.show(L.opening, [{ label: L.cancel, fn: () => { ticket++; busy = false; } }]);
    let made = null;
    try {
      const [engineApi, makeBot] = await Promise.all([loadApi(), loadBots()]);
      const st = settings.get('setup') || {};
      const roles = Object.fromEntries(SPECIAL_ROLES.map((r) => [r, !st.roles || st.roles[r] !== false]));
      made = createHost({ net, engineApi, makeBot, name: settings.get('name'), settings: { fast: false, timerScale: PACES[st.pace] || 1, roles } });
      host = made;
      made.onLobby((l) => { if (host === made) onHostLobby(l); });
      await made.open();
      if (mine !== ticket) throw coded('cancelled');
    } catch (e) {
      if (made) { try { made.close(); } catch (x) { /* it never opened */ } }
      if (host === made) host = null;
      if (mine === ticket) { busy = false; card.show(errText(e)); }
      return;
    }
    busy = false;
    card.hide();
    enter();
  }
  async function doJoin(rawName, raw) {
    const name = cleanName(rawName, cleanName(settings.get('name'), 'Player'));
    const code = normalizeCode(raw);
    if (!isCode(code)) throw coded('no-room');
    try { if (typeof settings.set === 'function') settings.set('name', name); } catch (e) { /* the name is only a convenience */ }
    const c = createClient({ net, name, ...(storage ? { storage } : {}) });
    try { await c.connect(code); } catch (e) { c.close(); throw e; }
    client = c;
    c.view.on('lobby', refresh);
    c.view.on('state', () => { if (c === client && c.view.state.phase !== 'LOBBY') handOver(c.view, { dispose: () => c.close(), pause: () => false, again: () => {} }); });
    c.onStatus((s, why) => {
      if (c !== client) return;
      if (s === 'lost' || s === 'kicked') dropped(errText(why));
      else { ui$.status = s; refresh(); }
    });
    enter();
  }
  function openJoin(code = '') { if (!isOpen && !busy) dialog.open(code); }

  if (expose && typeof window !== 'undefined' && !window.__net) window.__net = { get host() { return host; }, get client() { return client; }, audit: () => (client ? client.audit() : null) };
  return { openHost, openJoin, active: () => isOpen, leave: leaveLobby, root, panel, dialog, card, table, get host() { return host; }, get client() { return client; } };
}
