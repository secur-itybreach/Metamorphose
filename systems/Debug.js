import { setSpeed } from '../utils.js';

export const DEBUG = new URLSearchParams(location.search).has('debug');

const SKIP_KEY = 'ArrowRight', FAST_KEY = 'f', PREVIOUS_KEY = 'ArrowUp', NEXT_KEY = 'ArrowDown';
const FAST_SPEED = 4;

const skippers = new Set();
let names = [], current = -1, fast = false, hud = null;

export function onSkip(fn){
  skippers.add(fn);
  return () => skippers.delete(fn);
}

function show(){
  hud.textContent = `debug · ${names[current] ?? ''}${fast ? ` · ×${FAST_SPEED}` : ''} · → passer · F maintenu : accélérer · ↑ ↓ chapitre`;
}

function setFast(on){
  if (on === fast) return;
  fast = on;
  setSpeed(on ? FAST_SPEED : 1);
  show();
}

function jump(i){
  const name = names[Math.min(names.length - 1, Math.max(0, i))];
  if (name) location.search = '?debug&from=' + name;
}

export function inChapter(name, all){
  if (!DEBUG) return;
  names = all;
  current = all.indexOf(name);
  show();
}

if (DEBUG){
  hud = document.createElement('div');
  hud.className = 'debug';
  document.body.append(hud);
  show();

  addEventListener('keydown', e => {
    if (e.key === SKIP_KEY && !e.repeat) [...skippers].forEach(fn => fn());
    else if (e.key.toLowerCase() === FAST_KEY) setFast(true);
    else if (e.key === NEXT_KEY) jump(current + 1);
    else if (e.key === PREVIOUS_KEY) jump(current - 1);
  });
  addEventListener('keyup', e => { if (e.key.toLowerCase() === FAST_KEY) setFast(false); });
  addEventListener('blur', () => setFast(false));
}
