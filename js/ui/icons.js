// Inline SVG icons drawn in code (24x24, stroke): signs, roles, UI glyphs and the 8 seat shapes. Built with createElementNS, never from HTML strings.
import { COLORS, SHAPES } from '../data/palette.js';

const NS = 'http://www.w3.org/2000/svg';
const D = {
  point: ['M4 12h14', 'M13 6l6 6-6 6'], nod: ['M6 8l6 6 6-6', 'M6 14l6 6 6-6'], shake: ['M3 12h18', 'M7 8l-4 4 4 4', 'M17 8l4 4-4 4'],
  shrug: ['M4 17q4-11 8-11t8 11', 'M9 13h.01', 'M15 13h.01'], gasp: ['M12 12m-8 0a8 8 0 1 0 16 0a8 8 0 1 0-16 0', 'M12 15m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0', 'M8.5 9.5h.01', 'M15.5 9.5h.01'],
  thumbsUp: ['M4 11h3v9H4z', 'M7 11l4-8c2 0 2 2 2 4h6a2 2 0 0 1 2 2l-1 7a2 2 0 0 1-2 2H7'],
  thumbsDown: ['M4 13h3V4H4z', 'M7 13l4 8c2 0 2-2 2-4h6a2 2 0 0 0 2-2l-1-7a2 2 0 0 0-2-2H7'],
  raiseHand: ['M9 11V4', 'M13 11V3', 'M17 11V5', 'M5 13l3 5c1 2 3 3 5 3h1c3 0 5-2 5-5v-5', 'M9 11H5'], slam: ['M4 16h16v4H4z', 'M12 3v8', 'M6 6l3 4', 'M18 6l-3 4'],
  settings: ['M12 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0', 'M12 2v3', 'M12 19v3', 'M2 12h3', 'M19 12h3', 'M5 5l2 2', 'M17 17l2 2', 'M5 19l2-2', 'M17 7l2-2'],
  tablet: ['M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z', 'M10 18h4'], close: ['M6 6l12 12', 'M18 6L6 18'], check: ['M5 13l4 4 10-10'],
  center: ['M12 3v4', 'M12 17v4', 'M3 12h4', 'M17 12h4', 'M12 12m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0'], users: ['M12 8m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0', 'M4 21c0-5 4-7 8-7s8 2 8 7'],
  log: ['M5 4h14v16H5z', 'M8 9h8', 'M8 13h8', 'M8 17h5'], ghost: ['M6 21V11a6 6 0 0 1 12 0v10l-3-2-3 2-3-2z', 'M10 11h.01', 'M14 11h.01'], menu: ['M4 7h16', 'M4 12h16', 'M4 17h16'],
  chat: ['M4 5h16v11H9l-5 4z'], card: ['M6 3h12v18H6z', 'M12 9m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0', 'M9 16h6'], moon: ['M20 14a8 8 0 1 1-10-10 6 6 0 0 0 10 10z'],
  sun: ['M12 12m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0', 'M12 2v3', 'M12 19v3', 'M2 12h3', 'M19 12h3'], vote: ['M5 12l4 4 10-10', 'M4 20h16'], gavel: ['M14 4l6 6', 'M8 10l6-6 6 6-6 6z', 'M3 21l7-7'],
  ready: ['M5 13l4 4 10-10'], rest: ['M20 14a8 8 0 1 1-10-10 6 6 0 0 0 10 10z'], skip: ['M5 5l8 7-8 7z', 'M17 5v14'], shoot: ['M3 10h13l3-3v6l-3-3', 'M7 10v7h4v-7'],
  Killer: ['M5 19l7-7', 'M12 12l4-9 4 4-9 4z'], Poisoner: ['M9 3h6', 'M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3'],
  Accomplice: ['M4 8c0 6 3 11 8 11s8-5 8-11c-4-2-12-2-16 0z', 'M9 12h.01', 'M15 12h.01'], Stalker: ['M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z', 'M12 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0'],
  Detective: ['M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12z', 'M15 15l6 6'], Doctor: ['M9 3h6v6h6v6h-6v6H9v-6H3V9h6z'],
  Sheriff: ['M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5l-5.4 3 1.2-6L3.3 9.3l6.1-.7z'], Bodyguard: ['M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z'],
  Medium: ['M12 11m-7 0a7 7 0 1 0 14 0a7 7 0 1 0-14 0', 'M7 21h10'], Butler: ['M3 8l9 4-9 4z', 'M21 8l-9 4 9 4z'], Civilian: ['M12 8m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0', 'M4 21c0-5 4-7 8-7s8 2 8 7'],
};
export const ICON_NAMES = Object.freeze(Object.keys(D));

export function icon(name, cls = '') { // stroke icon that follows the text colour
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', `ic ${cls}`.trim());
  s.setAttribute('aria-hidden', 'true');
  for (const [k, v] of [['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '2'], ['stroke-linecap', 'round'], ['stroke-linejoin', 'round']]) s.setAttribute(k, v);
  (D[name] || D.card).forEach((d) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); s.appendChild(p); });
  return s;
}

const poly = (n, r, rot = -Math.PI / 2, inner = 1) => Array.from({ length: n * (inner < 1 ? 2 : 1) }, (_, i) => {
  const k = inner < 1 ? n * 2 : n;
  const rr = inner < 1 && i % 2 ? r * inner : r;
  const a = rot + (i / k) * Math.PI * 2;
  return `${(12 + rr * Math.cos(a)).toFixed(2)},${(12 + rr * Math.sin(a)).toFixed(2)}`;
}).join(' ');
const SHAPE_POINTS = { square: '4,4 20,4 20,20 4,20', triangle: poly(3, 10.5), diamond: poly(4, 10), star: poly(5, 10.5, -Math.PI / 2, 0.45), hexagon: poly(6, 9.5, 0), pentagon: poly(5, 10), cross: '9,3 15,3 15,9 21,9 21,15 15,15 15,21 9,21 9,15 3,15 3,9 9,9' };

export function seatChip(slot, alive = true) { // seat colour + silhouette + number: never colour alone (6.8)
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', `chip-shape${alive ? '' : ' dead'}`);
  s.setAttribute('aria-hidden', 'true');
  const shape = SHAPES[slot] || 'circle';
  const el = shape === 'circle' ? document.createElementNS(NS, 'circle') : document.createElementNS(NS, 'polygon');
  if (shape === 'circle') { el.setAttribute('cx', '12'); el.setAttribute('cy', '12'); el.setAttribute('r', '10'); } else el.setAttribute('points', SHAPE_POINTS[shape]);
  el.setAttribute('fill', COLORS[slot] || '#bbb');
  el.setAttribute('stroke', '#000');
  el.setAttribute('stroke-width', '1.5');
  const t = document.createElementNS(NS, 'text');
  t.setAttribute('x', '12'); t.setAttribute('y', '16.2'); t.setAttribute('text-anchor', 'middle'); t.setAttribute('font-size', '12'); t.setAttribute('font-weight', '700'); t.setAttribute('fill', '#111');
  t.textContent = String(slot + 1);
  s.append(el, t);
  return s;
}
