// Phase 15: the ?sfx=1 overlay. Shows the audio state and every sound request with its outcome, so the hooks can be checked
// before a single sound file exists (every request ends as played, muted, locked, loading, missing, busy or unknown).
import { S } from '../data/strings.js';
import { SOUND_NAMES } from '../data/soundmap.js';
import { h, loadCss } from './h.js';

const L = S.sfx;
const fill = (s, v) => Object.entries(v).reduce((t, [k, x]) => t.replace(`{${k}}`, String(x)), s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function mountSfxLog({ ui, sfx, win = window, gap = 350 }) {
  loadCss('perf.css');
  const head = h('pre', { class: 'pf-out' });
  const list = h('pre', { class: 'pf-report' });
  const btn = (text, fn) => h('button', { class: 'pf-btn', type: 'button', text, on: { click: fn } });
  const all = btn(L.playAll, async () => { all.disabled = true; for (const n of SOUND_NAMES) { sfx.play(n); await sleep(gap); } all.disabled = false; });
  const el = h('div', { class: 'pf-root' }, h('div', { class: 'pf-title', text: L.title }), head, h('div', { class: 'pf-actions' }, all, btn(L.hide, () => { el.hidden = true; })), list);
  ui.appendChild(el);
  function draw() {
    const s = sfx.status();
    head.textContent = `${fill(L.status, { state: s.support ? s.state : 'unsupported', n: s.files ? s.files.length : '?', m: s.total })}\n${fill(L.amb, { a: s.ambience, mu: s.muted ? L.yes : L.no, v: s.volume })}`;
    const rows = sfx.history().slice(-10).reverse().map((e) => `${new Date(e.t).toISOString().slice(11, 23)} ${e.name.padEnd(18)} ${e.result}`);
    list.textContent = rows.length ? rows.join('\n') : L.none;
  }
  draw();
  const off = sfx.onPlay(draw);
  const timer = win.setInterval(draw, 500);
  return { el, draw, stop() { off(); win.clearInterval(timer); el.remove(); } };
}
