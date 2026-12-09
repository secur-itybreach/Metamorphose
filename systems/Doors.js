import * as THREE from 'three';
import { KNOCK_SOUND, RING_SOUND } from '../config.js';
import { room, doorAt } from '../scene/Room.js';
import { pointer, cursor, lastPointer } from '../input.js';
import { say, sign, doorLine, readTime } from './Texts.js';
import { ease, clamp01, clock, wait, onFrame } from '../utils.js';

const AJAR = 0.35, AJAR_SPEED = 0.15;
const FOCUS_TIME = 1.4, UNFOCUS_TIME = 2.5;
const MIN_OPEN = 0.5, REMIND_AFTER = 8, PATIENCE = 1.5, RING_DELAY = 1.2;

const PRESENCE_SPEED = 0.02;
const FEET = [-0.14, 0.14], FEET_WIDTH = 0.11;

const RATTLE = 0.03, RATTLE_TIME = 0.3, RATTLE_FREQ = 21;
const SLAM_OPEN = 0.5, SLAM_SWING = 0.15, SLAM_SHUT = 0.12, SLAM_RATTLE = 0.07, SLAM_RATTLE_TIME = 0.45;
const SLAM_TIME = SLAM_SWING + SLAM_SHUT + SLAM_RATTLE_TIME;

const wave = (t, seed) => (Math.sin(t * 0.9 + seed) + Math.sin(t * 2.3 + seed * 1.7)) / 2;

function slamOpening(k, from){
  const widest = Math.max(from, SLAM_OPEN);
  if (k < SLAM_SWING) return from + (widest - from) * ease(k / SLAM_SWING);
  k -= SLAM_SWING;
  if (k < SLAM_SHUT){ const u = k / SLAM_SHUT; return widest * (1 - u * u); }
  k -= SLAM_SHUT;
  return SLAM_RATTLE * Math.abs(Math.sin(k * RATTLE_FREQ)) * Math.max(0, 1 - k / SLAM_RATTLE_TIME);
}

function shadowTexture(){
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 64;
  const g = canvas.getContext('2d'), grad = g.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0, 'rgba(20,20,20,1)');
  grad.addColorStop(1, 'rgba(20,20,20,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 1, 64);
  return new THREE.CanvasTexture(canvas);
}
const SHADOW = shadowTexture();

function foot(door, x, i){
  const geo = new THREE.PlaneGeometry(FEET_WIDTH, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: SHADOW, transparent: true, depthWrite: false }));
  mesh.position.set(x, 0.003, 0.03);
  mesh.visible = false;
  mesh.raycast = () => {};
  door.add(mesh);
  return { mesh, x, seed: i * 10 + Math.random() * 5 };
}

const states = new Map(room.doors.map(door => [door.name, {
  door, hinge: door.userData.hinge, swing: door.userData.swing,
  feet: FEET.map((x, i) => foot(door, x, i)),
  ajar: 0, ajarTarget: 0, held: null, focus: 0, voices: 0, presence: 0,
  rattleAt: -Infinity, slamAt: -Infinity, slamFrom: 0,
}]));

let hovered = null, lastFrame = clock();

onFrame(() => {
  const now = clock();
  const dt = Math.min(0.25, now - lastFrame);
  lastFrame = now;
  hovered = lastPointer.inside ? doorAt(lastPointer) : null;

  for (const s of states.values()){
    s.focus = clamp01(s.focus + (s.door === hovered ? dt / FOCUS_TIME : -dt / UNFOCUS_TIME));
    s.ajar += (s.ajarTarget - s.ajar) * AJAR_SPEED;
    const k = now - s.rattleAt;
    const rattle = k < RATTLE_TIME ? RATTLE * Math.abs(Math.sin(k * RATTLE_FREQ)) * (1 - k / RATTLE_TIME) : 0;
    const slamming = now - s.slamAt < SLAM_TIME;
    s.hinge.rotation.y = -s.swing * (slamming ? slamOpening(now - s.slamAt, s.slamFrom) : (s.held ?? s.ajar) + rattle);

    s.presence += ((s.voices > 0 ? 1 : 0) - s.presence) * PRESENCE_SPEED;
    for (const f of s.feet){
      f.mesh.visible = s.presence > 0.001;
      f.mesh.scale.z = 0.001 + s.presence * (1 + 0.3 * wave(now, f.seed));
      f.mesh.material.opacity = s.presence * (0.38 + 0.12 * wave(now * 1.3, f.seed + 3));
      f.mesh.position.x = f.x + 0.03 * wave(now * 0.7, f.seed + 7);
    }
  }
});

function state(doorName){
  const s = states.get(doorName);
  if (!s) throw new Error('Doors: unknown door ' + doorName);
  return s;
}

function announce(s, sound, rattle = true){
  if (rattle) s.rattleAt = clock();
  sign(s.door, sound);
}

export function knock(doorName, html){
  const s = state(doorName), owner = {};
  s.voices++;
  announce(s, KNOCK_SOUND);
  let knockedAt = clock(), openedAt = null, line = null, pointing = false;

  return new Promise(done => {
    const offPointer = pointer({ tap: e => {
      if (openedAt === null){
        if (doorAt(e) !== s.door) return;
        openedAt = clock();
        s.ajarTarget = AJAR;
        line = doorLine(s.door, html);
        cursor(owner, null);
      }
      else if (clock() - openedAt >= MIN_OPEN){
        offPointer();
        offFrame();
        s.ajarTarget = 0;
        line.remove();
        s.voices--;
        done();
      }
    } });

    const offFrame = onFrame(() => {
      if (openedAt !== null) return;
      const now = clock(), over = hovered === s.door;
      if (over !== pointing){ pointing = over; cursor(owner, over ? 'pointer' : null); }
      if (!over && now - knockedAt > REMIND_AFTER){ announce(s, KNOCK_SOUND); knockedAt = now; }
    });
  });
}

async function listen(doorName, html, { ring = false, remind } = {}){
  const s = state(doorName);
  if (ring){
    announce(s, RING_SOUND, false);
    await wait(RING_DELAY);
  }
  s.voices++;
  const line = doorLine(s.door, html), shownAt = clock();
  let sharpAt = null, reminded = false;

  return new Promise(done => {
    const offFrame = onFrame(() => {
      const now = clock(), listening = hovered === s.door;
      if (sharpAt === null && s.focus === 1) sharpAt = now;
      line.clarity(sharpAt === null ? s.focus : 1);

      if (remind && !reminded && sharpAt === null && !listening && now - shownAt > REMIND_AFTER){
        reminded = true;
        say(remind);
      }

      const heard = sharpAt !== null && now - sharpAt >= readTime(html);
      const missed = !ring && sharpAt === null && !listening && now - shownAt >= readTime(html) + PATIENCE;
      if (heard || missed){
        offFrame();
        line.remove();
        s.voices--;
        done();
      }
    });
  });
}

export async function overhear(lines){
  for (const [doorName, html, options] of lines) await listen(doorName, html, options);
}

export function holdOpen(doorName, opening){
  state(doorName).held = opening;
}

export function slam(doorName){
  const s = state(doorName);
  s.slamFrom = -s.swing * s.hinge.rotation.y;
  s.slamAt = clock();
  s.held = null;
  s.ajar = s.ajarTarget = 0;
  return wait(SLAM_TIME);
}
