// Sign ids double as avatar clip names (spec 6.4). `target: true` means a seat is required.
export const SIGNS = Object.freeze([
  { id: 'point', target: true }, { id: 'nod' }, { id: 'shake' }, { id: 'shrug' }, { id: 'gasp' },
  { id: 'thumbsUp' }, { id: 'thumbsDown' }, { id: 'raiseHand' }, { id: 'slam' },
]);
export const SIGN_IDS = Object.freeze(SIGNS.map((s) => s.id));
