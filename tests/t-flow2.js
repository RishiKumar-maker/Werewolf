// Phase 10, part 2: flow cards, game over, pause menu, and the whole loop (menu -> solo game -> game over -> play again) on mocks.
import { ok, eq, test } from './harness.js';
import { createSettings } from '../js/core/settings.js';
import { createLoop } from '../js/ui/loop.js';
import { mountWatch } from '../js/ui/watch.js';
import { mockView, mockScene, flush } from './uimock.js';
import { setup, toNight, q, qa, byText, click, key, OTHERS } from './uikit.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const store = () => { const m = {}; return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = String(v); } }; };
const text = (sel) => (q(sel) ? q(sel).textContent : null);

test('cards: dawn names the dead (or nobody), a tap hides it, the next phase clears it', async () => {
  const t = await setup({ role: 'Civilian', phase: 'NIGHT' }); t.view.go('NIGHT', { day: 1 }); t.view.go('DAWN', { day: 1 }); t.view.kill('b2'); await flush();
  eq([q('.fl-dawn').hidden, text('.fl-dawn .fl-title'), text('.fl-dawn .fl-line')], [false, 'Dawn', '4 Bram did not wake up.'], 'the dead are named, no cause, no role');
  click(q('.fl-dawn')); await flush(); eq(q('.fl-dawn').hidden, true, 'a tap hides it'); t.g.refresh(); eq(q('.fl-dawn').hidden, true, 'and it stays hidden'); t.view.go('DISCUSSION', { day: 1 }); await flush(); eq(q('.fl-dawn').hidden, true, 'gone with the phase'); t.done();
  const n = await setup({ role: 'Civilian', phase: 'NIGHT' }); n.view.go('DAWN', { day: 1 }); await flush(); eq(text('.fl-dawn .fl-line'), 'Nobody died tonight.', 'nobody died'); n.done();
});

test('cards: the defense banner and the vote-result card', async () => {
  const t = await setup({ role: 'Civilian', phase: 'DISCUSSION' }); t.view.state.nominees = [{ id: 'b1', confirmed: true }, { id: 'b3', confirmed: true }];
  t.view.go('DEFENSE', { day: 1, defenseId: 'b1' }); await flush(); eq([q('.fl-defense').hidden, text('.fl-defense strong'), q('.fl-defense small')], [false, 'Ada defends themselves.', null], 'banner names the accused'); ok(/\d:\d\d/.test(text('.fl-defense .fl-time')), 'with the time left');
  t.view.go('DEFENSE', { defenseId: 'you' }); await flush(); ok(text('.fl-defense small').includes('Your defense'), 'the accused is told what to do'); t.view.go('VOTE', { votedIds: ['b2'] }); await flush(); eq(q('.fl-defense').hidden, true, 'banner gone');
  t.view.emit('voteReveal', { votes: [{ id: 'you', target: 'b1' }, { id: 'b2', target: 'b1' }, { id: 'b3', target: 'skip' }], counts: { b1: 2, b3: 0 }, skip: 1, eliminated: 'b1' }); t.view.go('VOTE_RESULT', {}); await flush();
  eq([q('.fl-result').hidden, qa('.fl-result .fl-row').map((e) => e.textContent), text('.fl-outcome')], [false, ['3 Ada2', '6 Cora0', 'Skip1'], 'Ada is eliminated.'], 'counts per nominee, skips, outcome'); click(q('.fl-result')); await flush(); eq(q('.fl-result').hidden, true, 'a tap hides it'); t.done();
  const n = await setup({ role: 'Civilian', phase: 'DISCUSSION' }); n.view.state.nominees = [{ id: 'b1', confirmed: true }]; n.view.go('VOTE_RESULT', {}); n.view.emit('voteReveal', { votes: [], counts: {}, skip: 0, eliminated: null }); await flush();
  eq(text('.fl-outcome'), 'Nobody is eliminated.', 'a tie or all skips'); n.done();
});

test('game over: winners, every role, Play Again / Menu, hide and reopen; works from the event or from the public state', async () => {
  const calls = []; const t = await setup({ role: 'Detective', phase: 'VOTE', hooks: { onAgain: () => calls.push('again'), onMenu: () => calls.push('menu') } }); t.view.kill('b1');
  t.view.emit('gameOver', { winner: 'evil', winners: ['b1', 'b2'], roles: { you: 'Detective', b1: 'Killer', b2: 'Accomplice', b3: 'Civilian', b4: 'Doctor' } }); t.view.go('GAME_OVER', {}); await flush();
  eq([q('.fl-over').hidden, text('.fl-banner-line'), text('.fl-over .fl-note')], [false, 'Evil wins!', 'You lost.'], 'result for you'); const rows = qa('.fl-prow');
  eq([rows.length, rows[1].textContent.includes('Killer'), rows[1].classList.contains('win'), rows[1].classList.contains('dead'), rows[0].classList.contains('me')], [5, true, true, true, true], 'roles, winner mark, dead and you'); ok(rows.every((r) => r.querySelector('.fl-prole').textContent), 'every role is revealed'); eq(rows.map((r) => !!r.querySelector('.fl-win')), [false, true, true, false, false], 'winner badges on the winners only');
  click(byText('.fl-over .fl-btn', 'Show table')); eq([q('.fl-over').hidden, q('.fl-reopen').hidden], [true, false], 'hide to look at the table'); click(q('.fl-reopen')); eq(q('.fl-over').hidden, false, 'reopen'); click(byText('.fl-over .fl-btn', 'Play again')); click(byText('.fl-over .fl-btn', 'Menu')); eq(calls, ['again', 'menu'], 'buttons call the hooks'); t.done();
  const s = await setup({ role: 'Doctor', team: 'good', phase: 'VOTE' }); Object.assign(s.view.state, { winner: 'good', winners: ['you', 'b4'], roles: [{ id: 'you', role: 'Doctor' }, { id: 'b1', role: 'Killer' }] }); s.view.go('GAME_OVER', {}); await flush();
  eq([text('.fl-banner-line'), text('.fl-over .fl-note'), qa('.fl-prole').map((e) => e.textContent).join()], ['Good wins!', 'You won.', 'Doctor,Killer,,,'], 'from the public state, roles as a list'); s.done();
  const sp = await setup({ me: null, phase: 'VOTE' }); sp.view.emit('gameOver', { winner: 'good', winners: [], roles: { b1: 'Killer' } }); sp.view.go('GAME_OVER', {}); await flush(); ok(!q('.fl-over .fl-note'), 'a spectator gets no won/lost line'); sp.done();
});

test('pause menu: Resume, Settings, Leave asks first; Esc closes; the session is paused while it is open', async () => {
  const log = []; const t = await setup({ role: 'Civilian', phase: 'DISCUSSION', hooks: { pause: (b) => log.push(['pause', b]), onLeave: () => log.push('leave') } });
  click(q('.hud-btn[title="Menu"]')); eq([q('.fl-pause').hidden, log], [false, [['pause', true]]], 'opens and pauses'); key('Escape'); eq([q('.fl-pause').hidden, log.pop()], [true, ['pause', false]], 'Esc resumes');
  click(q('.hud-btn[title="Menu"]')); click(byText('.fl-pause .fl-btn', 'Settings')); eq(q('.fl-settings').hidden, false, 'Settings opens the settings panel'); key('Escape'); eq([q('.fl-settings').hidden, q('.fl-pause').hidden], [true, false], 'Esc closes settings first'); key('Escape');
  click(q('.hud-btn[title="Menu"]')); click(byText('.fl-pause .fl-btn', 'Leave game')); ok(text('.fl-pause .fl-note').includes('Leave the game'), 'asks first'); eq(log.includes('leave'), false, 'not yet'); click(byText('.fl-pause .fl-btn', 'Stay')); ok(text('.fl-pause .fl-title') === 'Paused', 'Stay returns to the menu');
  click(byText('.fl-pause .fl-btn', 'Leave game')); click(byText('.fl-pause .fl-btn', 'Leave')); eq([log.includes('leave'), q('.fl-pause').hidden], [true, true], 'confirmed'); t.done();
});

test('loop: setup -> Start -> playing; Play Again reuses the setup; a failed start is explained and recoverable; Leave goes home', async () => {
  const calls = []; let fail = false; const views = []; const s = createSettings(store());
  const loop = createLoop({ ui: document.getElementById('ui'), settings: s, startGame: async (o) => { calls.push(['start', o.players]); await wait(5); if (fail) throw new Error('no session'); const v = mockView({ phase: 'ROLE_REVEAL' }); views.push(v); return v; }, attach: (v) => calls.push(['attach', views.indexOf(v)]), detach: () => calls.push(['detach']), onMenu: () => calls.push(['menu']) });
  eq(loop.state, 'home', 'starts at home'); loop.openSetup(); eq([loop.state, q('.fl-setup').hidden], ['setup', false], 'setup open'); click(byText('.fl-setup .fl-btn', '+')); click(byText('.fl-setup .fl-primary', 'Start')); await wait(30);
  eq([calls, loop.state, q('.fl-setup').hidden], [[['detach'], ['start', 6], ['attach', 0]], 'playing', true], 'the old game is detached, six players start, the new view is attached'); calls.length = 0;
  await Promise.all([loop.playAgain(), loop.playAgain()]); eq([calls, loop.state], [[['detach'], ['start', 6], ['attach', 1]], 'playing'], 'Play Again: same table size, a second click while starting is ignored'); calls.length = 0;
  fail = true; await loop.playAgain(); eq([loop.state, q('.fl-setup').hidden, text('.fl-error')], ['setup', false, 'Could not start the game: no session'], 'a failed restart returns to setup with the reason'); fail = false; calls.length = 0;
  click(byText('.fl-setup .fl-primary', 'Start')); await wait(30); eq(loop.state, 'playing', 'and Start works again'); calls.length = 0; loop.hooks.onMenu(); eq([calls, loop.state], [[['detach'], ['menu']], 'home'], 'Menu: game out, back home'); loop.dispose(); eq(qa('.fl-layer').length, 0, 'disposed');
});

test('loop end to end on mocks: solo game -> game over -> play again -> game over -> menu, no reload, one UI at a time', async () => {
  const { stage, ctl } = mockScene(); const game = document.createElement('div'); const hud = document.createElement('div'); const ui = document.getElementById('ui'); const calls = { menu: 0 }; const views = []; let loop = null;
  const w = mountWatch({ ui, hud, game, stage, ctl, tm: {}, start() {}, stop() {}, onExit: () => loop.leave(), hooks: { onAgain: () => loop.playAgain(), onMenu: () => loop.leave(), onLeave: () => loop.leave() } });
  loop = createLoop({ ui, settings: createSettings(store()), startGame: async () => { const v = mockView({ phase: 'ROLE_REVEAL' }); views.push(v); return v; }, attach: (v) => w.useView(v), detach: () => w.useView(null), onMenu: () => calls.menu++ });
  w.show('game'); loop.openSetup(); click(byText('.fl-setup .fl-primary', 'Start')); await wait(300);
  eq([loop.state, qa('.gameui').length, text('.hud-phase'), q('.fl-reveal').hidden, game.classList.contains('view3d-only')], ['playing', 1, 'Role reveal', false, true], 'a game is running with the real UI');
  click(byText('.fl-reveal .fl-btn', 'Ready')); await flush(); eq(views[0].sent, [{ type: 'ready' }], 'the player acts through the UI');
  const over = async (v) => { v.emit('gameOver', { winner: 'good', winners: ['you'], roles: { you: 'Detective', b1: 'Killer', b2: 'Civilian', b3: 'Civilian', b4: 'Doctor' } }); v.go('GAME_OVER', {}); await wait(60); };
  await over(views[0]); eq([q('.fl-over').hidden, text('.fl-banner-line')], [false, 'Good wins!'], 'game over screen'); click(byText('.fl-over .fl-btn', 'Play again')); await wait(300);
  eq([views.length, qa('.gameui').length, text('.hud-phase'), q('.fl-over').hidden, views[1].sent], [2, 1, 'Role reveal', true, []], 'a fresh game, the old UI is gone');
  await over(views[1]); click(byText('.fl-over .fl-btn', 'Menu')); await wait(60); eq([loop.state, qa('.gameui').length, calls.menu, game.classList.contains('view3d-only')], ['home', 0, 1, false], 'back at the menu, nothing left behind'); loop.dispose();
});
