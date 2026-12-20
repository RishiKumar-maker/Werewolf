// Bot brain: decides from public state + own private state + observed events only (no cheating).
// plan() and react() return [{ delay (ms from now), intent, check? }]; bot.js does the scheduling.
import { DURATIONS } from '../data/config.js';

const TRAITS = {
  quiet: { sign: [12, 22], accuse: 0.25, phrase: 0.1, ready: 0.35, thresh: 0.5 },
  talkative: { sign: [6, 12], accuse: 0.5, phrase: 0.45, ready: 0.6, thresh: 0.4 },
  aggressive: { sign: [8, 15], accuse: 0.8, phrase: 0.25, ready: 0.85, thresh: 0.3 },
};
const REACTIONS = ['nod', 'shake', 'shrug', 'gasp', 'thumbsUp', 'thumbsDown', 'raiseHand'];
const GHOST = ['lookCloser', 'sawNothing', 'careful', 'lying', 'quick'];
const KNOWN = 5; // suspicion at or above this means "I am sure" (Detective result)

export function createBrain(id, rng) {
  const personality = rng.pick(Object.keys(TRAITS));
  const T = TRAITS[personality];
  const susp = new Map(); // id -> suspicion from what I saw and learned
  const noise = new Map(); // id -> fixed random bias, makes bots disagree
  const threat = new Map(); // who pointed or accused at me
  let mates = new Set();
  const bump = (m, k, d) => m.set(k, (m.get(k) || 0) + d);
  const bias = (x) => { if (!noise.has(x)) noise.set(x, rng.next() * 0.3); return noise.get(x); };
  const score = (x) => (susp.get(x) || 0) + bias(x);

  function sync(priv) { // learn from my own private state
    mates = new Set(priv.teammates.map((t) => t.id));
    mates.forEach((m) => susp.set(m, -5));
    priv.results.forEach((r) => { if (r.power === 'check') susp.set(r.target, r.value === 'evil' ? 10 : -1); });
  }
  const others = (pub) => pub.players.filter((p) => p.alive && p.id !== id);
  const knownEvil = (pub) => others(pub).filter((p) => (susp.get(p.id) || 0) >= KNOWN).map((p) => p.id);
  function suspect(pub) { // most suspicious living player I am not allied with
    let best = null;
    others(pub).forEach((p) => {
      if (mates.has(p.id)) return;
      const s = score(p.id);
      if (!best || s > best.score) best = { id: p.id, score: s };
    });
    return best;
  }
  function timing(pub, now) { // delays shrink with fast timers and never outlast the phase
    const full = (DURATIONS[pub.phase] || 10) * 1000;
    const left = Math.max(0, (pub.phaseEndsAt === null ? now : pub.phaseEndsAt) - now);
    const scale = Math.min(1, Math.max(0.05, left / full));
    return { left, span: (lo, hi) => Math.min((lo + rng.next() * (hi - lo)) * 1000 * scale, left * 0.9) };
  }
  const rest = { type: 'night', power: 'rest', target: null };

  function night(priv, t, out) {
    const a = priv.allowed[0];
    if (!a) return;
    const delay = t.span(3, 25);
    const hunter = a.power === 'kill' || a.power === 'poison';
    let cands = hunter ? a.targets.filter((x) => !mates.has(x)) : a.targets;
    if (a.power === 'check') {
      const seen = new Set(priv.results.map((r) => r.target));
      const fresh = cands.filter((x) => !seen.has(x));
      if (fresh.length) cands = fresh;
    }
    if (!cands.length || rng.chance(0.1)) { out.push({ delay, intent: rest }); return; }
    let target;
    if (hunter) target = rng.weighted(cands.map((x) => [x, 1 + (threat.get(x) || 0)]));
    else if (a.power === 'check') target = rng.weighted(cands.map((x) => [x, 1 + Math.max(0, score(x))]));
    else target = rng.pick(cands);
    out.push({ delay, intent: { type: 'night', power: a.power, target }, check: (p, pr) => pr.allowed.length > 0 });
  }

  function chatter(pub, t, out) { // a sign or phrase every 6-22s, at least 3.1s apart (cooldowns)
    const s = suspect(pub);
    let at = t.span(T.sign[0], T.sign[1]);
    while (at < t.left * 0.85) {
      let intent;
      if (s && s.score >= T.thresh && rng.chance(0.45)) intent = { type: 'sign', sign: 'point', target: s.id };
      else if (rng.chance(T.phrase)) {
        intent = s && rng.chance(0.5) ? { type: 'phrase', id: 'suspect', target: s.id } : { type: 'phrase', id: rng.pick(['info', 'who', 'time', 'agree', 'disagree']) };
      } else intent = { type: 'sign', sign: rng.pick(REACTIONS) };
      out.push({ delay: at, intent });
      at += Math.max(3100, t.span(T.sign[0], T.sign[1]));
    }
  }

  function sheriff(pub, priv, t, out) { // shoot only on strong suspicion
    if (priv.role !== 'Sheriff' || priv.sheriffUsed) return;
    const s = suspect(pub);
    if (s && s.score >= 0.8) out.push({ delay: t.left * (0.5 + 0.3 * rng.next()), intent: { type: 'shoot', target: s.id } });
  }

  function discussion(pub, priv, t, out) {
    chatter(pub, t, out);
    sheriff(pub, priv, t, out);
    knownEvil(pub).forEach((k, i) => out.push({ delay: t.span(2, 8) + i * 3100, intent: { type: 'sign', sign: 'point', target: k } }));
    if (rng.chance(T.ready)) out.push({ delay: t.left * (0.35 + 0.35 * rng.next()), intent: { type: 'readyToAccuse' }, check: (p, pr) => !pr.ready });
  }

  function accusation(pub, priv, t, out) { // point first, then accuse
    sheriff(pub, priv, t, out);
    const a = priv.allowed.find((x) => x.power === 'accuse');
    const s = suspect(pub);
    if (!a || !s || !a.targets.includes(s.id)) return;
    if (s.score < KNOWN && !(s.score >= T.thresh && rng.chance(T.accuse))) return;
    const d = t.span(1, 6);
    const can = (p, pr) => pr.allowed.some((x) => x.power === 'accuse' && x.targets.includes(s.id));
    out.push({ delay: d, intent: { type: 'sign', sign: 'point', target: s.id } });
    out.push({ delay: Math.min(d + 1500, t.left * 0.9), intent: { type: 'accuse', target: s.id }, check: can });
  }

  function defense(pub, priv, t, out) {
    if (pub.defenseId === id) { // phrases at least 3.1s apart (limit 3)
      out.push({ delay: t.span(1, 3), intent: { type: 'phrase', id: 'notme' } });
      const second = Math.max(t.span(5, 9), t.span(1, 3) + 3100);
      if (second < t.left * 0.8) {
        const mate = others(pub);
        out.push({ delay: second, intent: knownEvil(pub).length ? { type: 'phrase', id: 'info' } : { type: 'phrase', id: 'with', target: rng.pick(mate).id } });
      }
      if (rng.chance(0.4)) out.push({ delay: t.left * 0.6, intent: { type: 'endDefense' } });
    } else if (rng.chance(0.6)) {
      const sign = score(pub.defenseId) >= T.thresh ? 'thumbsDown' : rng.pick(['nod', 'shrug', 'thumbsUp']);
      out.push({ delay: t.span(3, 15), intent: { type: 'sign', sign } });
    }
  }

  function chooseVote(priv, targets) {
    const cands = targets.filter((x) => x !== 'skip' && (susp.get(x) || 0) > -0.5).sort((a, b) => score(b) - score(a));
    if (!cands.length) return 'skip';
    const s = score(cands[0]);
    if (s >= KNOWN) return cands[0];
    const go = priv.team === 'evil' ? rng.chance(0.85) : s >= T.thresh * 0.7;
    return go ? cands[0] : 'skip';
  }

  function ghost(pub, t, out) {
    if (!rng.chance(0.2 + T.phrase)) return;
    const s = suspect(pub);
    const intent = s && rng.chance(0.5) ? { type: 'ghost', id: 'beware', target: s.id } : { type: 'ghost', id: rng.pick(GHOST) };
    out.push({ delay: t.span(3, 30), intent });
  }

  function plan(pub, priv, now) {
    sync(priv);
    const out = [];
    const me = pub.players.find((p) => p.id === id);
    if (!me || !priv.role) return out;
    const t = timing(pub, now);
    if (!me.alive) { ghost(pub, t, out); return out; }
    switch (pub.phase) {
      case 'ROLE_REVEAL': out.push({ delay: t.span(1, 6), intent: { type: 'ready' }, check: (p, pr) => !pr.ready }); break;
      case 'NIGHT': night(priv, t, out); break;
      case 'DISCUSSION': discussion(pub, priv, t, out); break;
      case 'ACCUSATION': accusation(pub, priv, t, out); break;
      case 'DEFENSE': defense(pub, priv, t, out); break;
      case 'VOTE': {
        const v = priv.allowed.find((x) => x.power === 'vote');
        if (v) out.push({ delay: t.span(1, 6), intent: { type: 'vote', target: chooseVote(priv, v.targets) } });
        break;
      }
      default: break;
    }
    return out;
  }

  function nominationReaction(ev, pub, priv, now, out) { // nod or shake, maybe agree within the 10s window
    const t = timing(pub, now);
    const evil = priv.team === 'evil';
    let p = evil ? (mates.has(ev.id) ? 0 : 0.5) : Math.min(0.9, 0.15 + Math.max(0, score(ev.id)) * 0.8);
    if (!evil && (susp.get(ev.id) || 0) <= -1) p = 0;
    const yes = rng.chance(p);
    out.push({ delay: t.span(0.5, 2), intent: { type: 'sign', sign: yes ? 'nod' : rng.pick(['shake', 'shrug']) } });
    if (yes) out.push({ delay: Math.min(t.span(1, 5), 7000), intent: { type: 'agree' }, check: (_, pr) => pr.allowed.some((x) => x.power === 'agree') });
  }

  function react(ev, pub, priv, now) {
    sync(priv);
    const out = [];
    const me = pub.players.find((p) => p.id === id);
    if (ev.type === 'sign' && ev.sign === 'point') {
      bump(susp, ev.target, 0.1);
      if (ev.target === id) bump(threat, ev.id, 1);
    } else if (ev.type === 'phrase' && ev.target) {
      if (ev.phrase === 'suspect') { bump(susp, ev.target, 0.15); if (ev.target === id) bump(threat, ev.id, 1); }
      else if (ev.phrase === 'trust') bump(susp, ev.target, -0.1);
    } else if (ev.type === 'nomination') {
      bump(susp, ev.id, 0.25);
      if (ev.id === id) bump(threat, ev.by, 2);
      else if (ev.by !== id && me && me.alive) nominationReaction(ev, pub, priv, now, out);
    } else if (ev.type === 'ghost' && ev.phrase === 'beware' && ev.target) bump(susp, ev.target, 0.2);
    return out;
  }

  return { personality, plan, react };
}
