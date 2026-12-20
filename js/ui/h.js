// Tiny DOM builder: h('button', { class, text, title, on: { click }, attrs, style }, ...children). Text always goes through textContent.
export function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k === 'on') Object.entries(v).forEach(([t, f]) => e.addEventListener(t, f));
    else if (k === 'attrs') Object.entries(v).forEach(([a, x]) => e.setAttribute(a, x));
    else if (k === 'style') Object.assign(e.style, v);
    else e[k] = v;
  }
  kids.flat().forEach((c) => { if (c != null && c !== false) e.append(c); });
  return e;
}
export const clear = (e) => { while (e.firstChild) e.removeChild(e.firstChild); return e; };
export function loadCss(name) { // stylesheets next to css/style.css, resolved from this module so sub-path hosting works
  try {
    const href = new URL(`../../css/${name}`, import.meta.url).href;
    if ([...document.styleSheets].some((s) => s.href === href) || document.querySelector(`link[href="${href}"]`)) return;
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = href;
    document.head.appendChild(l);
  } catch (e) { /* styling is optional, the UI still works */ }
}
