/* Test 4: saving one object.
   The back door swings open; the chest, the desk and the frame are dragged out one after another.
   Press on a moving object and pull it back (it's heavy, and it keeps pulling toward the door).
   Pull it past the safe line and it snaps home. Only one can be saved.
   Open with: index.html?seq=save-one */
import * as THREE from 'three';
import { currentRoom, controls, onFrame, pick, rayAt } from '../main.js';
import { say } from '../ui.js';
import { makeFadeable, setLook, ease, clamp01, V } from '../fx.js';

const DOOR_TIME = 1.5;    // s: back door swinging open (90°)
const SPEED     = 0.25;   // m/s: how fast things are dragged out
const DRAG_MAX  = 0.55;   // m/s: fastest the player can pull something back
const TUG       = 0.2;    // m/s: pull toward the door that continues while the player holds it
const SAFE_Z    = 0;      // pulled back past this line (toward us) = saved
const FADE_TIME = 0.8;    // s: fading out in the doorway

// what gets taken. start = s after the door is open · path = [x, z] points (room coordinates)
// the object's centre goes through, around the bed, ending in the doorway · y = carried at this height
const LEAVING = [
  { id: 'chest', start: 0.5, path: [[1.25, -0.15], [-0.7, -0.15], [-0.7, -2.4]] },
  { id: 'desk',  start: 11,  path: [[-0.7, 1.25], [-0.7, -2.4]] },
  { id: 'frame', start: 15,  path: [[-1.6, -0.9], [-0.7, -1.3], [-0.7, -2.4]], y: 1.3 },
];
const LINES = {
  start:   'Ils emportent tout…',
  frame:   'Pas elle. Pas le portrait.',
  other:   'Au moins ça. Ils ne l’auront pas.',
  nothing: 'Il ne reste rien de moi ici.',
};

const room = currentRoom();
const roomPos = room.group.position;
const backDoor = room.doors.find(d => d.userData.to === null);
room.objects.chest.attach(room.objects.clock);   // the clock leaves with the chest

/* ---------- the objects ---------- */
const box3 = new THREE.Box3();
const items = LEAVING.map(def => {
  const obj = room.objects[def.id];
  box3.setFromObject(obj);
  const base = box3.getCenter(V()).sub(roomPos);              // centre at rest, room coordinates
  const half = box3.getSize(V()).multiplyScalar(0.5);
  const y = def.y ?? base.y;
  makeFadeable(obj, 0);                                        // own materials, so it can fade alone
  return { ...def, obj, base, half, path: def.path.map(([x, z]) => V(x, y, z)), i: 0, state: 'waiting', crossed: false };
});
// states: waiting → moving ⇄ held → leaving → gone, or held → returning → home (saved)

const centre = it => it.base.clone().add(it.obj.position);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// move along the path by `step` metres
function follow(it, step){
  const d = it.path[it.i].clone().sub(centre(it));
  const dist = d.length();
  if (dist > step){ it.obj.position.addScaledVector(d, step / dist); return; }
  it.obj.position.add(d);
  if (++it.i === it.path.length){                              // reached the doorway
    if (held === it) held = null;
    it.state = 'leaving';
    it.t0 = performance.now();
  }
}

/* ---------- dragging ---------- */
const floor = new THREE.Plane(V(0, 1, 0), 0);
let held = null, saved = null, pointer = null;
const grab = V();   // where on the object we grabbed it (offset from the pointer, on the floor)

function floorPoint(e){
  const p = rayAt(e).ray.intersectPlane(floor, V());
  return p && p.sub(roomPos);                                  // room coordinates
}
const grabbable = () => saved ? [] : items.filter(it => it.state === 'moving').map(it => it.obj);

function drag(it, dt){
  if (pointer){
    // heavy: it only crawls toward where the player wants it, at most DRAG_MAX m/s
    const c = centre(it);
    const d = V(pointer.x + grab.x - c.x, 0, pointer.z + grab.z - c.z);
    const dist = d.length();
    if (dist > 0.001) it.obj.position.addScaledVector(d, Math.min(DRAG_MAX * dt, dist * 0.1) / dist);
  }
  follow(it, TUG * dt);                                        // …while still being pulled away
  if (it.state !== 'held') return;
  // stay inside the room
  const c = centre(it);
  it.obj.position.x += clamp(c.x, -2 + it.half.x, 2 - it.half.x) - c.x;
  it.obj.position.z += clamp(c.z, -2.5 + it.half.z, 2.5 - it.half.z) - c.z;
  if (it.crossed && centre(it).z > SAFE_Z) save(it);
}

function save(it){
  saved = it; held = null;
  it.state = 'returning'; it.from = it.obj.position.clone(); it.t0 = performance.now();
  document.body.style.cursor = '';
  say(it.id === 'frame' ? LINES.frame : LINES.other);
}

addEventListener('pointerdown', e => {
  const obj = pick(e, grabbable());
  if (!obj) return;
  held = items.find(it => it.obj === obj);
  held.state = 'held';
  pointer = floorPoint(e);
  if (pointer) grab.copy(centre(held)).sub(pointer).setY(0);
  document.body.style.cursor = 'grabbing';
});
addEventListener('pointermove', e => {
  if (held){ pointer = floorPoint(e) || pointer; return; }
  document.body.style.cursor = pick(e, grabbable()) ? 'grab' : '';
});
addEventListener('pointerup', () => {
  if (held) held.state = 'moving';                             // let go: it carries on toward the door
  held = null;
  document.body.style.cursor = '';
});

/* ---------- every frame ---------- */
controls.doors = false;
setTimeout(() => say(LINES.start), 500);
const t0 = performance.now();
let last = t0, ended = false;

onFrame(() => {
  const now = performance.now(), t = (now - t0) / 1000, dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  backDoor.userData.hinge.rotation.y = -Math.PI / 2 * ease(clamp01((t - 0.3) / DOOR_TIME));

  for (const it of items){
    if (it.state === 'waiting' && t > 0.3 + DOOR_TIME + it.start) it.state = 'moving';
    if (it.state === 'moving') follow(it, SPEED * dt);
    else if (it.state === 'held') drag(it, dt);
    else if (it.state === 'returning'){
      const k = ease(clamp01((now - it.t0) / 1000 / 0.8));
      it.obj.position.lerpVectors(it.from, V(0, 0, 0), k);
      if (k === 1) it.state = 'home';
    }
    else if (it.state === 'leaving'){
      const k = clamp01((now - it.t0) / 1000 / FADE_TIME);
      setLook(it.obj, 1 - k);
      if (k === 1){ it.obj.parent.remove(it.obj); it.state = 'gone'; }
    }
    if (centre(it).z < SAFE_Z) it.crossed = true;              // it has really left (needed for the desk, which starts on the safe side)
  }

  if (!ended && !saved && items.every(it => it.state === 'gone')){ ended = true; say(LINES.nothing); }
});
