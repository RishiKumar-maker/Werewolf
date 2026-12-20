// All UI text lives here.
export const S = Object.freeze({
  title: 'Dinner at Blackwood Manor',
  tagline: 'Up to eight guests. One of them is the killer.',
  loading: 'Lighting the candles...',
  start: 'Start',
  menuBack: 'Menu',
  rotateTitle: 'Rotate your device',
  rotateHint: 'Blackwood Manor is played in landscape.',
  errNoWebgl: 'This browser cannot run 3D graphics (WebGL). Try an up-to-date Chrome, Edge, Firefox or Safari.',
  errGeneric: 'Something went wrong. Please reload the page.',
  phrases: Object.freeze({
    suspect: 'I suspect {target}.', trust: 'I trust {target}.', with: 'I was with {target}.',
    quiet: '{target} is too quiet.', notme: "It wasn't me!", agree: 'I agree.', disagree: 'I disagree.',
    info: 'I have information.', who: 'Who has information?', skip: "Let's skip today.",
    sorry: 'Sorry, my mistake.', time: "We're running out of time.",
  }),
  ghostPhrases: Object.freeze({
    beware: 'Beware {target}.', sawNothing: 'I saw nothing.', lookCloser: 'Look closer.',
    lying: 'They are lying.', quick: 'It was quick...', careful: 'Be careful.',
  }),
});
