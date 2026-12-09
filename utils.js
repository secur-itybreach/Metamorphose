import * as THREE from 'three';

/* ---------- shared constants ---------- */
export const INK_COLOR = 0x141414, PAPER_COLOR = 0xf3f3f0;
const HOLE_COLOR = 0x2a2a28;   // what you see through a door when it opens
export const ROOM_W = 4.3;   // 4 m room + 30 cm wall between neighbours

/* ---------- materials ---------- */
const fill = new THREE.MeshBasicMaterial({color:PAPER_COLOR, polygonOffset:true, polygonOffsetFactor:1, polygonOffsetUnits:1});
export const inside = fill.clone(); inside.side = THREE.BackSide;   // room shell seen from inside
const ink = new THREE.LineBasicMaterial({color:INK_COLOR});
const holeMat = new THREE.MeshBasicMaterial({color:HOLE_COLOR});

// basic box for walls, furniture, etc. (with ink outline)
export function box(parent, w, h, d, x, y, z, mat = fill){
  const geo = new THREE.BoxGeometry(w, h, d);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), ink));
  parent.add(m);
  return m;
}

// a door built facing us, then placed at (x, z) and turned by angle to sit on its wall
// to = room it leads to (null = goes nowhere yet)
export function door(parent, to, x, z, angle){
  const d = new THREE.Group();                       // the doorway, fixed on the wall
  d.position.set(x, 0, z);
  d.rotation.y = angle;

  // frame: two jambs + lintel around the opening
  box(d, 0.06, 2.08, 0.05, -0.455, 1.04, 0.005);
  box(d, 0.06, 2.08, 0.05,  0.455, 1.04, 0.005);
  box(d, 0.97, 0.06, 0.05,  0,     2.08, 0.005);

  // hole: dark plane between the wall and the panel, seen only when the door opens
  // (it also fills the doorway for the mouse, so hovering doesn't flicker as the panel swings)
  const hole = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 2.05), holeMat);
  hole.position.set(0, 1.025, -0.015);
  d.add(hole);

  const hinge = new THREE.Group();                   // turn hinge.rotation.y to open the door
  hinge.position.x = -0.425;                         // left edge of the door
  box(hinge, 0.85, 2.05, 0.04, 0.425, 1.025, 0);     // panel
  box(hinge, 0.12, 0.03, 0.05, 0.725, 1, 0.03);      // handle
  d.add(hinge);

  d.userData = {to, hinge};
  parent.add(d);
  return d;
}
