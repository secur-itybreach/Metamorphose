import * as THREE from 'three';
import { camera } from '../scene/Camera.js';
import { ease, clamp01, clock, onFrame } from '../utils.js';

const HEIGHT = 2 / 3, BESIDE = 0.12, AHEAD = 0.05, EMERGE = 5, EDGE_MARGIN = 24, BLUR = 2.2;

const BEND = 0.6;
const POP = 0.6, TAIL_OUT = 22, TAIL_UP = 26, TAIL_BASE = 16, ROUND = 14;

const v = new THREE.Vector3(), box = new THREE.Box3();
const SVG = 'http://www.w3.org/2000/svg';

const popOut = t => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2;

function seamOf(door){
  const { hinge, swing } = door.userData;
  box.setFromObject(hinge);
  const a = door.worldToLocal(box.min.clone()).x, b = door.worldToLocal(box.max.clone()).x;
  return swing > 0 ? Math.max(a, b) : Math.min(a, b);
}

function onScreen(door, x, y){
  v.copy(door.localToWorld(v.set(x, y, AHEAD))).project(camera);
  return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, behind: v.z > 1 };
}

function clarifier(el){
  return k => {
    el.style.filter = k < 1 ? `blur(${BLUR * (1 - ease(k))}px)` : '';
    el.classList.toggle('muffled', k < 1);
  };
}

export function seamLine(door, html){
  const { swing, width, height } = door.userData, seamX = seamOf(door), y = height * HEIGHT;
  const el = document.createElement('div');
  el.className = 'label seam';
  el.innerHTML = html;
  document.body.append(el);
  const bornAt = clock();

  const follow = (dt, now = clock()) => {
    const seam = onScreen(door, seamX, y), beside = onScreen(door, swing * (width / 2 + BESIDE), y);
    el.style.visibility = seam.behind ? 'hidden' : '';
    const dir = Math.sign(beside.x - seam.x) || 1, w = el.offsetWidth;
    const end = dir > 0 ? Math.min(beside.x, innerWidth - EDGE_MARGIN - w) : Math.max(beside.x, EDGE_MARGIN + w);
    const inner = seam.x - dir * w + (end - seam.x + dir * w) * ease(clamp01((now - bornAt) / EMERGE));
    const hidden = Math.min(w, Math.max(0, dir * (seam.x - inner)));
    el.style.left = (dir > 0 ? inner : inner - w) + 'px';
    el.style.top = seam.y + 'px';
    const cut = hidden > 0 ? hidden + 'px' : '-1em';
    el.style.clipPath = dir > 0 ? `inset(-1em -1em -1em ${cut})` : `inset(-1em ${cut} -1em -1em)`;
  };
  follow();
  const offFrame = onFrame(follow);

  return {
    clarity: clarifier(el),
    remove(){
      offFrame();
      el.remove();
    },
  };
}

export function seamCurve(door, html){
  const { swing, width, height } = door.userData, seamX = seamOf(door), y = height * HEIGHT;
  const el = document.createElement('div');
  el.className = 'label curve';
  el.innerHTML = html;
  document.body.append(el);
  const letters = [...el.textContent].map(ch => {
    const span = document.createElement('span');
    span.textContent = ch;
    return span;
  });
  el.replaceChildren(...letters);
  const total = el.offsetWidth;
  const sizes = letters.map(span => ({ mid: span.offsetLeft + span.offsetWidth / 2, w: span.offsetWidth, h: span.offsetHeight }));
  el.classList.add('bent');
  const bornAt = clock();

  const follow = (dt, now = clock()) => {
    const seam = onScreen(door, seamX, y), beside = onScreen(door, swing * (width / 2 + BESIDE), y);
    el.style.visibility = seam.behind ? 'hidden' : '';
    el.style.left = seam.x + 'px';
    el.style.top = seam.y + 'px';
    const dir = Math.sign(beside.x - seam.x) || 1, reach = Math.abs(beside.x - seam.x) + total;
    const head = reach * ease(clamp01((now - bornAt) / EMERGE)), bend = BEND / reach;
    letters.forEach((span, i) => {
      const { mid, w, h } = sizes[i], s = head - (dir > 0 ? total - mid : mid), turn = bend * Math.max(0, s);
      const x = dir * (bend ? Math.sin(turn) / bend : s), up = bend ? (1 - Math.cos(turn)) / bend : 0;
      span.style.opacity = clamp01(s / w);
      span.style.transform = `translate(${x - w / 2}px, ${-up - h / 2}px) rotate(${-dir * turn}rad)`;
    });
  };
  follow();
  const offFrame = onFrame(follow);

  return {
    clarity: clarifier(el),
    remove(){
      offFrame();
      el.remove();
    },
  };
}

function bubblePath(w, h){
  const x0 = TAIL_OUT, x1 = x0 + w, y0 = -TAIL_UP - h, y1 = -TAIL_UP, r = ROUND;
  return `M${x0 + r},${y0} H${x1 - r} A${r},${r} 0 0 1 ${x1},${y0 + r} V${y1 - r} A${r},${r} 0 0 1 ${x1 - r},${y1}`
    + ` H${x0 + r + TAIL_BASE} L0,0 L${x0 + r},${y1} A${r},${r} 0 0 1 ${x0},${y1 - r} V${y0 + r} A${r},${r} 0 0 1 ${x0 + r},${y0} Z`;
}

export function seamBubble(door, html){
  const { swing, width, height } = door.userData, seamX = seamOf(door), y = height * HEIGHT;
  const el = document.createElement('div');
  el.className = 'label bubble';
  const svg = document.createElementNS(SVG, 'svg'), path = document.createElementNS(SVG, 'path');
  svg.append(path);
  const text = document.createElement('div');
  text.innerHTML = html;
  el.append(svg, text);
  document.body.append(el);
  const w = text.offsetWidth, h = text.offsetHeight;
  path.setAttribute('d', bubblePath(w, h));
  text.style.top = -TAIL_UP - h + 'px';
  const bornAt = clock();

  const follow = (dt, now = clock()) => {
    const seam = onScreen(door, seamX, y), beside = onScreen(door, swing * (width / 2 + BESIDE), y);
    el.style.visibility = seam.behind ? 'hidden' : '';
    el.style.left = seam.x + 'px';
    el.style.top = seam.y + 'px';
    const dir = Math.sign(beside.x - seam.x) || 1;
    svg.style.transform = `scaleX(${dir})`;
    text.style.left = (dir > 0 ? TAIL_OUT : -TAIL_OUT - w) + 'px';
    el.style.transform = `scale(${popOut(clamp01((now - bornAt) / POP))})`;
  };
  follow();
  const offFrame = onFrame(follow);

  return {
    clarity: clarifier(el),
    remove(){
      offFrame();
      el.remove();
    },
  };
}
