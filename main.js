import * as THREE from 'three';
import { PAPER_COLOR, ROOM_W } from './utils.js';
import { Room } from './Room.js';
import { addDrawings, setDrawings, drawingsOn } from './drawings.js';

const CAM_DIST = 2.35;   // camera distance in front of the front wall (z = 2.5)

/* ---------- scene ---------- */
const renderer = new THREE.WebGLRenderer({antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setClearColor(PAPER_COLOR);
document.body.appendChild(renderer.domElement);
export const scene = new THREE.Scene();

/* ---------- camera ---------- */
// (field of view, aspect, limits front - front wall not drawn, limits back)
export const camera = new THREE.PerspectiveCamera(60, 1, CAM_DIST + 0.05, 50);
camera.position.set(0, 1.5, 2.5 + CAM_DIST);

// the normal view of the current room: where the camera rests
export function homePose(){
  return { pos: new THREE.Vector3(current_room * ROOM_W, 1.5, 2.5 + CAM_DIST), quat: new THREE.Quaternion() };
}

/* ---------- rooms ---------- */
export const rooms = [-1, 0, 1].map(index => new Room(index, scene));
export let current_room = 0;
export const currentRoom = () => rooms.find(r => r.index === current_room);

/* ---------- two looks: pencil drawings (assets/images) or ink lines. I switches ---------- */
rooms.forEach(addDrawings);
setDrawings(true);
addEventListener('keydown', e => { if (e.key.toLowerCase() === 'i') setDrawings(!drawingsOn); });

/* ---------- what's under the mouse ---------- */
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
ray.params.Line.threshold = 0;   // ink lines never count as hits, only surfaces

// the ray from the camera through the mouse
export function rayAt(e){
  ptr.set(e.clientX / innerWidth * 2 - 1, -e.clientY / innerHeight * 2 + 1);
  ray.setFromCamera(ptr, camera);
  return ray;
}

const shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
const v = new THREE.Vector3();
const pastNear = p => v.copy(p).applyMatrix4(camera.matrixWorldInverse).z < -camera.near;   // not cut away by the near plane

// the first visible surface under the mouse in the current room (walls included), or null
export function hitAt(e){
  return rayAt(e).intersectObject(currentRoom().group, true)
    .find(h => h.object.isMesh && shown(h.object) && pastNear(h.point)) || null;
}

// which group of `list` is under the mouse (only if nothing stands in front of it), or null
export function pick(e, list){
  for (let o = hitAt(e)?.object; o; o = o.parent) if (list.includes(o)) return o;
  return null;
}

// the door under the mouse in the current room (not hidden behind furniture), or null
export const doorAt = e => pick(e, currentRoom().doors);

/* ---------- click on doors ---------- */
export const controls = { doors: true };   // a sequence can set controls.doors = false to block door clicks

addEventListener('click', e => {
  if (!controls.doors) return;
  const d = doorAt(e);
  if (!d) return;
  if (d.userData.to === null) console.log('back door clicked in room', current_room);
  else current_room = d.userData.to;
});

/* ---------- resize: front wall (4 × 3 m) fills the screen ---------- */
function resize(){
  const a = innerWidth / innerHeight;
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = a;
  camera.fov = 2 * Math.atan(Math.min(1.5, 2 / a) / CAM_DIST) * 180 / Math.PI;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

/* ---------- loop: camera glides sideways to the current room ---------- */
const frameFns = [];
export function onFrame(fn){ frameFns.push(fn); }   // sequences add their own per-frame code here

(function loop(){
  camera.position.x += (current_room * ROOM_W - camera.position.x) * 0.08;
  frameFns.forEach(fn => fn());
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
})();

/* ---------- sequences: index.html?seq=NAME loads sequences/NAME.js ----------
   door-hover · wake-up · desk-tremble · desk-voice · notice-room · save-one · hide · walls · vanish · window-exit · sofa-secret */
const seq = new URLSearchParams(location.search).get('seq');
if (seq) import(`./sequences/${seq}.js`);
