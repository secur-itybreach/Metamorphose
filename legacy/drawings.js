import * as THREE from 'three';

const loader = new THREE.TextureLoader();
const tex = name => loader.load(encodeURI(`assets/images/${name}.png`));

const pic = (name, side = THREE.DoubleSide) =>
  new THREE.MeshBasicMaterial({ map: tex(name), transparent: true, alphaTest: 0.1, side });

const MAT = {
  bed:      pic('lit', THREE.FrontSide),
  chest:    pic('commode', THREE.FrontSide),
  sofa:     pic('canapé', THREE.FrontSide),
  clock:    pic('horloge', THREE.FrontSide),
  portrait: pic('portrait', THREE.FrontSide),
  door:   pic('porte'),
  window: pic('fenêtre'),
  top:    pic('table-top'),
  long:   pic('table-side1'),
  short:  pic('table-side2'),
};

function picture(parent, mat, w, h, x, y, z, ry = 0, rx = 0){
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, 0, 'YXZ');
  m.userData.drawing = true;
  parent.add(m);
  return m;
}

const WIN_IMG = [594, 599], WIN_SIZE = 1.9, WIN_Y = 1.55;
function windowPiece(parent, px0, py0, px1, py1, z){
  const [W, H] = WIN_IMG;
  const geo = new THREE.PlaneGeometry((px1 - px0) / W * WIN_SIZE, (py1 - py0) / H * WIN_SIZE);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (px0 + uv.getX(i) * (px1 - px0)) / W, 1 - (py1 - uv.getY(i) * (py1 - py0)) / H);
  const m = new THREE.Mesh(geo, MAT.window);
  const offset = parent.userData.dir ? parent.position.x : 0;
  m.position.set(((px0 + px1) / 2 / W - 0.5) * WIN_SIZE - offset, WIN_Y + (0.5 - (py0 + py1) / 2 / H) * WIN_SIZE, z);
  m.userData.drawing = true;
  parent.add(m);
  return m;
}

const WALLS = tex('murs');
WALLS.anisotropy = 8;
const IMG_W = 848, IMG_H = 595;
const OUT = { tl: [0, 0],     tr: [848, 0],   br: [848, 595], bl: [0, 595]   };
const IN  = { tl: [175, 133], tr: [644, 133], br: [644, 457], bl: [175, 457] };

function squareToQuad(q){
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / den, h = (dx1 * dy3 - dx3 * dy1) / den;
  return new THREE.Matrix3().set(
    x1 - x0 + g * x1, x3 - x0 + h * x3, x0,
    y1 - y0 + g * y1, y3 - y0 + h * y3, y0,
    g,                h,                1);
}

const X  = [ 1 / 4, 0, 0, 0.5];
const XR = [-1 / 4, 0, 0, 0.5];
const Y  = [0, 1 / 3, 0, 0.5];
const Z  = [0, 0, 1 / 5, 0.5];

function wallMat(S, T, corners){
  const uv = corners.map(([x, y]) => [x / IMG_W, 1 - y / IMG_H]);
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: WALLS }, S: { value: new THREE.Vector4(...S) }, T: { value: new THREE.Vector4(...T) }, H: { value: squareToQuad(uv) } },
    vertexShader: `
      varying vec3 p;
      void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform sampler2D map; uniform vec4 S, T; uniform mat3 H; varying vec3 p;
      void main(){
        vec3 q = H * vec3(dot(vec4(p, 1.0), S), dot(vec4(p, 1.0), T), 1.0);
        gl_FragColor = texture2D(map, q.xy / q.z);
      }`,
    side: THREE.BackSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
  });
}

const WALL_MATS = [
  wallMat(Z,  Y, [IN.br, OUT.br, OUT.tr, IN.tr]),
  wallMat(Z,  Y, [IN.bl, OUT.bl, OUT.tl, IN.tl]),
  wallMat(X,  Z, [IN.tl, IN.tr, OUT.tr, OUT.tl]),
  wallMat(X,  Z, [IN.bl, IN.br, OUT.br, OUT.bl]),
  wallMat(XR, Y, [IN.bl, IN.br, IN.tr, IN.tl]),
  wallMat(X,  Y, [IN.bl, IN.br, IN.tr, IN.tl]),
];

const shells = [];
const swaps  = [];

export function addDrawings(room){
  const o = room.objects;
  shells.push({ mesh: room.shell, lineMat: room.shell.material });

  swaps.push({ lines: [...o.bed.children], pics: [picture(o.bed, MAT.bed, 1.3, 0.95, 0.2, 0.475, -0.55)] });

  swaps.push({ lines: [...o.chest.children], pics: [picture(o.chest, MAT.chest, 0.82, 0.82, 1.25, 0.41, -2.0)] });

  const desk = o.desk;
  const DESK_INSET = 0.12;
  const dx = 0.375 - DESK_INSET, dz = 0.725 - DESK_INSET;
  swaps.push({ lines: [...desk.children], pics: [
    picture(desk, MAT.top,   1.45, 0.75, -1.55,      0.79,  1.25,        Math.PI / 2, -Math.PI / 2),
    picture(desk, MAT.long,  1.45, 0.79, -1.55 + dx, 0.395, 1.25,        Math.PI / 2),
    picture(desk, MAT.long,  1.45, 0.79, -1.55 - dx, 0.395, 1.25,       -Math.PI / 2),
    picture(desk, MAT.short, 0.75, 0.79, -1.55,      0.395, 1.25 + dz),
    picture(desk, MAT.short, 0.75, 0.79, -1.55,      0.395, 1.25 - dz,   Math.PI),
  ] });

  swaps.push({ lines: [...o.sofa.children], pics: [picture(o.sofa, MAT.sofa, 1.6, 0.78, 1.45, 0.39, 1.6, -Math.PI / 2)] });

  swaps.push({ lines: [...o.clock.children], pics: [picture(o.clock, MAT.clock, 0.28, 0.5, 1.1, 1.2, -2.47)] });

  swaps.push({ lines: [...o.frame.children], pics: [picture(o.frame, MAT.portrait, 0.65, 0.5, -1.965, 1.9, -0.9, Math.PI / 2)] });

  const win = o.window, [paneL, paneR] = win.userData.panes;
  const winLines = [];
  win.traverse(m => { if (m.isMesh && m.children.length) winLines.push(m); });
  swaps.push({ lines: winLines, pics: [
    windowPiece(win,   0,   0,   190, 599, 0.016),
    windowPiece(win,   428, 0,   594, 599, 0.016),
    windowPiece(win,   190, 0,   428, 80,  0.016),
    windowPiece(win,   190, 490, 428, 599, 0.016),
    windowPiece(paneL, 190, 80,  305, 490, 0.008),
    windowPiece(paneR, 305, 80,  428, 490, 0.008),
  ] });

  for (const d of room.doors){
    const hinge = d.userData.hinge;
    const jambs = d.children.filter(c => c.isMesh && c.children.length);
    swaps.push({ lines: [...jambs, ...hinge.children], pics: [picture(hinge, MAT.door, 0.97, 2.11, 0.425, 1.055, -0.008)] });
  }
}

export let drawingsOn = false;

export function setDrawings(on){
  drawingsOn = on;
  for (const s of shells){
    s.mesh.material = on ? WALL_MATS : s.lineMat;
    s.mesh.children.forEach(edge => edge.visible = !on);
  }
  for (const s of swaps){
    s.lines.forEach(part => part.visible = !on);
    s.pics.forEach(part => part.visible = on);
  }
}
