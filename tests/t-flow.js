// Phase 10, part 1: settings store, applying settings, the settings panel and the solo setup screen.
import { ok, eq, test } from './harness.js';
import { createSettings, LIMITS } from '../js/core/settings.js';
import { applySettings } from '../js/ui/applysettings.js';
import { createSettingsUi } from '../js/ui/settingsui.js';
import { createSetup, SPECIAL_ROLES, PACES } from '../js/ui/setup.js';
import { q, qa, byText, click, flush } from './uikit.js';

const fakeStore = (init = {}) => { const m = { ...init }; return { m, getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; };
const KEY = 'blackwood.settings.v1';

test('settings: defaults, validation, clamping, name cleaning, persistence, change events, bad storage', () => {
  const st = fakeStore(); const s = createSettings(st); const seen = []; s.onChange((k, v) => seen.push([k, v]));
  eq([s.get('name'), s.get('quality'), s.get('sensitivity'), s.get('uiScale'), s.get('mute')], ['You', 'auto', 1, 1, false], 'defaults');
  s.set('uiScale', 3); s.set('sensitivity', 0); eq([s.get('uiScale'), s.get('sensitivity')], [LIMITS.uiScale[1], LIMITS.sensitivity[0]], 'clamped to the limits'); s.set('uiScale', 'abc'); eq(s.get('uiScale'), 1.4, 'garbage is ignored');
  s.set('quality', 'ultra'); eq(s.get('quality'), 'auto', 'unknown quality ignored'); s.set('quality', 'low'); s.set('mute', 'yes'); eq([s.get('quality'), s.get('mute')], ['low', false], 'booleans must be booleans');
  s.set('name', '  \u0007Ada\u202e Lovelace the Great Enchantress  '); eq(s.get('name'), 'Ada Lovelace the', 'control and bidi characters removed, trimmed, 16 characters'); s.set('name', '   '); eq(s.get('name'), 'Ada Lovelace the', 'a blank name keeps the old one');
  s.set('setup', { players: 99, roles: { Killer: false, Doctor: 'no' }, pace: 'warp' }); eq(s.get('setup'), { players: 8, roles: { Killer: false }, pace: 'normal' }, 'setup validated'); eq(s.set('nope', 1), false, 'unknown key refused');
  ok(seen.length >= 6 && seen[0][0] === 'uiScale', 'listeners hear every change'); const again = createSettings(st); eq([again.get('quality'), again.get('uiScale'), again.get('name')], ['low', 1.4, 'Ada Lovelace the'], 'values survive a reload');
  eq(createSettings(fakeStore({ [KEY]: '{not json' })).get('name'), 'You', 'corrupt JSON -> defaults'); eq(createSettings(fakeStore({ [KEY]: JSON.stringify({ uiScale: 9, name: 5, mute: 1 }) })).all().uiScale, 1.4, 'hand-edited values are clamped');
  const bad = createSettings({ getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } }); bad.set('mute', true); eq(bad.get('mute'), true, 'a throwing store still works for this session'); s.reset(); eq(s.get('name'), 'You', 'reset');
});

test('applySettings: UI scale, reduced motion, sensitivity and quality reach the live game; missing hooks are skipped', () => {
  const calls = []; const lights = [{ isLight: true, castShadow: true, userData: {} }, { isLight: true, castShadow: false, userData: {} }, { material: { needsUpdate: false } }];
  const core = { renderer: { setPixelRatio: (v) => calls.push(['ratio', v]), shadowMap: { enabled: true } }, scene: { traverse: (f) => lights.forEach(f) } };
  const stage = { setReducedMotion: (b) => calls.push(['reduced', b]) }; const ctl = { rig: { setSensitivity: (v) => calls.push(['sens', v]), setReducedMotion: (b) => calls.push(['rigReduced', b]) } };
  const s = { uiScale: 1.2, reducedMotion: true, sensitivity: 1.5, quality: 'low' }; applySettings(s, { stage, ctl, core });
  const root = document.documentElement; eq([root.style.getPropertyValue('--ui-scale'), root.classList.contains('reduce-motion')], ['1.2', true], 'css hooks');
  eq(calls, [['reduced', true], ['rigReduced', true], ['sens', 1.5], ['ratio', 1]], 'stage, camera and pixel ratio'); eq([core.renderer.shadowMap.enabled, lights[0].castShadow, lights[2].material.needsUpdate], [false, false, true], 'low: shadows off, materials refreshed');
  applySettings({ ...s, quality: 'high', reducedMotion: false, uiScale: 1 }, { stage, ctl, core }); eq([core.renderer.shadowMap.enabled, lights[0].castShadow, lights[1].castShadow, root.classList.contains('reduce-motion')], [true, true, false, false], 'high: only the lights that cast before cast again');
  calls.length = 0; applySettings({ ...s, quality: 'auto' }, { core }); eq(calls, [], 'auto leaves the renderer alone'); applySettings(s, {}); applySettings(s); ok(true, 'no hooks, no crash'); root.style.removeProperty('--ui-scale'); root.classList.remove('reduce-motion');
});

test('settings panel: every control saves at once and applies live; the name is plain text', async () => {
  const s = createSettings(fakeStore()); const applied = []; const ui = createSettingsUi({ settings: s, apply: (v) => applied.push(v) }); document.getElementById('ui').append(ui.el);
  ok(ui.el.hidden, 'closed at first'); ui.open(); eq(ui.el.hidden, false, 'opens');
  click(byText('.fl-settings .fl-btn', 'Low')); eq([s.get('quality'), applied.length], ['low', 1], 'quality applies'); ok(byText('.fl-settings .fl-btn', 'Low').classList.contains('on'), 'the choice is highlighted');
  const [sens, scale] = qa('.fl-settings input[type=range]'); eq([sens.min, sens.max, scale.min, scale.max], ['0.5', '2', '0.8', '1.4'], 'slider ranges follow the spec'); scale.value = '1.3'; scale.dispatchEvent(new Event('input', { bubbles: true })); eq([s.get('uiScale'), q('.fl-settings .set-v').textContent], [1.3, '1.00'], 'UI scale saved (the other readout is sensitivity)');
  click(byText('.fl-settings .fl-btn', 'Off')); eq(s.get('reducedMotion'), true, 'reduced motion toggled'); const name = q('.fl-settings .fl-input'); eq(name.maxLength, 16, 'name limited'); name.value = '<b>Eve</b>'; name.dispatchEvent(new Event('change', { bubbles: true })); await flush();
  eq([s.get('name'), q('.fl-settings b')], ['<b>Eve</b>', null], 'the name is stored and shown as text, never as HTML'); click(byText('.fl-settings .fl-btn', 'Done')); eq(ui.el.hidden, true, 'Done closes'); ui.el.remove();
});

test('setup screen: player count 4 to 8, role toggles, pace, and the options handed to startGame; failures are shown', async () => {
  const s = createSettings(fakeStore()); const got = []; let back = 0; let fail = false;
  const su = createSetup({ settings: s, onStart: async (o) => { got.push(o); if (fail) throw new Error('boom'); }, onBack: () => back++ }); document.getElementById('ui').append(su.el); su.open();
  eq(SPECIAL_ROLES.length, 10, 'the ten special roles'); eq([q('.set-n').textContent, byText('.fl-setup .fl-note', 'You and').textContent], ['5', 'You and 4 bots'], 'default table of five');
  for (let i = 0; i < 6; i++) click(byText('.fl-setup .fl-btn', '+')); eq([q('.set-n').textContent, byText('.fl-setup .fl-btn', '+').disabled], ['8', true], 'at most eight'); for (let i = 0; i < 6; i++) click(byText('.fl-setup .fl-btn', '-')); eq([q('.set-n').textContent, byText('.fl-setup .fl-btn', '-').disabled], ['4', true], 'at least four');
  click(byText('.fl-setup .fl-role', 'Killer')); click(byText('.fl-setup .fl-btn', 'Quick')); eq(qa('.fl-role').filter((b) => !b.classList.contains('on')).map((b) => b.textContent), ['Killer'], 'one role switched off');
  click(byText('.fl-setup .fl-primary', 'Start')); await flush(); const o = got[0]; eq([o.players, o.settings.timerScale, o.settings.fast, o.settings.roles.Killer, o.settings.roles.Doctor, Object.keys(o.settings.roles).length, o.name], [4, PACES.quick, false, false, true, 10, 'You'], 'options for the engine');
  eq(s.get('setup'), { players: 4, roles: { Killer: false }, pace: 'quick' }, 'the choice is remembered'); fail = true; click(byText('.fl-setup .fl-primary', 'Start')); await flush(); await flush(); eq(q('.fl-error').textContent, 'Could not start the game: boom', 'the failure is shown, the screen stays usable');
  ok(!byText('.fl-setup .fl-primary', 'Start').disabled, 'and Start works again'); click(byText('.fl-setup .fl-btn', 'Back')); eq(back, 1, 'Back'); su.open(); eq([q('.set-n').textContent, qa('.fl-role').filter((b) => !b.classList.contains('on')).length], ['4', 1], 'reopening keeps the choice'); su.el.remove();
});
