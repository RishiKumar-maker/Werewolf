// Phase 16: tools/audit.html. Crawls the deployed site from index.html, every test page and every tool page, runs the Definition of Done
// checks (tools/auditlib.js) and shows the report with a Copy button, so the result can be pasted back for fixing.
import { S } from '../js/data/strings.js';
import { audit, cssRefs, htmlRefs, lineCount, parseFileMap, parseImports, resolvePath } from './auditlib.js';

const A = S.audit;
const fill = (s, v) => Object.entries(v).reduce((t, [k, x]) => t.replace(`{${k}}`, String(x)), s);

// breadth-first over html pages and js imports; fetchFn(path) -> text or null; returns every file read and every path that could not be read
export async function crawl(fetchFn, seeds, onFile = () => {}) {
  const files = new Map();
  const missing = [];
  const seen = new Set();
  const queue = seeds.map((path) => ({ path, from: 'start' }));
  while (queue.length) {
    await Promise.all(queue.splice(0, 8).map(async ({ path, from }) => {
      if (seen.has(path)) return;
      seen.add(path);
      const text = await fetchFn(path);
      if (text === null) { missing.push({ path, from }); return; }
      files.set(path, text);
      onFile(files.size);
      let refs = [];
      if (/\.html$/.test(path)) refs = htmlRefs(path, text);
      else if (/\.(js|mjs)$/.test(path)) refs = [...parseImports(text).map((s) => resolvePath(path, s)).filter(Boolean), ...cssRefs(text)];
      refs.forEach((r) => { if (!seen.has(r)) queue.push({ path: r, from: path }); });
    }));
  }
  return { files, missing };
}

export const CODE = /\.(js|css|html|md|json)$/;
export async function runAudit(fetchFn, onFile) { // the whole pipeline, also used by the tests with a fake site
  const progress = await fetchFn('PROGRESS.md');
  const inventory = progress ? parseFileMap(progress) : [];
  const { files, missing } = await crawl(fetchFn, ['index.html', 'README.md', 'PROGRESS.md', ...inventory.filter((p) => CODE.test(p))], onFile);
  missing.forEach((m) => { if (m.from === 'start' && inventory.includes(m.path)) m.from = 'PROGRESS.md'; }); // seeds that came from the FILE MAP
  ['README.md', 'PROGRESS.md'].forEach((p) => { const i = missing.findIndex((m) => m.path === p && m.from === 'start'); if (i >= 0) missing.splice(i, 1); }); // optional pages
  const roots = ['index.html', ...[...files.keys()].filter((p) => /^(tests|tools)\/[^/]+\.html$/.test(p))];
  const res = audit({ files, inventory, missing, roots });
  const lines = [...files.values()].reduce((n, t) => n + lineCount(t), 0);
  const bytes = [...files.values()].reduce((n, t) => n + t.length, 0);
  return { ...res, files, lines, bytes, hasMap: !!progress };
}

export function reportText(r) {
  const c = (l) => r.findings.filter((f) => f.level === l).length;
  const head = [r.pass ? A.pass : fill(A.fail, { n: c('fail') }), fill(A.counts, { f: r.files.size, l: r.lines, kb: Math.round(r.bytes / 1024), a: c('fail'), b: c('warn'), c: c('info') })];
  if (!r.hasMap) head.push(A.noMap);
  head.push(A.budget);
  return [...head, '', ...(r.findings.length ? r.findings.map((f) => `${f.level.toUpperCase().padEnd(4)} ${f.rule.padEnd(12)} ${f.path}${f.line ? `:${f.line}` : ''}  ${f.text}`) : [A.none])].join('\n');
}

if (typeof document !== 'undefined' && document.getElementById('audit-root')) {
  const $ = (id) => document.getElementById(id);
  const fetchText = async (p) => { try { const r = await fetch(new URL(`../${p}`, location.href), { cache: 'no-store' }); return r.ok ? await r.text() : null; } catch (e) { return null; } };
  $('title').textContent = A.title;
  $('intro').textContent = A.intro;
  $('run').textContent = A.run;
  $('copy').textContent = A.copy;
  $('run').addEventListener('click', async () => {
    $('run').disabled = true;
    $('status').textContent = fill(A.running, { n: 0 });
    const r = await runAudit(fetchText, (n) => { $('status').textContent = fill(A.running, { n }); });
    const text = reportText(r);
    $('status').textContent = text.split('\n')[0];
    $('status').className = r.pass ? 'ok' : 'fail';
    $('report').textContent = text;
    $('copy').disabled = false;
    $('run').disabled = false;
    window.__audit = r;
  });
  $('copy').addEventListener('click', async () => { try { await navigator.clipboard.writeText($('report').textContent); $('copy').textContent = A.copied; } catch (e) { /* the report stays selectable */ } });
}
