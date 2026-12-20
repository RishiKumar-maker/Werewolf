// Bot controller: schedules the brain's plans with humanized delays and sends intents through its own port.
import { createRng } from '../engine/rng.js';
import { createBrain } from './brain.js';

// api = { dispatch(intent), publicState(), privateState(), now() }: only public state and this bot's own private state.
// Cooldown groups mirror the engine (sign 2s, talk 3s) so bots do not spam refused intents.
const COOL = { sign: ['sign', 2100], phrase: ['talk', 3100], text: ['talk', 3100], ghost: ['talk', 3100] };

export function createBot({ id, name, api, seed }) {
  const brain = createBrain(id, createRng(seed));
  let queue = [];
  let key = '';
  const lastAt = {};
  const same = (q, pub) => q.phase === pub.phase && q.day === pub.day && q.defenseId === pub.defenseId;
  const enqueue = (items, pub, now) => items.forEach((i) => queue.push({
    at: now + i.delay, intent: i.intent, check: i.check, phase: pub.phase, day: pub.day, defenseId: pub.defenseId,
  }));
  function handle(ev) {
    const pub = api.publicState();
    const now = api.now();
    enqueue(brain.react(ev, pub, api.privateState(), now), pub, now);
  }
  return {
    id, name, kind: 'bot', personality: brain.personality,
    onPublic: handle,
    onPrivate: handle,
    update(now) {
      const pub = api.publicState();
      if (pub.phase === 'LOBBY' || pub.phase === 'GAME_OVER') return;
      const priv = api.privateState();
      const me = pub.players.find((p) => p.id === id);
      const k = `${pub.phase}|${pub.day}|${pub.defenseId}|${me ? me.alive : ''}`;
      if (k !== key) {
        key = k;
        queue = queue.filter((q) => same(q, pub));
        enqueue(brain.plan(pub, priv, now), pub, now);
      }
      const due = queue.filter((q) => q.at <= now).sort((a, b) => a.at - b.at);
      if (!due.length) return;
      queue = queue.filter((q) => q.at > now);
      due.forEach((q) => {
        if (!same(q, pub) || (q.check && !q.check(pub, priv))) return;
        if (me && !me.alive && q.intent.type !== 'ghost') return;
        const cool = COOL[q.intent.type];
        if (cool && now - (lastAt[cool[0]] ?? -1e9) < cool[1]) return;
        if (cool) lastAt[cool[0]] = now;
        api.dispatch(q.intent);
      });
    },
  };
}
