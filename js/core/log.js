// 200-entry ring buffer plus global error capture.
const MAX = 200;
const buf = [];

const text = (a) => {
  try {
    if (typeof a === 'string') return a;
    if (a instanceof Error) return a.message;
    return JSON.stringify(a);
  } catch (e) {
    return String(a);
  }
};

export function log(level, ...args) {
  buf.push({ t: Date.now(), level, msg: args.map(text).join(' ').slice(0, 300) });
  if (buf.length > MAX) buf.shift();
}

export const getLog = () => buf.slice();

export function initLog() {
  window.addEventListener('error', (e) => {
    const where = e.filename ? `${e.filename.split('/').pop()}:${e.lineno}` : '';
    log('error', e.message, where);
  });
  window.addEventListener('unhandledrejection', (e) => log('error', 'unhandledrejection', e.reason));
}
