import * as THREE from 'three';
import { camera } from '../scene/Camera.js';
import { pointer } from '../input.js';
import { ease, wait } from '../utils.js';

const READ_BASE = 1.2, READ_PER_LETTER = 0.05, MS_PER_LETTER = 40;
const REACTION_GAP_MIN = 0.3, REACTION_GAP_MAX = 0.9, REACTION_FADE = 0.8;
const ABOVE_DOOR = 0.15, EDGE_MARGIN = 24, BLUR = 2.2;
const SIGN_AHEAD = 0.07, SIGN_Y = 1.7, SIGN_HEIGHT = 2 / 3;
const CARD_SHIFT = 16, CARD_MARGIN = 8;

const v = new THREE.Vector3(), at = new THREE.Vector3();

function element(className){
  const el = document.createElement('div');
  el.className = className;
  document.body.append(el);
  return el;
}

function pin(el, point, margin = null){
  v.copy(point).project(camera);
  let { x, y } = v;
  if (margin !== null && v.z > 1){
    x = -x; y = -y;
    if (!x && !y) y = -1;
    const over = Math.max(Math.abs(x), Math.abs(y));
    x /= over; y /= over;
  }
  let left = (x + 1) / 2 * innerWidth, top = (1 - y) / 2 * innerHeight;
  if (margin !== null){
    const halfW = el.offsetWidth / 2, h = el.offsetHeight;
    left = Math.min(innerWidth - margin - halfW, Math.max(margin + halfW, left));
    top  = Math.min(innerHeight - margin, Math.max(margin + h, top));
  }
  el.style.left = left + 'px';
  el.style.top  = top + 'px';
}

function inView(point){
  v.copy(point).project(camera);
  return v.z < 1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1;
}

function pinToSide(el, point){
  const toRight = v.copy(point).applyMatrix4(camera.matrixWorldInverse).x > 0;
  const halfW = el.offsetWidth / 2;
  el.style.left = (toRight ? innerWidth - EDGE_MARGIN - halfW : EDGE_MARGIN + halfW) + 'px';
  el.style.top  = innerHeight * (1 - SIGN_HEIGHT) + el.offsetHeight / 2 + 'px';
}

export function readTime(html){
  const letters = html.replace(/<[^>]*>/g, '').replace(/&[#a-z0-9]+;/gi, '.').length;
  return READ_BASE + READ_PER_LETTER * letters;
}

const subtitle = element('subtitle');
let lineId = 0, stopTyping = null, endLine = null;

pointer({ tap: () => {
  if (stopTyping) stopTyping();
  else endLine?.();
} });

function typeText(html){
  stopTyping?.();
  subtitle.innerHTML = html;
  const letters = [];
  (function wrap(node){
    for (const n of [...node.childNodes]){
      if (n.nodeType !== Node.TEXT_NODE){ wrap(n); continue; }
      n.replaceWith(...[...n.textContent].map(ch => {
        const s = document.createElement('span');
        s.className = 'ch';
        s.textContent = ch;
        letters.push(s);
        return s;
      }));
    }
  })(subtitle);
  subtitle.classList.add('on');

  let i = 0;
  return new Promise(done => {
    const stop = () => { clearInterval(timer); stopTyping = null; done(); };
    const timer = setInterval(() => {
      if (i < letters.length) letters[i++].classList.add('shown');
      else stop();
    }, MS_PER_LETTER);
    stopTyping = () => { letters.forEach(s => s.classList.add('shown')); stop(); };
  });
}

export async function say(html){
  const id = ++lineId;
  await typeText(html);
  if (id !== lineId) return;
  await new Promise(done => {
    const timer = setTimeout(done, readTime(html) * 1000);
    endLine = () => { clearTimeout(timer); done(); };
  });
  if (id !== lineId) return;
  endLine = null;
  subtitle.classList.remove('on');
}

export async function reactions(lines){
  const shown = [];
  for (const html of lines){
    const el = element('reaction');
    el.innerHTML = html;
    el.style.left = 15 + Math.random() * 70 + '%';
    el.style.top  = 15 + Math.random() * 65 + '%';
    void el.offsetWidth;
    el.classList.add('on');
    shown.push(el);
    await wait(REACTION_GAP_MIN + Math.random() * (REACTION_GAP_MAX - REACTION_GAP_MIN));
  }
  await wait(readTime(lines[lines.length - 1]));
  shown.forEach(el => el.classList.remove('on'));
  await wait(REACTION_FADE);
  shown.forEach(el => el.remove());
}

export function showCard({ title, body }, anchor){
  const el = element('card');
  el.innerHTML = `<h3>${title}</h3><p>${body}</p>`;
  pin(el, anchor);
  const left = parseFloat(el.style.left), top = parseFloat(el.style.top);
  el.style.left = Math.max(CARD_MARGIN - CARD_SHIFT, Math.min(innerWidth - CARD_SHIFT - el.offsetWidth - CARD_MARGIN, left)) + 'px';
  el.style.top  = Math.max(el.offsetHeight + CARD_MARGIN, Math.min(innerHeight - CARD_MARGIN, top)) + 'px';
  return el;
}

export function doorLine(door, html){
  const el = element('label');
  el.innerHTML = html;
  pin(el, door.localToWorld(at.set(0, door.userData.height + ABOVE_DOOR, 0)), EDGE_MARGIN);
  return {
    clarity(k){
      el.style.filter = k < 1 ? `blur(${BLUR * (1 - ease(k))}px)` : '';
      el.classList.toggle('muffled', k < 1);
    },
    remove: () => el.remove(),
  };
}

const signs = new Map();

export function sign(door, text){
  if (!signs.has(door)) signs.set(door, element('knock'));
  const el = signs.get(door), { width, height } = door.userData;
  el.textContent = text;
  const middle = door.localToWorld(at.set(0, height / 2, 0));
  if (inView(middle)) pin(el, door.localToWorld(at.set(width / 2 + SIGN_AHEAD, SIGN_Y, 0.05)), EDGE_MARGIN);
  else pinToSide(el, middle);
  el.classList.remove('on');
  void el.offsetWidth;
  el.classList.add('on');
}
