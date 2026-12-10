import * as THREE from 'three';
import { ROOM, PAPER_COLOR } from '../config.js';
import { runFrame } from '../utils.js';
import { camera } from './Camera.js';
import { lastPointer } from '../systems/Input.js';
import { BACK, FRONT, LEFT, RIGHT, TOP, HW, HL, outOf, cutPart, shapePart, pxRoom, loadWalls } from './walls.js';
import { prop } from './props.js';

const ellipse = (cu, cv, ru, rv, n = 32) =>
  Array.from({ length: n }, (_, i) => [cu + ru * Math.cos(2 * Math.PI * i / n), cv + rv * Math.sin(2 * Math.PI * i / n)]);
const halfEllipse = (cu, cv, ru, rv, n = 14) =>
  Array.from({ length: n + 1 }, (_, i) => [cu + ru * Math.cos(Math.PI * i / n), cv - rv * Math.sin(Math.PI * i / n)]);

const FURNITURE = [
  { id: 'sofa', views: 'brt', from: TOP, parts: [
    [2200, 3340, 3440, 3493, 0, 1.05],
    [2200, 2880, 2390, 3340, 0, 0.68],
    [3280, 2880, 3440, 3340, 0, 0.68],
    [2390, 2880, 3280, 3340, 0, 0.50]] },
  { id: 'bed', views: 'ft', from: TOP, parts: [
    [1145, 4, 2305, 48, 0, 0.89],
    [1145, 48, 2305, 1450, 0, 0.50],
    [1200, 1440, 2260, 1555, 0, 0.56],
    [1100, 1420, 1220, 1540, 0, 0.64],
    [2230, 1470, 2370, 1610, 0, 0.64]] },
  { id: 'bed', views: 'ft', from: TOP, depth: [0.50, 0.66], outline: ellipse(1485, 175, 195, 105) },
  { id: 'bed', views: 'ft', from: TOP, depth: [0.50, 0.66], outline: ellipse(1898, 185, 205, 95) },
  { id: 'desk', views: 'blt', from: LEFT, parts: [
    [55, 1805, 1068, 1905, 1.25, HW],
    [150, 1905, 960, 2050, 1.30, 2.206],
    [150, 1905, 205, 2423, 1.25, 1.33], [150, 1905, 205, 2423, 2.176, HW],
    [905, 1905, 962, 2423, 1.25, 1.33], [905, 1905, 962, 2423, 2.176, HW]] },
  { id: 'plant', views: 'l', from: LEFT, depth: [1.19, 1.25],
    outline: [[515, 1895], [625, 1895], [650, 2000], [700, 2150], [715, 2300], [712, 2423], [520, 2423], [505, 2250], [505, 2050]] },
  { id: 'chest', views: 'frt', from: FRONT, parts: [
    [2320, 1760, 3465, 1822, 1.61, HL],
    [2335, 1822, 3452, 2465, 1.65, HL],
    [2875, 1965, 2925, 2010, 1.62, 1.65], [2928, 2212, 2978, 2258, 1.62, 1.65]] },
  { id: 'clock', views: 'frt', from: FRONT, depth: [2.08, 2.226],
    outline: [[2780, 1765], [2815, 1740], [2845, 1715], [2865, 1680], [2868, 1640], [2860, 1610], [2840, 1590], [2815, 1568],
              [2798, 1535], [2790, 1495], [2795, 1450], [2815, 1418], [2850, 1398], [2900, 1390], [2950, 1392], [3000, 1402],
              [3040, 1430], [3062, 1470], [3066, 1515], [3055, 1555], [3030, 1585], [3005, 1605], [2998, 1640], [3002, 1675],
              [3022, 1710], [3055, 1740], [3095, 1765]] },
  { id: 'sofa', views: 'brt', from: BACK, depth: [-2.05, -1.91],
    outline: [[200, 2060], [186, 1960], [190, 1880], [228, 1822], [285, 1800], [365, 1806], [432, 1832], [480, 1880], [496, 1960], [490, 2060]] },
  { id: 'sofa', views: 'brt', from: BACK, depth: [-2.05, -1.91], outline: halfEllipse(1025, 2060, 185, 262) },
  { id: 'window', wall: BACK, from: BACK, parts: [
    [1300, 700, 2200, 1445, ...outOf(BACK, 0.03)],
    [1150, 615, 1330, 1545, ...outOf(BACK, 0.08)],
    [2160, 630, 2330, 1495, ...outOf(BACK, 0.08)]] },
  { id: 'frame', wall: LEFT, from: LEFT, parts: [[440, 1124, 746, 1475, ...outOf(LEFT, 0.03)]] },
];

const SOFT = 40;
const MASKS = [
  [BACK, 1290, 1590, 1480, 2600, 1060, 0, SOFT, SOFT, SOFT, 0],
  [BACK, 2600, 1670, 3560, 2600, -860, 0, SOFT, SOFT, 0, 0],
  [FRONT, 2740, 1330, 3140, 1752, -800, -1240, SOFT, SOFT, SOFT, 0],
  [FRONT, 2260, 1700, 3490, 2445, 0, -1100, SOFT, SOFT, 0, 0],
  [LEFT, 55, 1750, 1140, 2405, 160, -1620, 0, SOFT, SOFT, 0],
  [LEFT, 395, 1080, 800, 1515, 0, -480, SOFT, SOFT, SOFT, SOFT],
  [RIGHT, 2630, 1580, 2920, 2600, -420, 0, SOFT, SOFT, SOFT, 0],
  [RIGHT, 48, 1330, 195, 1680, 120, -460, 0, SOFT, SOFT, 0],
  [RIGHT, 40, 1610, 600, 2345, 0, -1000, 0, SOFT, SOFT, 0],
  [TOP, 1080, 20, 2390, 1660, -340, 1620, SOFT, 0, SOFT, SOFT],
  [TOP, 2370, 20, 3452, 565, -840, 1600, SOFT, 0, 0, SOFT],
  [TOP, 2135, 2825, 3420, 3478, -120, -660, SOFT, SOFT, 0, 0],
  [TOP, 25, 2325, 835, 3478, 280, -1440, 0, SOFT, SOFT, 0],
];

const DOORS = [
  { name: 'antichambre', wall: FRONT, leaves: [
    { rect: [504, 990, 1206, 2465], handle: [615, 1805, 786, 1902], hinge: 'right' }] },
  { name: 'grete', wall: LEFT, leaves: [
    { rect: [1196, 1020, 1830, 2423], handle: [1280, 1840, 1445, 1910], hinge: 'right' }] },
  { name: 'salon', wall: RIGHT, leaves: [
    { rect: [965, 945, 1555, 2363], handle: [1324, 1740, 1480, 1780], hinge: 'left' },
    { rect: [1555, 945, 2190, 2363], handle: [1630, 1740, 1774, 1780], fixed: true }] },
];
const LEAF_DEPTH = 0.035, HANDLE_DEPTH = 0.07, HOLE_COLOR = 0x0b0b0b;

const WINDOW_GLASS = [1340, 730, 2160, 1415], WINDOW_SPLIT = 1730;
const FACADE_MASKS = [
  [BACK, 46, 1580, 760, 2600, 1500, 0, 0, SOFT, SOFT, 0],
  [BACK, 740, 1580, 1500, 2600, 1080, 0, SOFT, SOFT, SOFT, 0],
  [BACK, 2590, 1680, 3448, 2600, -860, 0, SOFT, SOFT, 0, 0],
];
const FACADE_GAP = 0.01, CASEMENT_DEPTH = 0.03, ABOVE_WINDOW = 0.2;

const PROPS = [
  { id: 'bowl', at: [700, 520] },
  { id: 'newspaper', at: [700, 520] },
  { id: 'plate', at: [700, 520] },
];
const EVERY_VIEW = 'bflrt';

const VIEW_DIRECTIONS = Object.entries({ b: [0, 0, -1], l: [1, 0, 0], f: [0, 0, 1], r: [-1, 0, 0], t: [0, -1, 0] })
  .map(([key, dir]) => ({ key, dir: new THREE.Vector3(...dir), weight: 0 }));
const WALL_TURN = { [BACK]: 0, [FRONT]: Math.PI, [LEFT]: -Math.PI / 2, [RIGHT]: Math.PI / 2 };
const IDENTITY = new THREE.Matrix4();

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function onWall(k, along, y){
  if (k === BACK) return new THREE.Vector3(along, y, -HL);
  if (k === FRONT) return new THREE.Vector3(along, y, HL);
  if (k === LEFT) return new THREE.Vector3(HW, y, along);
  return new THREE.Vector3(-HW, y, along);
}

const eye = new THREE.Vector3(), look = new THREE.Vector3(), facing = new THREE.Vector3();

class Room {
  constructor(scene, anisotropy){
    this.group = new THREE.Group();
    this.group.rotation.y = Math.PI;
    scene.add(this.group);
    this.group.updateMatrixWorld(true);
    this.toRoom = this.group.quaternion.clone().invert();
    this.objects = {};
    this.doors = [];
    this.doorsByName = {};
    this.pieces = [];
    this.props = [];
    this.fades = {};
    this.walls = loadWalls(MASKS, anisotropy);
    this.ready = this.walls.ready;
    this.build();
  }

  build(){
    this.shell = this.walls.shell();
    this.group.add(this.shell);
    for (const item of FURNITURE) this.addFurniture(item);
    for (const door of DOORS) this.addDoor(door);
    for (const item of PROPS) this.addProp(item);
    this.addOutside();
  }

  place(parent, parentToRoom, k, part, vis){
    const geo = part.geo.applyMatrix4(parentToRoom.clone().invert());
    geo.computeBoundingBox();
    const center = geo.boundingBox.getCenter(new THREE.Vector3());
    geo.translate(-center.x, -center.y, -center.z);
    const material = this.walls.partMaterial(k, part, vis);
    material.uniforms.rest.value.multiplyMatrices(parentToRoom, new THREE.Matrix4().makeTranslation(center.x, center.y, center.z));
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.copy(center);
    parent.add(mesh);
    this.walls.trace(mesh, k, part);
    return mesh;
  }

  addFurniture({ id, views = '', wall, from, parts, outline, depth }){
    if (!this.objects[id]){
      const group = new THREE.Group();
      group.name = id;
      this.group.add(group);
      this.objects[id] = group;
    }
    const vis = { value: 1 };
    const cut = parts ? parts.map(p => cutPart(from, p)) : [shapePart(from, outline, depth)];
    const meshes = cut.map(part => this.place(this.objects[id], IDENTITY, from, part, vis));
    this.pieces.push({ id, views, wall, vis, meshes });
  }

  addProp({ id, at }){
    const [x, z] = pxRoom(TOP, ...at);
    const group = new THREE.Group();
    group.name = id;
    group.position.set(x, 0, z);
    const vis = { value: 0 };
    group.add(prop(id, vis));
    this.group.add(group);
    this.objects[id] = group;
    this.props.push(group);
    this.fades[id] = 0;
    this.pieces.push({ id, views: EVERY_VIEW, vis, meshes: group.children });
  }

  fade(id, k){
    this.fades[id] = k;
  }

  faded(id){
    return this.fades[id] ?? 1;
  }

  addDoor({ name, wall: k, leaves }){
    const corners = leaves.flatMap(({ rect }) => [pxRoom(k, rect[0], rect[1]), pxRoom(k, rect[2], rect[3])]);
    const along = corners.map(c => c[0]), heights = corners.map(c => c[1]);
    const from = Math.min(...along), to = Math.max(...along), height = Math.max(...heights);

    const door = new THREE.Group();
    door.name = name;
    door.position.copy(onWall(k, (from + to) / 2, 0));
    door.rotation.y = WALL_TURN[k];
    door.updateMatrix();
    this.group.add(door);
    const doorToRoom = door.matrix.clone();

    const hole = new THREE.Mesh(new THREE.PlaneGeometry(to - from, height), new THREE.MeshBasicMaterial({ color: HOLE_COLOR }));
    hole.position.set(0, height / 2, 0.002);
    door.add(hole);

    const vis = { value: 1 };
    let hinge = null, handle = null, swing = 1;
    for (const leaf of leaves){
      const panel = cutPart(k, [...leaf.rect, ...outOf(k, LEAF_DEPTH)]);
      const knob = cutPart(k, [...leaf.handle, ...outOf(k, HANDLE_DEPTH)]);
      let parent = door, parentToRoom = doorToRoom;
      if (!leaf.fixed){
        const span = panel.geo.clone().applyMatrix4(doorToRoom.clone().invert());
        span.computeBoundingBox();
        hinge = new THREE.Group();
        hinge.position.x = leaf.hinge === 'left' ? span.boundingBox.min.x : span.boundingBox.max.x;
        hinge.updateMatrix();
        door.add(hinge);
        swing = leaf.hinge === 'left' ? 1 : -1;
        parent = hinge;
        parentToRoom = doorToRoom.clone().multiply(hinge.matrix);
      }
      this.place(parent, parentToRoom, k, panel, vis);
      const knobMesh = this.place(parent, parentToRoom, k, knob, vis);
      if (!leaf.fixed) handle = knobMesh;
    }

    door.userData = { name, hinge, hole, handle, swing, width: to - from, height, wall: k };
    this.doors.push(door);
    this.doorsByName[name] = door;
    this.pieces.push({ wall: k, vis, meshes: [door] });
  }

  addOutside(){
    const [u0, v0, u1, v1] = WINDOW_GLASS, front = -HL - FACADE_GAP;
    const group = new THREE.Group();
    group.visible = false;
    this.group.add(group);

    const vis = { value: 1 };
    const leaves = [[u0, WINDOW_SPLIT, 1], [WINDOW_SPLIT, u1, -1]].map(([from, to, side]) => {
      const part = cutPart(BACK, [from, v0, to, v1, front - CASEMENT_DEPTH, front]);
      const hinge = new THREE.Group();
      hinge.position.set(side > 0 ? part.lo[0] : part.hi[0], 0, front);
      hinge.updateMatrix();
      group.add(hinge);
      this.place(hinge, hinge.matrix.clone(), BACK, part, vis);
      return { hinge, side, part };
    });

    const [left, right] = leaves.map(leaf => leaf.part);
    const hole = [left.lo[0], Math.max(left.lo[1], right.lo[1]), right.hi[0], Math.min(left.hi[1], right.hi[1])];
    group.add(this.walls.facade(FACADE_MASKS, hole, front));

    const above = this.group.localToWorld(new THREE.Vector3((hole[0] + hole[2]) / 2, hole[3] + ABOVE_WINDOW, front));
    this.outside = { group, casements: leaves.map(({ hinge, side }) => ({ hinge, side })), above };
  }

  update(){
    const p = this.group.worldToLocal(eye.copy(camera.position));
    const outside = Math.hypot(
      Math.max(Math.abs(p.x) - HW, 0),
      Math.max(p.y - ROOM.H, -p.y, 0),
      Math.max(Math.abs(p.z) - HL, 0));
    const out = smooth(0.3, 2.0, outside);
    look.set(0, 0, -1).applyQuaternion(camera.quaternion).applyQuaternion(this.toRoom);
    let sum = 0;
    for (const view of VIEW_DIRECTIONS) sum += view.weight = Math.max(0, look.dot(view.dir)) ** 6;
    const inside = [p.z > -HL, p.z < HL, p.x < HW, p.x > -HW];
    for (const group of this.props) group.lookAt(facing.set(camera.position.x, 0, camera.position.z));

    for (const piece of this.pieces){
      let v;
      if (piece.wall !== undefined) v = inside[piece.wall] ? 1 : 0;
      else {
        let hidden = 0;
        for (const view of VIEW_DIRECTIONS) if (!piece.views.includes(view.key)) hidden += view.weight;
        v = 1 - out * hidden / (sum || 1);
      }
      piece.vis.value = v * this.faded(piece.id);
      for (const mesh of piece.meshes) mesh.visible = piece.vis.value > 0.01;
    }
  }
}

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setClearColor(PAPER_COLOR);
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
export const room = new Room(scene, renderer.capabilities.getMaxAnisotropy());

const resize = () => renderer.setSize(innerWidth, innerHeight);
addEventListener('resize', resize);
resize();

const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(), toCamera = new THREE.Vector3();
const shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
const pastNear = p => toCamera.copy(p).applyMatrix4(camera.matrixWorldInverse).z < -camera.near;

export function hitAt(e){
  ptr.set(e.clientX / innerWidth * 2 - 1, -e.clientY / innerHeight * 2 + 1);
  ray.setFromCamera(ptr, camera);
  return ray.intersectObject(room.group, true).find(h => shown(h.object) && pastNear(h.point)) || null;
}

export let pointed = null;

function holder(hit, list){
  for (let o = hit?.object; o; o = o.parent) if (list.includes(o)) return o;
  return null;
}

export const pick = (e, list) => holder(hitAt(e), list);
export const pointedAt = list => holder(pointed, list);

(function loop(){
  runFrame();
  room.update();
  renderer.render(scene, camera);
  pointed = lastPointer.inside ? hitAt(lastPointer) : null;
  requestAnimationFrame(loop);
})();
