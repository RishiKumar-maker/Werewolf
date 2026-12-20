// Network test panel (Phase 11; the Phase 12 lobby replaces it): host a room or join one from a second device, then play in the 3D UI.
// Open with ?net=1 (or debug=1). ?join=CODE fills in the code and joins at once. window.__net exposes host, client and audit().
import { S } from '../data/strings.js';
import { h, loadCss } from '../ui/h.js';
import { createHost, loadEngineApi } from './host.js';
import { createClient } from './client.js';
import { createPeerTransport } from './transport.js';
import { loadBotFactory } from './bots.js';
import { normalizeCode, isCode } from './protocol.js';
import { PACES, SPECIAL_ROLES } from '../ui/setup.js';

const D = S.net.dbg;
const errText = (e) => S.net.err[(e && e.code) || e] || (e && e.message) || S.net.err.network;

export function mountNetDebug({ ui, adopt, leave = () => {}, settings, net = createPeerTransport(), loadApi = loadEngineApi, loadBots = loadBotFactory, join = '' }) {
  loadCss('flow.css');
  let host = null;
  let client = null;
  let adopted = false;
  let note = D.hint;
  const panel = h('div', { class: 'nd-panel', hidden: true });
  const toggle = h('button', { class: 'nd-toggle', type: 'button', text: 'NET', on: { click: () => { panel.hidden = !panel.hidden; render(); } } });
  const el = h('div', { class: 'nd-root' }, toggle, panel);
  ui.appendChild(el);
  const say = (t) => { note = t; render(); };
  const members = (l) => (l ? l.members.map((m) => `${m.name}${m.id === (host ? 'h0' : client && client.view.me.id) ? ` (${D.tagYou})` : ''}${m.id === l.hostId ? ` [${D.tagHost}]` : ''}${m.connected ? '' : ` [${D.tagAway}]`}`).join(', ') + (l.bots ? `, +${l.bots} ${D.tagBot}` : '') : '');
  const lobby = () => (host ? host.lobbyState() : client && client.lobby);

  function render() {
    if (panel.hidden) return;
    const l = lobby();
    const kids = [h('strong', { text: D.title })];
    if (!host && !client) {
      const input = h('input', { class: 'fl-input', type: 'text', maxLength: 8, placeholder: D.code, value: join, attrs: { autocomplete: 'off', autocapitalize: 'characters' } });
      input.addEventListener('keydown', (e) => e.stopPropagation());
      kids.push(h('button', { class: 'fl-btn fl-primary', type: 'button', text: D.host, on: { click: () => hostGame() } }), h('div', { class: 'nd-row' }, input, h('button', { class: 'fl-btn', type: 'button', text: D.join, on: { click: () => joinGame(input.value) } })));
    } else {
      kids.push(h('p', { class: 'nd-code', text: `${D.code}: ${(host ? host.code : client.code)}` }));
      if (host) kids.push(h('button', { class: 'fl-btn', type: 'button', text: D.copy, on: { click: () => { const u = `${location.origin}${location.pathname}?net=1&join=${host.code}`; try { navigator.clipboard.writeText(u); } catch (e) { /* the link is shown below */ } say(`${D.link}: ${u}`); } } }));
      kids.push(h('p', { text: `${D.members}: ${members(l)}` }));
      if (host && host.phase === 'lobby') kids.push(h('div', { class: 'nd-row' }, h('span', { text: `${D.bots}: ${l.bots}` }), h('button', { class: 'fl-btn', type: 'button', text: '-', on: { click: () => host.setBots(l.bots - 1) } }), h('button', { class: 'fl-btn', type: 'button', text: '+', on: { click: () => host.setBots(l.bots + 1) } }), h('button', { class: 'fl-btn fl-primary', type: 'button', text: D.start, on: { click: () => startGame() } })));
      if (host && host.phase === 'over') kids.push(h('button', { class: 'fl-btn fl-primary', type: 'button', text: D.again, on: { click: () => host.again() } }));
      kids.push(h('div', { class: 'nd-row' }, h('button', { class: 'fl-btn', type: 'button', text: D.audit, on: { click: () => runAudit() } }), h('button', { class: 'fl-btn', type: 'button', text: D.leave, on: { click: () => stop() } })));
    }
    kids.push(h('p', { class: 'fl-note nd-note', text: note }));
    panel.replaceChildren(...kids);
  }
  function takeOver(view, handle) { if (adopted) return; adopted = true; adopt({ view, net: true, ...handle }); }
  async function hostGame() {
    try {
      say(S.flow.starting);
      const [engineApi, makeBot] = await Promise.all([loadApi(), loadBots()]);
      const st = settings.get('setup');
      host = createHost({ net, engineApi, makeBot, name: settings.get('name'), settings: { fast: false, timerScale: PACES[st.pace], roles: Object.fromEntries(SPECIAL_ROLES.map((r) => [r, !st.roles || st.roles[r] !== false])) } });
      host.onLobby(render);
      await host.open();
      note = D.hint; render();
    } catch (e) { host = null; say(errText(e)); }
  }
  async function startGame() { try { host.start(); takeOver(host.view, { dispose: () => { host.close(); }, pause: () => false, again: () => { try { host.again(); } catch (e) { say(errText(e)); } } }); say(D.hint); } catch (e) { say(errText(e)); } }
  async function joinGame(raw) {
    const code = normalizeCode(raw);
    if (!isCode(code)) { say(S.net.err['no-room']); return; }
    client = createClient({ net, name: settings.get('name') });
    try {
      say(S.net.status.connecting);
      await client.connect(code);
      client.view.on('lobby', render);
      client.view.on('state', () => { if (client && client.view.state.phase !== 'LOBBY') takeOver(client.view, { dispose: () => client.close(), pause: () => false, again: () => {} }); });
      client.onStatus((s, why) => { if (s === 'lost' || s === 'kicked') { say(errText(why)); leave(); } else render(); });
      say(D.hint);
    } catch (e) { client = null; say(errText(e)); }
  }
  function runAudit() {
    const a = client ? client.audit() : null;
    if (!a) { say(host ? D.hint : ''); return; }
    if (!a.ok) console.error('privacy audit', a.leaks); // eslint-disable-line no-console
    say((a.ok ? D.auditOk : D.auditBad).replace('{n}', String(a.ok ? a.checked : a.leaks.length)));
  }
  function stop() { if (host) host.close(); if (client) client.close(); host = null; client = null; adopted = false; leave(); say(D.hint); }
  window.__net = { get host() { return host; }, get client() { return client; }, audit: () => (client ? client.audit() : null) };
  if (join) { panel.hidden = false; render(); joinGame(join); } else render();
  return { el, panel, get host() { return host; }, get client() { return client; }, hostGame, joinGame, startGame, stop };
}
