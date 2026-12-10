import * as THREE from 'three';
import { ROOM, PAPER_COLOR, INK_COLOR, RED } from '../config.js';

export const BACK = 0, FRONT = 1, LEFT = 2, RIGHT = 3, TOP = 4;
export const HW = ROOM.W / 2, HL = ROOM.L / 2;

const FOLDER = 'assets/walls/';
const DRAWINGS = [
  { file: 'Walls-back.JPG',  size: [3500, 2473], frame: [[39.3, 23.6], [3480, 22.2], [3472.9, 2451.1], [28.8, 2439.8]] },
  { file: 'Walls-front.JPG', size: [3500, 2485], frame: [[33.7, 29.6], [3469.6, 36.8], [3473.2, 2465.2], [41.3, 2465.4]] },
  { file: 'Walls-left.JPG',  size: [3500, 2456], frame: [[26.7, 3.7], [3484.2, -0.8], [3491.7, 2417.4], [48, 2428.3]] },
  { file: 'Walls-right.JPG', size: [3500, 2381], frame: [[31.4, 41.3], [3464.6, 21.6], [3485.5, 2354.3], [34.6, 2372.3]] },
  { file: 'Walls-top.JPG',   size: [3494, 3500], frame: [[-1.1, 4.4], [3474.4, 2.7], [3435.9, 3493.4], [22.8, 3492.6]] },
];

const lerp = (a, b, t) => a + (b - a) * t;

function framePx(k, s, t){
  const f = DRAWINGS[k].frame;
  const tx = lerp(f[0][0], f[1][0], s), ty = lerp(f[0][1], f[1][1], s);
  const bx = lerp(f[3][0], f[2][0], s), by = lerp(f[3][1], f[2][1], s);
  return [lerp(tx, bx, t), lerp(ty, by, t)];
}

function pxToSt(k, u, v){
  let s = 0.5, t = 0.5;
  for (let i = 0; i < 8; i++){
    const p = framePx(k, s, t), e = 1e-4, ps = framePx(k, s + e, t), pt = framePx(k, s, t + e);
    const a = (ps[0] - p[0]) / e, b = (pt[0] - p[0]) / e, c = (ps[1] - p[1]) / e, d = (pt[1] - p[1]) / e;
    const det = a * d - b * c, ex = u - p[0], ey = v - p[1];
    s += (d * ex - b * ey) / det;
    t += (a * ey - c * ex) / det;
  }
  return [s, t];
}

export function pxRoom(k, u, v){
  const [s, t] = pxToSt(k, u, v), y = (1 - t) * ROOM.H;
  if (k === BACK) return [-HW + s * ROOM.W, y];
  if (k === FRONT) return [HW - s * ROOM.W, y];
  if (k === LEFT) return [-HL + s * ROOM.L, y];
  if (k === RIGHT) return [HL - s * ROOM.L, y];
  return [HW - s * ROOM.W, HL - t * ROOM.L];
}

export const outOf = (k, depth) =>
  k === BACK ? [-HL, -HL + depth] : k === FRONT ? [HL - depth, HL] : k === LEFT ? [HW - depth, HW] : [-HW, -HW + depth];

function boxPart(b){
  const lo = [Math.min(b[0], b[3]), Math.min(b[1], b[4]), Math.min(b[2], b[5])];
  const hi = [Math.max(b[0], b[3]), Math.max(b[1], b[4]), Math.max(b[2], b[5])];
  const geo = new THREE.BoxGeometry(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2])
    .translate((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2);
  return { geo, lo, hi };
}

const axisOf = k => k === TOP ? 'y' : k === LEFT || k === RIGHT ? 'x' : 'z';

export function cutPart(k, [u0, v0, u1, v1, d0, d1]){
  const a = pxRoom(k, u0, v0), b = pxRoom(k, u1, v1);
  const h0 = Math.min(a[0], b[0]), h1 = Math.max(a[0], b[0]), w0 = Math.min(a[1], b[1]), w1 = Math.max(a[1], b[1]);
  const part = k === TOP ? boxPart([h0, d0, w0, h1, d1, w1])
             : k === BACK || k === FRONT ? boxPart([h0, w0, d0, h1, w1, d1])
             : boxPart([d0, w0, h0, d1, w1, h1]);
  part.rect = [u0, v0, u1, v1];
  return part;
}

export function shapePart(k, outline, depth){
  const axis = axisOf(k);
  const pts = outline.map(([u, v]) => pxRoom(k, u, v));
  const shape = new THREE.Shape(pts.map(p => new THREE.Vector2(axis === 'x' ? -p[0] : p[0], axis === 'y' ? -p[1] : p[1])));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: depth[1] - depth[0], bevelEnabled: false, curveSegments: 24 });
  const m = new THREE.Matrix4();
  if (axis === 'z') m.makeTranslation(0, 0, depth[0]);
  else if (axis === 'x') m.set(0, 0, 1, depth[0], 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1);
  else m.set(1, 0, 0, 0, 0, 0, 1, depth[0], 0, -1, 0, 0, 0, 0, 0, 1);
  geo.applyMatrix4(m);
  geo.computeBoundingBox();
  return { geo, lo: geo.boundingBox.min.toArray(), hi: geo.boundingBox.max.toArray(), depth, outline };
}

function pastContour(m, len){
  const far = Math.min(m.length - 1, Math.floor(len * 0.85)), half = Math.floor(len * 0.5);
  const i0 = m.findIndex(v => v < 110);
  if (i0 < 0 || i0 > len * 0.3) return Math.min(3, far);
  for (let i = i0; i <= far; i++) if (m[i] > 150) return Math.min(i + 2, far);
  let best = i0;
  for (let i = i0; i <= half; i++) if (m[i] > m[best]) best = i;
  return best;
}

function grayRect(img, k, u0, v0, u1, v1){
  const sc = img.naturalWidth / DRAWINGS[k].size[0];
  const x0 = Math.floor(u0 * sc), y0 = Math.floor(v0 * sc);
  const w = Math.max(1, Math.ceil(u1 * sc) - x0), h = Math.max(1, Math.ceil(v1 * sc) - y0);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const context = canvas.getContext('2d');
  context.drawImage(img, x0, y0, w, h, 0, 0, w, h);
  const data = context.getImageData(0, 0, w, h).data;
  const clampTo = (n, max) => Math.min(max - 1, Math.max(0, Math.round(n)));
  const g = (x, y) => data[4 * (clampTo(y, h) * w + clampTo(x, w)) + 1];
  return { sc, x0, y0, w, h, g };
}

function sideLines(img, k, rect){
  const { sc, w, h, g } = grayRect(img, k, ...rect);
  const row = y => { let s = 0, n = 0; for (let x = Math.floor(w * 0.1); x < Math.ceil(w * 0.9); x++){ s += g(x, y); n++; } return s / n; };
  const col = x => { let s = 0, n = 0; for (let y = Math.floor(h * 0.1); y < Math.ceil(h * 0.9); y++){ s += g(x, y); n++; } return s / n; };
  const walk = (len, at) => pastContour(Array.from({ length: len }, (_, i) => at(i)), len) / sc;
  return [rect[0] + walk(w, col), rect[1] + walk(h, row), rect[2] - walk(w, i => col(w - 1 - i)), rect[3] - walk(h, i => row(h - 1 - i))];
}

function outlineInset(img, k, pts){
  const us = pts.map(p => p[0]), vs = pts.map(p => p[1]);
  const { sc, x0, y0, g } = grayRect(img, k, Math.min(...us), Math.min(...vs), Math.max(...us) + 1, Math.max(...vs) + 1);
  const cu = us.reduce((a, b) => a + b) / us.length, cv = vs.reduce((a, b) => a + b) / vs.length;
  const found = [];
  for (let j = 0; j < 20; j++){
    const f = j * pts.length / 20, a = pts[Math.floor(f)], b = pts[(Math.floor(f) + 1) % pts.length], t = f - Math.floor(f);
    const u = lerp(a[0], b[0], t), v = lerp(a[1], b[1], t), length = Math.hypot(cu - u, cv - v) * sc;
    if (length < 4) continue;
    const ex = (cu - u) * sc / length, ey = (cv - v) * sc / length;
    const at = i => {
      const x = u * sc - x0 + ex * i, y = v * sc - y0 + ey * i;
      let s = 0;
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) s += g(x + dx, y + dy);
      return s / 9;
    };
    found.push(pastContour(Array.from({ length: Math.floor(length) }, (_, i) => at(i)), Math.floor(length)) / sc);
  }
  found.sort((a, b) => a - b);
  const f = DRAWINGS[k].frame, pxPerMeter = (f[1][0] - f[0][0]) / (k === LEFT || k === RIGHT ? ROOM.L : ROOM.W);
  return found.length ? found[found.length >> 1] / pxPerMeter : 0.05;
}

const axisVector = k => {
  const a = axisOf(k);
  return new THREE.Vector3(+(a === 'x'), +(a === 'y'), +(a === 'z'));
};

const vertexShader = `
uniform mat4 rest;
varying vec3 vRoom, vRoomNormal;
void main(){
  vRoom = (rest * vec4(position, 1.0)).xyz;
  vRoomNormal = normalize(mat3(rest) * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const drawingChunk = `
uniform sampler2D drawing;
uniform vec2 drawingSize;
uniform vec4 frA, frB;
uniform vec3 bLo, bHi;
uniform float src;
varying vec3 vRoom, vRoomNormal;

vec2 pxOf(vec3 p){
  vec3 q = clamp((p - bLo) / (bHi - bLo), 0.0, 1.0);
  vec2 st = src < 0.5 ? vec2(q.x, 1.0 - q.y)
          : src < 1.5 ? vec2(1.0 - q.x, 1.0 - q.y)
          : src < 2.5 ? vec2(q.z, 1.0 - q.y)
          : src < 3.5 ? vec2(1.0 - q.z, 1.0 - q.y)
          : vec2(1.0 - q.x, 1.0 - q.z);
  return mix(mix(frA.xy, frA.zw, st.x), mix(frB.zw, frB.xy, st.x), st.y);
}

vec3 sampleAt(vec2 px){
  return texture2D(drawing, vec2(px.x / drawingSize.x, 1.0 - px.y / drawingSize.y)).rgb;
}
`;

const roomShader = drawingChunk + `
uniform vec4 maskR[NM];
uniform vec3 maskO[NM];
uniform vec4 maskF[NM];

void main(){
  vec2 px = pxOf(vRoom), off = vec2(0.0);
  float cover = 0.0;
  for (int i = 0; i < NM; i++){
    vec4 m = maskR[i];
    vec4 e = vec4(px.x - m.x, px.y - m.y, m.z - px.x, m.w - px.y);
    if (abs(maskO[i].z - src) < 0.5 && min(min(e.x, e.y), min(e.z, e.w)) > 0.0){
      vec4 g = clamp(e / max(maskF[i], vec4(1e-3)), 0.0, 1.0);
      float w = smoothstep(0.0, 1.0, min(min(g.x, g.y), min(g.z, g.w)));
      if (w > cover){ cover = w; off = maskO[i].xy; }
    }
  }
  gl_FragColor = vec4(mix(sampleAt(px), sampleAt(px + off), cover), 1.0);
}`;

export const DITHER = `
float bayer2(vec2 a){ a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
float bayer4(vec2 a){ return bayer2(0.5 * a) * 0.25 + bayer2(a); }
`;

const partShader = drawingChunk + DITHER + `
uniform float vis, inset, shaped, red;
uniform vec3 axis, pLo, pHi, paper, ink, redInk;
uniform vec4 lines;
uniform vec2 extrRange;

void main(){
  if (vis < 0.999 && vis <= bayer4(gl_FragCoord.xy)) discard;

  vec3 n = vRoomNormal, P = vRoom, np = vec3(0.0);
  float c = dot(n, axis);
  bool side = abs(c) < 0.5;
  if (side){
    np = normalize(n - axis * c);
    if (shaped > 0.5) P -= np * min(inset, 0.45 * dot(abs(np), pHi - pLo));
  }

  vec2 px = pxOf(P);
  if (side && shaped < 0.5){
    vec2 dp = px - pxOf(P - np * 0.01);
    if (abs(dp.x) > abs(dp.y)) px.x = dp.x < 0.0 ? lines.x : lines.z; else px.y = dp.y < 0.0 ? lines.y : lines.w;
  }

  float m;
  if (shaped > 0.5){
    float w = dot(vRoom, axis);
    m = min(w - extrRange.x, extrRange.y - w);
    m = mix(m, 1e3, step(0.7, abs(c)));
  } else {
    vec3 e = min(vRoom - pLo, pHi - vRoom);
    m = e.x + e.y + e.z - min(e.x, min(e.y, e.z)) - max(e.x, max(e.y, e.z));
  }
  float edge = 1.0 - smoothstep(0.7, 1.7, m / max(fwidth(m), 1e-5));
  float shade = !side ? 1.0 : n.y > 0.7 ? 0.95 : n.y < -0.7 ? 0.78 : 0.87;
  vec3 col = mix(sampleAt(px) * shade, ink, edge * 0.45);

  float dark = 1.0 - dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(col, mix(paper, redInk, clamp(dark * 1.6, 0.0, 1.0)), red);
  gl_FragColor = vec4(col, 1.0);
}`;

export function loadWalls(masks, anisotropy){
  const manager = new THREE.LoadingManager();
  const loader = new THREE.TextureLoader(manager);
  const maps = DRAWINGS.map(d => {
    const map = loader.load(FOLDER + d.file);
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.magFilter = THREE.LinearFilter;
    map.anisotropy = anisotropy;
    return map;
  });
  const loaded = new Promise((resolve, reject) => {
    manager.onLoad = resolve;
    manager.onError = url => reject(new Error('walls: cannot load ' + url));
  });

  const bounds = { bLo: { value: new THREE.Vector3(-HW, 0, -HL) }, bHi: { value: new THREE.Vector3(HW, ROOM.H, HL) } };
  const colors = { paper: { value: new THREE.Color(PAPER_COLOR) }, ink: { value: new THREE.Color(INK_COLOR) }, redInk: { value: new THREE.Color(RED) } };
  const maskUniforms = list => ({
    maskR: { value: list.map(m => new THREE.Vector4(m[1], m[2], m[3], m[4])) },
    maskO: { value: list.map(m => new THREE.Vector3(m[5], m[6], m[0])) },
    maskF: { value: list.map(m => new THREE.Vector4(m[7], m[8], m[9], m[10])) },
  });
  const drawings = DRAWINGS.map(({ size, frame: f }, k) => ({
    drawing: { value: maps[k] },
    drawingSize: { value: new THREE.Vector2(...size) },
    frA: { value: new THREE.Vector4(f[0][0], f[0][1], f[1][0], f[1][1]) },
    frB: { value: new THREE.Vector4(f[2][0], f[2][1], f[3][0], f[3][1]) },
    src: { value: k },
  }));

  const material = (fragmentShader, k, own, side, defines = {}) => new THREE.ShaderMaterial({
    vertexShader, fragmentShader, side, defines,
    extensions: { derivatives: true },
    uniforms: { ...drawings[k], ...bounds, rest: { value: new THREE.Matrix4() }, ...own },
  });

  const wall = (k, list, side) => material(roomShader, k, maskUniforms(list), side, { NM: list.length });

  const shell = () => {
    const geo = new THREE.BoxGeometry(ROOM.W, ROOM.H, ROOM.L).translate(0, ROOM.H / 2, 0);
    const inner = k => wall(k, masks, THREE.BackSide);
    const ceiling = new THREE.MeshBasicMaterial({ color: new THREE.Color(PAPER_COLOR).multiplyScalar(0.96), side: THREE.BackSide });
    return new THREE.Mesh(geo, [inner(LEFT), inner(RIGHT), ceiling, inner(TOP), inner(FRONT), inner(BACK)]);
  };

  const facade = (list, [x0, y0, x1, y1], z) => {
    const seenFromOutside = (x, y) => new THREE.Vector2(-x, y);
    const shape = new THREE.Shape([[-HW, 0], [HW, 0], [HW, ROOM.H], [-HW, ROOM.H]].map(([x, y]) => seenFromOutside(x, y)));
    shape.holes.push(new THREE.Path([[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => seenFromOutside(x, y))));
    const geo = new THREE.ShapeGeometry(shape).rotateY(Math.PI).translate(0, 0, z);
    return new THREE.Mesh(geo, wall(BACK, list, THREE.FrontSide));
  };

  const partMaterial = (k, part, vis) => material(partShader, k, {
    ...colors, vis,
    red: { value: 0 }, axis: { value: axisVector(k) }, shaped: { value: part.outline ? 1 : 0 },
    pLo: { value: new THREE.Vector3(...part.lo) }, pHi: { value: new THREE.Vector3(...part.hi) },
    lines: { value: new THREE.Vector4() }, inset: { value: 0.05 },
    extrRange: { value: new THREE.Vector2(...(part.depth || [0, 0])) },
  }, THREE.FrontSide);

  const traced = [];
  const trace = (mesh, k, part) => traced.push({ mesh, k, part });

  const ready = loaded.then(() => {
    for (const { mesh, k, part } of traced){
      const img = maps[k].image, u = mesh.material.uniforms;
      if (part.rect) u.lines.value.set(...sideLines(img, k, part.rect));
      if (part.outline) u.inset.value = outlineInset(img, k, part.outline);
    }
  });

  return { shell, facade, partMaterial, trace, ready };
}
