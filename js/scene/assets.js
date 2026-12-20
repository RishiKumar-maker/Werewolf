// Procedural canvas textures plus optional file overrides listed in assets/manifest.json (no 404s for missing files).
import * as THREE from 'three';
import { createRng } from '../engine/rng.js';
import { log } from '../core/log.js';

const ROOT = new URL('../../assets/', import.meta.url);
const NAME_TEX = /^(wood|wallpaper)\.(jpg|webp)$/;
const NAME_MODEL = /^(avatar|room|chair|candle|tablet)\.glb$/;

const paint = (w, h, draw) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  return c;
};
function toTexture(c, rx = 1, ry = 1) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 4;
  return t;
}
function cloneTex(src, rx, ry) {
  const t = src.clone();
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return t;
}

export const woodCanvas = (seed = 1, hue = 28) => paint(512, 512, (g, w, h) => { // dark planks with grain
  const r = createRng(seed);
  const pw = w / 8;
  for (let i = 0; i < 8; i++) {
    g.fillStyle = `hsl(${hue + r.next() * 6}, 42%, ${16 + r.next() * 10}%)`;
    g.fillRect(i * pw, 0, pw, h);
    for (let k = 0; k < 26; k++) {
      const x = i * pw + r.next() * pw;
      g.strokeStyle = `rgba(0,0,0,${0.05 + r.next() * 0.1})`;
      g.lineWidth = 0.6 + r.next() * 1.4;
      g.beginPath();
      g.moveTo(x, 0);
      g.bezierCurveTo(x + 6, h * 0.3, x - 6, h * 0.7, x + 2, h);
      g.stroke();
    }
    g.fillStyle = 'rgba(0,0,0,0.45)';
    g.fillRect(i * pw, 0, 2, h);
    g.fillRect(i * pw, r.next() * h, pw, 2);
  }
});

export const wallpaperCanvas = () => paint(512, 512, (g, w, h) => { // burgundy damask, tiles seamlessly
  g.fillStyle = '#35191f';
  g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,0.035)';
  for (let x = 0; x < w; x += 64) g.fillRect(x, 0, 32, h);
  g.strokeStyle = 'rgba(214,170,98,0.24)';
  g.fillStyle = 'rgba(214,170,98,0.16)';
  g.lineWidth = 3;
  [[256, 256, 96], [0, 0, 96], [w, 0, 96], [0, h, 96], [w, h, 96], [256, 0, 60], [256, h, 60], [0, 256, 60], [w, 256, 60]].forEach(([cx, cy, s]) => {
    g.beginPath();
    g.moveTo(cx, cy - s);
    g.lineTo(cx + s * 0.6, cy);
    g.lineTo(cx, cy + s);
    g.lineTo(cx - s * 0.6, cy);
    g.closePath();
    g.stroke();
    g.beginPath();
    g.arc(cx, cy, s * 0.16, 0, Math.PI * 2);
    g.fill();
  });
});

export const rugCanvas = () => paint(256, 256, (g, w) => {
  g.fillStyle = '#3d1218';
  g.fillRect(0, 0, w, w);
  [[0.48, '#6b2530'], [0.42, '#2a0d12'], [0.36, '#7a5a2c'], [0.33, '#3d1218']].forEach(([r, c]) => {
    g.fillStyle = c;
    g.beginPath();
    g.arc(w / 2, w / 2, w * r, 0, Math.PI * 2);
    g.fill();
  });
});

export const rainCanvas = () => paint(256, 512, (g, w, h) => { // storm sky with rain streaks (scrolled by room.js)
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#34425a');
  sky.addColorStop(1, '#161c28');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  const r = createRng(9);
  for (let i = 0; i < 110; i++) {
    const x = r.next() * w;
    const y = r.next() * h;
    const len = 18 + r.next() * 26;
    g.strokeStyle = `rgba(200,214,238,${0.12 + r.next() * 0.25})`;
    g.lineWidth = 1 + r.next();
    [0, -h].forEach((o) => { g.beginPath(); g.moveTo(x, y + o); g.lineTo(x - len * 0.15, y + len + o); g.stroke(); });
  }
});

export const glowCanvas = () => paint(64, 64, (g) => {
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,214,150,1)');
  grad.addColorStop(0.3, 'rgba(255,170,80,0.55)');
  grad.addColorStop(1, 'rgba(255,120,30,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
});

export const plateCanvas = (n) => paint(128, 128, (g) => { // cream plate, gold rim, seat number
  g.fillStyle = '#c9a45c';
  g.beginPath();
  g.arc(64, 64, 62, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#eadfc8';
  g.beginPath();
  g.arc(64, 64, 54, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(160,120,50,0.5)';
  g.lineWidth = 2;
  g.beginPath();
  g.arc(64, 64, 40, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = '#2a1a10';
  g.font = 'bold 66px Georgia, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(n), 64, 68);
});

export function buildTextures(assets = {}) { // procedural unless wood.jpg / wallpaper.jpg were loaded
  const loaded = assets.textures || {};
  const wood = (rx, ry, seed) => (loaded.wood ? cloneTex(loaded.wood, rx, ry) : toTexture(woodCanvas(seed), rx, ry));
  const plates = new Map();
  return {
    floor: wood(3, 3, 3), tableWood: wood(1, 1, 7), trim: wood(4, 1, 5),
    wallpaper: loaded.wallpaper ? cloneTex(loaded.wallpaper, 3, 1) : toTexture(wallpaperCanvas(), 3, 1),
    rug: toTexture(rugCanvas()), rain: toTexture(rainCanvas()), glow: toTexture(glowCanvas()),
    plate(n) {
      if (!plates.has(n)) plates.set(n, toTexture(plateCanvas(n)));
      return plates.get(n);
    },
  };
}

async function loadModels(files, out) {
  try {
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    const loader = new GLTFLoader();
    await Promise.all(files.map(async (f) => {
      try {
        const g = await loader.loadAsync(new URL(`models/${f}`, ROOT).href);
        g.scene.userData.animations = g.animations || [];
        out.models[f.replace('.glb', '')] = g.scene;
      } catch (e) { log('warn', `asset ${f}`, e); }
    }));
  } catch (e) { log('warn', 'GLTFLoader', e); }
}

export async function loadAssets() { // resolves to { textures, models }; missing or broken files fall back silently
  const out = { textures: {}, models: {} };
  let man = {};
  try {
    const res = await fetch(new URL('manifest.json', ROOT));
    if (res.ok) man = await res.json();
  } catch (e) { log('warn', 'asset manifest', e); }
  const images = (Array.isArray(man.images) ? man.images : []).filter((f) => NAME_TEX.test(f));
  const models = (Array.isArray(man.models) ? man.models : []).filter((f) => NAME_MODEL.test(f));
  await Promise.all([
    ...images.map(async (f) => {
      try {
        const t = await new THREE.TextureLoader().loadAsync(new URL(`images/${f}`, ROOT).href);
        t.colorSpace = THREE.SRGBColorSpace;
        out.textures[f.split('.')[0]] = t;
      } catch (e) { log('warn', `asset ${f}`, e); }
    }),
    ...(models.length ? [loadModels(models, out)] : []),
  ]);
  return out;
}
