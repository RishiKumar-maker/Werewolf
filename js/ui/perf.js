// Phase 13: the ?perf=1 overlay. Live tier, FPS and renderer.info numbers, plus a tier test (low, med, high) whose report can be copied and pasted.
import { S } from '../data/strings.js';
import { TIER_NAMES } from '../core/quality.js';
import { h, loadCss } from './h.js';

const P = S.perf;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const k = (n) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));
const fill = (s, v) => Object.entries(v).reduce((t, [a, b]) => t.replace(`{${a}}`, b), s);
const avatarKind = (stage) => { // 'glb' when assets/models/avatar.glb is in use, 'proc' for the procedural figures
  try { const a = stage.avatars; const one = a && ((a.list && a.list.find(Boolean)) || (a.get && a.get(0))); return (one && one.kind) || '-'; } catch (e) { return '-'; }
};
const seats = (stage) => (Array.isArray(stage.slots) ? stage.slots.length : '-');

export function mountPerf({ ui, quality, stage, win = window, timing = { warm: 1500, step: 125, n: 24 } }) {
  loadCss('perf.css');
  const out = h('pre', { class: 'pf-out' });
  const report = h('pre', { class: 'pf-report', hidden: true });
  const btn = (text, fn) => h('button', { class: 'pf-btn', type: 'button', text, on: { click: fn } });
  const run = btn(P.run, () => test());
  const copy = btn(P.copy, async () => { try { await win.navigator.clipboard.writeText(report.textContent); copy.textContent = P.copied; } catch (e) { /* the text stays selectable */ } });
  const el = h('div', { class: 'pf-root' }, h('div', { class: 'pf-title', text: P.title }), out, h('div', { class: 'pf-actions' }, run, copy, btn(P.hide, () => { el.hidden = true; })), report);
  ui.appendChild(el);
  const line = (s) => `${P.tier}: ${s.tier} (${s.setting || 'auto'})   ${P.fps}: ${s.fps.toFixed(0)}\n${P.calls}: ${s.calls}   ${P.tris}: ${k(s.triangles)}\n${P.geos}: ${s.geometries}   ${P.tex}: ${s.textures}   ${P.ratio}: ${s.pixelRatio}\n${P.fx}: ${s.dust} / ${s.wisps} / ${s.bloom ? 'on' : 'off'}\n${P.avatars}: ${avatarKind(stage)}   ${P.seats}: ${seats(stage)}`;
  const draw = () => { out.textContent = line(quality.stats()); };
  draw();
  const timer = win.setInterval(draw, 250);
  async function test() { // each tier is pinned for 1.5s (shaders, bloom download) and then sampled for 3s
    run.disabled = true;
    const rows = [];
    for (const t of TIER_NAMES) {
      report.hidden = false; report.textContent = fill(P.testing, { t });
      quality.hold(t);
      await sleep(timing.warm);
      const sm = [];
      for (let i = 0; i < timing.n; i++) { await sleep(timing.step); sm.push(quality.stats()); }
      const fps = sm.map((x) => x.fps);
      const l = sm[sm.length - 1];
      rows.push(`${t.padEnd(5)} fps ${(fps.reduce((a, b) => a + b, 0) / fps.length).toFixed(0)} (min ${Math.min(...fps).toFixed(0)})  calls ${l.calls}  tris ${k(l.triangles)}  geo ${l.geometries}  tex ${l.textures}  pr ${l.pixelRatio}  bloom ${l.bloom ? 'on' : 'off'}`);
    }
    quality.hold(null);
    const n = win.navigator;
    const head = [`Blackwood perf ${new Date().toISOString().slice(0, 10)}`, (n.userAgent || '').slice(0, 90), `dpr ${win.devicePixelRatio} viewport ${win.innerWidth}x${win.innerHeight} seats ${seats(stage)} avatars ${avatarKind(stage)}`];
    report.textContent = [...head, ...rows, rows.every((r) => / fps 0 /.test(r)) ? P.idle : ''].filter(Boolean).join('\n');
    copy.textContent = P.copy;
    run.disabled = false;
  }
  return { el, test, stop() { win.clearInterval(timer); el.remove(); } };
}
