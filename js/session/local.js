// Local session: engine + controllers (you + bots) + ticker. headless = manual advance() only (simulations).
import { createEngine } from '../engine/engine.js';
import { randomSeed } from '../engine/rng.js';
import { createBot } from '../bots/bot.js';
import { createGameView } from './gameview.js';
import { log } from '../core/log.js';
import { S } from '../data/strings.js';

const HUMAN = 'you';
const OK = Object.freeze({ ok: true });

export function createLocalSession(opts = {}) {
  const cfg = { botCount: 4, human: true, speed: 1, fast: false, ...opts };
  const seed = Number.isFinite(cfg.seed) ? cfg.seed >>> 0 : randomSeed();
  const controllers = new Map();
  const errors = [];
  let engine = null;
  let view = null;
  let clock = 1000; // virtual ms: the engine and every bot read this clock
  let timer = 0;
  let lastReal = 0;

  const maxBots = () => (cfg.human ? 7 : 8);
  function roster() {
    const list = [];
    if (cfg.human) list.push({ id: HUMAN, name: cfg.humanName || S.tm.you, kind: 'local' });
    for (let i = 0; i < cfg.botCount; i++) list.push({ id: `b${i + 1}`, name: S.botNames[i % S.botNames.length], kind: 'bot' });
    return list;
  }
  const fail = (e, where) => {
    log('error', where, e);
    if (errors.length < 50) errors.push(`${where}: ${(e && e.message) || e}`);
  };
  const port = (id) => ({
    dispatch: (intent) => engine.dispatch(id, intent),
    publicState: () => engine.publicState(),
    privateState: () => engine.privateState(id),
    now: () => clock,
  });
  function route(payload, type) { // private events go to their seat only, public ones to everybody
    const ev = { type, ...payload };
    if (payload.to !== undefined) {
      const c = controllers.get(payload.to);
      if (c) c.onPrivate(ev);
    } else controllers.forEach((c) => c.onPublic(ev));
  }

  function advance(dt) {
    if (!engine) return;
    clock += dt;
    try { engine.tick(clock); } catch (e) { fail(e, 'engine.tick'); }
    controllers.forEach((c) => { try { c.update(clock); } catch (e) { fail(e, `controller ${c.id}`); } });
    if (view) view._refresh();
  }
  function frame() {
    const real = performance.now();
    advance(Math.min(real - lastReal, 1000) * cfg.speed);
    lastReal = real;
  }

  function start() {
    if (engine) return { ok: false, reason: 'already_started' };
    const list = roster();
    const force = cfg.human && cfg.forceRole ? { id: HUMAN, role: cfg.forceRole } : null;
    engine = createEngine({
      players: list.map((p) => ({ id: p.id, name: p.name })), seed, now: () => clock,
      settings: { ...cfg.settings, fast: !!cfg.fast, forceRole: force },
    });
    let n = 0;
    list.forEach((p) => {
      if (p.kind === 'bot') {
        n += 1;
        controllers.set(p.id, createBot({ id: p.id, name: p.name, api: port(p.id), seed: (seed + 7919 * n) >>> 0 }));
      } else controllers.set(p.id, { id: p.id, name: p.name, kind: 'local', onPublic() {}, onPrivate() {}, update() {} });
    });
    engine.on('*', route);
    if (cfg.human) view = createGameView({ engine, meId: HUMAN, now: () => clock });
    const res = engine.start();
    if (!res.ok) { engine = null; view = null; controllers.clear(); return res; }
    if (!cfg.headless) { lastReal = performance.now(); timer = setInterval(frame, 100); }
    return OK;
  }

  return {
    seed, errors, roster, start, advance,
    get engine() { return engine; },
    get view() { return view; },
    get started() { return !!engine; },
    get botCount() { return cfg.botCount; },
    get speed() { return cfg.speed; },
    get controllers() { return [...controllers.values()]; },
    humanId: cfg.human ? HUMAN : null,
    now: () => clock,
    addBot() { if (!engine && cfg.botCount < maxBots()) cfg.botCount += 1; return cfg.botCount; },
    removeBot() { if (!engine && cfg.botCount > 0) cfg.botCount -= 1; return cfg.botCount; },
    setForceRole(role) { cfg.forceRole = role || null; },
    setSpeed(n) { cfg.speed = [1, 2, 4].includes(n) ? n : 1; },
    stop() { clearInterval(timer); timer = 0; },
  };
}
