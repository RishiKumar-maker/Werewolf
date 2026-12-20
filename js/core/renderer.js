// WebGL renderer, scene, camera and loop. The stage (js/scene/stage.js) fills the scene and hooks into the frame.
import * as THREE from 'three';
import { on, getSize } from './viewport.js';
import { params } from './debug.js';
import { log } from './log.js';

let renderer = null;
let scene = null;
let camera = null;
let hook = null; // per-frame callback (dt seconds), set by main.js
let raf = 0;
let last = 0;
let wantRun = false;
let paused = false;

const pixelCap = () => ({ low: 1, med: 1.5 }[params.quality] || 2);

function resize() {
  if (!renderer) return;
  const { w, h } = getSize();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelCap()));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if (!raf) renderer.render(scene, camera);
}

export function initRenderer(canvas) {
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (e) {
    log('error', 'WebGL init failed', e);
    renderer = null;
    return false;
  }
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0907);
  renderer.shadowMap.enabled = params.quality !== 'low';
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 60);
  camera.position.set(0, 1.25, 2.55);
  camera.lookAt(0, 0.85, 0);
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); log('warn', 'webgl context lost'); });
  canvas.addEventListener('webglcontextrestored', () => log('info', 'webgl context restored'));
  on('resize', resize);
  resize();
  return true;
}

function frame(t) {
  raf = requestAnimationFrame(frame);
  const dt = Math.min(Math.max((t - last) / 1000, 0), 0.1);
  last = t;
  if (hook) hook(dt);
  renderer.render(scene, camera);
}

function sync() {
  const run = wantRun && !paused && !!renderer;
  if (run && !raf) {
    last = performance.now();
    raf = requestAnimationFrame(frame);
  } else if (!run && raf) {
    cancelAnimationFrame(raf);
    raf = 0;
  }
}

export const setFrameHook = (fn) => { hook = fn; };
export const start = () => { wantRun = true; sync(); };
export const stop = () => { wantRun = false; sync(); };
export const setPaused = (p) => { paused = !!p; sync(); };
export const getCore = () => ({ renderer, scene, camera, THREE });
