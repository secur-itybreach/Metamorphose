import * as THREE from 'three';
import { ROOM_W, inside, box, door } from './utils.js';

// window opening on the front wall, in the window's own coordinates: seen from inside the room,
// x goes to the right and y up. Measured on the drawing fenêtre.png, so ink and drawn panes are the same size
// The whole window stays within 3 cm of the wall (z 2.46–2.5): the normal camera cuts away everything past z 2.45
export const WINDOW = { left: -0.342, middle: 0.026, right: 0.419, bottom: 0.946, top: 2.246, z: 2.49 };

/* ---------- one room (4 × 3 × 5 m) ---------- */
export class Room {
  constructor(index, scene){
    this.index = index;                  // -1 (left), 0 (middle), 1 (right)
    this.group = new THREE.Group();      // holds everything in this room
    this.group.position.x = index * ROOM_W;
    this.objects = {};                   // furniture groups by name: bed, chest, clock, desk, frame, sofa, window
    this.doors = [];                     // door groups of this room
    scene.add(this.group);
    this.build();
  }

  // an empty group for one piece of furniture, so sequences can move / fade / click it as a whole
  addObject(name){
    const g = new THREE.Group();
    g.name = name;
    this.group.add(g);
    this.objects[name] = g;
    return g;
  }

  addDoor(to, x, z, angle){
    this.doors.push(door(this.group, to, x, z, angle));
  }

  build(){
    const room_group = this.group;

    // walls, floor, ceiling
    this.shell = box(room_group, 4, 3, 5, 0, 1.5, 0, inside);

    // bed
    const bed = this.addObject('bed');
    box(bed, 1, 0.22, 2, 0.2, 0.36, -1.5);
    box(bed, 1, 0.95, 0.06, 0.2, 0.48, -2.47);
    for (const [x, z] of [[-0.25,-0.6],[0.65,-0.6],[-0.25,-2.4],[0.65,-2.4]]) box(bed, 0.08, 0.26, 0.08, x, 0.13, z);

    // chest of drawers
    const chest = this.addObject('chest');
    box(chest, 0.75, 0.82, 0.45, 1.25, 0.41, -2.25);
    for (const y of [0.17, 0.41, 0.65]){ box(chest, 0.65, 0.19, 0.02, 1.25, y, -2.02); box(chest, 0.04, 0.04, 0.03, 1.25, y, -2.0); }

    // clock (on the chest)
    box(this.addObject('clock'), 0.16, 0.16, 0.08, 1.1, 0.9, -2.3);

    // doors: back wall, then left/right walls (none on the outer walls of the end rooms)
    this.addDoor(null, -0.7, -2.48, 0);
    if (this.index > -1) this.addDoor(this.index - 1, -1.98, 0.15,  Math.PI / 2);
    if (this.index <  1) this.addDoor(this.index + 1,  1.98, 0.15, -Math.PI / 2);

    // desk (left wall)
    const desk = this.addObject('desk');
    box(desk, 0.75, 0.05, 1.45, -1.55, 0.76, 1.25);
    for (const [x, z] of [[-1.88,0.58],[-1.22,0.58],[-1.88,1.92],[-1.22,1.92]]) box(desk, 0.06, 0.74, 0.06, x, 0.37, z);

    // picture frame (left wall)
    const frame = this.addObject('frame');
    box(frame, 0.04, 0.62, 0.5, -1.97, 1.9, -0.9);
    box(frame, 0.02, 0.44, 0.32, -1.95, 1.9, -0.9);

    // sofa (front right), on short legs: there's a 15 cm gap underneath to hide in
    const sofa = this.addObject('sofa');
    box(sofa, 1, 0.27, 1.55, 1.45, 0.285, 1.62);     // seat
    box(sofa, 0.18, 0.75, 1.55, 1.9, 0.525, 1.62);   // back
    box(sofa, 1, 0.45, 0.14, 1.45, 0.375, 0.86);     // armrest
    box(sofa, 0.85, 0.08, 1.35, 1.4, 0.46, 1.65);    // throw
    for (const [x, z] of [[1,0.85],[1.9,0.85],[1,2.35],[1.9,2.35]]) box(sofa, 0.05, 0.15, 0.05, x, 0.075, z);   // legs

    // window (front wall, behind the viewer: never visible from the normal camera):
    // a frame, two panes on hinges that open into the room, and daylight behind them.
    // The group is turned to face into the room, so inside it x goes to the right as seen from inside
    const win = this.addObject('window');
    win.position.z = WINDOW.z;
    win.rotation.y = Math.PI;
    const { left, middle, right, bottom, top } = WINDOW;
    const w = right - left, h = top - bottom, cx = (left + right) / 2, cy = (bottom + top) / 2;
    // (inside this group, +z points into the room; z 0 is 1 cm in front of the wall)
    box(win, 0.05, h + 0.1, 0.016, left - 0.025, cy, 0.004);     // frame: left
    box(win, 0.05, h + 0.1, 0.016, right + 0.025, cy, 0.004);    //        right
    box(win, w + 0.1, 0.05, 0.016, cx, top + 0.025, 0.004);      //        top
    box(win, w + 0.16, 0.05, 0.03, cx, bottom - 0.025, 0.012);   //        sill

    const daylight = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: 0xfffffb }));
    daylight.position.set(cx, cy, -0.007);                       // between the panes and the wall
    daylight.raycast = () => {};
    win.add(daylight);

    // a pane hangs on a hinge at hingeX and reaches toX; open it with hinge.rotation.y = hinge.userData.dir * angle
    const pane = (hingeX, toX, dir) => {
      const hinge = new THREE.Group();
      hinge.position.set(hingeX, 0, 0.004);
      hinge.userData.dir = dir;
      const pw = toX - hingeX;
      box(hinge, Math.abs(pw), h, 0.012, pw / 2, cy, 0);
      for (const k of [1 / 3, 2 / 3]) box(hinge, Math.abs(pw), 0.025, 0.016, pw / 2, bottom + h * k, 0);   // glazing bars
      win.add(hinge);
      return hinge;
    };
    win.userData.panes = [pane(left, middle, -1), pane(right, middle, 1)];
  }
}
