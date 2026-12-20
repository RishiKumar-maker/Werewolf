// Phase 15: every sound name the game can ask for, what each one is, and which game events play which sound.
// No audio files ship with the game yet: the names, the map and assets/sounds/README.md are the contract for the sound guide.
export const SOUND_EXT = 'mp3';

// loop: plays until replaced (only the three ambience beds); volume: 0..1 before the master volume; cooldown: ms before the same sound may repeat
const one = (volume, cooldown, seconds, mood) => Object.freeze({ loop: false, volume, cooldown, seconds, mood });
const loop = (seconds, mood) => Object.freeze({ loop: true, volume: 1, cooldown: 0, seconds, mood });
export const SOUND_INFO = Object.freeze({
  ui_tap: one(0.5, 40, '0.05-0.12', 'soft wooden tick, a fingertip on a polished table'),
  ui_confirm: one(0.6, 80, '0.15-0.3', 'warm two-note chime, gentle and final'),
  ui_error: one(0.6, 120, '0.2-0.35', 'dull low knock, not harsh'),
  role_reveal: one(0.8, 500, '1.5-2.5', 'a paper card turned over under a low string swell'),
  candle_snuff: one(0.7, 150, '0.6-1.0', 'a quick puff and a hiss of smoke'),
  candle_light: one(0.6, 150, '0.5-0.9', 'a match strike and a flame catching'),
  thunder: one(0.9, 1500, '2.5-4', 'distant rolling thunder, deep and soft-edged, not a crack'),
  rain_loop: loop('20-40, seamless', 'steady rain on tall windows'),
  ambience_day: loop('30-60, seamless', 'quiet manor: a ticking clock, a low fire, muffled wind'),
  ambience_night: loop('30-60, seamless', 'darker room tone: creaking timber, distant wind, a faint drone'),
  heartbeat: one(0.7, 800, '1.0-2.0', 'two slow muffled beats, tense'),
  sign_point: one(0.5, 100, '0.2-0.4', 'a swish of sleeve and one soft knock on the table'),
  sign_slam: one(0.8, 200, '0.4-0.8', 'a fist on heavy wood, plates rattling'),
  sign_generic: one(0.4, 100, '0.15-0.3', 'a small cloth rustle'),
  nomination: one(0.6, 300, '0.6-1.0', 'a single low bell'),
  gavel: one(0.7, 300, '0.4-0.7', 'one wooden gavel strike'),
  token_slide: one(0.5, 80, '0.2-0.4', 'a wooden token sliding across the table'),
  vote_reveal: one(0.7, 500, '1.2-2.0', 'tokens flipping one after another, rising tension'),
  death_sting: one(0.8, 500, '1.5-2.5', 'a low dissonant string note, fading'),
  shot: one(0.9, 300, '0.6-1.2', 'one flintlock pistol shot with a short echo in a hall'),
  win_good: one(0.8, 1000, '3-5', 'a warm resolving chord, dawn light, relief'),
  win_evil: one(0.8, 1000, '3-5', 'a slow minor chord, candles guttering, cold'),
  tablet_open: one(0.4, 120, '0.3-0.5', 'a soft glassy slide, the tablet waking'),
  tablet_close: one(0.4, 120, '0.2-0.4', 'a quieter reverse of tablet_open'),
});
export const SOUND_NAMES = Object.freeze(Object.keys(SOUND_INFO));

// ambience = which looping beds play under a state; the storm never stops, only its level and the room tone change
export const AMBIENCE = Object.freeze({
  off: Object.freeze([]),
  menu: Object.freeze([{ name: 'rain_loop', volume: 0.5 }, { name: 'ambience_night', volume: 0.45 }]),
  day: Object.freeze([{ name: 'rain_loop', volume: 0.35 }, { name: 'ambience_day', volume: 0.5 }]),
  night: Object.freeze([{ name: 'rain_loop', volume: 0.55 }, { name: 'ambience_night', volume: 0.5 }]),
});
export const ambienceFor = (phase) => (phase === 'NIGHT' ? 'night' : 'day');
export const screenAmbience = (screen) => (screen === 'menu' ? 'menu' : screen === 'game' ? 'day' : screen === 'scene' ? 'night' : 'off');

// stage.fx.onCue(fn) names -> sounds (the visual effect and its sound fire together)
export const CUE_SOUNDS = Object.freeze({ thunder: 'thunder', shot: 'shot', slam: 'sign_slam' });
export const TABLET_SOUNDS = Object.freeze({ open: 'tablet_open', close: 'tablet_close' });

// public game events -> the sounds to play now. ctx.accusedMe(): true while the local player is the one defending.
// shot and slam are left to the stage cues so the sound lands with the flash and the table jolt.
export const phaseOf = (e) => (e && (e.phase || e.to || e.name)) || '';
export function soundsForEvent(type, e = {}, ctx = {}) {
  switch (type) {
    case 'phase': {
      const ph = phaseOf(e);
      if (ph === 'ROLE_REVEAL') return ['candle_light', 'role_reveal'];
      if (ph === 'DEFENSE' && ctx.accusedMe && ctx.accusedMe()) return ['heartbeat'];
      return [];
    }
    case 'sign': return !e.sign || e.sign === 'slam' ? [] : [e.sign === 'point' ? 'sign_point' : 'sign_generic'];
    case 'nomination': return ['nomination'];
    case 'nominationConfirmed': return ['gavel'];
    case 'voted': return ['token_slide'];
    case 'voteReveal': return ['vote_reveal'];
    case 'death': return ['death_sting', 'candle_snuff'];
    case 'gameOver': return [String(e.winner || '').toLowerCase().includes('evil') ? 'win_evil' : 'win_good'];
    case 'reject': return ['ui_error'];
    default: return [];
  }
}
export const EVENT_TYPES = Object.freeze(['phase', 'sign', 'nomination', 'nominationConfirmed', 'voted', 'voteReveal', 'death', 'gameOver', 'reject']);

// a pressed element -> its tap sound (primary buttons confirm); disabled buttons and everything that is not a button are silent
export function uiSoundFor(el) {
  const b = el && el.closest ? el.closest('button, [role="button"]') : null;
  if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true') return null;
  return b.classList.contains('fl-primary') ? 'ui_confirm' : 'ui_tap';
}
