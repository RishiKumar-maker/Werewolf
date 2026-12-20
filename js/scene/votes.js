// Vote tokens (7.1): covered tokens wait in the tray, then all slide at once to the chosen plates; counters pop above the plates.
import * as THREE from 'three';
import { COLORS } from '../data/palette.js';
import { S } from '../data/strings.js';
import { TABLE_Y, polar, seatAngle } from './seats.js';
import { PLATE_R, TRAY_Y } from './table.js';

const R = 0.05; // token radius (m)
const REST_Y = TRAY_Y + 0.006; // tokens lying in the tray
const PLATE_REST_Y = TABLE_Y + 0.012; // tokens lying on a plate
const WAIT_R = 0.27; // covered tokens wait on this ring of the tray
const SLIDE = 0.8; // all tokens travel together
const POP = 0.25; // counter pop-in
const HOP = 0.1; // arc height while sliding
const COUNT_SIZE = 0.26; // counter sprite size (m)
const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - ((-2 * k + 2) ** 2) / 2);
const overshoot = (k) => 1 + 2.70158 * (k - 1) ** 3 + 1.70158 * (k - 1) ** 2; // 0 -> 1 with a small pop
const isSlot = (n) => Number.isInteger(n) && n >= 0 && n < 8;

const canvas = () => { const c = document.createElement('canvas'); c.width = 128; c.height = 128; return c; };
function texture(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
function label(g, text, size, y) { // white text with a dark outline, readable on every colour
  g.font = `bold ${size}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = Math.max(3, size / 9);
  g.strokeStyle = '#000';
  g.strokeText(text, 64, y);
  g.fillStyle = '#fff';
  g.fillText(text, 64, y);
}
function disc(g, fill, rim) {
  g.fillStyle = fill;
  g.beginPath();
  g.arc(64, 64, 62, 0, Math.PI * 2);
  g.fill();
  g.lineWidth = 8;
  g.strokeStyle = rim;
  g.stroke();
}
function faceTexture(slot) { // voter colour plus seat number
  const c = canvas();
  const g = c.getContext('2d');
  disc(g, COLORS[slot], '#1a0f05');
  label(g, String(slot + 1), 74, 68);
  return texture(c);
}
function backTexture() { // the covered side
  const c = canvas();
  const g = c.getContext('2d');
  disc(g, '#1b1109', '#c09a48');
  label(g, S.vt.back, 70, 68);
  return texture(c);
}
function drawCount(c, n, caption) {
  const g = c.getContext('2d');
  g.clearRect(0, 0, 128, 128);
  disc(g, 'rgba(14,10,8,0.92)', '#e0a64a');
  label(g, String(n), caption ? 62 : 80, caption ? 50 : 66);
  if (caption) label(g, caption, 24, 94);
}
function pile(center, i) { // i-th token on a plate: centre, then a ring of six, then stacked
  const p = center.clone();
  if (i === 0) return p;
  if (i <= 6) { const a = ((i - 1) / 6) * Math.PI * 2; return p.add(new THREE.Vector3(0.1 * Math.cos(a), 0, 0.1 * Math.sin(a))); }
  return p.add(new THREE.Vector3(0, 0.008 * (i - 6), 0));
}

export function createVotes({ scene }) {
  const group = new THREE.Group();
  scene.add(group);
  const geo = new THREE.CircleGeometry(R, 24).rotateX(-Math.PI / 2); // lies flat, number reads upright for the seat at +Z
  const faces = new Map();
  const tokens = new Map(); // voter slot -> token
  const counters = new Map(); // target slot or 'skip' -> counter
  let backTex = null;
  let state = 'idle'; // idle | covering | revealed
  let reduced = false;
  let local = 0;

  function token(slot) {
    if (tokens.has(slot)) return tokens.get(slot);
    backTex = backTex || backTexture();
    const mat = new THREE.MeshBasicMaterial({ map: backTex, transparent: true });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(polar(WAIT_R, slot, REST_Y));
    mesh.rotation.y = seatAngle(local);
    mesh.scale.setScalar(0.01);
    group.add(mesh);
    const k = { slot, mesh, mat, mode: 'pop', t: 0, from: new THREE.Vector3(), to: new THREE.Vector3(), key: null, face: null };
    tokens.set(slot, k);
    return k;
  }

  function counter(key) {
    if (counters.has(key)) return counters.get(key);
    const c = canvas();
    const tex = texture(c);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
    sprite.position.copy(key === 'skip' ? new THREE.Vector3(0, TRAY_Y + 0.3, 0) : polar(PLATE_R, key, TABLE_Y + 0.3));
    sprite.visible = false;
    group.add(sprite);
    const k = { key, canvas: c, tex, sprite, t: 0, delay: 0, on: false };
    counters.set(key, k);
    return k;
  }

  return {
    group, tokens, counters,
    get state() { return state; },
    setReduced(b) { reduced = !!b; },
    setLocal(slot) { local = slot; }, // tokens read upright for this seat
    cover(slots) { // everyone who has voted so far waits face down in the tray (never says for whom)
      if (state === 'revealed') return;
      state = 'covering';
      slots.filter(isSlot).forEach(token);
    },
    reveal({ votes = [], counts = {}, skip = null } = {}) { // votes: [{ voter, target }], target -1 = skip; all tokens leave together
      state = 'revealed';
      const per = new Map();
      votes.filter((v) => isSlot(v.voter)).forEach(({ voter, target }) => {
        const k = token(voter);
        const key = isSlot(target) ? target : 'skip';
        const i = per.get(key) || 0;
        per.set(key, i + 1);
        k.from.copy(k.mesh.position);
        k.to.copy(pile(key === 'skip' ? new THREE.Vector3(0, REST_Y, 0) : polar(PLATE_R, key, PLATE_REST_Y), i));
        if (!faces.has(voter)) faces.set(voter, faceTexture(voter));
        Object.assign(k, { mode: 'slide', t: 0, key, face: faces.get(voter) });
      });
      const skipN = Number.isFinite(skip) ? skip : per.get('skip') || 0;
      const keys = new Set([...per.keys(), ...Object.keys(counts).map(Number).filter(isSlot)]);
      if (skipN > 0) keys.add('skip');
      keys.forEach((key) => {
        const n = key === 'skip' ? skipN : Number.isFinite(counts[key]) ? counts[key] : per.get(key) || 0;
        const c = counter(key);
        drawCount(c.canvas, n, key === 'skip' ? S.vt.skip : '');
        c.tex.needsUpdate = true;
        Object.assign(c, { t: 0, delay: reduced ? 0.25 : SLIDE, on: true });
        c.sprite.visible = false;
      });
    },
    clear() {
      tokens.forEach((k) => { group.remove(k.mesh); k.mat.dispose(); });
      tokens.clear();
      counters.forEach((c) => { c.on = false; c.sprite.visible = false; });
      state = 'idle';
    },
    update(dt) {
      const dur = reduced ? 0.25 : SLIDE;
      tokens.forEach((k) => {
        const m = k.mesh;
        m.rotation.y = seatAngle(local);
        k.t += dt;
        if (k.mode === 'pop') {
          const f = Math.min(1, k.t / 0.18);
          m.scale.setScalar(Math.max(0.01, overshoot(f)));
          if (f >= 1) { k.mode = 'wait'; m.scale.setScalar(1); }
        } else if (k.mode === 'slide') {
          const f = Math.min(1, k.t / dur);
          const e = ease(f);
          const flip = reduced ? 1 : Math.min(1, k.t / 0.3); // turn the token over while it leaves
          m.position.lerpVectors(k.from, k.to, e);
          if (!reduced) m.position.y += HOP * Math.sin(Math.PI * e);
          m.scale.set(1, 1, reduced ? 1 : Math.max(0.06, Math.abs(Math.cos(Math.PI * flip))));
          k.mat.map = flip >= 0.5 ? k.face : backTex;
          if (f >= 1) { k.mode = 'rest'; m.position.copy(k.to); m.scale.set(1, 1, 1); }
        }
      });
      counters.forEach((c) => {
        if (!c.on) return;
        c.t += dt;
        c.sprite.visible = c.t >= c.delay;
        c.sprite.scale.setScalar(Math.max(0.001, COUNT_SIZE * overshoot(Math.min(1, Math.max(0, (c.t - c.delay) / POP)))));
      });
    },
  };
}
