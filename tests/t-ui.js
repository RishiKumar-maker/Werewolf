// In-game UI (Phase 9, part 1): HUD, role card, night picker with decoy parity, select-then-confirm, voting, accusing, tablet glow.
import { ok, eq, test } from './harness.js';
import { setup, toNight, q, qa, byText, click, key, flush, open, OTHERS } from './uikit.js';

const labels = () => qa('.tb-content .tgrid .tb-l').map((e) => e.textContent);

test('ui hud: phase, timer, role icon; the role reveal is an overlay with Ready, sent once; the menu button opens the pause menu', async () => {
  const t = await setup({ role: 'Detective' });
  eq([q('.hud-phase').textContent, q('.hud-timer').textContent, q('.hud-role').hidden], ['Role reveal', '0:15', false], 'phase, timer, role icon'); ok(q('.hud-role').title.includes('Detective'), 'role icon names the role');
  ok(!open(q('.tablet')), 'the tablet stays closed during the reveal'); eq([q('.fl-reveal').hidden, q('.fl-reveal .rc.up .rc-name').textContent, q('.fl-reveal .rc-team').textContent], [false, 'Detective', 'Good'], 'the overlay shows the role face up');
  eq(t.stage.table.glow, 1, 'the 3D tablet glows: input needed'); click(byText('.fl-reveal .fl-btn', 'Ready')); await flush();
  eq(t.view.sent, [{ type: 'ready' }], 'Ready sent'); eq([t.stage.table.glow, q('.fl-reveal .fl-note').textContent], [0, 'Waiting for the others...'], 'no glow, no second Ready, waiting note');
  click(q('.hud-btn[title="Menu"]')); eq([q('.fl-pause').hidden, t.exits.length], [false, 0], 'the menu button opens the pause menu'); click(byText('.fl-pause .fl-btn', 'Leave game')); click(byText('.fl-pause .fl-btn', 'Leave')); eq(t.exits.length, 1, 'leaving goes through a confirmation'); t.done();
});

test('ui night: the picker is identical for a power and for the decoy, Rest is always there, picking goes through select then confirm', async () => {
  const power = await setup({ role: 'Detective' }); await toNight(power, [{ power: 'check', targets: OTHERS }]);
  ok(open(q('.tablet')) && q('.tb-tab.on').textContent === 'Action', 'night opens the Action tab'); eq(labels(), ['Check', 'Rest'], 'power + Rest'); eq(power.stage.table.glow, 1, 'glow'); power.done();
  const decoy = await setup({ role: 'Civilian', team: 'good' }); await toNight(decoy, [{ power: 'decoy', targets: OTHERS }]);
  eq(labels(), ['Pick someone', 'Rest'], 'same layout for a role without a power'); eq([qa('.tgrid .tb').length, decoy.stage.table.glow], [2, 1], 'same glow'); decoy.done();
  const t = await setup({ role: 'Detective' }); await toNight(t, [{ power: 'check', targets: OTHERS }]);
  click(byText('.tgrid .tb', 'Check')); await flush(); eq(t.picking.selectable, [2, 3, 5, 6], 'only valid seats are selectable'); ok(q('.hud-msg').textContent.includes('Choose a player'), 'HUD asks for a seat');
  const chips = qa('.picker .chip-btn'); eq([chips.length, chips[0].disabled, chips[2].disabled], [5, true, false], 'chips: you are not a target, others are');
  click(chips[2]); await flush(); eq([t.picking.state.pending, t.rig.snaps], [3, [3]], 'the chip selects the seat and the camera looks there'); ok(q('.hud-msg').textContent.includes('Bram'), 'HUD names the selection');
  click(byText('.picker .tb', 'Confirm')); await flush(); eq(t.view.sent, [{ type: 'night', power: 'check', target: 'b2' }], 'night action sent');
  eq([t.stage.table.glow, q('.picker').hidden, t.picking.selectable], [0, true, null], 'glow off, picker gone, all seats selectable again'); ok(q('.hud-msg').textContent.startsWith('Done'), 'status says waiting'); t.done();
});

test('ui night: Rest sends rest; without any allowed list the role gives the obvious power', async () => {
  const t = await setup({ role: 'Killer', team: 'evil' }); t.view.state.private.allowed = undefined; await toNight(t, undefined);
  eq(labels(), ['Kill', 'Rest'], 'fallback from the role'); click(byText('.tgrid .tb', 'Rest')); await flush(); eq(t.view.sent, [{ type: 'night', power: 'rest', target: null }], 'rest'); t.done();
});

test('ui select-then-confirm: Enter confirms, Esc cancels, a vote needs no armed button, and a refused target is explained', async () => {
  const t = await setup({ role: 'Civilian', phase: 'VOTE', allowed: [{ power: 'vote', targets: ['b1', 'b3'] }] }); t.view.state.nominees = [{ id: 'b1', confirmed: true }, { id: 'b3', confirmed: true }]; t.view.go('VOTE', { votedIds: [] }); await flush();
  ok(open(q('.tablet')) && q('.tb-tab.on').textContent === 'Table', 'vote opens the Table tab'); eq(labels(), ['Vote', 'Skip'], 'Vote and Skip'); eq(t.stage.table.glow, 1, 'glow until voted');
  t.picking.select(2); key('Enter'); await flush(); eq(t.view.sent, [{ type: 'vote', target: 'b1' }], 'Enter confirms the phase default (vote)'); eq(t.stage.table.glow, 0, 'voted: no glow');
  click(byText('.tgrid .tb', 'Vote')); await flush(); eq(t.picking.selectable, [2, 5], 'a vote can be changed: only nominees selectable'); t.picking.select(6); eq(t.picking.state.pending, null, 'a non-nominee cannot be picked');
  t.picking.emit('confirm', 6); await flush(); ok(q('.hud-msg').textContent.includes('cannot be chosen'), 'refusal explained'); eq(t.view.sent.length, 1, 'nothing sent');
  t.picking.select(5); key('Escape'); eq([open(q('.tablet')), t.picking.state.pending === 5], [false, true], 'Esc closes the tablet first and keeps the choice');
  key('Escape'); await flush(); eq([t.picking.state.pending, t.picking.selectable], [null, null], 'then it cancels the choice'); click(byText('.tgrid .tb', 'Skip')); await flush(); eq(t.view.sent[1], { type: 'vote', target: 'skip' }, 'Skip'); t.done();
});

test('ui day: Accuse then Agree; Ready to accuse in discussion; End defense for the accused; the Sheriff shoots once', async () => {
  const t = await setup({ role: 'Sheriff', phase: 'DISCUSSION', allowed: [{ power: 'shoot', targets: OTHERS }] }); t.view.go('DISCUSSION', {}); await flush();
  ok(!open(q('.tablet')), 'discussion does not open the tablet'); key('t'); eq(open(q('.tablet')), true, 'T opens it'); click(byText('.tb-tab', 'Table')); await flush(); eq(labels(), ['Ready to accuse'], 'Ready to accuse');
  click(byText('.tgrid .tb', 'Ready to accuse')); eq(t.view.sent[0], { type: 'readyToAccuse' }, 'sent'); click(byText('.tb-tab', 'Action')); await flush();
  ok(byText('.tsec-h', 'Shoot') && labels().includes('Shoot'), 'shoot offered'); click(byText('.tgrid .tb', 'Shoot')); t.picking.select(5); click(byText('.picker .tb', 'Confirm')); await flush(); eq(t.view.sent[1], { type: 'shoot', target: 'b3' }, 'shot sent');
  t.view.state.private.sheriffUsed = true; t.view.state.private.allowed = []; t.view.go('ACCUSATION', { priv: { allowed: [{ power: 'accuse', targets: OTHERS }, { power: 'agree' }] } }); await flush();
  eq([t.stage.table.glow, labels().includes('Shoot')], [1, false], 'an accusation waits for Agree: glow; the shot is spent');
  click(byText('.tb-tab', 'Table')); await flush(); eq(labels(), ['Accuse', 'Agree'], 'Accuse and Agree'); click(byText('.tgrid .tb', 'Agree')); eq(t.view.sent[2], { type: 'agree' }, 'Agree');
  click(byText('.tgrid .tb', 'Accuse')); t.picking.select(6); key('Enter'); await flush(); eq(t.view.sent[3], { type: 'accuse', target: 'b4' }, 'Accuse a seat then Enter');
  t.view.state.nominees = [{ id: 'b4', confirmed: true }]; t.view.go('DEFENSE', { defenseId: 'you', priv: { allowed: [{ power: 'endDefense' }] } }); await flush(); eq(labels(), ['End defense'], 'the accused may end the defense'); click(byText('.tgrid .tb', 'End defense')); eq(t.view.sent[4], { type: 'endDefense' }, 'sent'); t.done();
});
