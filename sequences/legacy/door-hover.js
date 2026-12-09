/* Sequence: hovering a door opens it slightly and shows a line of text next to it.
   Press S: the back door "calls" you — two shadows stretch under it and a muffled voice starts.
   Hovering that door then makes the voice louder and clearer. Press S again to stop.
   Open with: index.html?seq=door-hover */
import * as THREE from 'three';
import { camera, rooms, current_room, doorAt, onFrame } from '../main.js';

const OPEN = 0.35;   // how far a door opens on hover (radians, about 20°)
const SPEED = 0.15;  // 0..1, higher = faster swing

const ZOOM_ON    = true;  // false = no zoom at all
const ZOOM_MOUSE = 1.03;  // always: slight zoom toward the mouse
const ZOOM_DOOR  = 1.10;  // a bit more when the mouse is on a door
const ZOOM_SPEED = 0.05;  // 0..1, higher = snappier zoom

const MUFFLED = 300;      // Hz: door closed, only the low part of the voice gets through
const CLEARER = 1800;     // Hz: door fully open (on hover), a little less muffled
const VOLUME_PRE = 0.35;  // 0..1, voice before hovering (door closed)
const VOLUME     = 0.8;   // 0..1, voice with the door open

const SHADOW_LEN     = 1.6;   // m: how far the two shadows stretch across the floor
const SHADOW_OPACITY = 0.45;  // 0..1, how dark they are at the door
const SHADOW_SPEED   = 0.02;  // 0..1, how slowly they stretch in (lower = slower)

// text for each kind of door
const textFor = d => d.userData.to === null ? 'Réveille-toi Grégor!' : 'Monsieur vous êtes là? Je vous attends.';

// label: a plain HTML element drawn over the 3D view
const label = document.createElement('div');
label.className = 'label';
document.body.appendChild(label);

/* ---------- sound: voice behind the door, muffled by a low-pass filter ---------- */
const audio = new Audio('assets/sound/npc-voice.mp3');   // path is relative to index.html
audio.loop = true;
const ctx = new AudioContext();
const filter = new BiquadFilterNode(ctx, {type:'lowpass', frequency:MUFFLED});
const volume = new GainNode(ctx, {gain:0});
ctx.createMediaElementSource(audio).connect(filter).connect(volume).connect(ctx.destination);
// browsers only allow sound after the first click or key press on the page
addEventListener('pointerdown', () => ctx.resume());
addEventListener('keydown',     () => ctx.resume());

/* ---------- shadows: two dark streaks on the floor under each door ---------- */
// a gradient picture: dark at the top (the door) fading to nothing at the bottom
const c = document.createElement('canvas');
c.width = 1; c.height = 64;
const g2d = c.getContext('2d');
const grad = g2d.createLinearGradient(0, 0, 0, 64);
grad.addColorStop(0, 'rgba(20,20,20,1)');
grad.addColorStop(1, 'rgba(20,20,20,0)');
g2d.fillStyle = grad; g2d.fillRect(0, 0, 1, 64);

const shadowMat = new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c), transparent:true, opacity:SHADOW_OPACITY, depthWrite:false});
const streak = new THREE.PlaneGeometry(0.1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5);   // flat on the floor, from the door (z=0) to z=1

for (const room of rooms) for (const d of room.doors){
  d.userData.shadows = [-0.18, 0.18].map(x => {
    const s = new THREE.Mesh(streak, shadowMat);
    s.raycast = () => {};             // shadows can't be hovered
    s.position.set(x, 0.003, 0.03);   // just above the floor, at the door's foot
    s.scale.z = 0.001;                // start with no length
    d.add(s);
    return s;
  });
  d.userData.shadowAmt = 0;           // 0 = no shadows → 1 = fully stretched
}

/* ---------- S key: the back door of the current room starts (or stops) calling ---------- */
let calling = null;                   // the door with shadows + voice, or null
addEventListener('keydown', e => {
  if (e.key.toLowerCase() !== 's' || e.repeat) return;
  const backDoor = rooms.find(r => r.index === current_room).doors.find(d => d.userData.to === null);
  calling = calling === backDoor ? null : backDoor;
});

let hovered = null;
let mouseX = innerWidth / 2, mouseY = innerHeight / 2;   // where the mouse is (px)
let zoom = 1, focusX = mouseX, focusY = mouseY;          // eased versions used for the zoom

addEventListener('pointermove', e => {
  mouseX = e.clientX; mouseY = e.clientY;
  hovered = doorAt(e);
  label.textContent = hovered ? textFor(hovered) : '';
});
addEventListener('click', () => { hovered = null; label.textContent = ''; });   // we're leaving the room

const p = new THREE.Vector3();
onFrame(() => {
  // zoom: render only a slightly smaller part of the image, centred so the point
  // under the mouse stays under the mouse (like pinching into a photo)
  if (ZOOM_ON){
    zoom   += ((hovered ? ZOOM_DOOR : ZOOM_MOUSE) - zoom) * ZOOM_SPEED;
    focusX += (mouseX - focusX) * ZOOM_SPEED;
    focusY += (mouseY - focusY) * ZOOM_SPEED;
    const W = innerWidth, H = innerHeight, k = 1 - 1 / zoom;
    camera.setViewOffset(W, H, focusX * k, focusY * k, W / zoom, H / zoom);
  }

  // every door eases toward open (if hovered) or closed,
  // and its shadows ease toward stretched (if calling) or gone
  let voiceDoor = null;                               // door whose shadows are strongest
  for (const room of rooms) for (const d of room.doors){
    const hinge = d.userData.hinge;
    hinge.rotation.y += ((d === hovered ? -OPEN : 0) - hinge.rotation.y) * SPEED;

    d.userData.shadowAmt += ((d === calling ? 1 : 0) - d.userData.shadowAmt) * SHADOW_SPEED;
    for (const s of d.userData.shadows) s.scale.z = 0.001 + d.userData.shadowAmt * SHADOW_LEN;
    if (!voiceDoor || d.userData.shadowAmt > voiceDoor.userData.shadowAmt) voiceDoor = d;
  }

  // voice: fades in with the shadows (muffled), gets louder and clearer as that door opens
  const level = voiceDoor.userData.shadowAmt;                                 // 0 → 1 with the shadows
  const open  = -voiceDoor.userData.hinge.rotation.y / OPEN;                 // 0 closed → 1 open
  if (level > 0.01 && audio.paused) audio.play().catch(() => {});   // fails silently before the first click / key
  if (level < 0.01 && !audio.paused) audio.pause();
  volume.gain.value      = level * (VOLUME_PRE + (VOLUME - VOLUME_PRE) * open);
  filter.frequency.value = MUFFLED + (CLEARER - MUFFLED) * open;

  // keep the label above the hovered door: 3D point → screen pixels
  if (hovered){
    hovered.localToWorld(p.set(0, 2.2, 0)).project(camera);
    label.style.left = (p.x + 1) / 2 * innerWidth + 'px';
    label.style.top  = (1 - p.y) / 2 * innerHeight + 'px';
  }
});
