// Phase 15: connects the game to the sound engine: UI taps, the stage cues, public game events, the tablet and the ambience.
// Every handler is wrapped so a sound problem can never break the game.
import { CUE_SOUNDS, EVENT_TYPES, TABLET_SOUNDS, ambienceFor, phaseOf, screenAmbience, soundsForEvent, uiSoundFor } from '../data/soundmap.js';
import { log } from '../core/log.js';

const safe = (fn) => (...a) => { try { return fn(...a); } catch (e) { log('warn', 'sound hook', e); return undefined; } };

// button presses (the first one also unlocks audio); keyboard "clicks" (detail 0) sound like a press too
export function bindUi(doc, sfx) {
  const down = safe((e) => { sfx.unlock(); const n = uiSoundFor(e.target); if (n) sfx.play(n); });
  const key = safe((e) => { if (e.detail === 0) { const n = uiSoundFor(e.target); if (n) sfx.play(n); } });
  doc.addEventListener('pointerdown', down, true);
  doc.addEventListener('click', key, true);
  return () => { doc.removeEventListener('pointerdown', down, true); doc.removeEventListener('click', key, true); };
}

// stage.fx.onCue('thunder' | 'shot' | 'slam'): the visual effect and its sound start together
export function bindCues(stage, sfx) {
  if (!stage || !stage.fx || typeof stage.fx.onCue !== 'function') return () => {};
  const off = stage.fx.onCue(safe((cue) => { const n = CUE_SOUNDS[cue]; if (n) sfx.play(n); }));
  return typeof off === 'function' ? off : () => {};
}

// the public events of one game view (solo, host or guest) and the ambience that follows the phase
export function bindView(view, sfx) {
  const offs = [];
  EVENT_TYPES.forEach((type) => {
    const off = view.on(type, safe((e) => {
      const ctx = { accusedMe: () => { const id = (e && e.defenseId) || (view.state && view.state.defenseId); return !!(id && view.me && id === view.me.id); } }; // the phase event carries defenseId itself
      soundsForEvent(type, e || {}, ctx).forEach((n) => sfx.play(n));
      if (type === 'phase') sfx.setAmbience(ambienceFor(phaseOf(e)));
    }));
    if (typeof off === 'function') offs.push(off);
  });
  if (view.state && view.state.phase) sfx.setAmbience(ambienceFor(view.state.phase));
  return () => offs.forEach((f) => f());
}

export const bindScreens = (sfx) => safe((name) => { sfx.setAmbience(screenAmbience(name)); });

// the tablet has no event of its own, so its root element is watched: open and close are read from hidden / class / display
const OPEN = /open|active|shown|visible/i;
const CLOSED = /closed|collapsed/i;
export function isOpen(el, win = window) {
  const cls = typeof el.className === 'string' ? el.className : '';
  if (CLOSED.test(cls)) return false;
  if (OPEN.test(cls)) return !el.hidden;
  if (el.hidden || el.getAttribute('aria-hidden') === 'true') return false;
  const cs = win.getComputedStyle(el);
  return cs.display !== 'none' && cs.visibility !== 'hidden';
}
export function watchOpen(el, { open, close }, win = window) {
  let state = isOpen(el, win);
  const mo = new win.MutationObserver(safe(() => { const now = isOpen(el, win); if (now !== state) { state = now; (now ? open : close)(); } }));
  mo.observe(el, { attributes: true, attributeFilter: ['hidden', 'class', 'style', 'aria-hidden'] });
  return () => mo.disconnect();
}
export function findTablet(doc) { // the outermost element whose class mentions "tablet"
  const all = [...doc.querySelectorAll('#tablet, [class*="tablet"]')].filter((e) => !/^(LINK|SCRIPT|STYLE)$/.test(e.tagName));
  return all.find((e) => !all.some((o) => o !== e && o.contains(e))) || null;
}
const watched = new WeakSet();
export function bindTablet(doc, sfx, win = window) { // call after the game UI exists; returns the element or null (then it is logged once per call)
  const el = findTablet(doc);
  if (!el) { log('warn', 'sound hook: no tablet element found, tablet_open and tablet_close stay silent'); return null; }
  if (!watched.has(el)) { watched.add(el); watchOpen(el, { open: () => sfx.play(TABLET_SOUNDS.open), close: () => sfx.play(TABLET_SOUNDS.close) }, win); }
  return el;
}
