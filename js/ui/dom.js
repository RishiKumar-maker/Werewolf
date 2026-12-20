// Tiny DOM helpers. Text always goes through textContent.
export function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined && text !== null) n.textContent = text;
  return n;
}
export function btn(label, onClick, cls = 'btn btn-sm') {
  const b = el('button', cls, label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}
export const row = (...kids) => { const r = el('div', 'tm-row'); r.append(...kids); return r; };
export function select(options) { // options: [[value, label], ...]
  const s = el('select', 'tm-sel');
  options.forEach(([v, l]) => { const o = el('option', '', l); o.value = v; s.appendChild(o); });
  return s;
}
