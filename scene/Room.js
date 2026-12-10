import * as THREE from 'three';
import { ROOM, PAPER_COLOR } from '../config.js';
import { runFrame } from '../utils.js';
import { camera } from './Camera.js';
import { lastPointer } from '../systems/Input.js';
import { BACK, FRONT, LEFT, RIGHT, TOP, HW, HL, outOf, cutPart, shapePart, pxRoom, loadWalls } from './walls.js';
import { prop } from './props.js';

const ellipse = (cu, cv, ru, rv, n = 32) =>
  Array.from({ length: n }, (_, i) => [cu + ru * Math.cos(2 * Math.PI * i / n), cv + rv * Math.sin(2 * Math.PI * i / n)]);

const FURNITURE = [
  { id: 'sofa', views: 'brt', from: TOP, parts: [
    [1200, 2040, 2150, 2126, 0, 1.05],
    [1200, 1822, 1275, 2040, 0, 0.80],
    [2005, 1822, 2150, 2040, 0, 0.80],
    [1275, 1840, 2005, 2040, 0, 0.66]] },
  { id: 'sofa', views: 'brt', from: BACK, depth: [-2.01, -1.87],
    outline: [[240, 1700], [240, 1520], [195, 1420], [185, 1340], [260, 1300], [400, 1260], [550, 1210], [700, 1195], [900, 1230],
              [1040, 1250], [1100, 1260], [1170, 1310], [1200, 1400], [1210, 1490], [1260, 1540], [1300, 1620], [1310, 1655], [1200, 1700]] },
  { id: 'sofa', views: 'brt', from: BACK, depth: [-1.58, -1.5], outline: ellipse(125, 1605, 70, 72) },
  { id: 'bed', views: 'ft', from: TOP, parts: [
    [829, 68, 1482, 108, 0, 0.89],
    [835, 108, 1476, 880, 0, 0.50],
    [835, 875, 1482, 905, 0, 0.56],
    [815, 860, 870, 915, 0, 0.64],
    [1450, 855, 1505, 910, 0, 0.64]] },
  { id: 'bed', views: 'ft', from: TOP, depth: [0.50, 0.62], outline: ellipse(1150, 368, 290, 50) },
  { id: 'desk', views: 'blt', from: LEFT, parts: [
    [78, 1324, 1030, 1411, 1.49, HW],
    [100, 1411, 183, 2095, 1.49, 1.57], [100, 1411, 183, 2095, 2.176, HW],
    [904, 1411, 991, 2095, 1.49, 1.57], [904, 1411, 991, 2095, 2.176, HW]] },
  { id: 'chest', views: 'frt', from: FRONT, parts: [
    [1784, 1218, 2480, 1274, 1.46, HL],
    [1800, 1274, 2456, 1897, 1.50, HL],
    ...[[1952, 1346], [2304, 1334], [1940, 1534], [2320, 1526], [1936, 1738], [2308, 1722]].map(([u, v]) => [u - 18, v - 18, u + 18, v + 18, 1.47, 1.50])] },
  { id: 'clock', views: 'frt', from: FRONT, depth: [2.05, 2.18],
    outline: [[2042, 1218], [2044, 1110], [2031, 1091], [2026, 1068], [2031, 1045], [2044, 1026], [2063, 1013], [2086, 1008],
              [2109, 1013], [2128, 1026], [2141, 1045], [2146, 1068], [2141, 1091], [2128, 1110], [2126, 1218]] },
  { id: 'window', wall: BACK, from: BACK, parts: [
    [1150, 450, 1730, 1020, ...outOf(BACK, 0.03)],
    [915, 362, 1905, 412, ...outOf(BACK, 0.06)],
    [975, 405, 1168, 1085, ...outOf(BACK, 0.08)],
    [1712, 405, 1900, 1080, ...outOf(BACK, 0.08)]] },
  { id: 'frame', wall: LEFT, from: LEFT, parts: [[372, 652, 663, 1052, ...outOf(LEFT, 0.03)]] },
];

const MASKS = [
  [BACK, 2190, 1335, 2935, 1480, 0, -180, 30, 30, 30, 0],
  [BACK, 2195, 1470, 2375, 2200, -180, 0, 30, 0, 30, 0],
  [BACK, 2770, 1470, 2930, 2200, -150, 0, 30, 0, 30, 0],
  [BACK, 2500, 1550, 2590, 1640, 0, 110, 25, 25, 25, 25],
  [FRONT, 2000, 975, 2180, 1215, -300, 0, 40, 40, 40, 0],
  [FRONT, 1740, 1170, 2530, 1960, 0, -950, 60, 80, 60, 0],
  [FRONT, 790, 1150, 1700, 1960, 0, -750, 60, 80, 60, 0],
  [LEFT, 55, 1295, 1060, 1440, 0, -175, 0, 30, 30, 0],
  [LEFT, 70, 1430, 215, 2095, 175, 0, 0, 0, 30, 0],
  [LEFT, 880, 1430, 1030, 2095, -175, 0, 30, 0, 30, 0],
  [LEFT, 300, 580, 740, 1130, 420, 0, 60, 60, 60, 60],
  [RIGHT, 0, 1230, 750, 2100, 0, -1000, 0, 80, 60, 0],
  [RIGHT, 2110, 1320, 2540, 2100, 0, -720, 40, 40, 40, 0],
  [TOP, 810, 0, 1500, 925, 0, 860, 30, 0, 30, 30],
  [TOP, 1480, 0, 2200, 420, 0, 460, 60, 0, 0, 60],
  [TOP, 0, 1200, 460, 2200, 0, -880, 0, 120, 120, 0],
  [TOP, 1020, 1790, 2200, 2200, 0, -480, 60, 60, 0, 0],
];

const DOORS = [
  { name: 'antichambre', wall: FRONT, leaves: [
    { rect: [65, 360, 722, 1897], handle: [525, 1000, 644, 1100], hinge: 'left' }] },
  { name: 'grete', wall: LEFT, leaves: [
    { rect: [1545, 435, 2305, 2095], handle: [2100, 1140, 2250, 1330], hinge: 'left' }] },
  { name: 'salon', wall: RIGHT, leaves: [
    { rect: [940, 380, 1508, 2036], handle: [1430, 1085, 1475, 1225], hinge: 'left' },
    { rect: [1508, 380, 2030, 2036], handle: [1520, 1085, 1565, 1225], fixed: true }] },
];
const LEAF_DEPTH = 0.035, HANDLE_DEPTH = 0.07, HOLE_COLOR = 0x0b0b0b;

const WINDOW_GLASS = [1165, 470, 1722, 1008], WINDOW_SPLIT = 1432;
const FACADE_MASKS = [
  [BACK, 0, 1150, 760, 2200, 2000, -900, 0, 80, 0, 0],
  [BACK, 680, 1150, 1420, 2200, 720, 0, 80, 80, 80, 0],
  [BACK, 2140, 1300, 3100, 2200, -820, 0, 60, 80, 0, 0],
];
const FACADE_GAP = 0.01, CASEMENT_DEPTH = 0.03, ABOVE_WINDOW = 0.2;

const PROPS = [
  { id: 'bowl', at: [317, 321] },
  { id: 'newspaper', at: [317, 321] },
  { id: 'plate', at: [317, 321] },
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
