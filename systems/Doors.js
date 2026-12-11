import * as THREE from 'three';
import { KNOCK_SOUND, RING_SOUND } from '../config.js';
import { room, pick, pointedAt } from '../scene/Room.js';
import { pointer, cursor } from './Input.js';
import { say, sign, doorLine, melody, readTime } from './Texts.js';
import { onSkip } from './Debug.js';
import { ease, clamp01, clock, wait, animate, onFrame } from '../utils.js';

const AJAR = 0.35, AJAR_SPEED = 0.15;
const FOCUS_TIME = 0.4, UNFOCUS_TIME = 2.5;
const MIN_OPEN = 0.5, REMIND_AFTER = 8, RING_DELAY = 1.2;
const KNOCK_TIME = 1.5;
const VISIT_AJAR = 0.3, VISIT_REACH = 3.6, VISIT_SWING = 0.8, VISIT_LEAVE = 1.2;
const LISTEN_TIME = 3;
const WIDE_OPEN = -1.4, WIDE_OPEN_TIME = 2.5, VOID_COLOR = 0x000000;

const PRESENCE_SPEED = 0.02, SHIFTING = 0.3;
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
  grad.addColorStop(0.5, 'rgba(20,20,20,0.7)');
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
  ajar: 0, ajarTarget: 0, held: null, focus: 0, voices: 0, presence: 0, reach: 1, showing: null, waiting: 0,
  rattleAt: -Infinity, slamAt: -Infinity, slamFrom: 0,
}]));

let hovered = null;

onFrame((dt, now) => {
  hovered = pointedAt(room.doors);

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
      f.mesh.scale.z = 0.001 + s.presence * (s.reach + SHIFTING * wave(now, f.seed));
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

async function turn(s){
  if (!s.showing) return;
  s.waiting++;
  await s.showing.cleared;
  s.waiting--;
}

function announce(s, sound, rattle = true){
  if (rattle) s.rattleAt = clock();
  sign(s.door, sound);
}

export async function knock(doorName, html){
  const s = state(doorName), owner = {};
  await turn(s);
  if (!html){
    announce(s, KNOCK_SOUND);
    return wait(KNOCK_TIME);
  }
  s.voices++;
  announce(s, KNOCK_SOUND);
  let knockedAt = clock(), openedAt = null, line = null, pointing = false;

  return new Promise(done => {
    const finish = () => {
      offPointer();
      offFrame();
      offSkip();
      cursor(owner, null);
      s.ajarTarget = 0;
      line?.remove();
      s.voices--;
      done();
    };
    const offSkip = onSkip(finish);

    const offPointer = pointer({ tap: e => {
      if (openedAt === null){
        if (!pick(e, [s.door])) return;
        openedAt = clock();
        s.ajarTarget = AJAR;
        line = doorLine(s.door, html);
        cursor(owner, null);
      }
      else if (clock() - openedAt >= MIN_OPEN) finish();
    } });

    const offFrame = onFrame((dt, now) => {
      if (openedAt !== null) return;
      const over = hovered === s.door;
      if (over !== pointing){ pointing = over; cursor(owner, over ? 'pointer' : null); }
      if (!over && now - knockedAt > REMIND_AFTER){ announce(s, KNOCK_SOUND); knockedAt = now; }
    });
  });
}

async function listen(doorName, html, { ring = false, remind, line: show = doorLine } = {}){
  const s = state(doorName);
  await turn(s);
  if (ring){
    announce(s, RING_SOUND, false);
    await wait(RING_DELAY);
  }
  s.voices++;
  s.focus = 0;
  const line = show(s.door, html), shownAt = clock(), readFor = readTime(html);
  let sharpAt = null, reminded = false, gone = false, cleared = null, read = null;
  const showing = {
    cleared: new Promise(resolve => cleared = resolve),
    read: new Promise(resolve => read = resolve),
  };
  s.showing = showing;

  return new Promise(done => {
    showing.clear = () => {
      if (gone) return;
      gone = true;
      offFrame();
      offSkip();
      line.remove();
      s.voices--;
      if (s.showing === showing) s.showing = null;
      read();
      cleared();
      done();
    };
    const offSkip = onSkip(showing.clear);

    const offFrame = onFrame((dt, now) => {
      const listening = hovered === s.door;
      if (sharpAt !== null){
        const wasRead = now - sharpAt >= readFor;
        if (wasRead) read();
        if (!listening || (wasRead && s.waiting)) showing.clear();
        return;
      }
      line.clarity(s.focus);
      if (remind && !reminded && !listening && now - shownAt > REMIND_AFTER){
        reminded = true;
        say(remind);
      }
      if (s.focus === 1){
        sharpAt = now;
        line.clarity(1);
        done();
      }
    });
  });
}

export async function overhear(lines){
  for (const [doorName, html, options] of lines) await listen(doorName, html, options);
}

export const overheard = doorName => state(doorName).showing?.read ?? Promise.resolve();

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

export async function visit(doorName, stay){
  const s = state(doorName);
  s.ajarTarget = VISIT_AJAR;
  await wait(VISIT_SWING);
  s.reach = VISIT_REACH;
  s.voices++;
  await wait(stay);
  s.voices--;
  await wait(VISIT_LEAVE);
  s.ajarTarget = 0;
  await wait(VISIT_SWING);
  s.reach = 1;
}

export function play(doorName){
  const s = state(doorName), notes = melody(s.door);
  let listened = 0, pending = true, offFrame = null, offSkip = null;
  const heard = new Promise(done => {
    const hear = () => {
      if (!pending) return;
      pending = false;
      offSkip();
      done();
    };
    offSkip = onSkip(hear);
    offFrame = onFrame(dt => {
      notes.clarity(s.focus);
      if (s.focus === 1) listened += dt;
      if (listened >= LISTEN_TIME) hear();
    });
  });
  const silence = () => {
    offFrame();
    offSkip();
  };
  return {
    heard,
    stop(){
      silence();
      notes.remove();
    },
    fadeOut(){
      silence();
      notes.fade();
    },
  };
}

export function shut(doorName, duration = 0){
  const s = state(doorName), from = s.held ?? s.ajar;
  return animate(duration, k => s.held = from * (1 - k)).then(() => s.held = null);
}

export function hush(){
  for (const s of states.values()) s.showing?.clear();
}

export function openOnBlack(doorName, duration = WIDE_OPEN_TIME){
  const s = state(doorName), from = s.held ?? s.ajar;
  s.door.userData.hole.material.color.set(VOID_COLOR);
  return animate(duration, k => s.held = from + (WIDE_OPEN - from) * k);
}
