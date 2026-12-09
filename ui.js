/* HTML pieces shared by sequences: pinning to a 3D point, info card, typed subtitle */
import * as THREE from 'three';
import { camera } from './main.js';

/* ---------- 3D → screen ---------- */
const v = new THREE.Vector3();

// keep an HTML element on a 3D point (world coordinates); call it every frame
export function pin(el, point){
  v.copy(point).project(camera);
  el.style.left = (v.x + 1) / 2 * innerWidth + 'px';
  el.style.top  = (1 - v.y) / 2 * innerHeight + 'px';
}

// top-centre of an object (world coordinates): a handy anchor for cards and labels
export function topOf(obj){
  const b = new THREE.Box3().setFromObject(obj);
  return new THREE.Vector3((b.min.x + b.max.x) / 2, b.max.y, (b.min.z + b.max.z) / 2);
}

/* ---------- info card: paper box with a thin ink border ---------- */
export function makeCard(){
  const el = document.createElement('div');
  el.className = 'card';
  el.hidden = true;
  document.body.append(el);
  return el;
}

export function openCard(el, { title, body }){
  el.innerHTML = `<h3>${title}</h3><p>${body}</p>`;
  el.hidden = false;
}

/* ---------- subtitle: Gregor's inner voice, typed letter by letter ---------- */
const sub = document.createElement('div');
sub.className = 'subtitle';
document.body.append(sub);
let typing;

// html may contain spans (e.g. a highlighted word); resolves once every letter is shown
export function say(html, msPerLetter = 40){
  clearInterval(typing);
  sub.innerHTML = html;

  // wrap every letter in its own (hidden) span, keeping the html around it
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
  })(sub);

  sub.classList.add('on');
  let i = 0;
  return new Promise(done => {
    typing = setInterval(() => {
      if (i < letters.length) letters[i++].classList.add('shown');
      else { clearInterval(typing); done(); }
    }, msPerLetter);
  });
}

export function hideSubtitle(){
  clearInterval(typing);
  sub.classList.remove('on');
}
