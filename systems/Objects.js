import * as THREE from 'three';
import { room, pick } from '../scene/Room.js';
import { camera, director } from '../scene/Camera.js';
import { pointer, cursor, lastPointer } from '../input.js';
import { showCard } from './Texts.js';
import { clock, onFrame } from '../utils.js';

const FILL = 0.7, LIFT = 0.15, MIN_FOV = 12, REMIND_AFTER = 10;

const probe = new THREE.PerspectiveCamera(), corner = new THREE.Vector3();

function inks(obj){
  const reds = [];
  obj.traverse(o => { if (o.material?.uniforms?.red) reds.push(o.material.uniforms.red); });
  return reds;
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

export function inspect(id, info){
  const obj = room.objects[id];
  if (!obj) throw new Error('inspect: unknown object ' + id);
  const reds = inks(obj), tint = on => reds.forEach(red => red.value = on ? 1 : 0);
  const since = clock(), owner = {};
  let stage = 'waiting', hovered = false, card = null;

  return new Promise(done => {
    const offPointer = pointer({ tap: e => {
      if (stage === 'reading'){
        stage = 'leaving';
        offPointer();
        offFrame();
        card.remove();
        director.unfocus().then(done);
        return;
      }
      if (stage !== 'waiting' || !pick(e, [obj])) return;
      stage = 'zooming';
      tint(false);
      const { look, fov } = framing(obj);
      director.focusOn(look, fov).then(() => {
        stage = 'reading';
        card = showCard(info, topOf(obj));
      });
    } });

    const offFrame = onFrame(() => {
      const over = stage === 'waiting' && lastPointer.inside && !!pick(lastPointer, [obj]);
      if (over !== hovered){ hovered = over; cursor(owner, over ? 'pointer' : null); }
      if (stage === 'waiting' && clock() - since > REMIND_AFTER) tint(true);
    });
  });
}
