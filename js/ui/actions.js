// Action catalogue: what this player can do right now, as descriptors the dock and the tablet tabs render and run.
// Descriptor: { id, label, icon, kind: 'instant'|'target', targets: slots|null, enabled, why, primary, go(), run(slot?) }.
import { S } from '../data/strings.js';
import { CONFIG } from '../data/config.js';
import { SIGN_IDS } from '../data/signs.js';
import { NIGHT_POWERS } from './pv.js';

export function createActions({ pv, view, flow, toast }) {
  const reason = (r) => S.ui.reasons[r] || String(r || '').replace(/_/g, ' ');
  function send(intent) {
    try {
      Promise.resolve(view.send(intent)).then((r) => { if (r && r.ok === false) toast(reason(r.reason)); }, (e) => toast(String(e && e.message || e)));
    } catch (e) { toast(String(e && e.message || e)); return false; }
    return true;
  }
  const others = () => pv.players.filter((p) => p.alive !== false && p.id !== pv.me);
  const slotsOf = (entry, fallback = others().map((p) => p.seat)) => (entry && entry.targets ? entry.targets.map(pv.slotOf).filter((s) => s >= 0) : fallback);
  const base = (o) => ({ kind: 'instant', targets: null, enabled: true, why: '', primary: false, ...o });
  function instant(o, fn) { const d = base({ ...o, run: fn }); d.go = () => fn(); return d; }
  function target(o, targets, fn) { const d = base({ ...o, kind: 'target', targets, enabled: o.enabled !== false && targets.length > 0, run: fn }); d.go = () => flow.arm(d); return d; }
  const intent = (i, mark) => () => { if (send(i) && mark) pv.markSent(mark); };
  const onTarget = (i, mark) => (slot) => { if (send({ ...i, target: pv.idOfSlot(slot) }) && mark) pv.markSent(mark); };

  const api = {
    send,
    night() { // night picker: every alive player gets the same layout (power or decoy) plus Rest
      if (pv.phase !== 'NIGHT' || !pv.alive) return [];
      const done = pv.submitted;
      const list = pv.allowed().filter((e) => NIGHT_POWERS.includes(e.kind) || e.kind === 'decoy')
        .map((e, i) => target({ id: `night:${e.kind}`, label: S.tm.powers[e.kind] || e.kind, icon: e.kind === 'decoy' ? 'users' : 'check', primary: i === 0, enabled: !done }, slotsOf(e), onTarget({ type: 'night', power: e.kind }, 'night')));
      list.push(instant({ id: 'night:rest', label: S.tm.rest, icon: 'rest', enabled: !done }, intent({ type: 'night', power: 'rest', target: null }, 'night')));
      return list;
    },
    ready() { return pv.phase === 'ROLE_REVEAL' && pv.alive ? [instant({ id: 'ready', label: S.tm.ready, icon: 'ready', primary: true, enabled: !pv.submitted }, intent({ type: 'ready' }, 'ready'))] : []; },
    readyToAccuse() { return pv.phase === 'DISCUSSION' && pv.alive ? [instant({ id: 'readyToAccuse', label: S.tm.readyToAccuse, icon: 'gavel' }, intent({ type: 'readyToAccuse' }))] : []; },
    accuse() { const e = pv.entry('accuse'); return e ? [target({ id: 'accuse', label: S.ui.accuse, icon: 'gavel', primary: true }, slotsOf(e), onTarget({ type: 'accuse' }))] : []; },
    agree() { return pv.can('agree') ? [instant({ id: 'agree', label: S.ui.agree, icon: 'check', primary: true }, intent({ type: 'agree' }))] : []; },
    vote() {
      const e = pv.entry('vote');
      if (!e) return [];
      const done = pv.submitted;
      return [target({ id: 'vote', label: S.ui.vote, icon: 'vote', primary: true, enabled: true, why: done ? S.ui.voteChange : '' }, slotsOf(e, pv.nominees.filter((n) => n.confirmed).map((n) => pv.slotOf(n.id))), onTarget({ type: 'vote' }, 'vote')),
        instant({ id: 'skip', label: S.tm.skip, icon: 'skip' }, intent({ type: 'vote', target: 'skip' }, 'vote'))];
    },
    shoot() { const e = pv.entry('shoot'); return e && !pv.sheriffUsed ? [target({ id: 'shoot', label: S.tm.powers.shoot, icon: 'shoot' }, slotsOf(e), onTarget({ type: 'shoot' }))] : []; },
    endDefense() { return pv.can('endDefense') ? [instant({ id: 'endDefense', label: S.tm.powers.endDefense, icon: 'check', primary: true }, intent({ type: 'endDefense' }))] : []; },
    signs() {
      const cool = pv.signLeft > 0;
      return SIGN_IDS.map((s) => {
        const o = { id: `sign:${s}`, label: S.ui.signNames[s] || s, icon: s, enabled: pv.canSign && !cool, why: !pv.alive ? S.tm.deadNote : !pv.canSign ? S.ui.noSigns : cool ? S.ui.cooldown : '' };
        const mark = (i) => { if (send(i)) pv.markSign(); };
        return s === 'point' ? target(o, others().map((p) => p.seat), (slot) => mark({ type: 'sign', sign: s, target: pv.idOfSlot(slot) })) : instant(o, () => mark({ type: 'sign', sign: s }));
      });
    },
    phrases() { // quick phrases, {target} ones ask for a seat first
      const cool = pv.talkLeft > 0;
      return Object.keys(S.phrases).map((k) => {
        const needs = S.phrases[k].includes('{target}');
        const o = { id: `phrase:${k}`, label: S.phrases[k].replace('{target}', '...'), icon: 'chat', enabled: pv.canTalk && !cool, why: !pv.canTalk ? S.ui.noTalk : cool ? S.ui.cooldown : '' };
        const mark = (i) => { if (send(i)) pv.markTalk(); };
        return needs ? target(o, others().map((p) => p.seat), (slot) => mark({ type: 'phrase', id: k, target: pv.idOfSlot(slot) })) : instant(o, () => mark({ type: 'phrase', id: k }));
      });
    },
    ghosts() { // the dead whisper to each other (and to a living Medium)
      return Object.keys(S.ghostPhrases).map((k) => {
        const o = { id: `ghost:${k}`, label: S.ghostPhrases[k].replace('{target}', '...'), icon: 'ghost', enabled: !pv.alive };
        return S.ghostPhrases[k].includes('{target}') ? target(o, pv.players.filter((p) => p.alive !== false).map((p) => p.seat), (slot) => send({ type: 'ghost', id: k, target: pv.idOfSlot(slot) })) : instant(o, () => send({ type: 'ghost', id: k }));
      });
    },
    sendText(msg) { // optional free text: 80 characters, rate limited
      const m = String(msg || '').trim().slice(0, CONFIG.textMax ?? 80);
      if (!m) return false;
      if (!pv.canTalk) { toast(S.ui.noTalk); return false; }
      if (pv.talkLeft > 0) { toast(S.ui.cooldown); return false; }
      if (!send({ type: 'text', msg: m })) return false;
      pv.markTalk();
      return true;
    },
    quick() { // what the dock offers right now, most important first
      const p = pv.phase;
      if (p === 'ROLE_REVEAL') return api.ready();
      if (p === 'NIGHT') return api.night();
      if (p === 'DISCUSSION') return [...api.readyToAccuse(), ...api.shoot()];
      if (p === 'ACCUSATION') return [...api.accuse(), ...api.agree(), ...api.shoot()];
      if (p === 'DEFENSE') return api.endDefense();
      if (p === 'VOTE') return api.vote();
      return [];
    },
    defaultTarget() { // Confirm with no armed action: the one obvious choice of this phase
      const p = pv.phase;
      const list = p === 'NIGHT' ? api.night() : p === 'VOTE' ? api.vote() : p === 'ACCUSATION' ? api.accuse() : [];
      return list.find((d) => d.kind === 'target' && d.enabled) || null;
    },
  };
  return api;
}
