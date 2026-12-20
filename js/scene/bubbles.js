// Sign / phrase bubbles above heads: a drawn icon or a short line of text, one per seat at a time, shown for CONFIG.signBubble seconds.
import * as THREE from 'three';
import { CONFIG } from '../data/config.js';
import { SIGN_IDS } from '../data/signs.js';
import { polar } from './seats.js';

const W = 256;
const H = 128;
const INK = '#f3e7cf';
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
const arrow = (g, x1, y1, x2, y2) => { // line + head
  const a = Math.atan2(y2 - y1, x2 - x1);
  g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
  g.beginPath(); g.moveTo(x2, y2); g.lineTo(x2 - 14 * Math.cos(a - 0.5), y2 - 14 * Math.sin(a - 0.5)); g.lineTo(x2 - 14 * Math.cos(a + 0.5), y2 - 14 * Math.sin(a + 0.5)); g.closePath(); g.fill();
};
const glyph = (g, ch) => { g.font = 'bold 64px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, 0, 4); };
function thumb(g, down) {
  if (down) g.scale(1, -1);
  rr(g, -30, 0, 60, 38, 8); g.fill(); // fist
  rr(g, -12, -34, 24, 42, 10); g.fill(); // thumb
  rr(g, -38, 6, 10, 28, 3); g.fill(); // cuff
}
const ICONS = {
  nod: (g) => { g.beginPath(); [-14, 14].forEach((o) => { g.moveTo(-24, o - 8); g.lineTo(0, o + 10); g.lineTo(24, o - 8); }); g.stroke(); },
  shake: (g) => { arrow(g, -4, -12, -40, -12); arrow(g, 4, 14, 40, 14); },
  shrug: (g) => glyph(g, '?'),
  gasp: (g) => glyph(g, '!'),
  thumbsUp: (g) => thumb(g, false),
  thumbsDown: (g) => thumb(g, true),
  raiseHand: (g) => { rr(g, -22, 4, 44, 32, 8); g.fill(); [[-19, 26], [-7, 34], [5, 34], [17, 28]].forEach(([x, h]) => { rr(g, x - 5, 4 - h, 10, h + 6, 5); g.fill(); }); },
  point: (g, ev) => { arrow(g, -42, -6, 26, -6); g.font = 'bold 30px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(ev.target === undefined || ev.target === null ? '' : `#${ev.target + 1}`, 0, 28); },
  slam: (g) => { g.beginPath(); for (let i = 0; i < 16; i++) { const r = i % 2 ? 22 : 44, a = (i / 16) * Math.PI * 2; g.lineTo(r * Math.cos(a), r * Math.sin(a)); } g.closePath(); g.fill(); },
};
export const ICON_IDS = Object.freeze(Object.keys(ICONS));

function wrap(g, text, maxW) { // at most 2 lines, ellipsis if it still does not fit
  const lines = [];
  let line = '';
  text.split(/\s+/).forEach((w) => {
    const t = line ? `${line} ${w}` : w;
    if (g.measureText(t).width <= maxW || !line) line = t; else { lines.push(line); line = w; }
  });
  lines.push(line);
  const out = lines.slice(0, 2);
  if (lines.length > 2 || g.measureText(out[1] || '').width > maxW) { let l = out[out.length - 1]; while (l.length > 1 && g.measureText(`${l}…`).width > maxW) l = l.slice(0, -1); out[out.length - 1] = `${l}…`; }
  return out;
}

function draw(canvas, ev) {
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, W, H);
  const text = typeof ev.text === 'string' && ev.text;
  const w = text ? W - 8 : 128;
  g.fillStyle = 'rgba(14,10,8,0.92)';
  g.strokeStyle = '#e0a64a';
  g.lineWidth = 4;
  rr(g, (W - w) / 2, 6, w, 92, 16); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(W / 2 - 12, 96); g.lineTo(W / 2, 120); g.lineTo(W / 2 + 12, 96); g.closePath(); g.fill(); // tail toward the head
  g.save();
  g.fillStyle = INK; g.strokeStyle = INK; g.lineWidth = 7; g.lineCap = 'round'; g.lineJoin = 'round';
  if (text) {
    g.font = '24px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const lines = wrap(g, text, W - 36);
    lines.forEach((l, i) => g.fillText(l, W / 2, 52 + (i - (lines.length - 1) / 2) * 30));
  } else { g.translate(W / 2, 52); g.scale(0.78, 0.78); ICONS[ev.sign](g, ev); }
  g.restore();
}

export function createBubbles({ scene }) {
  const group = new THREE.Group();
  scene.add(group);
  const items = [];
  for (let s = 0; s < 8; s++) {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 }));
    sprite.position.copy(polar(2.2, s, 1.95));
    sprite.visible = false;
    group.add(sprite);
    items.push({ slot: s, canvas, tex, sprite, t: 0, secs: 0, active: false, kind: '' });
  }
  const api = {
    group, items,
    show(slot, ev) { // ev = { sign, target? } or { text }; replaces the seat's current bubble
      const ok = (typeof ev.text === 'string' && ev.text.trim()) || (ev.sign && ICONS[ev.sign]);
      if (!ok) return false;
      const it = items[slot];
      draw(it.canvas, ev.text ? { text: ev.text.trim() } : ev);
      it.tex.needsUpdate = true;
      Object.assign(it, { t: 0, secs: ev.secs ?? CONFIG.signBubble, active: true, kind: ev.text ? 'text' : ev.sign });
      it.sprite.visible = true;
      return true;
    },
    hide(slot) { const it = items[slot]; it.active = false; it.sprite.visible = false; it.kind = ''; },
    update(dt) {
      items.forEach((it) => {
        if (!it.active) return;
        it.t += dt;
        if (it.t >= it.secs) { api.hide(it.slot); return; }
        const pop = Math.min(1, it.t / 0.14), fade = Math.min(1, (it.secs - it.t) / 0.3);
        it.sprite.material.opacity = Math.min(pop, fade);
        const k = 0.8 + 0.2 * (1 - Math.pow(1 - pop, 3)) + 0.06 * Math.sin(pop * Math.PI);
        it.sprite.scale.set(0.62 * k, 0.31 * k, 1);
      });
    },
  };
  return api;
}
export const KNOWN_SIGNS = SIGN_IDS;
