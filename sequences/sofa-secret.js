/* Sequence: a small text hidden behind the sofa. It's written on the floor in front of the right door,
   fully there from the start, but from the normal view the sofa covers it.
   Click the sofa: the camera goes to the middle of the left wall and looks across at the right wall,
   and the text appears at the foot of the door. Click again or Escape: back to the normal view.
   Open with: index.html?seq=sofa-secret */
import * as THREE from 'three';
import { camera, currentRoom, controls, onFrame, pick, homePose } from '../main.js';
import { CameraTween, lookQuat, V } from '../fx.js';
import { INK_COLOR } from '../utils.js';

const TEXT      = 'Je suis toujours là.';   // the hidden text
const MOVE_TIME = 1.6;                      // s, to the left wall and back

const room = currentRoom();
const off = room.group.position;
const sofa = room.objects.sofa;
const tween = new CameraTween(camera);
controls.doors = false;

/* ---------- view from the left wall, looking at the right wall ---------- */
const sidePos  = V(-1.95, 1.5, 0).add(off);
const sideQuat = lookQuat(sidePos, V(2, 1.5, 0).add(off));

/* ---------- the text, painted on the floor ---------- */
// text drawn on a transparent card of w × h metres (the font shrinks to fit)
function textCard(text, w, h){
  const c = document.createElement('canvas');
  c.width = 1024; c.height = Math.round(1024 * h / w);
  const g = c.getContext('2d');
  let size = c.height * 0.75;
  g.font = `italic ${size}px Georgia, serif`;
  size *= Math.min(1, c.width * 0.92 / g.measureText(text).width);   // fit the width
  g.font = `italic ${size}px Georgia, serif`;
  g.fillStyle = '#' + INK_COLOR.toString(16).padStart(6, '0');
  g.shadowColor = '#f3f3f0';            // light paper halo, readable over the charcoal
  g.shadowBlur = 12;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, c.width / 2, c.height / 2);
  const card = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true }));
  card.raycast = () => {};
  return card;
}

// Seen from the left wall the floor is at a steep angle, so the text is stretched along the floor
// (like road markings): from that camera it reads as SIZE[0] × SIZE[1] metres, the right way up.
const SIZE = [0.55, 0.09];                                      // width × apparent height (m)
const SPOT = V(1.84, 0.004, 0.45);                              // in front of the right door; from the normal view, behind the sofa
const slope = Math.sin(Math.atan2(sidePos.y - off.y, SPOT.x - (sidePos.x - off.x)));   // how flat the floor looks from there
const note = textCard(TEXT, SIZE[0], SIZE[1]);
note.scale.y = 1 / slope;                                       // stretched along the floor
note.position.copy(SPOT);
note.rotation.set(-Math.PI / 2, -Math.PI / 2, 0, 'YXZ');        // lying flat, reading toward the left wall
room.group.add(note);

let revealed = false;
function reveal(on){
  revealed = on;
  if (on) tween.to(sidePos, sideQuat, MOVE_TIME);                       // near plane drops to 0.01 inside the room
  else { const home = homePose(); tween.to(home.pos, home.quat, MOVE_TIME, null, true); }
}

addEventListener('pointermove', e => {
  document.body.style.cursor = !revealed && pick(e, [sofa]) ? 'pointer' : '';
});
addEventListener('click', e => {
  if (revealed) reveal(false);
  else if (pick(e, [sofa])) reveal(true);
});
addEventListener('keydown', e => { if (e.key === 'Escape' && revealed) reveal(false); });

onFrame(() => tween.update());
