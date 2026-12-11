import * as THREE from 'three';
import { room } from '../scene/Room.js';
import { camera, director } from '../scene/Camera.js';
import { press } from '../systems/Objects.js';
import { pointer } from '../systems/Input.js';
import { onSkip } from '../systems/Debug.js';
import { animate, onFrame, wait } from '../utils.js';

const FILL = 0.75, LIFT = 0.05, MIN_FOV = 12;
const ZOOM_TIME = 1.6, CARD_AFTER = 1, BACK_TIME = 1.2;

const below = el => document.body.insertBefore(el, document.querySelector('.overlay'));

const paper = below(document.createElement('div'));
paper.className = 'alone-paper';

const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setClearColor(0x000000, 0);
renderer.domElement.className = 'alone-object';
below(renderer.domElement);
const fit = () => renderer.setSize(innerWidth, innerHeight);
addEventListener('resize', fit);
fit();

const probe = new THREE.PerspectiveCamera(), corner = new THREE.Vector3();

function visibleBox(obj){
  const box = new THREE.Box3(), part = new THREE.Box3();
  obj.updateMatrixWorld(true);
  obj.traverseVisible(o => {
    if (!o.isMesh) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    box.union(part.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld));
  });
  return box.isEmpty() ? box.setFromObject(obj) : box;
}

function framing(obj){
  const box = visibleBox(obj);
  const look = box.getCenter(new THREE.Vector3());
  look.y += (box.max.y - box.min.y) * LIFT;
  probe.position.copy(camera.position);
  probe.lookAt(look);
  probe.updateMatrixWorld();
  const halfAspect = camera.aspect / 2;
  let reach = 0;
  for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]){
    corner.set(x, y, z).applyMatrix4(probe.matrixWorldInverse);
    const depth = Math.max(-corner.z, camera.near);
    reach = Math.max(reach, Math.abs(corner.y) / depth, Math.abs(corner.x) / (depth * halfAspect));
  }
  const fov = THREE.MathUtils.radToDeg(2 * Math.atan(reach / FILL));
  return { look, fov: Math.max(MIN_FOV, Math.min(camera.fov, fov)) };
}

function shift(k){
  if (k > 0) camera.setViewOffset(innerWidth, innerHeight, innerWidth / 4 * k, 0, innerWidth, innerHeight);
  else camera.clearViewOffset();
}

function drawAlone(obj){
  const others = room.group.children.filter(child => child !== obj && child.visible);
  others.forEach(child => child.visible = false);
  renderer.render(room.group.parent, camera);
  others.forEach(child => child.visible = true);
}

function bigCard({ title, body }){
  const el = below(document.createElement('div'));
  el.className = 'alone-card';
  el.innerHTML = `<span class="alone-close">×</span><h3>${title}</h3><p>${body}</p>`;
  return el;
}

const anyTap = () => new Promise(done => {
  const finish = () => {
    offPointer();
    offSkip();
    done();
  };
  const offPointer = pointer({ tap: finish });
  const offSkip = onSkip(finish);
});

export async function examineAlone(id, info){
  const obj = room.objects[id];
  const { look, fov } = framing(obj);
  let k = 0;
  renderer.domElement.classList.add('on');
  const offFrame = onFrame(() => {
    shift(k);
    drawAlone(obj);
  });
  const card = bigCard(info);

  await Promise.all([
    director.focusOn(look, fov, ZOOM_TIME),
    animate(ZOOM_TIME, t => paper.style.opacity = k = t),
    wait(CARD_AFTER).then(() => card.classList.add('on')),
  ]);
  await anyTap();

  card.classList.remove('on');
  await Promise.all([
    director.unfocus(BACK_TIME),
    animate(BACK_TIME, t => paper.style.opacity = k = 1 - t),
  ]);
  offFrame();
  shift(0);
  renderer.domElement.classList.remove('on');
  card.remove();
}

export async function inspectAlone(id, info){
  if (await press(id)) await examineAlone(id, info);
}
