// Temporary text-mode: one readable line per game event.
import { S } from '../data/strings.js';

const L = S.tm.log;
export const fmt = (t, v) => t.replace(/\{(\w+)\}/g, (m, k) => (v[k] === undefined ? m : String(v[k])));

export function eventLine(ev, nameOf) {
  const a = ev.id !== undefined ? nameOf(ev.id) : '';
  const phrase = (table, id, target) => fmt(table[id] || id, { target: target ? nameOf(target) : '' });
  switch (ev.type) {
    case 'sign': return ev.sign === 'point' ? fmt(L.point, { a, b: nameOf(ev.target) }) : fmt(L.sign, { a, sign: S.tm.signs[ev.sign] || ev.sign });
    case 'phrase': return fmt(L.say, { a, msg: phrase(S.phrases, ev.phrase, ev.target) });
    case 'text': return fmt(L.say, { a, msg: ev.msg });
    case 'nomination': return fmt(L.nomination, { a: nameOf(ev.by), b: nameOf(ev.id) });
    case 'nominationConfirmed': return fmt(L.confirmed, { b: nameOf(ev.id) });
    case 'voted': return fmt(L.voted, { a });
    case 'voteReveal': {
      const votes = ev.votes.map((v) => `${nameOf(v.id)} > ${v.target === 'skip' ? S.tm.skip : nameOf(v.target)}`).join(', ');
      const tail = ev.eliminated ? fmt(L.eliminated, { a: nameOf(ev.eliminated) }) : L.noElimination;
      return `${fmt(L.reveal, { votes: votes || '-', skip: ev.skip })} ${tail}`;
    }
    case 'death': return fmt(L.death[ev.cause] || L.death.night, { a });
    case 'shot': return fmt(L.shot, { a, b: nameOf(ev.target) });
    case 'phase': return fmt(L.phase, { phase: S.tm.phases[ev.phase], day: ev.day });
    case 'gameOver': return fmt(L.gameOver, { winner: S.tm.winner[ev.winner] });
    case 'reject': return fmt(L.reject, { intent: ev.intent || '?', reason: ev.reason });
    case 'role': return fmt(L.role, { role: S.tm.roles[ev.role], team: S.tm.teams[ev.team] });
    case 'teammates': {
      if (!ev.teammates.length) return null;
      return fmt(L.partners, { names: ev.teammates.map((t) => `${nameOf(t.id)} (${S.tm.roles[t.role]})`).join(', ') });
    }
    case 'result': return fmt(L[ev.power], { night: ev.night, b: nameOf(ev.target), value: L.values[ev.value] });
    case 'poisoned': return L.poisonedNote;
    case 'ghost': return fmt(L.ghost, { a: nameOf(ev.from), msg: phrase(S.ghostPhrases, ev.phrase, ev.target) });
    default: return null;
  }
}
