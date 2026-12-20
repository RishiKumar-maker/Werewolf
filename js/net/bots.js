// Bot factory for the host (Phase 11): fills empty seats and takes over for players who left. js/bots/bot.js was not visible when this was
// written, so createBot is called through an adapter: declared option names first, then the likely shapes. Anything that returns an object
// with update() counts. null means "no bot could be made" and the caller leaves the seat idle.
import { log } from '../core/log.js';
import { declaredKeys, pick } from '../session/start.js';

export function botFactory(createBot) {
  let lastError = null;
  const make = ({ id, name, seat, port, seed }) => {
    const bag = { id, name, seat, port, seed, rng: undefined, now: port && port.now, kind: 'bot' };
    const keys = declaredKeys(createBot);
    const attempts = [keys ? [pick(bag, keys)] : null, [bag], [port, bag], [id, port], [id, name, port]].filter(Boolean);
    for (const args of attempts) {
      try { const b = createBot(...args); if (b && typeof b.update === 'function') { if (!b.kind) b.kind = 'bot'; return b; } } catch (e) { lastError = e; }
    }
    log('error', `bot factory: createBot could not be called (${lastError && lastError.message}); seat ${id} stays idle`);
    return null;
  };
  return make;
}
export async function loadBotFactory() { // the real thing; the host works without it (humans only)
  try { const m = await import('../bots/bot.js'); return typeof m.createBot === 'function' ? botFactory(m.createBot) : null; } catch (e) { log('error', 'no bots available', e); return null; }
}
