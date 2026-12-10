import * as THREE from 'three';
import { ROOM } from '../config.js';
import { room, hitAt, pointed } from '../scene/Room.js';
import { camera, director, VIEWS } from '../scene/Camera.js';
import { pointer, cursor } from '../systems/Input.js';
import { onSkip } from '../systems/Debug.js';
import { clock, onFrame } from '../utils.js';

const TO_WALL_TIME = 2.5, TURN_OVER_TIME = 2, CEILING_CRAWL_SPEED = 1.5;
const FOOT_DISTANCE = 0.5, FOOT_HEIGHT = 0.35, FOOT_LOOK_HEIGHT = 1.1, FOOT_FOV = 70, CORNER_MARGIN = 0.6;
const CLIMB_HEIGHT = 2.5, PX_PER_METER = 1400;
const SLIP = 0.3, SLIP_AFTER = 0.6;
const CLING = 0.22, CLING_BY = 0.25;
const SWAY = 0.04, SWAY_FREQ = 11, SWAY_FADE = 0.25;

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

function wallAt(hit){
  if (!hit || hit.object !== room.shell) return null;
  const out = hit.face.normal.clone().transformDirection(room.shell.matrixWorld);
  return Math.abs(out.y) < 0.5 ? { point: hit.point.clone(), out } : null;
}

function footOf({ point, out }){
  const along = new THREE.Vector3(-out.z, 0, out.x);
  const half = (Math.abs(out.x) > 0.5 ? ROOM.L : ROOM.W) / 2 - CORNER_MARGIN;
  const offset = point.dot(along);
  const base = point.clone().addScaledVector(along, clamp(offset, -half, half) - offset).setY(0);
  return {
    pos: base.clone().addScaledVector(out, -FOOT_DISTANCE).setY(FOOT_HEIGHT).toArray(),
    look: base.setY(FOOT_LOOK_HEIGHT).toArray(),
    fov: FOOT_FOV,
  };
}

function chooseWall(){
  const owner = {};
  let hovering = false;

  return new Promise(done => {
    const finish = wall => {
      offPointer();
      offFrame();
      offSkip();
      cursor(owner, null);
      done(wall);
    };
    const offPointer = pointer({ tap: e => {
      const wall = wallAt(hitAt(e));
      if (wall) finish(wall);
    } });
    const offSkip = onSkip(() => finish(null));

    const offFrame = onFrame(() => {
      const over = !!wallAt(pointed);
      if (over !== hovering){ hovering = over; cursor(owner, over ? 'pointer' : null); }
    });
  });
}

function climbUp(toWall){
  const owner = {};
  cursor(owner, 'n-resize');

  return new Promise(done => {
    let push = 0, height = 0, lastPushAt = clock();
    const finish = () => {
      offPointer();
      offFrame();
      offSkip();
      cursor(owner, null);
      done();
    };
    const offPointer = pointer({ move: (dx, dy) => { if (dy < 0) push -= dy; } });
    const offSkip = onSkip(finish);

    const offFrame = onFrame((dt, now) => {
      if (push) lastPushAt = now;
      height += push / PX_PER_METER;
      push = 0;
      if (now - lastPushAt > SLIP_AFTER) height = Math.max(0, height - SLIP * dt);

      const crawling = Math.max(0, 1 - (now - lastPushAt) / SWAY_FADE);
      director.offset.pos.copy(toWall).multiplyScalar(CLING * Math.min(1, height / CLING_BY)).setY(Math.min(height, CLIMB_HEIGHT));
      director.offset.rot.set(0, 0, SWAY * Math.sin(now * SWAY_FREQ) * crawling);

      if (height >= CLIMB_HEIGHT) finish();
    });
  });
}

export async function climb(){
  const wall = await chooseWall();
  director.look();
  if (wall){
    await director.to(footOf(wall), TO_WALL_TIME);
    await climbUp(wall.out);
  }
  const crawl = camera.position.distanceTo(new THREE.Vector3(...VIEWS.plafond.pos));
  await director.to('plafond', TURN_OVER_TIME + crawl / CEILING_CRAWL_SPEED);
}
