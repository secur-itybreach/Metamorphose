/* Test 5: hiding. Someone knocks at the right side door ("Toc toc.", three times) and their feet
   cast shadows under it. Click the sofa: the camera slides underneath it, letterboxed.
   Escape: back to the normal view.
   Open with: index.html?seq=hide */
import { camera, currentRoom, controls, onFrame, pick, homePose } from '../main.js';
import { say, pin } from '../ui.js';
import { CameraTween, lookQuat, shadowStreak, clamp01, V } from '../fx.js';

const KNOCKS    = [1.5, 3.7, 5.9];       // s: when each "Toc toc." comes
const SHOT_TIME = 1.2;                   // s: camera to / from under the sofa (also the bands, in style.css)
const SHOT_FOV  = 34;                    // degrees: narrower than the normal view
const UNDER     = [1.3, 0.12, 1.05];     // camera under the sofa (room coordinates)
const LOOK_AT   = [1.95, 0.15, 0.15];    // …looking toward the foot of the right door
const VOICE     = 'Il faut que je me cache.';

const room = currentRoom();
const off = room.group.position;
const sofa = room.objects.sofa;
const door = room.doors.find(d => d.userData.to === room.index + 1);   // right side door
const tween = new CameraTween(camera);
controls.doors = false;

/* ---------- shadows: two feet shifting behind the door ---------- */
const wave = (t, seed) => (Math.sin(t * 0.9 + seed) + Math.sin(t * 2.3 + seed * 1.7)) / 2;   // smooth, -1..1
const feet = [-0.14, 0.14].map((x, i) => {
  const s = shadowStreak(0.11);
  s.position.set(x, 0.003, 0.03);        // at the door's foot, pointing into the room
  door.add(s);
  return { s, x, seed: i * 10 + Math.random() * 5 };
});

/* ---------- "Toc toc." label ---------- */
const label = document.createElement('div');
label.className = 'knock';
label.textContent = 'Toc toc.';
document.body.append(label);
const labelPoint = V();

/* ---------- letterbox ---------- */
const bands = ['top', 'bottom'].map(side => {
  const b = document.createElement('div');
  b.className = 'band ' + side;
  document.body.append(b);
  return b;
});
const letterbox = on => bands.forEach(b => b.classList.toggle('on', on));

/* ---------- hide under the sofa / come back ---------- */
let hidden = false, homeFov;

addEventListener('pointermove', e => {
  document.body.style.cursor = !hidden && pick(e, [sofa]) ? 'pointer' : '';
});
addEventListener('click', e => {
  if (hidden || !pick(e, [sofa])) return;
  hidden = true;
  homeFov = camera.fov;
  const pos = V(...UNDER).add(off);
  tween.to(pos, lookQuat(pos, V(...LOOK_AT).add(off)), SHOT_TIME, SHOT_FOV);   // near plane drops to 0.01 inside
  letterbox(true);
  document.body.style.cursor = '';
});
addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !hidden) return;
  hidden = false;
  const home = homePose();
  tween.to(home.pos, home.quat, SHOT_TIME, homeFov, true);                     // near plane restored on the way out
  letterbox(false);
});

/* ---------- every frame ---------- */
const t0 = performance.now();
let knockAt = -1, nextKnock = 0;
setTimeout(() => say(VOICE), (KNOCKS[0] + 1) * 1000);

onFrame(() => {
  const t = (performance.now() - t0) / 1000;

  // knocks: label (CSS animation restarted) + the door rattles twice
  if (nextKnock < KNOCKS.length && t > KNOCKS[nextKnock]){
    nextKnock++;
    knockAt = t;
    label.classList.remove('on');
    void label.offsetWidth;              // forces the browser to restart the animation
    label.classList.add('on');
  }
  const k = t - knockAt;
  door.userData.hinge.rotation.y = knockAt >= 0 && k < 0.3 ? -0.03 * Math.abs(Math.sin(k * 21)) * (1 - k / 0.3) : 0;
  pin(label, door.localToWorld(labelPoint.set(0.55, 1.7, 0.05)));

  // shadows appear with the first knock, then keep shifting
  const presence = clamp01((t - KNOCKS[0]) / 2);
  for (const f of feet){
    f.s.scale.z = 0.001 + presence * (1 + 0.3 * wave(t, f.seed));
    f.s.material.opacity = presence * (0.38 + 0.12 * wave(t * 1.3, f.seed + 3));
    f.s.position.x = f.x + 0.03 * wave(t * 0.7, f.seed + 7);
  }

  tween.update();
});
