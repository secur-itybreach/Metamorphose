import * as THREE from 'three';
import { inside, box, door } from './utils.js';

const WINDOW = { left: -0.342, middle: 0.026, right: 0.419, bottom: 0.946, top: 2.246, z: 2.49 };

export class Room {
  constructor(scene){
    this.group = new THREE.Group();
    this.objects = {};
    this.doors = [];
    this.doorsByName = {};
    scene.add(this.group);
    this.build();
  }

  addObject(name){
    const g = new THREE.Group();
    g.name = name;
    this.group.add(g);
    this.objects[name] = g;
    return g;
  }

  addDoor(name, x, z, angle){
    const d = door(this.group, name, x, z, angle);
    this.doors.push(d);
    this.doorsByName[name] = d;
  }

  build(){
    const room_group = this.group;

    this.shell = box(room_group, 4, 3, 5, 0, 1.5, 0, inside);

    const bed = this.addObject('bed');
    box(bed, 1, 0.22, 2, 0.2, 0.36, -1.5);
    box(bed, 1, 0.95, 0.06, 0.2, 0.48, -2.47);
    for (const [x, z] of [[-0.25,-0.6],[0.65,-0.6],[-0.25,-2.4],[0.65,-2.4]]) box(bed, 0.08, 0.26, 0.08, x, 0.13, z);

    const chest = this.addObject('chest');
    box(chest, 0.75, 0.82, 0.45, 1.25, 0.41, -2.25);
    for (const y of [0.17, 0.41, 0.65]){ box(chest, 0.65, 0.19, 0.02, 1.25, y, -2.02); box(chest, 0.04, 0.04, 0.03, 1.25, y, -2.0); }

    box(this.addObject('clock'), 0.16, 0.16, 0.08, 1.1, 0.9, -2.3);

    this.addDoor('antichambre', -0.7, -2.48, 0);
    this.addDoor('salon', -1.98, 0.15,  Math.PI / 2);
    this.addDoor('grete',  1.98, 0.15, -Math.PI / 2);

    const desk = this.addObject('desk');
    box(desk, 0.75, 0.05, 1.45, -1.55, 0.76, 1.25);
    for (const [x, z] of [[-1.88,0.58],[-1.22,0.58],[-1.88,1.92],[-1.22,1.92]]) box(desk, 0.06, 0.74, 0.06, x, 0.37, z);

    const frame = this.addObject('frame');
    box(frame, 0.04, 0.62, 0.5, -1.97, 1.9, -0.9);
    box(frame, 0.02, 0.44, 0.32, -1.95, 1.9, -0.9);

    const sofa = this.addObject('sofa');
    box(sofa, 1, 0.27, 1.55, 1.45, 0.285, 1.62);
    box(sofa, 0.18, 0.75, 1.55, 1.9, 0.525, 1.62);
    box(sofa, 1, 0.45, 0.14, 1.45, 0.375, 0.86);
    box(sofa, 0.85, 0.08, 1.35, 1.4, 0.46, 1.65);
    for (const [x, z] of [[1,0.85],[1.9,0.85],[1,2.35],[1.9,2.35]]) box(sofa, 0.05, 0.15, 0.05, x, 0.075, z);

    const win = this.addObject('window');
    win.position.z = WINDOW.z;
    win.rotation.y = Math.PI;
    const { left, middle, right, bottom, top } = WINDOW;
    const w = right - left, h = top - bottom, cx = (left + right) / 2, cy = (bottom + top) / 2;
    box(win, 0.05, h + 0.1, 0.016, left - 0.025, cy, 0.004);
    box(win, 0.05, h + 0.1, 0.016, right + 0.025, cy, 0.004);
    box(win, w + 0.1, 0.05, 0.016, cx, top + 0.025, 0.004);
    box(win, w + 0.16, 0.05, 0.03, cx, bottom - 0.025, 0.012);

    const daylight = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: 0xfffffb }));
    daylight.position.set(cx, cy, -0.007);
    daylight.raycast = () => {};
    win.add(daylight);

    const pane = (hingeX, toX, dir) => {
      const hinge = new THREE.Group();
      hinge.position.set(hingeX, 0, 0.004);
      hinge.userData.dir = dir;
      const pw = toX - hingeX;
      box(hinge, Math.abs(pw), h, 0.012, pw / 2, cy, 0);
      for (const k of [1 / 3, 2 / 3]) box(hinge, Math.abs(pw), 0.025, 0.016, pw / 2, bottom + h * k, 0);
      win.add(hinge);
      return hinge;
    };
    win.userData.panes = [pane(left, middle, -1), pane(right, middle, 1)];
  }
}
