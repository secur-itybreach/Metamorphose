/* Sequence: waking up in bed.
   1. wake  : black screen fades out, lying on the back looking at the ceiling, then the head
              tilts down toward the foot of the bed and the window. A subtitle appears.
   2. shake : moving the mouse left/right rocks the body, slowly, like it's very heavy.
   3. fall  : with enough momentum, the camera tips over to the side and down to the floor.
   4. pan   : the camera glides back to the normal view of the room.
   Open with: index.html?seq=wake-up */
import * as THREE from 'three';
import { camera, controls, onFrame } from '../main.js';

/* ---------- timings (seconds) ---------- */
const FADE_TIME  = 3;     // black overlay → clear
const TILT_START = 1;     // when the head starts to tilt down
const TILT_TIME  = 4;     // how long the tilt takes
const SUB_AT     = 3.5;   // when the subtitle appears
const FALL_TIME  = 1.1;   // tipping over to the floor
const HOLD_TIME  = 0.8;   // pause on the floor
const PAN_TIME   = 3;     // floor → normal view

/* ---------- shaking: a heavy body, each shake swings a bit further ---------- */
const GAIN      = 0.0004;  // momentum gained per pixel of mouse movement (lower = more shakes needed)
const LOSE      = 0.002;   // momentum lost per frame (if you stop shaking, it fades)
const FRICTION  = 0.05;    // 0..1, how quickly the body follows the mouse (lower = heavier)
const MAX_ANGLE = 0.35;    // biggest swing (radians, ~20°), at full momentum
const TIP       = 0.7;     // 0..1, how far into a full swing it tips over (once momentum is full)

const SUBTITLE = 'I need to get out of bed';

/* ---------- helpers ---------- */
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ease    = t => t * t * (3 - 2 * t);               // smooth start and end
const clamp01 = t => Math.min(1, Math.max(0, t));
// rotation of a camera at `from` looking at `to` (`up` = which way is the top of the image)
const look = (from, to, up = V(0, 1, 0)) =>
  new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(from, to, up));

/* ---------- camera poses ---------- */
const HEAD     = V(0.2, 0.62, -2.15);                         // on the pillow
const lyingUp  = look(HEAD, V(0.2, 2, -2.15), V(0, 0, -1));   // looking at the ceiling
const toWindow = look(HEAD, V(0.1, 1.1, 2.5));                // head raised: foot of the bed + window
const home     = { pos: camera.position.clone(), quat: camera.quaternion.clone() };   // the normal view
const maxNear  = camera.near;

/* ---------- overlay + subtitle ---------- */
const overlay = document.createElement('div');
overlay.className = 'overlay';
const sub = document.createElement('div');
sub.className = 'subtitle';
sub.textContent = SUBTITLE;
document.body.append(overlay, sub);

/* ---------- mouse: add up horizontal movement between frames ---------- */
let lastX = null, push = 0;
addEventListener('pointermove', e => {
  if (lastX !== null) push += e.clientX - lastX;
  lastX = e.clientX;
});

/* ---------- state ---------- */
controls.doors = false;                  // no door clicks during the sequence
let phase = 'wake', t0 = performance.now();
let from = null;                         // camera pose at the start of the current phase
let angle = 0, momentum = 0, dir = 0;    // the rocking body: current swing, 0..1 build-up, last mouse direction
let fallPos, fallQuat;
const rock = new THREE.Quaternion(), euler = new THREE.Euler();

function go(next){
  phase = next;
  t0 = performance.now();
  from = { pos: camera.position.clone(), quat: camera.quaternion.clone() };
}

onFrame(() => {
  if (phase === 'done') return;
  const t = (performance.now() - t0) / 1000;   // seconds since this phase started

  if (phase === 'wake'){
    overlay.style.opacity = 1 - clamp01(t / FADE_TIME);
    camera.position.copy(HEAD);
    camera.quaternion.slerpQuaternions(lyingUp, toWindow, ease(clamp01((t - TILT_START) / TILT_TIME)));
    sub.classList.toggle('on', t > SUB_AT);
    if (t > TILT_START + TILT_TIME){ push = 0; go('shake'); }
  }

  else if (phase === 'shake'){
    momentum = clamp01(momentum + Math.abs(push) * GAIN - LOSE);   // every shake adds a little
    if (push) dir = Math.sign(push);                                // which way the mouse goes
    angle += (dir * momentum * MAX_ANGLE - angle) * FRICTION;       // body drags toward that side, as far as momentum allows
    push = 0;
    // lean + roll toward the mouse (we face the front wall, so screen-right is world -x)
    camera.position.copy(HEAD);
    camera.position.x -= angle * 0.3;
    camera.quaternion.copy(toWindow).multiply(rock.setFromEuler(euler.set(0, -angle * 0.4, -angle)));

    if (momentum > 0.95 && Math.abs(angle) > MAX_ANGLE * TIP){      // full momentum + far enough into a swing
      const side = Math.sign(angle);                     // 1 = fell to the right of the screen
      fallPos  = V(0.2 - side * 0.8, 0.3, -1.8);         // beside the bed, close to the floor
      fallQuat = look(fallPos, fallPos.clone().add(V(-side * 0.6, -1, 0.5)), V(-side, 0, 1));
      sub.classList.remove('on');
      go('fall');
    }
  }

  else if (phase === 'fall'){
    const k = clamp01(t / FALL_TIME) ** 2;               // speeds up, like falling
    camera.position.lerpVectors(from.pos, fallPos, k);
    camera.quaternion.slerpQuaternions(from.quat, fallQuat, k);
    if (t > FALL_TIME + HOLD_TIME) go('pan');
  }

  else if (phase === 'pan'){
    const k = ease(clamp01(t / PAN_TIME));
    camera.position.lerpVectors(from.pos, home.pos, k);
    camera.quaternion.slerpQuaternions(from.quat, home.quat, k);
    if (k === 1){
      phase = 'done';
      controls.doors = true;
      overlay.remove(); sub.remove();
    }
  }

  // near plane: tiny inside the room, back to "just past the front wall" once outside
  camera.near = Math.min(maxNear, Math.max(0.02, camera.position.z - 2.45));
  camera.updateProjectionMatrix();
});
