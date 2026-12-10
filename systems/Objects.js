import * as THREE from 'three';
import { room, pick, pointedAt } from '../scene/Room.js';
import { camera, director } from '../scene/Camera.js';
import { pointer, cursor } from './Input.js';
import { showCard, followCard, readTime } from './Texts.js';
import { onSkip } from './Debug.js';
import { clock, animate, onFrame } from '../utils.js';

const FILL = 0.7, LIFT = 0.15, MIN_FOV = 12, REMIND_AFTER = 10, LINGER = 0.4;

const probe = new THREE.PerspectiveCamera(), corner = new THREE.Vector3();

function object(id){
  const obj = room.objects[id];
  if (!obj) throw new Error('Objects: unknown object ' + id);
  return obj;
}

function tinter(obj){
  const reds = [];
  obj.traverse(o => { if (o.material?.uniforms?.red) reds.push(o.material.uniforms.red); });
  return on => reds.forEach(red => red.value = on ? 1 : 0);
}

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
  let reach = 0;
  for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]){
    corner.set(x, y, z).applyMatrix4(probe.matrixWorldInverse);
    const depth = Math.max(-corner.z, camera.near);
    reach = Math.max(reach, Math.abs(corner.y) / depth, Math.abs(corner.x) / (depth * camera.aspect));
  }
  const fov = THREE.MathUtils.radToDeg(2 * Math.atan(reach / FILL));
  return { look, fov: Math.max(MIN_FOV, Math.min(camera.fov, fov)) };
}

function topOf(obj){
  const b = new THREE.Box3().setFromObject(obj);
  return new THREE.Vector3((b.min.x + b.max.x) / 2, b.max.y, (b.min.z + b.max.z) / 2);
}

const tapOutsideCard = () => new Promise(done => {
  const finish = () => {
    offPointer();
    offSkip();
    done();
  };
  const offPointer = pointer({ tap: e => { if (!e.target.closest?.('.card')) finish(); } });
  const offSkip = onSkip(finish);
});

export function press(id){
  const obj = object(id), tint = tinter(obj), since = clock(), owner = {};
  let hovered = false;

  return new Promise(done => {
    const finish = pressed => {
      offPointer();
      offFrame();
      offSkip();
      cursor(owner, null);
      tint(false);
      done(pressed);
    };
    const offPointer = pointer({ tap: e => { if (pick(e, [obj])) finish(true); } });
    const offSkip = onSkip(() => finish(false));

    const offFrame = onFrame((dt, now) => {
      const over = !!pointedAt([obj]);
      if (over !== hovered){ hovered = over; cursor(owner, over ? 'pointer' : null); }
      if (now - since > REMIND_AFTER) tint(true);
    });
  });
}

export async function examine(id, info){
  const obj = object(id);
  const { look, fov } = framing(obj);
  await director.focusOn(look, fov);
  const card = showCard(info, topOf(obj));
  await tapOutsideCard();
  card.remove();
  await director.unfocus();
}

export async function inspect(id, info){
  if (await press(id)) await examine(id, info);
}

function present(obj){
  let shown = false;
  obj.traverse(o => { if (o.isMesh && o.visible) shown = true; });
  return shown;
}

export function hoverCard(id, info){
  const obj = object(id), readFor = readTime(info.body);
  let removeCard = null, firstAt = null, lastOver = -Infinity;

  const offFrame = onFrame((dt, now) => {
    const shown = present(obj);
    if (shown && pointedAt([obj])){
      lastOver = now;
      if (firstAt === null) firstAt = now;
    }
    const reading = firstAt !== null && now - firstAt < readFor;
    const open = shown && (reading || now - lastOver < LINGER);
    if (open && !removeCard) removeCard = followCard(info, () => topOf(obj));
    if (!open && removeCard){ removeCard(); removeCard = null; }
  });

  return () => {
    offFrame();
    removeCard?.();
  };
}

function fadeTo(id, to, duration){
  const from = room.faded(id);
  return animate(duration, k => room.fade(id, from + (to - from) * k));
}

export const appear = (id, duration = 0) => fadeTo(id, 1, duration);
export const vanish = (id, duration = 0) => fadeTo(id, 0, duration);
