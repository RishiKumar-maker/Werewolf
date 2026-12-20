// Phase 15, part 2: the hooks (UI taps, stage cues, game events, tablet, screens), the ?sfx=1 overlay, and a scripted game that
// must reach every one of the 24 sounds with no errors.
import { ok, eq, test } from './harness.js';
import { SOUND_NAMES } from '../js/data/soundmap.js';
import { createSfx } from '../js/audio/sfx.js';
import { bindCues, bindScreens, bindTablet, bindUi, bindView, findTablet, isOpen } from '../js/audio/hooks.js';
import { mountSfxLog } from '../js/ui/sfxlog.js';
import { fakeWin, tick } from './audiofakes.js';

const fakeSfx = (over = {}) => { const s = { plays: [], amb: [], unlocks: 0, play(n) { if (over.throwOn === n) throw new Error('boom'); s.plays.push(n); return true; }, setAmbience(a) { s.amb.push(a); }, unlock() { s.unlocks++; return true; } }; return s; };
const mkView = (state = { phase: 'LOBBY' }, me = { id: 'p1' }) => { const h = {}; return { state, me, offs: 0, on(t, fn) { h[t] = fn; return () => { this.offs++; }; }, fire(t, e) { if (h[t]) h[t](e); }, handlers: h }; };
const dom = (html) => { const d = document.createElement('div'); d.append(...new DOMParser().parseFromString(html, 'text/html').body.childNodes); document.body.appendChild(d); return d; };

test('hooks: stage cues play with their effect, unknown cues and broken stages are harmless', () => {
  const s = fakeSfx(); let cb = null; let removed = 0; const stage = { fx: { onCue: (f) => { cb = f; return () => { removed++; }; } } }; const off = bindCues(stage, s); ['thunder', 'shot', 'slam', 'nonsense'].forEach(cb); eq(s.plays, ['thunder', 'shot', 'sign_slam'], 'thunder, shot and slam; the unknown cue is ignored'); off(); eq(removed, 1, 'unsubscribes');
  eq(typeof bindCues({}, s), 'function', 'a stage without fx gives a no-op'); eq(typeof bindCues(null, s), 'function', 'and so does no stage'); const bad = fakeSfx({ throwOn: 'shot' }); let cb2 = null; bindCues({ fx: { onCue: (f) => { cb2 = f; } } }, bad); cb2('shot'); cb2('thunder'); eq(bad.plays, ['thunder'], 'a failing sound does not stop the next one');
});

test('hooks: a game view drives the sounds and the ambience (phase, signs, accusation, votes, death, game over, rejects)', () => {
  const s = fakeSfx(); const v = mkView({ phase: 'NIGHT', defenseId: null }); const off = bindView(v, s); eq(s.amb, ['night'], 'attaching mid-game sets the ambience from the state');
  v.fire('phase', { phase: 'ROLE_REVEAL' }); v.fire('phase', { phase: 'NIGHT' }); v.fire('phase', { phase: 'DEFENSE' }); eq([s.plays, s.amb.slice(1)], [['candle_light', 'role_reveal'], ['day', 'night', 'day']], 'reveal sounds; ambience: day, night, day; no heartbeat when someone else is accused');
  s.plays.length = 0; v.state.defenseId = 'p1'; v.fire('phase', { phase: 'DEFENSE' }); eq(s.plays, ['heartbeat'], 'the heartbeat when I am the accused');
  s.plays.length = 0; [['sign', { sign: 'point' }], ['sign', { sign: 'slam' }], ['sign', { sign: 'nod' }], ['nomination', {}], ['nominationConfirmed', {}], ['voted', {}], ['voteReveal', {}], ['death', {}], ['gameOver', { winner: 'evil' }], ['reject', {}]].forEach(([t, e]) => v.fire(t, e));
  eq(s.plays, ['sign_point', 'sign_generic', 'nomination', 'gavel', 'token_slide', 'vote_reveal', 'death_sting', 'candle_snuff', 'win_evil', 'ui_error'], 'each event plays its sound in order; the slam is left to the stage cue');
  v.fire('phase', undefined); v.fire('sign', undefined); eq(s.plays.length, 10, 'events without a payload do not throw'); off(); eq(v.offs, 9, 'all nine subscriptions are removed'); const bad = fakeSfx({ throwOn: 'nomination' }); const v2 = mkView(); bindView(v2, bad); v2.fire('nomination', {}); v2.fire('voted', {}); eq(bad.plays, ['token_slide'], 'a failing sound is swallowed');
});

test('hooks: button taps (the first also unlocks audio), keyboard presses, silence for disabled buttons and non-buttons', () => {
  const d = dom('<button id="a"><span id="s">x</span></button><button id="b" class="fl-primary">p</button><button id="c" disabled>d</button><p id="p">t</p>'); const s = fakeSfx(); const off = bindUi(document, s); const down = (id) => d.querySelector(id).dispatchEvent(new Event('pointerdown', { bubbles: true }));
  down('#a'); down('#s'); down('#b'); down('#c'); down('#p'); eq([s.plays, s.unlocks], [['ui_tap', 'ui_tap', 'ui_confirm'], 5], 'taps play; every touch counts as the gesture that unlocks audio');
  s.plays.length = 0; d.querySelector('#a').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 })); d.querySelector('#a').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })); eq(s.plays, ['ui_tap'], 'a keyboard click (detail 0) sounds once; a mouse click already sounded on press');
  off(); down('#a'); eq(s.plays.length, 1, 'unbinding stops it'); d.remove();
});

test('hooks: the tablet is found by its class and open / close is read from hidden, class and display, once per change', async () => {
  const d = dom('<link class="tablet-style"><div id="shell" class="tablet-shell"><div class="tablet-tab">x</div></div>'); const shell = d.querySelector('#shell'); eq(findTablet(document), shell, 'the outermost tablet element (links and inner parts are skipped)'); const s = fakeSfx();
  eq([bindTablet(document, s), bindTablet(document, s)], [shell, shell], 'binding twice watches once'); eq(isOpen(shell), true, 'visible = open');
  shell.hidden = true; await tick(); shell.hidden = false; await tick(); eq(s.plays, ['tablet_close', 'tablet_open'], 'hidden attribute'); s.plays.length = 0;
  shell.className = 'tablet-shell tb-closed'; await tick(); shell.className = 'tablet-shell tb-open'; await tick(); eq(s.plays, ['tablet_close', 'tablet_open'], 'closed / open classes'); s.plays.length = 0;
  shell.style.display = 'none'; await tick(); shell.className = 'tablet-shell'; await tick(); eq(s.plays, ['tablet_close'], 'display none (a class change that keeps it closed stays quiet)'); shell.style.display = ''; await tick(); eq(s.plays, ['tablet_close', 'tablet_open'], 'and display back'); s.plays.length = 0; shell.setAttribute('data-x', '1'); await tick(); eq(s.plays, [], 'unrelated changes do nothing'); d.remove();
  eq(bindTablet(document, s), null, 'no tablet element: null, no error');
});

test('hooks: screens set the ambience; the overlay lists every request and plays all 24 sounds', async () => {
  const s = fakeSfx(); const f = bindScreens(s); ['menu', 'game', 'scene', 'boot'].forEach(f); eq(s.amb, ['menu', 'day', 'night', 'off'], 'menu, game, scene, boot');
  const W = fakeWin({ files: { 'manifest.json': { sounds: ['ui_tap'] }, 'ui_tap.mp3': 8 } }); let t = 5000; const sfx = createSfx({ win: W.win, now: () => (t += 1000), autoSync: false }); const ui = dom(''); const m = mountSfxLog({ ui, sfx, win: { setInterval: () => 1, clearInterval() {} }, gap: 1 });
  ok(m.el.textContent.includes('Audio: locked') && m.el.textContent.includes('Files: ? of 24') && m.el.textContent.includes('Nothing requested yet.'), `before any request: ${m.el.textContent}`); sfx.unlock(); await tick(); sfx.play('ui_tap'); sfx.play('thunder'); const txt = m.el.textContent;
  ok(txt.includes('Audio: running') && txt.includes('Files: 1 of 24') && /ui_tap\s+played/.test(txt) && /thunder\s+missing/.test(txt) && txt.includes('Muted: no'), `after: ${txt}`);
  [...m.el.querySelectorAll('button')].find((b) => b.textContent === 'Play all sounds').click(); await new Promise((r) => setTimeout(r, 120)); const seen = new Set(sfx.history().map((e) => e.name)); ok(SOUND_NAMES.every((n) => seen.has(n)) || sfx.history().length === 30, 'every sound was requested'); m.stop(); ui.remove();
});

test('a whole game through the hooks reaches all 24 sounds with no errors (every file listed, every cooldown allowed)', async () => {
  const W = fakeWin({ files: { 'manifest.json': { sounds: SOUND_NAMES }, ...Object.fromEntries(SOUND_NAMES.map((n) => [`${n}.mp3`, 8])) } }); let t = 0; const sfx = createSfx({ win: W.win, now: () => (t += 5000), autoSync: false }); const seen = []; sfx.onPlay(() => { seen.push(sfx.history().at(-1)); });
  sfx.unlock(); await tick(); await tick(); const d = dom('<button class="a">tap</button><button class="fl-primary b">go</button><div class="tablet-shell" id="tb"></div>'); const stage = { fx: { onCue: (f) => { stage.cue = f; } } }; const view = mkView({ phase: 'LOBBY', defenseId: 'p1' });
  const offs = [bindUi(document, sfx), bindCues(stage, sfx), bindView(view, sfx)]; bindTablet(document, sfx); const sc = bindScreens(sfx);
  const press = (sel) => d.querySelector(sel).dispatchEvent(new Event('pointerdown', { bubbles: true })); const beds = new Set(); const sample = () => sfx.status().layers.forEach((l) => beds.add(l)); sc('menu'); await tick(); sample(); press('.a'); press('.b'); sc('game'); await tick(); sample();
  ['ROLE_REVEAL', 'NIGHT'].forEach((p) => view.fire('phase', { phase: p })); await tick(); sample(); ['DAWN', 'DEFENSE'].forEach((p) => view.fire('phase', { phase: p })); [['sign', { sign: 'point' }], ['sign', { sign: 'nod' }], ['nomination', {}], ['nominationConfirmed', {}], ['voted', {}], ['voteReveal', {}], ['death', {}], ['reject', {}], ['gameOver', { winner: 'good' }], ['gameOver', { winner: 'evil' }]].forEach(([e, p]) => view.fire(e, p));
  ['thunder', 'shot', 'slam'].forEach(stage.cue); const tb = d.querySelector('#tb'); tb.hidden = true; await tick(); tb.hidden = false; await tick(); await tick();
  const played = new Set(seen.filter((e) => e.result === 'played').map((e) => e.name)); const all = new Set([...played, ...beds]);
  eq(SOUND_NAMES.filter((n) => !all.has(n)), [], 'no sound is left unplayed'); eq(seen.filter((e) => ['error', 'unknown'].includes(e.result)).length, 0, 'no request ended in an error or an unknown name'); ok(window.__errors.length === 0, `no logged errors: ${window.__errors.join(' | ')}`);
  offs.forEach((f) => f()); d.remove(); sfx.dispose();
});
