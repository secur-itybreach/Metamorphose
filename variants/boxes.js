import * as THREE from 'three';
import { room } from '../scene/Room.js';

const IMAGE = new URL('./assets/boxes.png', import.meta.url).href;
const RATIO = 2102 / 2222, TINT = 0xd6d6d6;

const PILES = [
  { at: [-2, -1.25], height: 0.85 },
  { at: [-2, -0.35], height: 1, mirror: true },
  { at: [-1.25, -0.05], height: 0.7 },
  { at: [-0.75, -2.05], height: 0.6, mirror: true },
  { at: [1.45, -1.95], height: 1.5 },
];

let stacked = null;

function pile(map, { at: [x, z], height, mirror }){
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: TINT, transparent: true, alphaTest: 0.05 }));
  sprite.center.set(0.5, 0);
  sprite.position.set(x, 0, z);
  sprite.scale.set(height * RATIO, height, 1);
  if (mirror){
    sprite.material.map = map.clone();
    sprite.material.map.wrapS = THREE.RepeatWrapping;
    sprite.material.map.repeat.x = -1;
    sprite.material.map.needsUpdate = true;
  }
  return sprite;
}

export function stackBoxes(id = 'boxes'){
  if (!stacked) stacked = new Promise(done => new THREE.TextureLoader().load(IMAGE, map => {
    const group = new THREE.Group();
    group.name = id;
    group.rotation.y = Math.PI;
    PILES.forEach(p => group.add(pile(map, p)));
    room.group.add(group);
    room.objects[id] = group;
    done(group);
  }));
  return stacked;
}
