// In-game UI (Phase 9, part 2): sign wheel, phrases and the text bar, players, log, seance, keyboard map, rejects, spectator, sizes.
import { ok, eq, test } from './harness.js';
import { setup, toNight, q, qa, byText, click, key, flush, open, OTHERS } from './uikit.js';

const day = async (o = {}) => { const t = await setup({ phase: 'DISCUSSION', ...o }); t.view.go('DISCUSSION', {}); await flush(); return t; };

test('ui signs: S opens the wheel with nine signs, a tap sends one, then the cooldown greys all of them', async () => {
  const t = await day(); key('s'); eq([qa('.wheel-slot').length, q('.wheel').hidden], [9, false], 'nine signs');
  click(byText('.wheel-slot', 'Nod')); await flush(); eq([t.view.sent, q('.wheel').hidden], [[{ type: 'sign', sign: 'nod' }], true], 'nod sent, wheel closed');
  ok(byText('.dk-btn', 'Signs').disabled, 'the dock button waits too'); key('s'); await flush(); eq(qa('.wheel-slot.off').length, 9, 'the cooldown greys every sign');
  click(byText('.wheel-slot', 'Shrug')); eq(t.view.sent.length, 1, 'a greyed sign does nothing'); key('Escape'); eq(q('.wheel').hidden, true, 'Esc closes the wheel'); t.done();
});

test('ui signs: a flick out of the centre picks the slot in that direction; Point asks for a seat, then Confirm', async () => {
  const w = await day(); key('s'); const ring = q('.wheel-ring');
  ring.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 100, clientY: 100 })); ring.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: 190, clientY: 100 })); await flush();
  eq(w.view.sent, [{ type: 'sign', sign: 'shake' }], 'a flick to the right picks the third slot (shake)'); w.done();
  const p = await day(); key('s'); click(byText('.wheel-slot', 'Point')); await flush(); ok(q('.hud-msg').textContent.includes('Choose a player'), 'Point asks for a seat'); eq(p.picking.selectable, [2, 3, 5, 6], 'any other player');
  p.picking.select(5); key('Enter'); await flush(); eq(p.view.sent, [{ type: 'sign', sign: 'point', target: 'b3' }], 'point with a target'); p.done();
});

test('ui signs: no signs at night, none for the dead; the Signs tab offers the same nine', async () => {
  const t = await setup({ role: 'Civilian' }); await toNight(t, [{ power: 'decoy', targets: OTHERS }]); key('s'); ok(q('.wheel').hidden, 'no wheel at night'); ok(q('.hud-msg').textContent.includes('No signs'), 'and it says so'); ok(!byText('.dk-btn', 'Signs'), 'no Signs button at night');
  t.view.go('DISCUSSION', {}); await flush(); t.g.ctx.tablet.open('signs'); await flush(); eq(qa('.tgrid .tb').length, 9, 'nine in the tab'); ok(byText('.dk-btn', 'Signs'), 'Signs button by day');
  t.view.kill('you'); await flush(); ok(qa('.tgrid .tb').every((b) => b.disabled), 'the dead cannot sign'); t.done();
});

test('ui phrases: quick phrases with a cooldown, the text bar sends plain text (80 characters at most)', async () => {
  const t = await day({ role: 'Civilian', team: 'good' }); key('t'); click(byText('.tb-tab', 'Phrases')); await flush(); eq(qa('.tgrid .tb').length, 12, 'twelve phrases');
  click(byText('.tgrid .tb', 'I agree.')); await flush(); eq(t.view.sent[0], { type: 'phrase', id: 'agree' }, 'phrase sent'); ok(qa('.tgrid .tb').every((b) => b.disabled), 'phrase cooldown');
  const input = q('.tinput'); eq([input.maxLength, input.disabled], [80, true], 'text bar limited and cooling down'); t.done();
  const v = await day({ role: 'Civilian', team: 'good' }); v.g.ctx.tablet.open('phrases'); await flush(); const i2 = q('.tinput'); i2.value = 'hello <b>there</b>'; click(byText('.tbar .tb', 'Send')); await flush();
  eq([v.view.sent[0], i2.value], [{ type: 'text', msg: 'hello <b>there</b>' }, ''], 'text sent as plain text, bar cleared'); eq(q('.tablet').querySelectorAll('b').length, 0, 'no HTML was created from it'); v.done();
});

test('ui phrases: {target} phrases ask for a seat first', async () => {
  const u = await day({ role: 'Civilian', team: 'good' }); u.g.ctx.tablet.open('phrases'); await flush(); click(byText('.tgrid .tb', 'I suspect')); await flush(); ok(!q('.picker').hidden, 'the seat picker appears');
  u.picking.select(3); key('Enter'); await flush(); eq(u.view.sent[0], { type: 'phrase', id: 'suspect', target: 'b2' }, 'templated phrase with a target'); u.done();
});

test('ui players, log and seance tabs', async () => {
  const t = await day({ role: 'Medium' }); t.g.ctx.tablet.open('players'); await flush(); eq(qa('.prow').length, 5, 'five rows'); ok(qa('.prow')[0].textContent.includes('you'), 'you are marked'); click(qa('.prow')[2]); eq([t.picking.state.pending, t.rig.snaps], [3, [3]], 'a row selects that seat');
  t.view.emit('sign', { id: 'b1', sign: 'nod' }); t.view.emit('sign', { id: 'b1', sign: 'point', target: 'b2' }); t.view.kill('b2'); t.view.emit('private', { type: 'result', night: 1, power: 'check', target: 'b3', value: 'evil' }); await flush();
  t.g.ctx.tablet.show('log'); await flush(); const lines = qa('.ll').map((e) => e.textContent); ok(lines.includes('Ada nods.') && lines.includes('Ada points at Bram.') && lines.includes('Bram was found dead.') && lines.includes('Night 1: Cora is evil.'), `log lines: ${lines.join(' / ')}`);
  ok(byText('.tb-tab', 'Seance') && !byText('.tb-tab', 'Seance').hidden, 'a living Medium has the Seance tab'); t.view.emit('private', { type: 'ghost', from: 'b2', phrase: 'beware', target: 'b3', day: 1 }); t.g.ctx.tablet.show('seance'); await flush();
  ok(q('.tab-body').textContent.includes('Bram: Beware Cora.'), 'ghost whisper shown'); eq(qa('.tgrid .tb').length, 0, 'a living Medium listens but cannot whisper'); t.done();
  const d = await day({ role: 'Civilian' }); ok(byText('.tb-tab', 'Seance').hidden, 'hidden while alive'); d.view.kill('you'); d.g.ctx.tablet.open('seance'); await flush();
  eq(qa('.tgrid .tb').length, 6, 'six ghost phrases for the dead'); click(byText('.tgrid .tb', 'Be careful')); eq(d.view.sent[0], { type: 'ghost', id: 'careful' }, 'whisper sent'); d.done();
});

test('ui keyboard: T tablet, S wheel, Esc layers, Space peeks the role, typing ignores hotkeys, Enter needs a choice', async () => {
  const t = await day({ role: 'Doctor', team: 'good' }); key('t'); eq(open(q('.tablet')), true, 'T opens'); key('T'); eq(open(q('.tablet')), false, 'T closes'); key('s'); key('Escape'); eq(q('.wheel').hidden, true, 'Esc closes the wheel');
  key('t'); key('s'); key('Escape'); eq([q('.wheel').hidden, open(q('.tablet'))], [true, true], 'Esc closes the wheel before the tablet'); key('Escape'); eq(open(q('.tablet')), false, 'then the tablet'); key(' '); const card = q('.rc-overlay'); eq([card.hidden, card.classList.contains('up'), card.textContent.includes('Doctor')], [false, true, true], 'Space peeks the role');
  key(' ', 'keyup'); eq(card.hidden, true, 'release hides it'); key('t'); click(byText('.tb-tab', 'Phrases')); const input = q('.tinput'); input.disabled = false; key('t', 'keydown', input); eq(open(q('.tablet')), true, 'typing a t does not toggle'); key('Escape', 'keydown', input);
  key('Enter'); eq(t.view.sent.length, 0, 'Enter with nothing chosen sends nothing'); click(q('.tb-tab.on')); t.done();
});

test('ui robustness: a refused night action re-opens input, a spectator sees a quiet UI, tap targets are 44px, dispose cleans up', async () => {
  const t = await setup({ role: 'Detective' }); await toNight(t, [{ power: 'check', targets: OTHERS }]); click(byText('.tgrid .tb', 'Rest')); await flush(); eq(t.stage.table.glow, 0, 'submitted');
  t.view.emit('reject', { to: 'you', intent: { type: 'night' }, reason: 'repeat_target' }); await flush(); eq(t.stage.table.glow, 1, 'refused: glow again'); ok(q('.hud-msg').textContent.includes('same player'), 'the reason is shown');
  const small = qa('.dock button, .hud-top button, .tb-tab, .tb-close, .tgrid .tb, .chip-btn').filter((b) => !b.hidden && (b.offsetHeight < 43.5 || b.offsetWidth < 43.5)); eq(small.map((b) => b.className), [], 'every tap target is at least 44px');
  t.done(); eq([qa('.gameui').length, t.stage.table.glow], [0, 0], 'dispose removes the UI and the glow');
  const s = await setup({ me: null, phase: 'DISCUSSION' }); s.view.go('DISCUSSION', {}); await flush(); eq([q('.hud-msg').textContent, q('.hud-role').hidden, qa('.dk-btn').length], ['Spectating', true, 2], 'spectator: only Center and Tablet'); click(byText('.dk-btn', 'Center')); eq(s.rig.centered, 1, 'Center recentres the camera'); s.done();
});

test('ui text sanity: no stray null / undefined / NaN anywhere, in any tab, in any phase, alive or dead', async () => {
  const bad = /(null|undefined|NaN|\[object)/;
  for (const [phase, priv] of [['ROLE_REVEAL', {}], ['NIGHT', { allowed: [{ power: 'check', targets: OTHERS }] }], ['DISCUSSION', {}], ['ACCUSATION', { allowed: [{ power: 'accuse', targets: OTHERS }, { power: 'agree' }] }], ['DEFENSE', { allowed: [{ power: 'endDefense' }] }], ['VOTE', { allowed: [{ power: 'vote', targets: ['b1'] }] }], ['VOTE_RESULT', {}], ['GAME_OVER', {}]]) {
    for (const dead of [false, true]) {
      const t = await setup({ role: 'Detective', phase: 'DISCUSSION' }); t.view.state.nominees = [{ id: 'b1', confirmed: true }, { id: 'b2', confirmed: false }]; t.view.emit('private', { type: 'result', night: 1, power: 'check', target: 'b1', value: 'good' });
      if (dead) t.view.kill('you'); t.view.go(phase, { defenseId: 'you', votedIds: ['b1'], priv }); await flush();
      for (const tab of ['role', 'action', 'signs', 'table', 'phrases', 'players', 'log', 'seance']) { t.g.ctx.tablet.open(tab); await flush(); const text = q('.gameui').textContent; ok(!bad.test(text), `${phase}${dead ? ' (dead)' : ''} / ${tab}: ${(text.match(bad) || [''])[0]} in "${text.slice(Math.max(0, text.search(bad) - 30), text.search(bad) + 30)}"`); }
      t.done();
    }
  }
});
