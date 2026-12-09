/* End sequence: the camera walks into the room and turns to the window, the panes swing open,
   it goes out through the window, turns back to watch the window close on the room,
   and black closes in from the edges of the screen.
   Open with: index.html?seq=window-exit */
import * as THREE from 'three';
import { camera, currentRoom, controls, onFrame, homePose } from '../main.js';
import { WINDOW } from '../Room.js';
import { drawingsOn } from '../drawings.js';
import { CameraTween, lookQuat, ease, clamp01, V } from '../fx.js';
import { PAPER_COLOR, INK_COLOR } from '../utils.js';

const OPEN = 1.75;   // radians the panes open (about 100°)

const room = currentRoom();
const off = room.group.position;
const panes = room.objects.window.userData.panes;
const tween = new CameraTween(camera);
controls.doors = false;

// the window in room coordinates (the window group is turned around, so its x is mirrored)
const winX = -(WINDOW.left + WINDOW.right) / 2, winY = (WINDOW.bottom + WINDOW.top) / 2;
const winCentre = V(winX, winY, 2.5).add(off);

/* ---------- outside of the front wall, with a hole for the window (only shown once we're out) ---------- */
const x0 = -WINDOW.right, x1 = -WINDOW.left;                 // opening, room coordinates
const shape = new THREE.Shape([V(-2.15, 0), V(2.15, 0), V(2.15, 3), V(-2.15, 3)]);
shape.holes.push(new THREE.Path([V(x0, WINDOW.bottom), V(x1, WINDOW.bottom), V(x1, WINDOW.top), V(x0, WINDOW.top)]));
const wallGeo = new THREE.ShapeGeometry(shape);
// drawing look: the back-wall part of murs.png stretched over it
const uv = wallGeo.attributes.uv, pos = wallGeo.attributes.position;
for (let i = 0; i < uv.count; i++) uv.setXY(i, (175 + (pos.getX(i) + 2.15) / 4.3 * 469) / 848, 1 - (457 - pos.getY(i) / 3 * 324) / 595);
const looks = {
  ink:     new THREE.MeshBasicMaterial({ color: PAPER_COLOR, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
  drawing: new THREE.MeshBasicMaterial({ map: new THREE.TextureLoader().load('assets/images/murs.png') }),
};
const outsideWall = new THREE.Mesh(wallGeo, looks.ink);
const outline = new THREE.LineSegments(new THREE.EdgesGeometry(wallGeo), new THREE.LineBasicMaterial({ color: INK_COLOR }));
outsideWall.add(outline);
outsideWall.position.z = 2.52;
outsideWall.visible = false;
room.group.add(outsideWall);

/* ---------- iris: black closing in from the borders ---------- */
const iris = document.createElement('div');
iris.className = 'iris';
document.body.append(iris);

/* ---------- helpers ---------- */
const wait = s => new Promise(done => setTimeout(done, s * 1000));
// calls fn(k) with k easing from 0 to 1 over s seconds
const animate = (s, fn) => new Promise(done => {
  const t0 = performance.now();
  (function step(){
    const k = clamp01((performance.now() - t0) / 1000 / s);
    fn(ease(k));
    if (k < 1) requestAnimationFrame(step); else done();
  })();
});
const setPanes = angle => panes.forEach(p => p.rotation.y = p.userData.dir * angle);

/* ---------- the sequence ---------- */
async function play(){
  await wait(1);

  // 1. step into the room, then turn around to face the window
  tween.to(V(winX, 1.5, 0.6).add(off), homePose().quat, 2.2);
  await wait(2.4);
  const inside = V(winX, winY, 0.4).add(off);
  const facingWindow = lookQuat(inside, winCentre);
  tween.to(inside, facingWindow, 1.8);
  await wait(2.2);

  // 2. the panes swing open (daylight behind them)
  await animate(1.8, k => setPanes(OPEN * k));
  await wait(0.4);

  // 3. out through the window
  tween.homeNear = 0.01;            // keep the near plane tiny from now on: we'll look back at the wall from outside
  tween.to(V(winX, winY, 3.4).add(off), facingWindow, 2.6);
  await wait(2.8);

  // 4. turn around: the room, seen from outside through the open window
  outsideWall.visible = true;
  const outside = V(winX, winY, 3.9).add(off);
  tween.to(outside, lookQuat(outside, winCentre), 2);
  await wait(2.4);

  // 5. the window closes on the room
  await animate(1.6, k => setPanes(OPEN * (1 - k)));
  await wait(0.5);

  // 6. black closes in from the borders of the screen
  await animate(2.5, k => iris.style.setProperty('--r', (120 - 135 * k) + 'vmax'));
}
play();

onFrame(() => {
  tween.update();
  // the outside wall follows the look (I key)
  outsideWall.material = drawingsOn ? looks.drawing : looks.ink;
  outline.visible = !drawingsOn;
});
