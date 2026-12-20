// Phase 14: the main menu, How to Play and the 3D menu backdrop. Fakes only, no WebGL.
import { ok, eq, test } from './harness.js';
import { S } from '../js/data/strings.js';
import { createHowTo } from '../js/ui/howto.js';
import { createMenu } from '../js/ui/menu.js';
import { createBackdrop } from '../js/ui/menubackdrop.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const click = (el) => el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const cssReady = () => Promise.all([...document.querySelectorAll('link[rel=stylesheet]')].map((l) => (l.sheet ? 1 : new Promise((r) => { l.addEventListener('load', r); l.addEventListener('error', r); }))));
const labels = (root, sel = 'button') => [...root.querySelectorAll(sel)].map((b) => b.textContent.trim());
const near = (a, b, e = 0.02) => Math.abs(a - b) <= e;

test('how to play: six cards (goal, night and day, signs, every role once with its power and team), arrows, keys, swipe, close', async () => {
  const ui = document.createElement('div'); document.body.appendChild(ui); const ht = createHowTo({ ui, reduced: () => true }); await cssReady();
  eq(ht.pages.length, 6, 'goal, cycle, signs and three role cards'); eq(ht.el.hidden, true, 'closed at first');
  const heads = ht.pages.map((p) => p.querySelector('.ht-h').textContent); eq(heads.slice(0, 3), ['The goal', 'Night and day', 'Signs'], 'the first three cards');
  eq(labels(ht.pages[1], 'li b'), ['Night', 'Dawn', 'Discussion', 'Accusation', 'Defense', 'Vote'], 'the day cycle in order'); eq(ht.pages[2].querySelectorAll('.ht-sign').length, 9, 'nine signs');
  const rows = [...ht.el.querySelectorAll('.ht-role')]; eq(rows.map((r) => r.querySelector('b').textContent).sort(), Object.values(S.tm.roles).sort(), 'every role exactly once'); ok(rows.every((r) => Object.values(S.ui.roleDesc).includes(r.querySelector('.ht-desc').textContent)), 'with its power text from the strings');
  const teamOf = (n) => rows.find((r) => r.querySelector('b').textContent === n).querySelector('.ht-team').className; ok(teamOf('Killer').includes('evil') && teamOf('Accomplice').includes('evil') && teamOf('Stalker').includes('neutral') && teamOf('Doctor').includes('good') && teamOf('Civilian').includes('good'), 'team tags: Killer, Poisoner and Accomplice evil, Stalker neutral, the rest good');
  const [prev, next] = [...ht.el.querySelectorAll('.ht-foot .fl-btn')]; ht.open(); await wait(50); eq([ht.el.hidden, ht.el.querySelector('.ht-page').textContent, prev.disabled, next.disabled, ht.index()], [false, 'Page 1 of 6', true, false, 0], 'opens on page 1'); ok(ht.track.clientWidth > 100, 'the cards are laid out (css loaded)');
  click(next); await wait(80); eq([ht.index(), ht.el.querySelector('.ht-page').textContent, prev.disabled], [1, 'Page 2 of 6', false], 'next'); ht.go(5, true); await wait(80); eq([next.disabled, ht.el.querySelectorAll('.ht-dot.on').length, ht.el.querySelectorAll('.ht-dot')[5].classList.contains('on')], [true, 1, true], 'the last page: next is off, one dot lit');
  ht.track.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })); await wait(80); eq(ht.index(), 4, 'arrow key back'); click(prev); await wait(80); eq(ht.index(), 3, 'previous');
  ht.track.scrollLeft = ht.track.clientWidth * 1; await wait(120); eq([ht.index(), ht.el.querySelector('.ht-page').textContent], [1, 'Page 2 of 6'], 'a swipe (scrolling) updates the page and dots');
  ht.track.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); eq(ht.el.hidden, true, 'Escape closes'); ht.open(); await wait(50); eq(ht.index(), 0, 'reopens on page 1'); click(ht.el.querySelector('.ht-top .fl-btn')); eq(ht.el.hidden, true, 'Close'); ui.remove();
});

test('menu: six buttons in order, the old placeholder is replaced, actions fire, credits open and close, screen hooks', async () => {
  const screen = document.createElement('div'); screen.className = 'screen'; screen.appendChild(document.createElement('button')); document.body.appendChild(screen); const calls = [];
  const m = createMenu({ screen, backdrop: { enter: () => calls.push('enter'), exit: () => calls.push('exit'), update: (dt) => calls.push(['u', dt]) }, howto: { open: () => calls.push('howto'), close: () => calls.push('hclose') }, actions: { solo: () => calls.push('solo'), host: () => calls.push('host'), join: () => calls.push('join'), settings: () => calls.push('settings') } }); await cssReady();
  eq(labels(m.list), ['Play Solo', 'Host Game', 'Join Game', 'How to Play', 'Settings', 'Credits'], 'the six menu entries'); eq([screen.children.length, screen.classList.contains('mn-screen'), screen.querySelector('.mn-title').textContent, screen.querySelector('.mn-tag').textContent], [2, true, S.title, S.tagline], 'the placeholder content is gone; title and tagline from the strings');
  ok([...m.list.querySelectorAll('button')].every((b) => b.getBoundingClientRect().height >= 44), 'every button is at least 44px tall'); ok(m.list.querySelector('button').className.includes('fl-primary'), 'Play Solo is the primary button');
  [...m.list.querySelectorAll('button')].slice(0, 5).forEach(click); eq(calls, ['solo', 'host', 'join', 'howto', 'settings'], 'each button runs its action'); eq(m.credits.hidden, true, 'credits closed');
  click(m.list.querySelectorAll('button')[5]); eq([m.credits.hidden, m.credits.querySelectorAll('.fl-line').length], [false, 3], 'credits open with three lines'); click(m.credits.querySelector('.fl-btn')); eq(m.credits.hidden, true, 'and close');
  calls.length = 0; click(m.list.querySelectorAll('button')[5]); m.before('menu'); m.after('game'); eq([calls, m.credits.hidden], [[], false], 'the menu hooks ignore the menu itself and other screens'); m.before('game'); eq([calls, m.credits.hidden], [['exit', 'hclose'], true], 'leaving the menu stops the backdrop, closes How to Play and credits'); m.after('menu'); m.update(0.5); eq(calls.slice(2), ['enter', ['u', 0.5]], 'showing the menu starts the backdrop; frames reach it'); screen.remove();
});

class V { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } clone() { return new V(this.x, this.y, this.z); } copy(o) { return this.set(o.x, o.y, o.z); } }
function backdropRig(over = {}) {
  const q = { w: 1, clone() { return { ...this }; }, copy(o) { this.w = o.w; } };
  const cam = { position: new V(1, 2, 3), quaternion: q, look: [], lookAt(x, y, z) { this.look.push([x, y, z]); this.quaternion.w = 0.5; } };
  const log = { calls: [], bolts: 0, start: 0, stop: 0 }; const group = { visible: true };
  const stage = { reset: () => log.calls.push('reset'), setPlayers: (n) => log.calls.push(['players', n]), setNight: (n, i) => log.calls.push(['night', n, i]), avatars: { group }, fx: { lightning: () => { log.bolts++; } }, ...over.stage };
  const ctl = { setPlayers: (p) => log.calls.push(['ctl', p]) };
  const b = createBackdrop({ core: { camera: cam }, stage, ctl, start: () => { log.start++; }, stop: () => { log.stop++; }, reduced: over.reduced || (() => false), rand: () => 0.5 });
  return { b, cam, log, group, stage };
}

test('backdrop: an empty night table, the camera drifts on a circle, lightning now and then, exit restores everything', () => {
  const { b, cam, log, group } = backdropRig(); b.enter(); b.enter();
  eq([log.calls, group.visible, log.start, b.active()], [['reset', ['players', 8], ['night', true, true], ['ctl', []]], false, 1, true], 'eight chairs, night, no nameplates, avatars hidden, renderer started once');
  const r = (c) => Math.hypot(c.position.x, c.position.z); ok(near(r(cam), 3.9) && near(cam.position.y, 2.0, 0.15) && cam.look.length > 0 && cam.look.at(-1).join() === '0,0.95,0', 'on a 3.9m circle around the table, looking at it');
  const a0 = Math.atan2(cam.position.x, cam.position.z); b.update(10); const a1 = Math.atan2(cam.position.x, cam.position.z); ok(near(a1 - a0, 0.6, 0.01) && near(r(cam), 3.9), 'it drifts 0.06 rad per second');
  for (let i = 0; i < 40; i++) b.update(1); ok(log.bolts >= 2 && log.bolts <= 3, `lightning every 12 to 26s (${log.bolts})`);
  b.exit(); eq([log.stop, cam.position.x, cam.position.y, cam.position.z, cam.quaternion.w, group.visible, b.active()], [1, 1, 2, 3, 1, true, false], 'exit: renderer stopped, camera put back, avatars visible'); const p = cam.position.x; b.update(5); b.exit(); eq([cam.position.x, log.stop], [p, 1], 'nothing happens after exit');
  const calm = backdropRig({ reduced: () => true }); calm.b.enter(); calm.b.update(3); const x1 = calm.cam.position.x; for (let i = 0; i < 40; i++) calm.b.update(1); eq([calm.cam.position.x, calm.log.bolts], [x1, 0], 'reduced motion: one still view and no lightning');
  const bad = backdropRig({ stage: { reset() { throw new Error('boom'); }, setPlayers() { throw new Error('boom'); } } }); bad.b.enter(); eq([bad.log.start, bad.b.active()], [1, true], 'a stage that fails does not stop the menu');
});
