/* Test 6: wall navigation. Click a wall (or the ceiling) to stand in the middle of it, looking at
   the room. Click the front wall or press Escape to go back to the normal view.
   Doors and furniture are hit first, so they stay clickable from every view. D: show / hide the debug label.
   Open with: index.html?seq=walls */
import { camera, currentRoom, onFrame, hitAt, homePose, current_room } from '../main.js';
import { CameraTween, lookQuat, V } from '../fx.js';

const MOVE_TIME = 1;   // s between views

// views inside the room (room coordinates): where the camera stands, where it looks,
// which way is up (optional), lens in degrees (optional, otherwise the normal one)
const VIEWS = {
  front:   { name: 'vue de face' },                                                  // the normal view
  back:    { name: 'mur du fond',   pos: [0, 1.5, -2.45], look: [0, 1.5, 2.5] },
  left:    { name: 'mur de gauche', pos: [-1.95, 1.5, 0], look: [2, 1.5, 0] },
  right:   { name: 'mur de droite', pos: [1.95, 1.5, 0],  look: [-2, 1.5, 0] },
  ceiling: { name: 'plafond',       pos: [0, 2.95, 0],    look: [0, 0, 0], up: [0, 0, -1], fov: 80 },   // wide, to see the whole floor
};
const NAMES = { bed: 'lit', chest: 'commode', clock: 'pendule', desk: 'bureau', frame: 'cadre', sofa: 'canapé', window: 'fenêtre' };

// which surface of the room box was hit, from its normal
function surfaceOf(normal){
  const n = normal.clone().round();
  if (n.z === -1) return 'back';
  if (n.x === -1) return 'left';
  if (n.x ===  1) return 'right';
  if (n.y ===  1) return 'ceiling';
  if (n.z ===  1) return 'front';
  return null;   // floor: nothing
}

/* ---------- debug label ---------- */
const debug = document.createElement('div');
debug.className = 'debug';
document.body.append(debug);
addEventListener('keydown', e => { if (e.key.toLowerCase() === 'd') debug.hidden = !debug.hidden; });

/* ---------- moving between views ---------- */
const tween = new CameraTween(camera);
let view = 'front', homeFov = camera.fov;

function go(name){
  if (view === 'front') homeFov = camera.fov;                  // remember the normal lens before leaving
  view = name;
  debug.textContent = 'vue : ' + VIEWS[name].name;
  if (name === 'front'){
    const home = homePose();
    tween.to(home.pos, home.quat, MOVE_TIME, homeFov, true);  // gives the camera back to the base once there
    return;
  }
  const v = VIEWS[name], off = currentRoom().group.position;
  const pos = V(...v.pos).add(off);
  tween.to(pos, lookQuat(pos, V(...v.look).add(off), v.up && V(...v.up)), MOVE_TIME, v.fov ?? homeFov);
}
debug.textContent = 'vue : ' + VIEWS.front.name;

addEventListener('click', e => {
  const hit = hitAt(e);
  if (!hit) return;
  const room = currentRoom();
  // walk up from what was hit: a door or a piece of furniture wins over the wall behind it
  for (let o = hit.object; o; o = o.parent){
    if (room.doors.includes(o)) return;                        // the base (main.js) handles door clicks
    const name = Object.keys(room.objects).find(k => room.objects[k] === o);
    if (name){ debug.textContent = `vue : ${VIEWS[view].name} · objet : ${NAMES[name]}`; return; }
  }
  if (hit.object === room.shell){
    const s = surfaceOf(hit.face.normal);
    if (s && s !== view) go(s);
  }
});
addEventListener('keydown', e => { if (e.key === 'Escape' && view !== 'front') go('front'); });

/* ---------- every frame ---------- */
let lastRoom = current_room;
onFrame(() => {
  if (current_room !== lastRoom){                              // went through a side door
    lastRoom = current_room;
    if (view !== 'front') go('front');
  }
  tween.update();
});
