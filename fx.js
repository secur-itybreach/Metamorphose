/* 3D effects shared by sequences: easing, fade + fake blur, camera moves, floor shadows */
import * as THREE from 'three';

/* ---------- small helpers ---------- */
export const ease    = t => t * t * (3 - 2 * t);           // smooth start and end
export const clamp01 = t => Math.min(1, Math.max(0, t));
export const V = (x, y, z) => new THREE.Vector3(x, y, z);

// rotation of a camera at `from` looking at `to` (`up` = which way is the top of the image)
export const lookQuat = (from, to, up = V(0, 1, 0)) =>
  new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(from, to, up));

/* ---------- fade + fake blur ---------- */
// gives an object its own materials (so fading it doesn't touch anything else)
// and `copies` ghost versions of each outline and each picture, used to smear it like ink in water.
// Works for both looks: ink boxes + lines, and pencil pictures (drawings.js)
export function makeFadeable(obj, copies = 5){
  let fill, line;
  const lines = [], pics = [];
  obj.traverse(o => {
    if (o.userData.drawing){ o.material = o.material.clone(); pics.push(o); }    // a picture keeps its own image
    else if (o.isMesh){ fill = fill || o.material.clone(); o.material = fill; }
    if (o.isLineSegments){ line = line || o.material.clone(); o.material = line; lines.push(o); }
  });
  for (const m of [fill, line, ...pics.map(p => p.material)]) if (m) m.transparent = true;

  // ghost copies sit on top of their original (so they hide / show with it) and drift by `spread`
  const ghosts = [], ghostMats = [];
  const addGhosts = (src, make) => {
    for (let i = 0; i < copies; i++){
      const g = make();
      g.userData.dir = V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(0.4 + Math.random() * 0.6);
      g.raycast = () => {};                                   // ghosts can't be clicked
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

// opacity 0..1 for everything, spread (m) = how far the ghost copies drift (0 = sharp)
export function setLook(obj, opacity, spread = 0){
  const f = obj.userData.fade;
  if (f.fill){ f.fill.opacity = opacity; f.fill.depthWrite = opacity > 0.98; }   // see-through fills shouldn't hide what's behind
  if (f.line) f.line.opacity = opacity;
  for (const p of f.pics){ p.material.opacity = opacity; p.material.depthWrite = opacity > 0.98; }
  const ghostOpacity = spread > 0.0005 ? Math.min(opacity, 0.3) : 0;
  for (const m of f.ghostMats) m.opacity = ghostOpacity;
  for (const g of f.ghosts) g.position.copy(g.userData.dir).multiplyScalar(spread);
  obj.visible = opacity > 0.002;
}

/* ---------- camera ---------- */
// near plane: tiny inside the room, back to "just past the front wall" once outside
export function autoNear(camera, homeNear, min = 0.01){
  camera.near = Math.min(homeNear, Math.max(min, camera.position.z - 2.45));
  camera.updateProjectionMatrix();
}

// moves the camera smoothly to a pose and holds it there; call update() every frame.
// release = true: give the camera back to the base once it arrives (for the normal view)
// near = a near plane to ease to (e.g. to cut away a wall); without it, autoNear() decides
export class CameraTween {
  constructor(camera){
    this.camera = camera;
    this.homeNear = camera.near;   // create it while the camera is in its normal view
    this.active = false;
  }
  to(pos, quat, duration = 1, fov = null, release = false, near = null){
    const c = this.camera;
    Object.assign(this, {
      fromPos: c.position.clone(), fromQuat: c.quaternion.clone(), fromFov: c.fov, fromNear: c.near,
      pos, quat, fov: fov ?? c.fov, near, duration, release, t0: performance.now(), active: true,
    });
  }
  update(){
    if (!this.active) return;
    const c = this.camera;
    const k = ease(clamp01((performance.now() - this.t0) / 1000 / this.duration));
    c.position.lerpVectors(this.fromPos, this.pos, k);
    c.quaternion.slerpQuaternions(this.fromQuat, this.quat, k);
    c.fov = this.fromFov + (this.fov - this.fromFov) * k;
    if (this.near === null) autoNear(c, this.homeNear);
    else { c.near = this.fromNear + (this.near - this.fromNear) * k; c.updateProjectionMatrix(); }
    if (k === 1 && this.release) this.active = false;
  }
}

/* ---------- shadow streak on the floor ---------- */
let streakTex;
// a dark streak lying flat, fading with distance. It starts at its position and points along +z;
// its length in metres is scale.z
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
  s.raycast = () => {};   // shadows can't be clicked
  return s;
}
