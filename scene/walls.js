import * as THREE from 'three';
import { ROOM, PAPER_COLOR, INK_COLOR, RED } from '../config.js';

export const BACK = 0, FRONT = 1, LEFT = 2, RIGHT = 3, TOP = 4;
export const HW = ROOM.W / 2, HL = ROOM.L / 2;

const FOLDER = new URL('../assets/walls/', import.meta.url).href;
const DRAWINGS = [
  { file: 'Walls-back.jpeg',  size: [3011, 2137] },
  { file: 'Walls-front.jpeg', size: [2700, 1897] },
  { file: 'Walls-left.jpeg',  size: [2982, 2095] },
  { file: 'Walls-right.jpeg', size: [2901, 2036] },
  { file: 'Walls-top.jpeg',   size: [2177, 2159] },
];
const CEILING = 'Walls-ceiling.jpeg';

const lerp = (a, b, t) => a + (b - a) * t;

const PLANE = [[0, 1], [0, 1], [2, 1], [2, 1], [0, 2]];
const MIRRORED = [false, true, false, true, true];
const ROOM_FRAME = { lo: [-HW, 0, -HL], hi: [HW, ROOM.H, HL], seen: DRAWINGS.map(({ size }) => [0, 0, ...size]) };

export function pxRoom(k, u, v, frame = ROOM_FRAME){
  const [u0, v0, u1, v1] = frame.seen[k], s = (u - u0) / (u1 - u0), t = (v - v0) / (v1 - v0), [a, b] = PLANE[k];
  return [lerp(frame.lo[a], frame.hi[a], MIRRORED[k] ? 1 - s : s), lerp(frame.lo[b], frame.hi[b], 1 - t)];
}

function extent(k, [u0, v0, u1, v1, d0, d1], frame){
  const a = pxRoom(k, u0, v0, frame), b = pxRoom(k, u1, v1, frame), [p, q] = PLANE[k], r = 3 - p - q, lo = [], hi = [];
  [lo[p], hi[p]] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])];
  [lo[q], hi[q]] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])];
  [lo[r], hi[r]] = [Math.min(d0, d1), Math.max(d0, d1)];
  return { lo, hi };
}

export const frameOf = ([k, ...box], seen = {}) => ({ ...extent(k, box, ROOM_FRAME), seen: { [k]: box.slice(0, 4), ...seen } });

export const outOf = (k, depth) =>
  k === BACK ? [-HL, -HL + depth] : k === FRONT ? [HL - depth, HL] : k === LEFT ? [HW - depth, HW] : [-HW, -HW + depth];

const axisOf = k => k === TOP ? 'y' : k === LEFT || k === RIGHT ? 'x' : 'z';

export function cutPart(k, rect, frame = ROOM_FRAME){
  const { lo, hi } = extent(k, rect, frame);
  const geo = new THREE.BoxGeometry(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2])
    .translate((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2);
  return { geo, lo, hi, k, frame, rect: rect.slice(0, 4) };
}

export function shapePart(k, outline, depth, frame = ROOM_FRAME){
  const axis = axisOf(k);
  const pts = outline.map(([u, v]) => pxRoom(k, u, v, frame));
  const shape = new THREE.Shape(pts.map(p => new THREE.Vector2(axis === 'x' ? -p[0] : p[0], axis === 'y' ? -p[1] : p[1])));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: depth[1] - depth[0], bevelEnabled: false, curveSegments: 24 });
  const m = new THREE.Matrix4();
  if (axis === 'z') m.makeTranslation(0, 0, depth[0]);
  else if (axis === 'x') m.set(0, 0, 1, depth[0], 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1);
  else m.set(1, 0, 0, 0, 0, 0, 1, depth[0], 0, -1, 0, 0, 0, 0, 0, 1);
  geo.applyMatrix4(m);
  geo.computeBoundingBox();
  return { geo, lo: geo.boundingBox.min.toArray(), hi: geo.boundingBox.max.toArray(), depth, outline, k, frame };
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
  const pxPerMeter = DRAWINGS[k].size[0] / (k === LEFT || k === RIGHT ? ROOM.L : ROOM.W);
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

const stChunk = `
varying vec3 vRoom, vRoomNormal;

vec2 stOf(float c, vec3 q){
  return c < 0.5 ? vec2(q.x, 1.0 - q.y)
       : c < 1.5 ? vec2(1.0 - q.x, 1.0 - q.y)
       : c < 2.5 ? vec2(q.z, 1.0 - q.y)
       : c < 3.5 ? vec2(1.0 - q.z, 1.0 - q.y)
       : vec2(1.0 - q.x, 1.0 - q.z);
}
`;

const drawingChunk = stChunk + `
uniform sampler2D drawing;
uniform vec2 drawingSize;
uniform vec3 bLo, bHi;
uniform float src;

vec2 pxOf(vec3 p){
  return stOf(src, clamp((p - bLo) / (bHi - bLo), 0.0, 1.0)) * drawingSize;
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
  vec2 px = pxOf(vRoom);
  vec3 col = sampleAt(px);
  for (int i = 0; i < NM; i++){
    vec4 m = maskR[i];
    vec4 e = vec4(px.x - m.x, px.y - m.y, m.z - px.x, m.w - px.y);
    if (abs(maskO[i].z - src) < 0.5 && min(min(e.x, e.y), min(e.z, e.w)) > 0.0){
      vec4 g = clamp(e / max(maskF[i], vec4(1e-3)), 0.0, 1.0);
      col = mix(col, sampleAt(px + maskO[i].xy), smoothstep(0.0, 1.0, min(min(g.x, g.y), min(g.z, g.w))));
    }
  }
  gl_FragColor = vec4(col, 1.0);
}`;

export const DITHER = `
float bayer2(vec2 a){ a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
float bayer4(vec2 a){ return bayer2(0.5 * a) * 0.25 + bayer2(a); }
`;

const partShader = stChunk + DITHER + `
uniform sampler2D drawings[5];
uniform vec2 sizes[5];
uniform vec4 seen[5];
uniform vec3 fLo, fHi, viewsA, viewsB;
uniform float from, vis, inset, shaped, red, frontAt;
uniform vec3 axis, pLo, pHi, paper, ink, redInk;
uniform vec4 lines;
uniform vec2 extrRange;

#define TEX(i) texture2D(drawings[i], vec2(px.x / sizes[i].x, 1.0 - px.y / sizes[i].y)).rgb
vec3 sampleIn(float k, vec2 px){
  return k < 0.5 ? TEX(0) : k < 1.5 ? TEX(1) : k < 2.5 ? TEX(2) : k < 3.5 ? TEX(3) : TEX(4);
}

vec2 pxIn(float k, float c, vec3 p){
  vec4 r = k < 0.5 ? seen[0] : k < 1.5 ? seen[1] : k < 2.5 ? seen[2] : k < 3.5 ? seen[3] : seen[4];
  return mix(r.xy, r.zw, stOf(c, clamp((p - fLo) / (fHi - fLo), 0.0, 1.0)));
}

float viewFor(float d){
  return d < 0.5 ? viewsA.x : d < 1.5 ? viewsA.y : d < 2.5 ? viewsA.z : d < 3.5 ? viewsB.x : d < 4.5 ? viewsB.y : viewsB.z;
}

void main(){
  if (vis < 0.999 && vis <= bayer4(gl_FragCoord.xy)) discard;

  vec3 n = vRoomNormal, P = vRoom, a = abs(n);
  float d = a.y >= max(a.x, a.z) ? (n.y > 0.0 ? 4.0 : 5.0) : a.z >= a.x ? (n.z > 0.0 ? 0.0 : 1.0) : (n.x < 0.0 ? 2.0 : 3.0);
  float k = viewFor(d), c = dot(n, axis);
  float shade = abs(floor(d * 0.5) - floor(k * 0.5)) < 0.5 ? 1.0 : n.y > 0.7 ? 0.95 : n.y < -0.7 ? 0.78 : 0.87;

  vec2 px;
  if (k > -0.5) px = pxIn(k, min(d, 4.0), P);
  else {
    k = from;
    vec3 np = normalize(n - axis * c);
    float back = WRAP * abs(dot(vRoom, axis) - frontAt);
    if (shaped > 0.5) P -= np * min(inset + back, 0.45 * dot(abs(np), pHi - pLo));
    px = pxIn(k, k, P);
    if (shaped < 0.5){
      vec2 dp = (px - pxIn(k, k, P - np * 0.01)) * 100.0, span = 0.45 * (lines.zw - lines.xy);
      if (abs(dp.x) > abs(dp.y)) px.x = dp.x < 0.0 ? lines.x + min(-dp.x * back, span.x) : lines.z - min(dp.x * back, span.x);
      else px.y = dp.y < 0.0 ? lines.y + min(-dp.y * back, span.y) : lines.w - min(dp.y * back, span.y);
    }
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
  vec3 col = mix(sampleIn(k, px) * shade, ink, edge * 0.45);

  float dark = 1.0 - dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(col, mix(paper, redInk, clamp(dark * 1.6, 0.0, 1.0)), red);
  gl_FragColor = vec4(col, 1.0);
}`;

function frontOf({ k, lo, hi, depth }){
  const far = [BACK, RIGHT, TOP].includes(k) ? 1 : 0;
  return depth ? depth[far] : [lo, hi][far]['xyz'.indexOf(axisOf(k))];
}

function faceViews(k, frame){
  return [0, 1, 2, 3, 4, 5].map(d => {
    if (frame === ROOM_FRAME) return d >> 1 === k >> 1 ? k : -1;
    const own = Math.min(d, TOP);
    return [own, d < TOP ? d ^ 1 : own, BACK, FRONT, LEFT, RIGHT, TOP].find(v => frame.seen[v]);
  });
}

export function loadWalls(masks, anisotropy){
  const manager = new THREE.LoadingManager();
  const loader = new THREE.TextureLoader(manager);
  const load = file => {
    const map = loader.load(FOLDER + file);
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.magFilter = THREE.LinearFilter;
    map.anisotropy = anisotropy;
    return map;
  };
  const maps = DRAWINGS.map(d => load(d.file));
  const ceilingMap = load(CEILING);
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
  const drawings = DRAWINGS.map(({ size }, k) => ({
    drawing: { value: maps[k] },
    drawingSize: { value: new THREE.Vector2(...size) },
    src: { value: k },
  }));

  const material = (fragmentShader, uniforms, side, defines = {}) => new THREE.ShaderMaterial({
    vertexShader, fragmentShader, side, defines,
    extensions: { derivatives: true },
    uniforms: { rest: { value: new THREE.Matrix4() }, ...uniforms },
  });

  const wall = (k, list, side) => material(roomShader, { ...drawings[k], ...bounds, ...maskUniforms(list) }, side, { NM: list.length });

  const shell = () => {
    const geo = new THREE.BoxGeometry(ROOM.W, ROOM.H, ROOM.L).translate(0, ROOM.H / 2, 0);
    const inner = k => wall(k, masks, THREE.BackSide);
    const ceiling = new THREE.MeshBasicMaterial({ map: ceilingMap, side: THREE.BackSide });
    return new THREE.Mesh(geo, [inner(LEFT), inner(RIGHT), ceiling, inner(TOP), inner(FRONT), inner(BACK)]);
  };

  const facade = (list, [x0, y0, x1, y1], z) => {
    const seenFromOutside = (x, y) => new THREE.Vector2(-x, y);
    const shape = new THREE.Shape([[-HW, 0], [HW, 0], [HW, ROOM.H], [-HW, ROOM.H]].map(([x, y]) => seenFromOutside(x, y)));
    shape.holes.push(new THREE.Path([[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => seenFromOutside(x, y))));
    const geo = new THREE.ShapeGeometry(shape).rotateY(Math.PI).translate(0, 0, z);
    return new THREE.Mesh(geo, wall(BACK, list, THREE.FrontSide));
  };

  const sizes = DRAWINGS.map(({ size }) => new THREE.Vector2(...size));
  const traced = [];

  const partMaterial = (part, vis) => {
    const { k, frame } = part, views = faceViews(k, frame);
    const made = material(partShader, {
      ...colors, vis,
      drawings: { value: maps }, sizes: { value: sizes },
      seen: { value: DRAWINGS.map((_, i) => new THREE.Vector4(...(frame.seen[i] || [0, 0, 1, 1]))) },
      fLo: { value: new THREE.Vector3(...frame.lo) }, fHi: { value: new THREE.Vector3(...frame.hi) },
      viewsA: { value: new THREE.Vector3(...views.slice(0, 3)) }, viewsB: { value: new THREE.Vector3(...views.slice(3)) },
      from: { value: k }, red: { value: 0 }, axis: { value: axisVector(k) }, shaped: { value: part.outline ? 1 : 0 },
      pLo: { value: new THREE.Vector3(...part.lo) }, pHi: { value: new THREE.Vector3(...part.hi) },
      lines: { value: new THREE.Vector4() }, inset: { value: 0.05 },
      extrRange: { value: new THREE.Vector2(...(part.depth || [0, 0])) },
      frontAt: { value: frontOf(part) },
    }, THREE.FrontSide, { WRAP: 0.3 });
    if (frame === ROOM_FRAME) traced.push({ uniforms: made.uniforms, part });
    return made;
  };

  const ready = loaded.then(() => {
    for (const { uniforms, part: { k, rect, outline } } of traced){
      const img = maps[k].image;
      if (rect) uniforms.lines.value.set(...sideLines(img, k, rect));
      if (outline) uniforms.inset.value = outlineInset(img, k, outline);
    }
  });

  return { shell, facade, partMaterial, ready };
}
