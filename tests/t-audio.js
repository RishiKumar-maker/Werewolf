// Phase 15, part 1: the sound map, the sounds README, and the engine on fakes and on the real Web Audio of this browser.
import { ok, eq, test } from './harness.js';
import { AMBIENCE, CUE_SOUNDS, SOUND_INFO, SOUND_NAMES, TABLET_SOUNDS, ambienceFor, screenAmbience, soundsForEvent, uiSoundFor } from '../js/data/soundmap.js';
import { createSfx } from '../js/audio/sfx.js';
import { fakeWin, makeWav, tick } from './audiofakes.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const MP3 = (names) => Object.fromEntries(names.map((n) => [`${n}.mp3`, 8]));

test('soundmap: 24 sounds, three loops, every ambience bed, cue and event points at a real name, and every sound can be reached', () => {
  eq(SOUND_NAMES.length, 24, 'the 24 names of the spec'); ok(SOUND_NAMES.every((n) => { const i = SOUND_INFO[n]; return typeof i.loop === 'boolean' && i.volume > 0 && i.volume <= 1 && i.cooldown >= 0 && typeof i.seconds === 'string' && i.mood.length > 5; }), 'every sound is described: loop, level, cooldown, length, mood');
  eq(SOUND_NAMES.filter((n) => SOUND_INFO[n].loop), ['rain_loop', 'ambience_day', 'ambience_night'], 'the loops are the three beds');
  ok(Object.values(AMBIENCE).flat().every((l) => SOUND_INFO[l.name].loop && l.volume > 0 && l.volume <= 1), 'ambience layers are loops'); ok([...Object.values(CUE_SOUNDS), ...Object.values(TABLET_SOUNDS)].every((n) => SOUND_NAMES.includes(n)), 'cues and tablet sounds exist');
  const reach = new Set(); const add = (a) => a.forEach((n) => reach.add(n)); const me = { accusedMe: () => true };
  [['phase', { phase: 'ROLE_REVEAL' }], ['phase', { phase: 'DEFENSE' }], ['sign', { sign: 'point' }], ['sign', { sign: 'nod' }], ['nomination', {}], ['nominationConfirmed', {}], ['voted', {}], ['voteReveal', {}], ['death', {}], ['gameOver', { winner: 'good' }], ['gameOver', { winner: 'evil' }], ['reject', {}]].forEach(([t, e]) => add(soundsForEvent(t, e, me)));
  add(Object.values(AMBIENCE).flat().map((l) => l.name)); add(Object.values(CUE_SOUNDS)); add(Object.values(TABLET_SOUNDS)); add(['ui_tap', 'ui_confirm']);
  eq([...reach].sort(), [...SOUND_NAMES].sort(), 'nothing is unreachable and nothing unknown is requested');
  eq([soundsForEvent('phase', { phase: 'ROLE_REVEAL' }), soundsForEvent('phase', { phase: 'DEFENSE' }, { accusedMe: () => false }), soundsForEvent('phase', { phase: 'DEFENSE' }), soundsForEvent('phase', { phase: 'NIGHT' })], [['candle_light', 'role_reveal'], [], [], []], 'phase sounds: the reveal; the heartbeat only for the accused');
  eq([soundsForEvent('sign', { sign: 'slam' }), soundsForEvent('sign', { sign: 'point' }), soundsForEvent('sign', { sign: 'thumbsUp' }), soundsForEvent('shot', {}), soundsForEvent('nope', {}), soundsForEvent('death', {})], [[], ['sign_point'], ['sign_generic'], [], [], ['death_sting', 'candle_snuff']], 'slam and shot are left to the stage cues');
  eq([soundsForEvent('gameOver', { winner: 'Evil' }), soundsForEvent('gameOver', { winner: 'good' }), soundsForEvent('gameOver', {})], [['win_evil'], ['win_good'], ['win_good']], 'the winner picks the sting'); eq([ambienceFor('NIGHT'), ambienceFor('DAY_DISCUSSION'), screenAmbience('menu'), screenAmbience('game'), screenAmbience('scene'), screenAmbience('boot')], ['night', 'day', 'menu', 'day', 'night', 'off'], 'ambience follows phase and screen');
  const mk = (html) => { const d = document.createElement('div'); d.append(...new DOMParser().parseFromString(html, 'text/html').body.childNodes); return d; }; const d = mk('<button id="a"><span id="s">x</span></button><button id="b" class="fl-primary"></button><button id="c" disabled></button><p id="p"></p>');
  eq([uiSoundFor(d.querySelector('#a')), uiSoundFor(d.querySelector('#s')), uiSoundFor(d.querySelector('#b')), uiSoundFor(d.querySelector('#c')), uiSoundFor(d.querySelector('#p')), uiSoundFor(null)], ['ui_tap', 'ui_tap', 'ui_confirm', null, null, null], 'a tap sound for buttons, a chime for primary ones, silence otherwise');
});

test('sounds folder: the README lists every file with the right type, the manifest is valid and starts empty of real files', async () => {
  const md = await (await fetch('../assets/sounds/README.md')).text();
  SOUND_NAMES.forEach((n) => { const row = new RegExp(`\\| \`${n}\\.mp3\` \\| (loop|one-shot) \\|`).exec(md); ok(row, `README row for ${n}`); eq(row[1], SOUND_INFO[n].loop ? 'loop' : 'one-shot', `${n} type`); });
  ok(md.includes('No audio files ship yet') && md.includes('manifest.json'), 'explains the manifest');
  const m = await (await fetch('../assets/sounds/manifest.json')).json(); ok(Array.isArray(m.sounds) && m.sounds.every((n) => SOUND_NAMES.includes(n)), 'manifest.json: { sounds: [known names] }');
});

test('sfx: nothing starts before a tap; then only the manifest files are fetched; level, cooldown, missing and unknown are handled quietly', async () => {
  const W = fakeWin({ files: { 'manifest.json': { sounds: ['ui_tap', 'thunder', 'nonsense'] }, ...MP3(['ui_tap', 'thunder']) } }); let t = 1000; const sfx = createSfx({ win: W.win, now: () => t, autoSync: false });
  eq([W.log.ctxs.length, sfx.play('ui_tap'), sfx.history().at(-1).result, sfx.status().state, sfx.status().support], [0, false, 'locked', 'locked', true], 'before the tap: no audio context, requests are recorded as locked');
  eq([sfx.unlock(), sfx.unlock(), W.log.ctxs.length], [true, true, 1], 'the tap creates one context, once'); await tick(); eq(W.log.fetched, ['assets/sounds/manifest.json', 'assets/sounds/ui_tap.mp3', 'assets/sounds/thunder.mp3'], 'the manifest, then only the files it lists (unknown names ignored)');
  eq([sfx.status().files, sfx.status().state], [['ui_tap', 'thunder'], 'running'], 'ready');
  eq(sfx.play('ui_tap'), true, 'plays'); const src = W.log.sources.at(-1); eq([src.started, src.out[0].gain.value], [0, 0.5], 'one source started now at the level of the sound (0.5)'); eq([sfx.play('ui_tap'), sfx.history().at(-1).result], [false, 'busy'], 'inside the cooldown'); t += 50; eq(sfx.play('ui_tap'), true, 'after the cooldown');
  eq([sfx.play('ui_confirm'), sfx.history().at(-1).result, W.log.fetched.some((u) => u.includes('ui_confirm'))], [false, 'missing', false], 'a sound without a file is silent and never requested'); eq([sfx.play('nope'), sfx.history().at(-1).result], [false, 'unknown'], 'an unknown name'); eq(sfx.play('thunder', { volume: 0.5, delay: 0.25 }), true, 'options'); const th = W.log.sources.at(-1); eq([th.started, th.out[0].gain.value], [0.25, 0.45], 'delay and a relative volume');
  const stuck = fakeWin({ files: { 'manifest.json': { sounds: ['ui_tap'] }, ...MP3(['ui_tap']) }, stuck: true }); const s2 = createSfx({ win: stuck.win, autoSync: false }); s2.unlock(); await tick(); eq([s2.status().state, s2.play('ui_tap'), s2.history().at(-1).result], ['suspended', false, 'locked'], 'a context the browser keeps suspended stays locked');
  const none = createSfx({ win: fakeWin({ noCtor: true }).win }); eq([none.unlock(), none.status().support, none.play('ui_tap')], [false, false, false], 'a browser without Web Audio: no errors');
});

test('sfx: mute (saved setting and forced), volume, failures that must never throw, history and listeners', async () => {
  const W = fakeWin({ files: { 'manifest.json': { sounds: ['ui_tap', 'gavel'] }, ...MP3(['ui_tap']) } }); let muted = false; let t = 0; const sfx = createSfx({ win: W.win, getMuted: () => muted, now: () => (t += 1000), autoSync: false }); sfx.unlock(); await tick(); const master = () => W.log.gains[0].gain.value;
  eq([master(), sfx.getVolume()], [0.8, 0.8], 'master gain is the volume'); muted = true; sfx.sync(); eq([master(), sfx.isMuted(), sfx.play('ui_tap'), sfx.history().at(-1).result], [0, true, false, 'muted'], 'the saved mute setting silences everything'); muted = false; sfx.sync(); eq([master(), sfx.play('ui_tap')], [0.8, true], 'and back');
  sfx.setMuted(true); eq([master(), sfx.isMuted()], [0, true], 'forced mute'); sfx.setMuted(false); sfx.setVolume(2); eq(sfx.getVolume(), 1, 'volume is capped at 1'); sfx.setVolume(-1); eq(sfx.getVolume(), 0, 'and at 0'); sfx.setVolume(NaN); eq(sfx.getVolume(), 0, 'NaN changes nothing'); sfx.setVolume(0.3); eq(master(), 0.3, 'volume 0.3');
  eq([sfx.play('gavel'), sfx.history().at(-1).result, W.log.fetched.filter((u) => u.includes('gavel.mp3')).length], [false, 'missing', 1], 'a listed file that is not there: missing, requested once'); sfx.play('gavel'); eq(W.log.fetched.filter((u) => u.includes('gavel.mp3')).length, 1, 'and never retried');
  const dec = fakeWin({ files: { 'manifest.json': { sounds: ['thunder'] }, ...MP3(['thunder']) }, bad: new Set(['thunder']) }); const s2 = createSfx({ win: dec.win, autoSync: false }); s2.unlock(); await tick(); eq([s2.play('thunder'), s2.history().at(-1).result], [false, 'missing'], 'a file that cannot be decoded is just missing');
  const down = createSfx({ win: fakeWin({ files: {} }).win, autoSync: false }); down.unlock(); await tick(); eq([down.status().files, down.play('ui_tap')], [[], false], 'no manifest: no files, no errors');
  const boom = fakeWin({ files: { 'manifest.json': { sounds: ['ui_tap'] }, ...MP3(['ui_tap']) } }); const s3 = createSfx({ win: boom.win, autoSync: false }); s3.unlock(); await tick(); boom.win.AudioContext.prototype.createGain = () => { throw new Error('graph broke'); }; eq([s3.play('ui_tap'), s3.history().at(-1).result], [false, 'error'], 'a failing audio graph is reported as error, never thrown');
  let n = 0; const off = sfx.onPlay(() => { n++; }); sfx.play('nope'); eq(n, 1, 'listeners hear every request'); off(); sfx.play('nope'); eq(n, 1, 'and can unsubscribe'); for (let i = 0; i < 50; i++) sfx.play('nope'); eq(sfx.history().length, 30, 'history keeps the last 30');
  sfx.dispose(); eq(W.log.ctxs[0].state, 'closed', 'dispose closes the context');
});

test('sfx ambience: beds start when ready, follow the state with a fade, wait for a tap, and ignore unknown states', async () => {
  const W = fakeWin({ files: { 'manifest.json': { sounds: ['rain_loop', 'ambience_night', 'ambience_day'] }, ...MP3(['rain_loop', 'ambience_night', 'ambience_day']) } }); const sfx = createSfx({ win: W.win, autoSync: false });
  eq([sfx.setAmbience('night'), sfx.history().at(-1).name, sfx.history().at(-1).result, sfx.status().layers], ['night', 'ambience:night', 'pending', []], 'asked before the tap: remembered, nothing plays'); sfx.unlock(); await tick(); await tick();
  eq([sfx.status().layers.sort(), W.log.sources.filter((s) => s.loop).length, W.log.sources.filter((s) => s.loop).every((s) => s.started !== null)], [['ambience_night', 'rain_loop'], 2, true], 'once ready the remembered state starts its two loops');
  const level = (name) => { const s = W.log.sources.filter((x) => x.loop)[name === 'rain_loop' ? 0 : 1]; return s.out[0].gain.targets.at(-1)[0]; }; eq([level('rain_loop'), level('ambience_night')], [0.55, 0.5], 'night levels');
  sfx.setAmbience('day'); await tick(); eq(sfx.status().layers.sort(), ['ambience_day', 'rain_loop'], 'day swaps the room tone and keeps the rain'); const nightSrc = W.log.sources.find((s) => s.loop && s.out[0].gain.targets.at(-1)[0] === 0); ok(nightSrc && !nightSrc.stopped, 'the old bed fades first'); eq(W.runTimers() >= 1 && nightSrc.stopped, true, 'and stops after the fade');
  sfx.setAmbience('off'); eq(sfx.status().layers, [], 'off'); eq([sfx.setAmbience('bogus'), sfx.status().ambience], ['off', 'off'], 'an unknown state is off'); sfx.setAmbience('menu'); await tick(); eq(sfx.status().layers.sort(), ['ambience_night', 'rain_loop'], 'menu = night room tone');
  const nofile = fakeWin({ files: { 'manifest.json': { sounds: [] } } }); const s2 = createSfx({ win: nofile.win, autoSync: false }); s2.setAmbience('night'); s2.unlock(); await tick(); eq([s2.status().layers, nofile.log.sources.filter((s) => s.loop).length], [[], 0], 'no files: silent, no loops');
});

test('sfx on the real Web Audio of this browser: decode, play, loop and fade (needs a tap or an autoplay-enabled browser to go beyond the first check)', async () => {
  const wav = makeWav(); const files = { 'manifest.json': JSON.stringify({ sounds: ['ui_tap', 'rain_loop'] }), 'ui_tap.mp3': wav, 'rain_loop.mp3': makeWav(0.5) };
  const fetchFn = async (url) => { const n = url.split('/').pop(); if (!(n in files)) return { ok: false }; const f = files[n]; return { ok: true, json: async () => JSON.parse(f), arrayBuffer: async () => f.slice(0) }; };
  const sfx = createSfx({ win: window, fetchFn, autoSync: false }); const started = sfx.unlock(); await wait(500); const st = sfx.status();
  eq([started, st.support, ['running', 'suspended'].includes(st.state)], [true, true, true], 'a real AudioContext was created'); if (st.state !== 'running') { sfx.dispose(); return; }
  eq(st.files, ['ui_tap', 'rain_loop'], 'manifest read'); eq(sfx.play('ui_tap'), true, 'a real decoded buffer plays'); await wait(250); eq(sfx.status().voices, 0, 'and its source ended by itself'); sfx.setAmbience('menu'); await wait(150); eq(sfx.status().layers, ['rain_loop'], 'the rain loops (ambience_night has no file here)'); sfx.setAmbience('off'); eq(sfx.status().layers, [], 'off'); await wait(1400); sfx.dispose();
});
