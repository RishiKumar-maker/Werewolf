// Phase 12: the lobby side panel, rebuilt from a model on every change: room code, who sits where, settings, footer buttons.
import { S } from '../data/strings.js';
import { h } from './h.js';
import { btn, fill, settingsBlock } from './lobbyset.js';

const L = S.lobby;
const txt = (tag, cls, text) => h(tag, { class: cls, text });

function codeBlock(m, a) {
  const acts = [btn(m.copied === 'code' ? L.copied : L.copyCode, '', a.copyCode), btn(m.copied === 'link' ? L.copied : L.copyLink, '', a.copyLink)];
  if (m.canShare) acts.push(btn(L.share, '', a.share));
  const kids = [txt('div', 'lb-label', L.roomCode), txt('div', 'lb-code', m.code), h('div', { class: 'fl-actions' }, ...acts)];
  if (m.note) kids.push(txt('p', 'lb-note', m.note)); // no clipboard here: the text is shown so it can be copied by hand
  return h('div', { class: 'lb-codeblock' }, ...kids);
}

function row({ seat, name, you, tags, ready, kick }, a) { // seat = slot, shown as the number on its nameplate
  const kids = [txt('span', 'lb-seat', `#${seat + 1}`), txt('span', 'lb-name', name)];
  if (tags) kids.push(txt('span', 'lb-tag', tags));
  if (ready !== undefined) kids.push(txt('span', `lb-ready${ready ? ' on' : ''}`, ready ? L.ready : L.notReady));
  if (kick) kids.push(btn(L.kick, 'fl-danger lb-kick', () => a.kick(kick)));
  return h('div', { class: `lb-row${you ? ' me' : ''}` }, ...kids);
}

function people(m, a) {
  const humans = m.members.map((p, i) => row({
    seat: m.slots[i], name: p.name, you: p.id === m.meId, ready: p.ready,
    tags: [p.id === m.meId ? L.you : '', p.id === m.hostId ? L.hostTag : '', p.connected ? '' : L.away].filter(Boolean).join(', '),
    kick: m.isHost && p.id !== m.hostId ? p.id : '',
  }, a));
  const bots = m.bots.map((b, j) => row({ seat: m.slots[m.members.length + j], name: b.name, tags: L.botTag }, a));
  const head = h('div', { class: 'lb-label lb-h' }, h('span', { text: `${L.players} ${m.total}/${m.max}` }), h('span', { class: 'lb-count', text: fill(L.readyCount, { n: m.members.filter((p) => p.ready).length, m: m.members.length }) }));
  return h('div', { class: 'lb-people' }, head, ...humans, ...bots);
}

function footer(m, a) {
  const me = m.members.find((p) => p.id === m.meId);
  const kids = [];
  if (m.error) kids.push(txt('p', 'fl-error', m.error));
  const need = m.min - m.total;
  kids.push(txt('p', 'fl-note', m.confirmClose ? L.closeAsk : m.isHost ? (need > 0 ? fill(L.need, { n: need }) : L.tips) : L.waitHost));
  const acts = [];
  if (m.isHost) acts.push(btn(L.start, 'fl-primary', a.start, need <= 0));
  else acts.push(btn(me && me.ready ? L.imNot : L.imReady, me && me.ready ? '' : 'fl-primary', () => a.ready(!(me && me.ready))));
  acts.push(btn(m.isHost ? (m.confirmClose ? L.closeYes : L.closeRoom) : L.leave, m.confirmClose ? 'fl-danger' : '', a.leave));
  kids.push(h('div', { class: 'fl-actions' }, ...acts));
  return kids;
}

export function createLobbyPanel() {
  const body = h('div', { class: 'lb-body' });
  const foot = h('div', { class: 'lb-foot' });
  const el = h('div', { class: 'lb-panel', attrs: { role: 'region', 'aria-label': S.title } }, body, foot);
  return {
    el,
    update(m, a) {
      const top = body.scrollTop;
      const kids = [];
      if (m.status === 'reconnecting') kids.push(txt('p', 'lb-status', S.net.status.reconnecting));
      kids.push(codeBlock(m, a), people(m, a), settingsBlock(m, a));
      body.replaceChildren(...kids);
      foot.replaceChildren(...footer(m, a));
      body.scrollTop = top;
    },
  };
}
