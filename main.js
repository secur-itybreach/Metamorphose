import * as THREE from 'three';
import { PAPER_COLOR, CAM_DIST, CAM_NEAR, ROOM } from './utils.js';
import { Room } from './Room.js';

const renderer = new THREE.WebGLRenderer({antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setClearColor(PAPER_COLOR);
document.body.appendChild(renderer.domElement);
export const scene = new THREE.Scene();

export const camera = new THREE.PerspectiveCamera(60, 1, CAM_NEAR, 50);
camera.position.set(0, ROOM.H / 2, ROOM.L / 2 + CAM_DIST);

export const room = new Room(scene, { anisotropy: renderer.capabilities.getMaxAnisotropy() });

const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
ray.params.Line.threshold = 0;

export function rayAt(e){
  ptr.set(e.clientX / innerWidth * 2 - 1, -e.clientY / innerHeight * 2 + 1);
  ray.setFromCamera(ptr, camera);
  return ray;
}

const shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
const v = new THREE.Vector3();
const pastNear = p => v.copy(p).applyMatrix4(camera.matrixWorldInverse).z < -camera.near;

export function hitAt(e){
  return rayAt(e).intersectObject(room.group, true)
    .find(h => h.object.isMesh && shown(h.object) && pastNear(h.point)) || null;
}

export function pick(e, list){
  for (let o = hitAt(e)?.object; o; o = o.parent) if (list.includes(o)) return o;
  return null;
}

export const doorAt = e => pick(e, room.doors);

export let faceFov = 60;

function resize(){
  const a = innerWidth / innerHeight;
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = a;
  faceFov = 2 * Math.atan(Math.min(ROOM.H / 2, ROOM.W / 2 / a) / CAM_DIST) * 180 / Math.PI;
  camera.fov = faceFov;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const frameFns = new Set();
export function onFrame(fn){
  frameFns.add(fn);
  return () => offFrame(fn);
}
export function offFrame(fn){ frameFns.delete(fn); }

(function loop(){
  frameFns.forEach(fn => fn());
  room.update(camera);
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
})();
