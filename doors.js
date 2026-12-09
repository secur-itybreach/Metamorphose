import * as THREE from 'three';
import { onFrame, room, doorAt } from './main.js';
import { lastPointer } from './input.js';
import { element, pin, inView, pinToSide } from './ui.js';
import { shadowStreak, ease, wait, clamp01 } from './fx.js';

const AJAR = 0.35, AJAR_SPEED = 0.15;
const FOCUS_TIME = 1.4, UNFOCUS_TIME = 2.5;

const PRESENCE_SPEED = 0.02;
const FEET = [-0.14, 0.14], FEET_WIDTH = 0.11;

const RATTLE = 0.03, RATTLE_TIME = 0.3, RATTLE_FREQ = 21;
const SLAM_OPEN = 0.5, SLAM_SWING = 0.15, SLAM_SHUT = 0.12, SLAM_RATTLE = 0.07, SLAM_RATTLE_TIME = 0.45;
const SLAM_TIME = SLAM_SWING + SLAM_SHUT + SLAM_RATTLE_TIME;

const SIGN_AHEAD = 0.07, SIGN_Y = 1.7, SIGN_HEIGHT = 2 / 3, EDGE_MARGIN = 24;

const wave = (t, seed) => (Math.sin(t * 0.9 + seed) + Math.sin(t * 2.3 + seed * 1.7)) / 2;
const p = new THREE.Vector3();

function slamOpening(k, from){
  const widest = Math.max(from, SLAM_OPEN);
  if (k < SLAM_SWING) return from + (widest - from) * ease(k / SLAM_SWING);
  k -= SLAM_SWING;
  if (k < SLAM_SHUT){ const u = k / SLAM_SHUT; return widest * (1 - u * u); }
  k -= SLAM_SHUT;
  return SLAM_RATTLE * Math.abs(Math.sin(k * RATTLE_FREQ)) * Math.max(0, 1 - k / SLAM_RATTLE_TIME);
}

export class Doors {
  constructor(){
    this.hovered = null;
  }

  start(){
    if (this.offFrame) return;
    this.states = new Map(room.doors.map(door => [door, this.makeState(door)]));
    this.offFrame = onFrame(() => this.update());
  }

  makeState(door){
    const feet = FEET.map((x, i) => {
      const s = shadowStreak(FEET_WIDTH);
      s.position.set(x, 0.003, 0.03);
      s.visible = false;
      door.add(s);
      return { s, x, seed: i * 10 + Math.random() * 5 };
    });
    return {
      door, hinge: door.userData.hinge, swing: door.userData.swing, sign: element('knock'), feet,
      ajar: 0, ajarTarget: 0, held: null, focus: 0, voices: 0, presence: 0,
      rattleAt: -Infinity, slamAt: -Infinity, slamFrom: 0,
    };
  }

  stop(){
    if (!this.offFrame) return;
    this.offFrame();
    this.offFrame = null;
    for (const s of this.states.values()){
      s.hinge.rotation.y = 0;
      s.sign.remove();
      for (const { s: streak } of s.feet){
        s.door.remove(streak);
        streak.geometry.dispose();
        streak.material.dispose();
      }
    }
    this.hovered = null;
  }

  state(doorName){
    const door = room.doorsByName[doorName];
    if (!door) throw new Error('Doors: unknown door ' + doorName);
    return this.states.get(door);
  }

  knock(doorName, sound, { rattle = true } = {}){
    const s = this.state(doorName);
    if (rattle) s.rattleAt = performance.now() / 1000;
    s.sign.textContent = sound;
    this.placeSign(s);
    s.sign.classList.remove('on');
    void s.sign.offsetWidth;
    s.sign.classList.add('on');
  }

  placeSign(s){
    const { width, height } = s.door.userData;
    const middle = s.door.localToWorld(p.set(0, height / 2, 0));
    if (inView(middle)) pin(s.sign, s.door.localToWorld(p.set(width / 2 + SIGN_AHEAD, SIGN_Y, 0.05)), EDGE_MARGIN);
    else pinToSide(s.sign, middle, SIGN_HEIGHT, EDGE_MARGIN);
  }

  arrive(doorName){
    const s = this.state(doorName);
    s.voices++;
    let here = true;
    return () => {
      if (!here) return;
      here = false;
      s.voices--;
    };
  }

  hold(doorName, opening){
    this.state(doorName).held = opening;
  }

  setAjar(doorName, open){
    this.state(doorName).ajarTarget = open ? AJAR : 0;
  }

  focus(doorName){
    return this.state(doorName).focus;
  }

  slam(doorName){
    const s = this.state(doorName);
    s.slamFrom = -s.swing * s.hinge.rotation.y;
    s.slamAt = performance.now() / 1000;
    s.held = null;
    s.ajar = s.ajarTarget = 0;
    return wait(SLAM_TIME);
  }

  update(){
    const now = performance.now() / 1000;
    const dt = Math.min(0.25, now - (this.lastFrame ?? now));
    this.lastFrame = now;
    this.hovered = lastPointer.inside ? doorAt(lastPointer) : null;

    for (const s of this.states.values()){
      s.focus = clamp01(s.focus + (s.door === this.hovered ? dt / FOCUS_TIME : -dt / UNFOCUS_TIME));
      s.ajar += (s.ajarTarget - s.ajar) * AJAR_SPEED;
      const k = now - s.rattleAt;
      const rattle = k < RATTLE_TIME ? RATTLE * Math.abs(Math.sin(k * RATTLE_FREQ)) * (1 - k / RATTLE_TIME) : 0;
      const slamming = now - s.slamAt < SLAM_TIME;
      s.hinge.rotation.y = -s.swing * (slamming ? slamOpening(now - s.slamAt, s.slamFrom) : (s.held ?? s.ajar) + rattle);

      s.presence += ((s.voices > 0 ? 1 : 0) - s.presence) * PRESENCE_SPEED;
      for (const f of s.feet){
        f.s.visible = s.presence > 0.001;
        f.s.scale.z = 0.001 + s.presence * (1 + 0.3 * wave(now, f.seed));
        f.s.material.opacity = s.presence * (0.38 + 0.12 * wave(now * 1.3, f.seed + 3));
        f.s.position.x = f.x + 0.03 * wave(now * 0.7, f.seed + 7);
      }
    }
  }
}
