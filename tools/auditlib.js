// Phase 16: the Definition of Done as small pure checks over source text. tools/audit.js feeds it every file of the deployed site.
// Findings are { level: 'fail' | 'warn' | 'info', rule, path, line, text }; the audit passes when there is no fail.
export const MAX_LINES = 250;
export const PROGRESS_MAX = 120;
export const STORAGE_OK = ['js/core/settings.js', 'js/net/client.js']; // localStorage only for settings, the player name and the rejoin token
export const CONSOLE_OK = ['js/core/log.js'];
export const PINNED = { three: '0.160.0', peerjs: '1.5.4' };
export const FIXTURES = ['tests/t-audit.js']; // files that hold deliberately bad sample code: only their length is checked

const MARKS = new RegExp(`\\b(${['TO' + 'DO', 'FIX' + 'ME', 'X' + 'XX', 'HA' + 'CK'].join('|')})\\b`); // unfinished-work markers (spelled in parts so this file does not flag itself)
const mk = (level, rule, path, line, text) => ({ level, rule, path, line, text: String(text).trim().replace(/\s+/g, ' ').slice(0, 140) });
const dev = (p) => /^(tests|tools)\//.test(p); // tests and tools may break the soft rules; the hard ones still count
const lineOf = (src, index) => src.slice(0, index).split('\n').length;
export const lineCount = (src) => src.split('\n').length - (src.endsWith('\n') ? 1 : 0);

// comments become spaces (line numbers stay), strings and regex literals are skipped over, so rules do not fire on prose;
// blank = true also blanks what is inside strings (for rules about code, not about the text of a string)
export function stripComments(src, blank = false) {
  let out = '';
  let i = 0;
  let prev = ''; // last significant character written, to tell a regex from a division
  while (i < src.length) {
    const c = src[i];
    const n = src[i + 1];
    if (c === '"' || c === "'" || c === '`') {
      let j = i + 1;
      while (j < src.length && src[j] !== c) { if (src[j] === '\\') j++; if (c !== '`' && src[j] === '\n') break; j++; }
      out += blank ? c + src.slice(i + 1, j).replace(/[^\n]/g, ' ') + (src[j] === c ? c : '') : src.slice(i, j + 1); prev = c; i = j + 1; continue;
    }
    if (c === '/' && n === '/') { while (i < src.length && src[i] !== '\n') { out += ' '; i++; } continue; }
    if (c === '/' && n === '*') { while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) { out += src[i] === '\n' ? '\n' : ' '; i++; } out += '  '; i += 2; continue; }
    if (c === '/' && '(,=:[!&|?{};+-*%<>~^'.includes(prev || '(')) { // a regex literal
      let j = i + 1; let cls = false;
      while (j < src.length && src[j] !== '\n' && (cls || src[j] !== '/')) { if (src[j] === '\\') j++; else if (src[j] === '[') cls = true; else if (src[j] === ']') cls = false; j++; }
      out += src.slice(i, j + 1); prev = '/'; i = j + 1; continue;
    }
    out += c;
    if (!/\s/.test(c)) prev = c;
    i++;
  }
  return out;
}

export function scanUrls(path, text) {
  const out = [];
  for (const m of text.matchAll(/https?:\/\/[^\s'"`)<>]+/g)) {
    const url = m[0];
    const line = lineOf(text, m.index);
    if (/(jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com)/.test(url)) {
      const p = /\/npm\/(@?[^@/]+)@(\d+\.\d+\.\d+)/.exec(url) || /unpkg\.com\/(@?[^@/]+)@(\d+\.\d+\.\d+)/.exec(url);
      if (!p) out.push(mk('fail', 'cdn', path, line, `unpinned CDN URL ${url}`));
      else if (PINNED[p[1]] && PINNED[p[1]] !== p[2]) out.push(mk('fail', 'cdn', path, line, `${p[1]} must be ${PINNED[p[1]]}, found ${p[2]}`));
    } else if (url.startsWith('http://') && !/^http:\/\/(localhost|127\.0\.0\.1|www\.w3\.org)/.test(url)) out.push(mk('warn', 'http', path, line, `plain http URL ${url}`));
  }
  return out;
}

function scanJs(path, src) {
  const out = [];
  const code = stripComments(src);
  const bare = stripComments(src, true).split('\n'); // code only: what a string says does not count
  const lines = code.split('\n');
  const orig = src.split('\n');
  const soft = dev(path); // the same finding is only a warning in tests and tools
  lines.forEach((ln, k) => {
    const at = k + 1;
    const b = bare[k];
    const html = /\.(innerHTML|outerHTML)\s*(\+?=)(?!=)\s*(.*)$/.exec(ln);
    if (html && !/^(''|"")\s*;?$/.test(html[3].trim())) out.push(mk(/^(['"])[^'"$]*\1\s*;?$/.test(html[3].trim()) || soft ? 'warn' : 'fail', 'innerHTML', path, at, orig[k]));
    if (/\binsertAdjacentHTML\s*\(|\bdocument\.write\s*\(/.test(b)) out.push(mk(soft ? 'warn' : 'fail', 'innerHTML', path, at, orig[k]));
    if (/\beval\s*\(|\bnew\s+Function\s*\(/.test(b) || /\bset(Timeout|Interval)\s*\(\s*['"`]/.test(ln)) out.push(mk('fail', 'eval', path, at, orig[k]));
    if (/\b(localStorage|sessionStorage)\b/.test(b) && !STORAGE_OK.includes(path)) out.push(mk(soft ? 'info' : 'fail', 'storage', path, at, orig[k]));
    if (/\bconsole\.(log|warn|error|info|debug|trace)\b/.test(b) && !CONSOLE_OK.includes(path) && !soft) out.push(mk('warn', 'console', path, at, orig[k]));
    const defn = /^\s*(async\s+|static\s+|get\s+|set\s+)?(alert|prompt|confirm)\s*\([^)]*\)\s*\{/.test(b) || /\bfunction\s+(alert|prompt|confirm)\b/.test(b); // a method that is merely named confirm
    if ((!defn && /(^|[^.\w$])(alert|prompt|confirm)\s*\(/.test(b)) || /\bdebugger\b/.test(b)) out.push(mk(soft ? 'warn' : 'fail', 'dialog', path, at, orig[k]));
    if (/\b(fetch|import)\s*\(\s*['"`]\/(?!\/)/.test(ln) || /new\s+URL\(\s*['"`]\/(?!\/)/.test(ln)) out.push(mk('fail', 'absolutePath', path, at, orig[k]));
    const ui = /\b(text|textContent|title|placeholder)\s*[:=]\s*(['"])([^'"\n]*[A-Za-z]{2,}[^'"\n]* [^'"\n]*)\2/.exec(ln);
    if (ui && /^js\//.test(path) && !/^js\/(data|core)\//.test(path)) out.push(mk('info', 'uiText', path, at, orig[k]));
  });
  orig.forEach((ln, k) => { if (MARKS.test(ln)) out.push(mk('warn', 'todo', path, k + 1, ln)); });
  for (const m of src.matchAll(/\/\*[\s\S]*?\*\//g)) if (m[0].includes('\n')) out.push(mk('warn', 'comment', path, lineOf(src, m.index), 'multi-line block comment (one-line comments only)'));
  return out.concat(scanUrls(path, code));
}

export function checkIndexHtml(src) {
  const out = [];
  const need = (ok, text) => { if (!ok) out.push(mk('fail', 'index', 'index.html', 1, text)); };
  need(/viewport-fit=cover/.test(src), 'meta viewport needs viewport-fit=cover');
  need(/<script[^>]*type=["']importmap["']/.test(src), 'import map missing');
  need(/"three"\s*:\s*"[^"]*three@0\.160\.0/.test(src), 'import map must pin three@0.160.0');
  need(/<canvas/.test(src) && /id=["']ui["']/.test(src), 'canvas and #ui div missing');
  need(/<html[^>]*\blang=/.test(src), 'html lang missing');
  if (!/"three\/addons\/"/.test(src)) out.push(mk('warn', 'index', 'index.html', 1, 'import map has no "three/addons/" (GLTFLoader, bloom)'));
  return out;
}

export function scanSource(path, src) {
  const out = [];
  const max = path === 'PROGRESS.md' ? PROGRESS_MAX : MAX_LINES;
  const n = lineCount(src);
  if (n > max) out.push(mk('fail', 'lines', path, n, `${n} lines (max ${max})`));
  if (FIXTURES.includes(path)) return out;
  if (/\.(js|mjs)$/.test(path)) out.push(...scanJs(path, src));
  else if (/\.(html|css)$/.test(path)) out.push(...scanUrls(path, src));
  if (path === 'index.html') out.push(...checkIndexHtml(src));
  return out;
}

// imports and exports (comments stripped first)
export function parseImports(src) {
  const code = stripComments(src);
  const out = [];
  for (const m of code.matchAll(/\b(?:import|export)\s*(?:[^'"`;()]*?\sfrom\s*)?['"]([^'"]+)['"]/g)) out.push(m[1]);
  for (const m of code.matchAll(/\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g)) out.push(m[1]);
  return out;
}
export function parseExports(src) {
  const code = stripComments(src);
  const out = [];
  for (const m of code.matchAll(/\bexport\s+(?:async\s+)?(?:const|let|var|function\*?|class)\s+([A-Za-z_$][\w$]*)/g)) out.push({ name: m[1], line: lineOf(code, m.index) });
  for (const m of code.matchAll(/\bexport\s*\{([^}]*)\}/g)) m[1].split(',').forEach((p) => { const n = p.trim().split(/\s+as\s+/).pop(); if (n) out.push({ name: n, line: lineOf(code, m.index) }); });
  return out;
}
export function resolvePath(from, spec) { // repo-root-relative path, or null for bare specifiers and absolute URLs
  if (!/^\.\.?\//.test(spec)) return null;
  const parts = from.split('/').slice(0, -1);
  spec.split('/').forEach((p) => { if (p === '..') parts.pop(); else if (p !== '.') parts.push(p); });
  return parts.join('/');
}
export function htmlRefs(path, src) { // scripts, stylesheets and the imports inside inline module scripts
  const out = [];
  for (const m of src.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)) parseImports(m[1]).forEach((s) => { const p = resolvePath(path, s); if (p) out.push(p); });
  for (const m of src.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)=["']([^"']+)["']/g)) { const p = resolvePath(path, /^\.\.?\//.test(m[1]) ? m[1] : `./${m[1]}`); if (p && !/^https?:/.test(m[1])) out.push(p); }
  return out;
}
export const cssRefs = (src) => [...src.matchAll(/\bloadCss\(\s*['"]([\w.-]+)['"]/g)].map((m) => `css/${m[1]}`);

// PROGRESS.md FILE MAP lines: "js/ui/a.js, b.js, css/c.css | what | exports"; a bare name shares the folder of the one before it
export function parseFileMap(md) {
  const out = [];
  md.split('\n').forEach((ln) => {
    const head = ln.split(' | ')[0];
    if (ln.indexOf(' | ') < 0 || !/^[\w./-]+(, [\w./-]+)*$/.test(head) || !/\.\w+/.test(head)) return;
    let dir = '';
    head.split(', ').forEach((p) => { if (p.includes('/')) dir = p.slice(0, p.lastIndexOf('/') + 1); out.push(p.includes('/') ? p : dir + p); });
  });
  return [...new Set(out)];
}

// exports that no other file mentions at all (candidates for dead code; a debug hook can be fine)
export function findUnusedExports(files) { // files: Map path -> text
  const out = [];
  const js = [...files].filter(([p]) => /\.(js|mjs)$/.test(p) && !p.startsWith('tests/')); // test helpers are not dead-code candidates
  for (const [p, src] of js) {
    for (const { name, line } of parseExports(src)) {
      const used = [...files].some(([q, t]) => q !== p && new RegExp(`(^|[^\\w$])${name.replace(/\$/g, '\\$')}([^\\w$]|$)`).test(t));
      if (!used) out.push(mk('warn', 'unusedExport', p, line, `export ${name} is not used by any other file`));
    }
  }
  return out;
}

// everything together: files = Map path -> text, inventory = FILE MAP paths, roots = pages that start a crawl (index.html, test pages, tool pages)
export function audit({ files, inventory = [], missing = [], roots = ['index.html'] }) {
  const out = [];
  for (const [p, src] of files) out.push(...scanSource(p, src));
  out.push(...findUnusedExports(files));
  const why = (from) => (from === 'PROGRESS.md' ? 'listed in the FILE MAP' : from === 'start' ? 'a required page' : 'imported here');
  missing.forEach((m) => out.push(mk('fail', 'missing', m.from, 0, `${m.path} cannot be loaded (${why(m.from)})`)));
  inventory.filter((p) => !files.has(p) && !missing.some((m) => m.path === p)).forEach((p) => out.push(mk('fail', 'missing', 'PROGRESS.md', 0, `${p} cannot be loaded (${why('PROGRESS.md')})`)));
  const seen = new Set();
  const walk = (p) => {
    if (seen.has(p) || !files.has(p)) return;
    seen.add(p);
    const src = files.get(p);
    if (/\.html$/.test(p)) htmlRefs(p, src).forEach(walk);
    else if (/\.(js|mjs)$/.test(p)) { parseImports(src).forEach((s) => { const r = resolvePath(p, s); if (r) walk(r); }); cssRefs(src).forEach(walk); }
  };
  roots.forEach(walk);
  inventory.filter((p) => /\.(js|css)$/.test(p) && files.has(p) && !seen.has(p)).forEach((p) => out.push(mk('warn', 'unreached', p, 0, 'not used by the game, a test page or a tool: dead code?')));
  [...seen].filter((p) => /\.(js|css)$/.test(p) && inventory.length && !p.startsWith('tests/') && !inventory.includes(p)).forEach((p) => out.push(mk('info', 'notInFileMap', p, 0, 'is used but not listed in the PROGRESS.md FILE MAP')));
  const order = { fail: 0, warn: 1, info: 2 };
  out.sort((a, b) => order[a.level] - order[b.level] || a.path.localeCompare(b.path) || a.line - b.line);
  return { findings: out, pass: !out.some((x) => x.level === 'fail'), reached: seen };
}
