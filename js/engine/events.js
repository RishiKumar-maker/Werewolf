// Tiny emitter. Handler errors are collected in `errors`, never thrown into the engine.
export const PUBLIC_EVENTS = Object.freeze([
  'phase', 'sign', 'phrase', 'text', 'nomination', 'nominationConfirmed', 'voted', 'voteReveal',
  'death', 'shot', 'gameOver', 'reject',
]);
export const PRIVATE_EVENTS = Object.freeze(['role', 'teammates', 'result', 'poisoned', 'ghost']);
export const isPrivateEvent = (type) => PRIVATE_EVENTS.includes(type);

export function createEmitter() {
  const subs = new Map();
  const errors = [];
  const off = (type, fn) => {
    const list = subs.get(type);
    if (list) subs.set(type, list.filter((f) => f !== fn));
  };
  const on = (type, fn) => {
    if (typeof fn !== 'function') return () => {};
    subs.set(type, [...(subs.get(type) || []), fn]);
    return () => off(type, fn);
  };
  const emit = (type, payload) => { // handlers get (payload, type); '*' hears everything
    [...(subs.get(type) || []), ...(subs.get('*') || [])].forEach((fn) => {
      try {
        fn(payload, type);
      } catch (e) {
        if (errors.length < 50) errors.push({ type, message: String((e && e.message) || e) });
      }
    });
  };
  return { on, off, emit, errors };
}
