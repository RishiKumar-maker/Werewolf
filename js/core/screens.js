// DOM screens: boot, menu, game (text mode), scene (3D test). show(name) switches between them.
import { S } from '../data/strings.js';

const screens = {};
const listeners = [];
let current = '';
let bootMsg = null;

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text) n.textContent = text;
  return n;
}

function button(cls, label, onClick) {
  const b = el('button', cls, label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

export const onShow = (fn) => { listeners.push(fn); };
export const getCurrent = () => current;
export const getScreen = (name) => screens[name];
export const setBootText = (txt) => { if (bootMsg) bootMsg.textContent = txt; };

export function show(name) {
  if (!screens[name] || name === current) return;
  Object.keys(screens).forEach((k) => screens[k].classList.toggle('active', k === name));
  current = name;
  listeners.forEach((fn) => fn(name));
}

export function initScreens(root) {
  bootMsg = el('p', 'sub', S.loading);
  screens.boot = el('div', 'screen screen-center');
  screens.boot.append(el('h1', 'title', S.title), bootMsg);

  screens.menu = el('div', 'screen screen-center');
  screens.menu.append(
    el('h1', 'title', S.title),
    el('p', 'sub', S.tagline),
    button('btn btn-primary', S.start, () => show('game')),
  );

  screens.scene = el('div', 'screen screen-scene');
  screens.scene.append(button('btn btn-corner', S.menuBack, () => show('menu')));

  screens.game = el('div', 'screen screen-game');

  Object.keys(screens).forEach((k) => root.appendChild(screens[k]));
}
