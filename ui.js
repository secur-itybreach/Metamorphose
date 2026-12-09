import * as THREE from 'three';
import { camera } from './main.js';

const READ_BASE = 1.2, READ_PER_LETTER = 0.05;
const ABOVE_DOOR = 0.15, EDGE_MARGIN = 24;

const v = new THREE.Vector3(), doorTop = new THREE.Vector3();

export function pin(el, point, margin = null){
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

export function pinAboveDoor(el, door){
  pin(el, door.localToWorld(doorTop.set(0, door.userData.height + ABOVE_DOOR, 0)), EDGE_MARGIN);
}

export function inView(point){
  v.copy(point).project(camera);
  return v.z < 1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1;
}

export function pinToSide(el, point, height, margin){
  const toRight = v.copy(point).applyMatrix4(camera.matrixWorldInverse).x > 0;
  const halfW = el.offsetWidth / 2;
  el.style.left = (toRight ? innerWidth - margin - halfW : margin + halfW) + 'px';
  el.style.top  = innerHeight * (1 - height) + el.offsetHeight / 2 + 'px';
}

export function topOf(obj){
  const b = new THREE.Box3().setFromObject(obj);
  return new THREE.Vector3((b.min.x + b.max.x) / 2, b.max.y, (b.min.z + b.max.z) / 2);
}

export function element(className){
  const el = document.createElement('div');
  el.className = className;
  document.body.append(el);
  return el;
}

export function makeCard(){
  const el = element('card');
  el.hidden = true;
  return el;
}

export function openCard(el, { title, body }){
  el.innerHTML = `<h3>${title}</h3><p>${body}</p>`;
  el.hidden = false;
}

export function readTime(html){
  const letters = html.replace(/<[^>]*>/g, '').replace(/&[#a-z0-9]+;/gi, '.').length;
  return READ_BASE + READ_PER_LETTER * letters;
}

export function typeText(el, html, msPerLetter = 40){
  el.stopTyping?.();
  el.innerHTML = html;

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
  })(el);

  el.classList.add('on');
  let i = 0, timer;
  return new Promise(done => {
    const finish = () => { clearInterval(timer); el.stopTyping = null; done(); };
    el.stopTyping = () => { letters.forEach(s => s.classList.add('shown')); finish(); };
    timer = setInterval(() => {
      if (i < letters.length) letters[i++].classList.add('shown');
      else finish();
    }, msPerLetter);
  });
}
