import * as THREE from 'three';
import { onFrame, room, pick, camera } from '../main.js';
import { pointer, cursor, lastPointer } from '../input.js';
import { makeCard, openCard, pin, topOf } from '../ui.js';

const CARD_SHIFT = 16, CARD_MARGIN = 8;
const FILL = 0.7, LIFT = 0.15, MIN_FOV = 12;

function inks(obj){
  const reds = [];
  obj.traverse(o => { if (o.material?.uniforms?.red) reds.push(o.material.uniforms.red); });
  return reds;
}

function tint(reds, on){
  for (const red of reds) red.value = on ? 1 : 0;
}

const probe = new THREE.PerspectiveCamera(), corner = new THREE.Vector3();

function visibleBox(obj){
  const meshes = [];
  obj.updateMatrixWorld(true);
  obj.traverseVisible(o => { if (o.isMesh) meshes.push(o); });
  const box = new THREE.Box3(), part = new THREE.Box3();
  for (const o of meshes){
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    box.union(part.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld));
  }
  return box.isEmpty() ? box.setFromObject(obj) : box;
}

function framing(obj, zoom){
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
  const fov = THREE.MathUtils.radToDeg(2 * Math.atan(reach / (FILL * zoom)));
  return { look, fov: Math.max(MIN_FOV, Math.min(camera.fov, fov)) };
}

function placeCard(card, anchor){
  pin(card, anchor);
  const w = card.offsetWidth, h = card.offsetHeight;
  const left = parseFloat(card.style.left), top = parseFloat(card.style.top);
  card.style.left = Math.max(CARD_MARGIN - CARD_SHIFT, Math.min(innerWidth - CARD_SHIFT - w - CARD_MARGIN, left)) + 'px';
  card.style.top  = Math.max(h + CARD_MARGIN, Math.min(innerHeight - CARD_MARGIN, top)) + 'px';
}

export function inspect(director, id, info, { remindAfter = 10, zoom = 1 } = {}){
  const obj = room.objects[id];
  if (!obj) throw new Error('inspect: unknown object ' + id);
  const item = inks(obj);
  const card = makeCard();
  const since = performance.now() / 1000;
  const owner = {};
  let stage = 'waiting', hovered = false;

  return new Promise(done => {
    const finish = () => {
      offPointer();
      offFrame();
      card.remove();
      tint(item, false);
      cursor(owner, null);
      done();
    };

    const offPointer = pointer({ tap: e => {
      if (stage === 'reading'){
        stage = 'leaving';
        card.hidden = true;
        director.unfocus().then(finish);
        return;
      }
      if (stage !== 'waiting' || !pick(e, [obj])) return;
      stage = 'zooming';
      tint(item, false);
      const { look, fov } = framing(obj, zoom);
      director.focusOn(look, fov).then(() => {
        stage = 'reading';
        openCard(card, info);
        placeCard(card, topOf(obj));
      });
    } });

    const offFrame = onFrame(() => {
      const over = stage === 'waiting' && lastPointer.inside && !!pick(lastPointer, [obj]);
      if (over !== hovered){ hovered = over; cursor(owner, over ? 'pointer' : null); }
      if (stage === 'waiting' && performance.now() / 1000 - since > remindAfter) tint(item, true);
    });
  });
}
