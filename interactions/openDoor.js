import * as THREE from 'three';
import { room, hitAt } from '../scene/Room.js';
import { camera, director } from '../scene/Camera.js';
import { holdOpen } from '../systems/Doors.js';
import { pointer, cursor, lastPointer } from '../input.js';
import { clock, onFrame } from '../utils.js';

const GRAB_RADIUS   = 0.3;
const PX_PER_RADIAN = 280;
const GIVE          = 0.45;
const FOLLOW        = 0.12;
const PUSH_BACK     = 0.004;
const YIELD_AT      = 0.5;
const SWING_OPEN = 1.35, SWING_TIME = 1.1;
const STRAIN = 0.012, STRAIN_FREQ = 37;
const REFERENCE_FPS = 60, MAX_STEP = 0.1;

const VOID = new THREE.MeshBasicMaterial({ color: 0x000000 });
const easeOut = k => 1 - (1 - k) ** 3;

export function openDoor(doorName){
  const door = room.doorsByName[doorName];
  const { hinge, hole, handle } = door.userData;
  hole.material = VOID;
  const owner = {};
  const knob = new THREE.Vector3(), axis = new THREE.Vector3(), towardHinge = new THREE.Vector2();

  const onScreen = (worldPoint, out) => {
    worldPoint.project(camera);
    return out.set((worldPoint.x + 1) / 2 * innerWidth, (1 - worldPoint.y) / 2 * innerHeight);
  };

  const aimTowardHinge = () => {
    const from = onScreen(handle.getWorldPosition(knob), new THREE.Vector2());
    const to = onScreen(door.localToWorld(axis.set(hinge.position.x, handle.position.y, 0)), towardHinge);
    to.sub(from).normalize();
  };

  const onHandle = e => {
    const hit = hitAt(e);
    if (!hit) return false;
    let o = hit.object;
    while (o && o !== door) o = o.parent;
    return !!o && hit.point.distanceTo(handle.getWorldPosition(knob)) < GRAB_RADIUS;
  };

  let pull = 0, opening = 0, grabbing = false, swing = null, cursorKind = null, last = clock();
  const setCursor = kind => { if (kind !== cursorKind){ cursorKind = kind; cursor(owner, kind); } };

  return new Promise(done => {
    const offPointer = pointer({
      hold: (down, e) => {
        const was = grabbing;
        grabbing = down && onHandle(e);
        if (grabbing) aimTowardHinge();
        if (grabbing !== was) director.holdGaze(grabbing);
      },
      move: (dx, dy) => {
        if (grabbing) pull = Math.max(0, pull + (dx * towardHinge.x + dy * towardHinge.y) / PX_PER_RADIAN);
      },
    });

    const offFrame = onFrame(() => {
      const now = clock();
      const frames = Math.min(MAX_STEP, now - last) * REFERENCE_FPS;
      last = now;

      if (swing){
        const k = Math.min(1, (now - swing.at) / SWING_TIME);
        holdOpen(doorName, swing.from + (SWING_OPEN - swing.from) * easeOut(k));
        if (k === 1){ offFrame(); done(); }
        return;
      }

      pull = grabbing ? pull * (1 - PUSH_BACK) ** frames : 0;
      opening += (pull * GIVE - opening) * (1 - (1 - FOLLOW) ** frames);
      const strain = grabbing ? STRAIN * Math.sin(now * STRAIN_FREQ) * Math.min(1, pull * 4) : 0;
      holdOpen(doorName, Math.max(0, opening + strain));
      setCursor(grabbing ? 'grabbing' : lastPointer.inside && onHandle(lastPointer) ? 'grab' : null);

      if (opening >= YIELD_AT){
        swing = { from: opening, at: now };
        grabbing = false;
        director.holdGaze(false);
        offPointer();
        setCursor(null);
      }
    });
  });
}
