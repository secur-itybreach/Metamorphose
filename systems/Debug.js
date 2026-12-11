import { setSpeed } from '../utils.js';

export const DEBUG = new URLSearchParams(location.search).has('debug');

const SKIP_KEY = 'ArrowRight', FAST_KEY = 'f', PREVIOUS_KEY = 'ArrowUp', NEXT_KEY = 'ArrowDown';
const FAST_SPEED = 4;

const skippers = new Set();
let current = '', targets = {}, fast = false, hud = null;

export function onSkip(fn){
  skippers.add(fn);
  return () => skippers.delete(fn);
}

export const skip = () => [...skippers].forEach(fn => fn());

function show(){
  hud.textContent = `debug · ${current}${fast ? ` · ×${FAST_SPEED}` : ''} · → passer · F maintenu : accélérer · ↑ ↓ scène`;
}

function setFast(on){
  if (on === fast) return;
  fast = on;
  setSpeed(on ? FAST_SPEED : 1);
  show();
}

function jump(name){
  if (name) location.search = '?debug&from=' + name;
}

export function inChapter(name, { previous, next }){
  if (!DEBUG) return;
  current = name;
  targets = { previous, next };
  show();
}

if (DEBUG){
  hud = document.createElement('div');
  hud.className = 'debug';
  document.body.append(hud);
  show();

  addEventListener('keydown', e => {
    if (e.key === SKIP_KEY && !e.repeat) skip();
    else if (e.key.toLowerCase() === FAST_KEY) setFast(true);
    else if (e.key === NEXT_KEY) jump(targets.next);
    else if (e.key === PREVIOUS_KEY) jump(targets.previous);
  });
  addEventListener('keyup', e => { if (e.key.toLowerCase() === FAST_KEY) setFast(false); });
  addEventListener('blur', () => setFast(false));
}
