// Nameplates above each head: "#seat Name" with a colour AND a shape, high contrast, fade with distance, grow on hover.
import * as THREE from 'three';
import { S } from '../data/strings.js';
import { COLORS, SHAPES } from '../data/palette.js';
import { polar, SEAT_R } from './seats.js';

const W = 256;
const H = 64;
const NEAR = 3.5; // full opacity inside this distance (m)

function poly(g, n, cx, cy, r, rot = -Math.PI / 2, inner = 1) {
  g.beginPath();
  for (let i = 0; i < n * (inner < 1 ? 2 : 1); i++) {
    const rr = inner < 1 && i % 2 ? r * inner : r;
    const a = rot + (i / (inner < 1 ? 2 * n : n)) * Math.PI * 2;
    g.lineTo(cx + rr * Math.cos(a), cy + rr * Math.sin(a));
  }
  g.closePath();
}
export function drawShape(g, shape, cx, cy, r) { // 8 distinct silhouettes
  g.beginPath();
  if (shape === 'circle') g.arc(cx, cy, r, 0, Math.PI * 2);
  else if (shape === 'square') g.rect(cx - r * 0.85, cy - r * 0.85, r * 1.7, r * 1.7);
  else if (shape === 'triangle') poly(g, 3, cx, cy + r * 0.1, r * 1.1);
  else if (shape === 'diamond') poly(g, 4, cx, cy, r * 1.15);
  else if (shape === 'star') poly(g, 5, cx, cy, r * 1.15, -Math.PI / 2, 0.45);
  else if (shape === 'hexagon') poly(g, 6, cx, cy, r, 0);
  else if (shape === 'pentagon') poly(g, 5, cx, cy, r * 1.05);
  else { g.rect(cx - r * 0.3, cy - r, r * 0.6, r * 2); g.rect(cx - r, cy - r * 0.3, r * 2, r * 0.6); } // cross
  g.fill();
  g.lineWidth = 2;
  g.strokeStyle = '#000';
  g.stroke();
}

export function createLabels({ scene, camera }) {
  const group = new THREE.Group();
  scene.add(group);
  const items = [];
  for (let s = 0; s < 8; s++) {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    sprite.position.copy(polar(SEAT_R - 0.25, s, 1.58));
    sprite.scale.set(0.8, 0.2, 1);
    sprite.visible = false;
    group.add(sprite);
    items.push({ slot: s, canvas: c, tex, sprite, name: '', alive: true, role: '', seated: false, grow: 1, hover: false });
  }

  function draw(it) {
    const g = it.canvas.getContext('2d');
    g.clearRect(0, 0, W, H);
    const color = COLORS[it.slot];
    g.fillStyle = it.alive ? 'rgba(10,8,6,0.88)' : 'rgba(30,30,30,0.8)';
    g.beginPath();
    g.roundRect ? g.roundRect(2, 2, W - 4, H - 4, 14) : g.rect(2, 2, W - 4, H - 4);
    g.fill();
    g.lineWidth = 4;
    g.strokeStyle = it.alive ? color : '#777';
    g.stroke();
    g.fillStyle = it.alive ? color : '#888';
    drawShape(g, SHAPES[it.slot], 32, H / 2, 14);
    g.textBaseline = 'middle';
    g.font = 'bold 26px system-ui, sans-serif';
    g.fillStyle = it.alive ? '#fff' : '#aaa';
    let text = S.lbl.plate.replace('{n}', String(it.slot + 1)).replace('{name}', it.name);
    while (g.measureText(text).width > W - 70 && text.length > 4) text = `${text.slice(0, -2)}…`;
    const y = it.role ? 24 : H / 2;
    g.fillText(text, 58, y);
    if (!it.alive) { g.fillRect(58, y, Math.min(g.measureText(text).width, W - 70), 2); }
    if (it.role) {
      g.font = '20px system-ui, sans-serif';
      g.fillStyle = '#ffd28a';
      g.fillText(it.role, 58, 47);
    }
    it.tex.needsUpdate = true;
  }

  const api = {
    group, items,
    setPlayers(list) { // [{ slot, name, alive }]
      items.forEach((it) => { it.seated = false; it.sprite.visible = false; });
      list.forEach(({ slot, name, alive = true }) => {
        const it = items[slot];
        Object.assign(it, { seated: true, name: String(name), alive, role: '' });
        it.sprite.visible = true;
        draw(it);
      });
    },
    setAlive(slot, alive) { const it = items[slot]; if (it.alive !== alive) { it.alive = alive; draw(it); } },
    setRole(slot, role) { const it = items[slot]; if (it.role !== role) { it.role = role || ''; draw(it); } }, // shown at GAME_OVER
    setHover(slot) { items.forEach((it) => { it.hover = it.slot === slot; }); },
    update(dt) {
      items.forEach((it) => {
        if (!it.seated) return;
        const d = camera.position.distanceTo(it.sprite.position);
        const fade = 1 - Math.min(1, Math.max(0, (d - NEAR) / 3)) * 0.5; // far plates stay readable, never vanish
        it.sprite.material.opacity = fade * (it.alive ? 1 : 0.6);
        it.grow += ((it.hover ? 1.35 : 1) - it.grow) * Math.min(1, dt * 12);
        it.sprite.scale.set(0.8 * it.grow, 0.2 * it.grow, 1);
      });
    },
  };
  return api;
}
