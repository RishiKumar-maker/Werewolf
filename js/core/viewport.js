// Portrait overlay + pause signal, resize events, first-tap fullscreen / wake lock.
import { S } from '../data/strings.js';
import { log } from './log.js';

const subs = { resize: [], portrait: [], firsttap: [] };
let portrait = false;
let overlay = null;
let raf = 0;
let wake = null;
let wantWake = false;

export const on = (type, fn) => { (subs[type] || (subs[type] = [])).push(fn); };
export const isPortrait = () => portrait;
export const getSize = () => ({
  w: Math.max(1, Math.round(window.innerWidth)),
  h: Math.max(1, Math.round(window.innerHeight)),
});

function emit(type, data) {
  (subs[type] || []).forEach((fn) => {
    try { fn(data); } catch (e) { log('error', `handler ${type}`, e); }
  });
}

function buildOverlay() {
  overlay = document.createElement('div');
  overlay.id = 'rotate';
  overlay.hidden = true;
  const icon = document.createElement('div');
  icon.className = 'rotate-icon';
  const title = document.createElement('p');
  title.className = 'rotate-title';
  title.textContent = S.rotateTitle;
  const hint = document.createElement('p');
  hint.className = 'rotate-hint';
  hint.textContent = S.rotateHint;
  overlay.append(icon, title, hint);
  document.body.appendChild(overlay);
}

function update() {
  raf = 0;
  const { w, h } = getSize();
  const p = h > w;
  if (p !== portrait) {
    portrait = p;
    overlay.hidden = !p;
    emit('portrait', p);
  }
  emit('resize', { w, h, portrait });
}

const schedule = () => { if (!raf) raf = requestAnimationFrame(update); };

async function acquireWake() {
  try {
    if (navigator.wakeLock && document.visibilityState === 'visible') {
      wake = await navigator.wakeLock.request('screen');
    }
  } catch (e) {
    log('warn', 'wakeLock', e);
  }
}

function lockLandscape() {
  try {
    const p = window.screen.orientation && window.screen.orientation.lock('landscape');
    if (p && p.catch) p.catch(() => {});
  } catch (e) { /* not supported (iOS), the overlay covers it */ }
}

function onFirstTap() {
  window.removeEventListener('pointerdown', onFirstTap, true);
  try {
    const el = document.documentElement;
    const rf = el.requestFullscreen || el.webkitRequestFullscreen;
    const isFull = document.fullscreenElement || document.webkitFullscreenElement;
    if (rf && !isFull) Promise.resolve(rf.call(el, { navigationUI: 'hide' })).then(lockLandscape, lockLandscape);
    else lockLandscape();
  } catch (e) {
    log('warn', 'fullscreen', e);
  }
  wantWake = true;
  acquireWake();
  emit('firsttap');
}

export function initViewport() {
  buildOverlay();
  const stop = (e) => e.preventDefault();
  ['contextmenu', 'gesturestart', 'gesturechange', 'gestureend', 'dragstart'].forEach((t) => document.addEventListener(t, stop));
  window.addEventListener('resize', schedule);
  window.addEventListener('orientationchange', () => { schedule(); setTimeout(schedule, 300); });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', schedule);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && wantWake) acquireWake();
  });
  window.addEventListener('pointerdown', onFirstTap, true);
  update();
}
