// Headless bot-only games on a virtual clock. __game.simulate(n) in the console (debug=1).
import { createLocalSession } from './local.js';
import { createRng } from '../engine/rng.js';

const STEP = 250; // virtual ms per advance
const CAP = 4 * 3600 * 1000; // give up on a game after 4 virtual hours

export function simulate(n = 20, opts = {}) {
  const base = opts.seed ?? 1;
  const pick = createRng(base);
  const res = { games: n, finished: 0, unfinished: 0, winners: { good: 0, evil: 0 }, winrate: {}, avgDays: 0, rejects: {}, errors: [], ms: 0 };
  const t0 = performance.now();
  let days = 0;
  for (let i = 0; i < n; i++) {
    const players = opts.players || 4 + pick.int(5);
    const s = createLocalSession({ human: false, botCount: players, seed: base * 1000 + i, fast: opts.fast !== false, headless: true });
    const started = s.start();
    if (!started.ok) { res.errors.push(`game ${i}: ${started.reason}`); continue; }
    s.engine.on('reject', (r) => { res.rejects[r.reason] = (res.rejects[r.reason] || 0) + 1; });
    let t = 0;
    while (s.engine.publicState().phase !== 'GAME_OVER' && t < CAP) { s.advance(STEP); t += STEP; }
    const pub = s.engine.publicState();
    s.errors.concat(s.engine.errors.map((e) => `${e.type}: ${e.message}`)).forEach((m) => res.errors.push(`game ${i} (seed ${s.seed}): ${m}`));
    if (pub.phase === 'GAME_OVER') {
      res.finished += 1;
      res.winners[pub.winner] += 1;
      days += pub.day;
    } else res.unfinished += 1;
  }
  const done = Math.max(1, res.finished);
  res.avgDays = Math.round((days / done) * 10) / 10;
  res.winrate = { good: Math.round((res.winners.good / done) * 100), evil: Math.round((res.winners.evil / done) * 100) };
  res.ms = Math.round(performance.now() - t0);
  return res;
}
