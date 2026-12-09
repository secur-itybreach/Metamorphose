import * as THREE from 'three';
import { FRONT_WALL_CUT } from './utils.js';

export const ease    = t => t * t * (3 - 2 * t);
export const clamp01 = t => Math.min(1, Math.max(0, t));
export const V = (x, y, z) => new THREE.Vector3(x, y, z);

export const lookQuat = (from, to, up = V(0, 1, 0)) =>
  new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(from, to, up));

export const wait = s => new Promise(done => setTimeout(done, s * 1000));

export const animate = (s, fn, curve = ease) => new Promise(done => {
  const t0 = performance.now();
  (function step(){
    const k = s > 0 ? clamp01((performance.now() - t0) / 1000 / s) : 1;
    fn(curve(k));
    if (k < 1) requestAnimationFrame(step); else done();
  })();
});

export function makeFadeable(obj, copies = 5){
  let fill, line;
  const lines = [], pics = [];
  obj.traverse(o => {
    if (o.userData.drawing){ o.material = o.material.clone(); pics.push(o); }
    else if (o.isMesh){ fill = fill || o.material.clone(); o.material = fill; }
    if (o.isLineSegments){ line = line || o.material.clone(); o.material = line; lines.push(o); }
  });
  for (const m of [fill, line, ...pics.map(p => p.material)]) if (m) m.transparent = true;

  const ghosts = [], ghostMats = [];
  const addGhosts = (src, make) => {
    for (let i = 0; i < copies; i++){
      const g = make();
      g.userData.dir = V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(0.4 + Math.random() * 0.6);
      g.raycast = () => {};
      src.add(g);
      ghosts.push(g);
    }
  };
  if (line){
    const lineGhost = line.clone();
    ghostMats.push(lineGhost);
    for (const l of lines) addGhosts(l, () => new THREE.LineSegments(l.geometry, lineGhost));
  }
  for (const p of pics){
    const picGhost = p.material.clone();
    picGhost.depthWrite = false;
    ghostMats.push(picGhost);
    addGhosts(p, () => new THREE.Mesh(p.geometry, picGhost));
  }
  obj.userData.fade = { fill, line, pics, ghosts, ghostMats };
}

export function setLook(obj, opacity, spread = 0){
  const f = obj.userData.fade;
  if (f.fill){ f.fill.opacity = opacity; f.fill.depthWrite = opacity > 0.98; }
  if (f.line) f.line.opacity = opacity;
  for (const p of f.pics){ p.material.opacity = opacity; p.material.depthWrite = opacity > 0.98; }
  const ghostOpacity = spread > 0.0005 ? Math.min(opacity, 0.3) : 0;
  for (const m of f.ghostMats) m.opacity = ghostOpacity;
  for (const g of f.ghosts) g.position.copy(g.userData.dir).multiplyScalar(spread);
  obj.visible = opacity > 0.002;
}

export function autoNear(camera, homeNear, min = 0.01){
  camera.near = Math.min(homeNear, Math.max(min, camera.position.z - FRONT_WALL_CUT));
  camera.updateProjectionMatrix();
}

export class CameraTween {
  constructor(camera){
    this.camera = camera;
    this.homeNear = camera.near;
    this.active = false;
  }
  to(pos, quat, duration = 1, { fov = null, near = null, curve = ease } = {}){
    const c = this.camera;
    Object.assign(this, {
      fromPos: c.position.clone(), fromQuat: c.quaternion.clone(), fromFov: c.fov, fromNear: c.near,
      pos, quat, fov: fov ?? c.fov, near, duration, curve, t0: performance.now(), active: true,
    });
  }
  update(){
    if (!this.active) return false;
    const c = this.camera;
    const t = this.duration > 0 ? clamp01((performance.now() - this.t0) / 1000 / this.duration) : 1;
    const k = this.curve(t);
    c.position.lerpVectors(this.fromPos, this.pos, k);
    c.quaternion.slerpQuaternions(this.fromQuat, this.quat, k);
    c.fov = this.fromFov + (this.fov - this.fromFov) * k;
    if (this.near === null) autoNear(c, this.homeNear);
    else { c.near = this.fromNear + (this.near - this.fromNear) * k; c.updateProjectionMatrix(); }
    return t === 1;
  }
}

let streakTex;
export function shadowStreak(width = 0.1, opacity = 0.45){
  if (!streakTex){
    const c = document.createElement('canvas');
    c.width = 1; c.height = 64;
    const g = c.getContext('2d'), grad = g.createLinearGradient(0, 0, 0, 64);
    grad.addColorStop(0, 'rgba(20,20,20,1)');
    grad.addColorStop(1, 'rgba(20,20,20,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 1, 64);
    streakTex = new THREE.CanvasTexture(c);
  }
  const geo = new THREE.PlaneGeometry(width, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5);
  const s = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: streakTex, transparent: true, opacity, depthWrite: false }));
  s.scale.z = 0.001;
  s.raycast = () => {};
  return s;
}
