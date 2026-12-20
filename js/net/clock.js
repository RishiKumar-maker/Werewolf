// Timers behind one small interface so the network code can be tested with a manual clock.
export const realClock = () => ({
  now: () => Date.now(),
  every(ms, fn) { const t = setInterval(fn, ms); return () => clearInterval(t); },
  after(ms, fn) { const t = setTimeout(fn, ms); return () => clearTimeout(t); },
});
