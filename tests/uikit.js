// Helpers for the UI tests: mount the game UI on mocks, find elements, click, press keys.
import { mountGameUi } from '../js/ui/game.js';
import { mockView, mockCtl, mockStage, flush, OTHERS } from './uimock.js';

export { flush, OTHERS };
const root = () => document.getElementById('ui');
export const q = (s) => root().querySelector(s);
export const qa = (s) => [...root().querySelectorAll(s)];
export const byText = (sel, text) => qa(sel).find((e) => e.textContent.trim().startsWith(text));
export const click = (el) => { if (!el) throw new Error('element not found'); el.dispatchEvent(new MouseEvent('click', { bubbles: true })); };
export const key = (k, type = 'keydown', target = document.body) => target.dispatchEvent(new KeyboardEvent(type, { key: k, bubbles: true }));
export const open = (el) => !!el && el.classList.contains('open');

export async function setup(o = {}) {
  const view = mockView(o);
  const c = mockCtl();
  const stage = mockStage();
  const exits = [];
  const g = mountGameUi({ ui: root(), view, stage, ctl: c, onExit: () => exits.push(1), hooks: o.hooks || {} });
  await flush();
  return { view, ...c, stage, g, exits, done: () => g.dispose() };
}
export async function toNight(t, allowed) { t.view.go('NIGHT', { day: 1, priv: { allowed } }); await flush(); }
