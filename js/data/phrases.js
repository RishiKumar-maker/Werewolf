// Quick phrase ids (spec 6.5). Text lives in strings.js (S.phrases / S.ghostPhrases).
export const PHRASES = Object.freeze([
  { id: 'suspect', target: true }, { id: 'trust', target: true }, { id: 'with', target: true },
  { id: 'quiet', target: true }, { id: 'notme' }, { id: 'agree' }, { id: 'disagree' }, { id: 'info' },
  { id: 'who' }, { id: 'skip' }, { id: 'sorry' }, { id: 'time' },
]);
export const GHOST_PHRASES = Object.freeze([
  { id: 'beware', target: true }, { id: 'sawNothing' }, { id: 'lookCloser' }, { id: 'lying' },
  { id: 'quick' }, { id: 'careful' },
]);
