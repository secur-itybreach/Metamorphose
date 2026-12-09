import * as THREE from 'three';
import { onFrame, faceFov } from './main.js';
import { CameraTween, lookQuat, ease, V } from './fx.js';
import { CAM_DIST, CAM_NEAR, ROOM, FRONT_WALL_CUT } from './utils.js';
import { pointer } from './input.js';

const GAZE_FADE_DEPTH = 0.5;
const EYE = [0, 0.8, -1.85];
const FOCUS_TIME = 1.1;

export const VIEWS = {
  face:          { pos: [0, ROOM.H / 2, ROOM.L / 2 + CAM_DIST], look: [0, ROOM.H / 2, 0] },
  'lit-plafond': { pos: EYE, look: [EYE[0], ROOM.H, EYE[2]], up: [0, 0, -1] },
  lit:           { pos: EYE, look: [0, 1.3, ROOM.L / 2] },
  sol:           { pos: [-0.95, 0.3, -1.4], look: [-1.55, -0.7, -0.9], up: [-1, 0, 1] },
  'porte-salon': { pos: [0, 1.25, -0.18], look: [ROOM.W / 2, 1.1, -0.18] },
};

const q = new THREE.Quaternion(), euler = new THREE.Euler(0, 0, 0, 'YXZ');

export class CameraDirector {
  constructor(camera){
    this.camera = camera;
    this.tween = new CameraTween(camera);
    this.tween.homeNear = CAM_NEAR;
    this.offset = { pos: V(0, 0, 0), rot: new THREE.Euler() };
    this.held = { pos: camera.position.clone(), quat: camera.quaternion.clone() };
    this.gaze = { yaw: 0, pitch: 0, zoom: 1, lag: 0.05, curve: 1 };
    this.pointerAt = { x: innerWidth / 2, y: innerHeight / 2 };
    this.eased = { yaw: 0, pitch: 0, zoom: 1, x: innerWidth / 2, y: innerHeight / 2 };
    this.to('face', 0);
  }

  pose(view){
    const v = typeof view === 'string' ? VIEWS[view] : view;
    if (!v) throw new Error('CameraDirector: unknown view ' + view);
    const pos = V(...v.pos);
    const quat = v.quat ? v.quat.clone() : lookQuat(pos, V(...v.look), v.up && V(...v.up));
    return { pos, quat, fov: v.fov ?? null };
  }

  to(view, duration = 1, { from, ease: curve = ease } = {}){
    const c = this.camera;
    c.position.copy(this.held.pos);
    c.quaternion.copy(this.held.quat);
    this.offset.pos.set(0, 0, 0);
    this.offset.rot.set(0, 0, 0);
    if (from){
      const f = this.pose(from);
      c.position.copy(f.pos);
      c.quaternion.copy(f.quat);
      c.fov = f.fov ?? faceFov;
    }
    const p = this.pose(view);
    this.view = view;
    this.ownFov = p.fov;
    this.tween.to(p.pos, p.quat, duration, { fov: p.fov ?? faceFov, curve });
    this.arrived?.();
    return new Promise(done => this.arrived = done);
  }

  look({ yaw = 0, pitch = 0, zoom = 1, lag = 0.05, curve = 1 } = {}){
    Object.assign(this.gaze, { yaw, pitch, zoom, lag, curve });
  }

  holdGaze(on){
    this.gazeHeld = on;
  }

  focusOn(point, fov, duration = FOCUS_TIME){
    const c = this.camera;
    this.beforeFocus = {
      view: this.view, gaze: { ...this.gaze }, eased: { ...this.eased },
      pos: c.position.toArray(), quat: c.quaternion.clone(), fov: c.fov,
    };
    this.held.pos.copy(c.position);
    this.held.quat.copy(c.quaternion);
    Object.assign(this.gaze, { yaw: 0, pitch: 0, zoom: 1 });
    Object.assign(this.eased, { yaw: 0, pitch: 0, zoom: 1 });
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

  update(){
    const c = this.camera, g = this.gaze, e = this.eased;

    if (this.ownFov === null) this.tween.fov = faceFov;
    if (this.tween.update() && this.arrived){
      const done = this.arrived;
      this.arrived = null;
      done();
    }

    c.position.add(this.offset.pos);
    c.quaternion.multiply(q.setFromEuler(this.offset.rot));
    this.held.pos.copy(c.position);
    this.held.quat.copy(c.quaternion);

    for (const k of ['yaw', 'pitch', 'zoom']) e[k] += (g[k] - e[k]) * g.lag;
    e.x += (this.pointerAt.x - e.x) * g.lag;
    e.y += (this.pointerAt.y - e.y) * g.lag;
    const bend = n => Math.sign(n) * Math.abs(n) ** g.curve;
    const nx = bend(e.x / innerWidth * 2 - 1), ny = bend(e.y / innerHeight * 2 - 1);
    const insideRoom = Math.min(1, Math.max(0, (FRONT_WALL_CUT - c.position.z) / GAZE_FADE_DEPTH));
    c.quaternion.multiply(q.setFromEuler(euler.set(-ny * e.pitch * insideRoom, -nx * e.yaw * insideRoom, 0)));

    if (c.position.z - FRONT_WALL_CUT > c.near){
      c.near = c.position.z - FRONT_WALL_CUT;
      c.updateProjectionMatrix();
    }

    if (Math.abs(e.zoom - 1) > 0.0001){
      const W = innerWidth, H = innerHeight;
      c.setViewOffset(W, H, e.x * (1 - 1 / e.zoom), e.y * (1 - 1 / e.zoom), W / e.zoom, H / e.zoom);
    }
    else if (c.view?.enabled) c.clearViewOffset();
  }

  start(){
    if (this.offFrame) return;
    this.offFrame = onFrame(() => this.update());
    this.offPointer = pointer({ move: (dx, dy, e) => {
      if (this.gazeHeld) return;
      this.pointerAt.x = e.clientX;
      this.pointerAt.y = e.clientY;
    } });
  }

  stop(){
    this.offFrame?.();
    this.offPointer?.();
    this.offFrame = this.offPointer = null;
    Object.assign(this.eased, { yaw: 0, pitch: 0, zoom: 1 });
    this.camera.position.copy(this.held.pos);
    this.camera.quaternion.copy(this.held.quat);
    this.camera.clearViewOffset();
  }
}
