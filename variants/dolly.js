import * as THREE from 'three';
import { room } from '../scene/Room.js';
import { camera, director } from '../scene/Camera.js';
import { ROOM } from '../config.js';
import { HL } from '../scene/walls.js';
import { onSkip } from '../systems/Debug.js';
import { ease, clamp01, wait, onFrame } from '../utils.js';

const FOV_FROM = 24, FOV_TO = 62, HOLD = 1, MOVE_TIME = 7, TURN_TIME = 2.5, GLIDE = 0.09;
const ROOM_MARGIN = 1.08, STAND = 0.6, EYE_Y = 1.15, CUT_AHEAD = 0.1;

const UP = new THREE.Vector3(0, 1, 0);
const lookQuat = (from, to) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(from, to, UP));
const view = new THREE.Vector3();

function wide(){
  const half = Math.max(ROOM.H / 2, ROOM.W / 2 / camera.aspect) * ROOM_MARGIN;
  const pos = new THREE.Vector3(0, ROOM.H / 2, -HL - half / Math.tan(THREE.MathUtils.degToRad(FOV_FROM / 2)));
  return { pos, look: new THREE.Vector3(0, ROOM.H / 2, HL) };
}

function cutDoorWall(){
  const outside = -HL - camera.position.z;
  if (outside <= 0) return;
  camera.getWorldDirection(view);
  camera.near = (outside + CUT_AHEAD) / Math.max(view.z, 0.1);
  camera.updateProjectionMatrix();
}

export function wideShot(){
  const { pos, look } = wide();
  director.look();
  onFrame(cutDoorWall);
  return director.to({ pos: pos.toArray(), look: look.toArray(), fov: FOV_FROM }, 0);
}

function deskPoses(){
  const box = new THREE.Box3().setFromObject(room.objects.desk), center = box.getCenter(new THREE.Vector3());
  const inward = -Math.sign(center.x), front = inward > 0 ? box.max.x : box.min.x;
  const pos = new THREE.Vector3(front + inward * STAND, EYE_Y, center.z);
  const start = wide();
  return { start: start.pos, pos, facing: lookQuat(start.pos, start.look), turned: lookQuat(pos, center) };
}

export async function pushToDesk(){
  await wait(HOLD);
  const { start, pos, facing, turned } = deskPoses();
  const at = { pos: start.clone(), quat: facing.clone(), fov: FOV_FROM };
  const aim = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fov: FOV_FROM };
  let t = 0;

  return new Promise(done => {
    const finish = () => {
      offFrame();
      offSkip();
      director.to({ pos: pos.toArray(), quat: turned, fov: FOV_TO }, 0);
      done();
    };
    const offSkip = onSkip(finish);
    const offFrame = onFrame(dt => {
      t += dt;
      const moved = ease(clamp01(t / MOVE_TIME)), turning = ease(clamp01((t - MOVE_TIME) / TURN_TIME));
      aim.pos.lerpVectors(start, pos, moved);
      aim.quat.slerpQuaternions(facing, turned, turning);
      aim.fov = FOV_FROM + (FOV_TO - FOV_FROM) * moved;

      const g = 1 - (1 - GLIDE) ** (dt * 60);
      at.pos.lerp(aim.pos, g);
      at.quat.slerp(aim.quat, g);
      at.fov += (aim.fov - at.fov) * g;
      director.to({ pos: at.pos.toArray(), quat: at.quat, fov: at.fov }, 0);

      if (turning === 1 && at.pos.distanceTo(pos) < 1e-3 && at.quat.angleTo(turned) < 1e-3) finish();
    });
  });
}
