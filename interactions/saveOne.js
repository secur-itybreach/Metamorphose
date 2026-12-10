import * as THREE from 'three';
import { room, pick, pointedAt } from '../scene/Room.js';
import { TOP, pxRoom } from '../scene/walls.js';
import { camera, director } from '../scene/Camera.js';
import { pointer, cursor } from '../systems/Input.js';
import { hoverCard } from '../systems/Objects.js';
import { onSkip } from '../systems/Debug.js';
import { clamp01, clock, onFrame } from '../utils.js';

const DOORWAY = 'antichambre';
const LEAVING = [
  { ids: ['chest', 'clock'], path: [{ at: [1774, 189] }, { at: [1774, 1175] }, { at: [485, 1175] }, { at: [534, 816], turn: -Math.PI / 2 }, { at: [534, 362] }] },
  { ids: ['desk'], path: [{ at: [510, 1758] }, { at: [510, 410] }] },
  { ids: ['frame'], path: [{ at: [244, 1784], y: 1.75 }, { at: [413, 362], y: 1.4 }] },
];
const BEYOND = 1;
const FIRST_AFTER = 1.2, NEXT_AFTER = 1.8;
const SPEED = 0.55, TUG = 0.3, HOMING = 1.2;
const KEEP_AT = 0.88, MIN_PULL = 80, BOTTOM_MARGIN = 4;
const DRAGGED = 0.22, GRIP_LOST_AT = 1, RECOVER = 0.6;
const FADE_FROM = -0.2, FADE_TO = 0.7;
const STRAIN = 0.015, STRAIN_FREQ = 29;

const total = item => item.lengths[item.lengths.length - 1];

function build({ ids, path }, door){
  const [main, ...rest] = ids.map(id => room.objects[id]);
  rest.forEach(part => main.attach(part));
  const center = room.group.worldToLocal(new THREE.Box3().setFromObject(main).getCenter(new THREE.Vector3()));
  const pivot = new THREE.Group();
  pivot.position.copy(center);
  room.group.add(pivot);
  pivot.attach(main);

  const stops = [{ at: center.clone(), turn: 0 }];
  const stop = (x, z, turn = stops[stops.length - 1].turn, y = stops[stops.length - 1].at.y) =>
    stops.push({ at: new THREE.Vector3(x, y, z), turn });
  for (const { at, turn, y } of path) stop(...pxRoom(TOP, ...at), turn, y);
  stop(door.position.x, door.position.z + BEYOND * Math.sign(door.position.z));

  const lengths = [0];
  for (let i = 1; i < stops.length; i++) lengths.push(lengths[i - 1] + stops[i].at.distanceTo(stops[i - 1].at));
  return { id: ids[0], ids, main, pivot, stops, lengths, d: 0, state: 'waiting' };
}

function place(item, door){
  const { stops, lengths, pivot } = item;
  let i = 1;
  while (i < stops.length - 1 && item.d > lengths[i]) i++;
  const k = clamp01((item.d - lengths[i - 1]) / (lengths[i] - lengths[i - 1]));
  pivot.position.lerpVectors(stops[i - 1].at, stops[i].at, k);
  pivot.rotation.y = stops[i - 1].turn + (stops[i].turn - stops[i - 1].turn) * k;
  const past = (pivot.position.z - door.position.z) * Math.sign(door.position.z);
  const fade = 1 - clamp01((past - FADE_FROM) / (FADE_TO - FADE_FROM));
  for (const id of item.ids) room.fade(id, fade);
}

export function saveOne(cards){
  const door = room.doorsByName[DOORWAY];
  const items = LEAVING.map(def => build(def, door));
  const queue = [...items];
  const towardDoor = door.getWorldPosition(new THREE.Vector3()).sub(camera.position).setY(0).normalize();
  const owner = {};
  let active = null, held = null, kept = null, nextAt = clock() + FIRST_AFTER;
  let grabY = 0, pointerY = 0, dragged = 0, cursorKind = null;

  const setCursor = kind => { if (kind !== cursorKind){ cursorKind = kind; cursor(owner, kind); } };

  const letGo = () => {
    if (held?.state === 'held') held.state = 'moving';
    held = null;
    director.holdGaze(false);
  };

  return new Promise(done => {
    const offCards = Object.entries(cards).map(([id, info]) => hoverCard(id, info));

    const finish = () => {
      offCards.forEach(off => off());
      offPointer();
      offFrame();
      offSkip();
      setCursor(null);
      director.holdGaze(false);
      director.offset.pos.set(0, 0, 0);
      director.offset.rot.set(0, 0, 0);
      done(kept);
    };

    const offSkip = onSkip(() => {
      letGo();
      queue.length = 0;
      active = null;
      dragged = 0;
      for (const item of items){
        if (item.state === 'homing' || item.state === 'kept'){
          item.state = 'kept';
          item.d = 0;
        }
        else {
          item.state = 'gone';
          item.d = total(item);
        }
        place(item, door);
      }
    });

    const offPointer = pointer({
      hold: (down, e) => {
        if (!down) return letGo();
        if (kept || active?.state !== 'moving' || !pick(e, [active.main])) return;
        held = active;
        held.state = 'held';
        grabY = pointerY = e.clientY;
        director.holdGaze(true);
      },
      move: (dx, dy, e) => { pointerY = e.clientY; },
    });

    const offFrame = onFrame((dt, now) => {
      if (!active && queue.length && now >= nextAt){
        active = queue.shift();
        active.state = 'moving';
      }

      let pull = 0;
      if (held){
        const keepY = Math.min(innerHeight - BOTTOM_MARGIN, Math.max(innerHeight * KEEP_AT, grabY + MIN_PULL));
        pull = clamp01((pointerY - grabY) / Math.max(1, keepY - grabY));
        if (pointerY >= keepY){
          kept = held.id;
          held.state = 'homing';
          letGo();
        }
      }

      for (const item of items){
        if (item.state === 'moving') item.d += SPEED * dt;
        else if (item.state === 'held') item.d += TUG * (1 - pull) * dt;
        else if (item.state === 'homing'){
          item.d = Math.max(0, item.d - HOMING * dt);
          if (item.d === 0) item.state = 'kept';
        }
        else continue;
        if (item.d >= total(item)){
          item.state = 'gone';
          if (held === item) letGo();
        }
        place(item, door);
      }

      if (held){
        dragged += DRAGGED * dt;
        if (dragged >= GRIP_LOST_AT) letGo();
      }
      else dragged = Math.max(0, dragged - RECOVER * dt);

      if (active && (active.state === 'gone' || active.state === 'kept')){
        active = null;
        nextAt = now + NEXT_AFTER;
      }

      director.offset.pos.copy(towardDoor).multiplyScalar(dragged);
      director.offset.rot.set(0, 0, held ? STRAIN * Math.sin(now * STRAIN_FREQ) : 0);
      const grabbable = !kept && active?.state === 'moving' && pointedAt([active.main]);
      setCursor(held ? 'grabbing' : grabbable ? 'grab' : null);

      if (!active && !queue.length && dragged === 0) finish();
    });
  });
}
