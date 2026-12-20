// Starts a real local game from the setup options (Phase 10 part 2): createLocalSession + createGameView, then begins the game.
// The session API was not visible when this was written, so it ADAPTS: it reads how createLocalSession declares its options,
// tries the likely call shapes (total or bot count, object or positional), checks the result really has the requested table,
// disposes every failed attempt, and says exactly what it tried when nothing worked. If it does fail, only this file needs a fix.
import { log } from '../core/log.js';

const BEGIN = ['start', 'begin', 'startGame', 'beginGame'];
const STOP = ['dispose', 'destroy', 'stop', 'close', 'end'];
const PAUSE = ['pause', 'setPaused']; // pause(true) / setPaused(true)
const RESUME = ['resume', 'unpause', 'setPaused']; // resume() / setPaused(false); a bare pause() is never called to resume
const call = (o, names, ...args) => { const n = names.find((k) => o && typeof o[k] === 'function'); return n ? [true, o[n](...args), n] : [false]; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function declaredKeys(fn) { // keys of a destructured options parameter: function f({ a, b = 1, c: d }) -> [a, b, c]
  try {
    const m = Function.prototype.toString.call(fn).match(/^[^(]*\(\s*\{([^}]*)\}/);
    return m ? m[1].split(',').map((p) => p.trim().split(/[:=\s]/)[0]).filter(Boolean) : null;
  } catch (e) { return null; }
}
const bagFor = (total, bots, o, extra) => ({ players: total, numPlayers: total, playerCount: total, count: total, size: total, total, bots, botCount: bots, numBots: bots, name: o.name, playerName: o.name, humanName: o.name, settings: o.settings, seed: extra.seed, speed: extra.speed, human: true, humans: 1 });
export const pick = (bag, keys) => Object.fromEntries(keys.filter((k) => k in bag && bag[k] !== undefined).map((k) => [k, bag[k]]));
const viewOf = (session, gv) => { // the session's GameView: session.view, session.getView(), or createGameView(session)
  const v = session && (session.view || (typeof session.getView === 'function' && session.getView()));
  if (v) return v;
  if (gv && typeof gv.createGameView === 'function') return gv.createGameView(session);
  throw new Error('no GameView (session.view / createGameView missing)');
};
const stop = (session) => { try { call(session, STOP); } catch (e) { /* already gone */ } };

async function defaultDeps() {
  const [local, gameview] = await Promise.all([import('./local.js'), import('./gameview.js')]);
  return { local, gameview };
}

export async function startLocalGame(opts, deps) {
  const { local, gameview } = deps || await defaultDeps();
  const create = local && local.createLocalSession;
  if (typeof create !== 'function') throw new Error(`js/session/local.js exports no createLocalSession (it exports: ${Object.keys(local || {}).join(', ') || 'nothing'})`);
  const n = Math.round(opts.players);
  const extra = { seed: opts.seed ?? (Math.random() * 4294967296) >>> 0, speed: opts.speed ?? 1 };
  const keys = declaredKeys(create);
  const tried = [];
  const seen = new Set();
  const attempts = [];
  const shapes = [keys ? (bag) => [pick(bag, keys)] : null, (bag) => [bag], (bag, total) => [total, bag]]; // declared options only, everything, positional
  for (const shape of shapes) {
    if (!shape) continue;
    for (const total of [n, n - 1]) { // "players" may count everyone or only the bots
      const args = shape(bagFor(total, n - 1, opts, extra), total);
      const id = JSON.stringify(args);
      if (!seen.has(id)) { seen.add(id); attempts.push({ args, label: `createLocalSession(${args.map((a) => (typeof a === 'object' ? `{${Object.keys(a).filter((k) => a[k] !== undefined).join(',')}}` : a)).join(', ')})` }); }
    }
  }
  for (const a of attempts) {
    let session = null;
    try {
      session = await create(...a.args);
      if (!session || typeof session !== 'object') throw new Error('returned no session');
      const view = viewOf(session, gameview);
      if (!view || typeof view.on !== 'function' || typeof view.send !== 'function' || !view.state) throw new Error('the view has no state/on/send');
      const got = (view.state.players || []).length;
      if (got !== n) throw new Error(`built a table of ${got}, wanted ${n}`);
      await begin(session, view);
      return handle(session, view);
    } catch (e) {
      tried.push(`${a.label}: ${(e && e.message) || e}`);
      if (session) stop(session);
    }
  }
  log('error', 'startLocalGame: every attempt failed', tried.join('\n'));
  const err = new Error(`${tried.length} ways to call createLocalSession failed; the last: ${tried[tried.length - 1]}. Details are in the log (debug=1).`);
  err.attempts = tried;
  throw err;
}

async function begin(session, view) { // a session may start at once or wait in LOBBY for a start call
  const running = () => view.state.phase && view.state.phase !== 'LOBBY';
  if (running()) return;
  const [did] = call(session, BEGIN);
  if (!did) { try { view.send({ type: 'start' }); } catch (e) { /* not an intent here */ } }
  for (let i = 0; i < 30 && !running(); i++) await wait(50);
  if (!running()) throw new Error(`the game stayed in ${view.state.phase || 'no phase'} (session methods: ${Object.keys(session).join(', ')})`);
}

function handle(session, view) {
  if (typeof window !== 'undefined' && /[?&]debug=1/.test(window.location.search)) window.__game = { ...(window.__game || {}), session, view };
  return {
    view, session,
    pause(b) { try { return call(session, b ? PAUSE : RESUME, b ? true : false)[0]; } catch (e) { return false; } }, // false when this session cannot pause
    dispose() { stop(session); if (typeof window !== 'undefined' && window.__game && window.__game.session === session) delete window.__game; },
  };
}
