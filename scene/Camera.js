import * as THREE from 'three';
import { CAM_DIST, CAM_NEAR, ROOM, FRONT_WALL_CUT } from '../config.js';
import { ease, clamp01, clock, onFrame } from '../utils.js';
import { pointer } from '../systems/Input.js';

const GAZE_FADE_DEPTH = 0.5;
const EYE = [0, 1.05, -1.85];
const FOCUS_TIME = 1.1;
const MIN_NEAR = 0.01;

export const VIEWS = {
  face:          { pos: [0, ROOM.H / 2, ROOM.L / 2 + CAM_DIST], look: [0, ROOM.H / 2, 0] },
  'lit-plafond': { pos: EYE, look: [EYE[0], ROOM.H, EYE[2]], up: [0, 0, -1] },
  lit:           { pos: EYE, look: [0, 1.3, ROOM.L / 2] },
  sol:           { pos: [-0.95, 0.3, -1.4], look: [-1.55, -0.7, -0.9], up: [-1, 0, 1] },
  'porte-salon': { pos: [-0.3, 1.25, 0.05], look: [ROOM.W / 2, 1.25, 0.05] },
  chambre:       { pos: [-0.6, 0.5, 1.3], look: [-0.5, 0.7, -ROOM.L / 2], fov: 70 },
  'vers-canape': { pos: [-0.6, 0.5, 1.3], look: [0.9, 0.5, 2.1], fov: 70 },
  'vers-salon':  { pos: [-0.6, 0.5, 1.3], look: [ROOM.W / 2, 1.1, -0.15], fov: 70 },
  fenetre:       { pos: [0.1, 2.1, ROOM.L / 2 - 0.4], look: [0.1, 1.5, -ROOM.L / 2], fov: 70 },
  canape:        { pos: [1.3, 0.12, 1.7], look: [-1.0, 0.45, -1.2], fov: 60 },
  plafond:       { pos: [1.95, 2.85, 0.85], look: [-ROOM.W / 2, 0.8, 0.52], fov: 75 },
};

export const camera = new THREE.PerspectiveCamera(60, 1, CAM_NEAR, 50);
let faceFov = 60;

function resize(){
  camera.aspect = innerWidth / innerHeight;
  faceFov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.min(ROOM.H / 2, ROOM.W / 2 / camera.aspect) / CAM_DIST));
  camera.fov = faceFov;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const UP = new THREE.Vector3(0, 1, 0);
const vec = a => new THREE.Vector3(...a);
const lookQuat = (from, to, up = UP) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(from, to, up));

const q = new THREE.Quaternion(), euler = new THREE.Euler(0, 0, 0, 'YXZ');

class CameraDirector {
  constructor(){
    this.offset = { pos: new THREE.Vector3(), rot: new THREE.Euler() };
    this.held = { pos: camera.position.clone(), quat: camera.quaternion.clone() };
    this.gaze = { yaw: 0, pitch: 0, lag: 0.05, curve: 1 };
    this.pointerAt = { x: innerWidth / 2, y: innerHeight / 2 };
    this.eased = { yaw: 0, pitch: 0, x: innerWidth / 2, y: innerHeight / 2 };
    this.cutaway = true;
    this.to('face', 0);
    onFrame((dt, now) => this.update(now));
    pointer({ move: (dx, dy, e) => {
      if (this.gazeHeld) return;
      this.pointerAt.x = e.clientX;
      this.pointerAt.y = e.clientY;
    } });
  }

  pose(view){
    const v = typeof view === 'string' ? VIEWS[view] : view;
    if (!v) throw new Error('director: unknown view ' + view);
    const pos = vec(v.pos);
    const quat = v.quat ? v.quat.clone() : lookQuat(pos, vec(v.look), v.up && vec(v.up));
    return { pos, quat, fov: v.fov ?? null };
  }

  to(view, duration = 1, { ease: curve = ease } = {}){
    camera.position.copy(this.held.pos);
    camera.quaternion.copy(this.held.quat);
    this.offset.pos.set(0, 0, 0);
    this.offset.rot.set(0, 0, 0);
    const p = this.pose(view);
    this.view = view;
    this.ownFov = p.fov;
    this.move = {
      fromPos: camera.position.clone(), fromQuat: camera.quaternion.clone(), fromFov: camera.fov,
      pos: p.pos, quat: p.quat, fov: p.fov ?? faceFov, duration, curve, t0: clock(),
    };
    this.arrived?.();
    return new Promise(done => this.arrived = done);
  }

  look({ yaw = 0, pitch = 0, lag = 0.05, curve = 1 } = {}){
    Object.assign(this.gaze, { yaw, pitch, lag, curve });
  }

  holdGaze(on){
    this.gazeHeld = on;
  }

  focusOn(point, fov, duration = FOCUS_TIME){
    this.beforeFocus = {
      view: this.view, gaze: { ...this.gaze }, eased: { ...this.eased },
      pos: camera.position.toArray(), quat: camera.quaternion.clone(), fov: camera.fov,
    };
    this.held.pos.copy(camera.position);
    this.held.quat.copy(camera.quaternion);
    Object.assign(this.gaze, { yaw: 0, pitch: 0 });
    Object.assign(this.eased, { yaw: 0, pitch: 0 });
    return this.to({ pos: this.beforeFocus.pos, look: point.toArray(), fov }, duration);
  }

  async unfocus(duration = FOCUS_TIME){
    const before = this.beforeFocus;
    if (!before) return;
    this.beforeFocus = null;
    await this.to({ pos: before.pos, quat: before.quat, fov: before.fov }, duration);
    const settled = this.to(before.view, 0);
    Object.assign(this.gaze, before.gaze);
    Object.assign(this.eased, before.eased);
    await settled;
  }

  update(now){
    const m = this.move, g = this.gaze, e = this.eased;

    if (this.ownFov === null) m.fov = faceFov;
    const t = m.duration > 0 ? clamp01((now - m.t0) / m.duration) : 1;
    const k = m.curve(t);
    camera.position.lerpVectors(m.fromPos, m.pos, k);
    camera.quaternion.slerpQuaternions(m.fromQuat, m.quat, k);
    camera.fov = m.fromFov + (m.fov - m.fromFov) * k;
    const nearAtRest = Math.min(CAM_NEAR, Math.max(MIN_NEAR, camera.position.z - FRONT_WALL_CUT));
    if (t === 1 && this.arrived){
      const done = this.arrived;
      this.arrived = null;
      done();
    }

    camera.position.add(this.offset.pos);
    camera.quaternion.multiply(q.setFromEuler(this.offset.rot));
    this.held.pos.copy(camera.position);
    this.held.quat.copy(camera.quaternion);

    for (const key of ['yaw', 'pitch']) e[key] += (g[key] - e[key]) * g.lag;
    e.x += (this.pointerAt.x - e.x) * g.lag;
    e.y += (this.pointerAt.y - e.y) * g.lag;
    const bend = n => Math.sign(n) * Math.abs(n) ** g.curve;
    const nx = bend(e.x / innerWidth * 2 - 1), ny = bend(e.y / innerHeight * 2 - 1);
    const insideRoom = clamp01((FRONT_WALL_CUT - camera.position.z) / GAZE_FADE_DEPTH);
    camera.quaternion.multiply(q.setFromEuler(euler.set(-ny * e.pitch * insideRoom, -nx * e.yaw * insideRoom, 0)));

    camera.near = this.cutaway ? Math.max(nearAtRest, camera.position.z - FRONT_WALL_CUT) : MIN_NEAR;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
}

export const director = new CameraDirector();
