import * as THREE from 'three';
import { ROOM, PAPER_COLOR, INK_COLOR, RED } from './utils.js';

export const BACK = 0, FRONT = 1, LEFT = 2, RIGHT = 3, TOP = 4;
export const HW = ROOM.W / 2, HL = ROOM.L / 2;

const FOLDER = 'assets/assets-walls/';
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
  return { geo, lo, hi, box: true };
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
  return { geo, lo: geo.boundingBox.min.toArray(), hi: geo.boundingBox.max.toArray(), box: false, axis, depth, outline };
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

const vertexShader = `
uniform mat4 rest;
varying vec3 vWorld, vNormal, vRoom, vRoomNormal;
void main(){
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  vRoom = (rest * vec4(position, 1.0)).xyz;
  vRoomNormal = normalize(mat3(rest) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const fragmentShader = `
uniform sampler2D map0, map1, map2, map3, map4;
uniform vec2 sizes[5];
uniform vec4 frA[5], frB[5];
uniform vec4 maskR[NM];
uniform vec3 maskO[NM];
uniform vec4 maskF[NM];
uniform float isRoom, vis, src, inset, lineOn, extr, red;
uniform vec3 bLo, bHi, pLo, pHi, extrAxis, paper, ink, redInk;
uniform vec4 lines;
uniform vec2 extrRange;
varying vec3 vWorld, vNormal, vRoom, vRoomNormal;

float bayer2(vec2 a){ a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
float bayer4(vec2 a){ return bayer2(0.5 * a) * 0.25 + bayer2(a); }

vec3 inBox(vec3 p){ return clamp((p - bLo) / (bHi - bLo), 0.0, 1.0); }
vec2 framePx(vec2 st, vec4 A, vec4 B){ return mix(mix(A.xy, A.zw, st.x), mix(B.zw, B.xy, st.x), st.y); }
vec2 stOf(int d, vec3 q){
  if (d == 0) return vec2(1.0 - q.z, 1.0 - q.y);
  if (d == 1) return vec2(q.z, 1.0 - q.y);
  if (d == 2) return vec2(1.0 - q.x, 1.0 - q.z);
  if (d == 4) return vec2(q.x, 1.0 - q.y);
  return vec2(1.0 - q.x, 1.0 - q.y);
}

void main(){
  if (vis < 0.999 && vis <= bayer4(gl_FragCoord.xy)) discard;

  vec3 n = dot(vNormal, cameraPosition - vWorld) > 0.0 ? vRoomNormal : -vRoomNormal;
  vec3 P = vRoom, np = vec3(0.0);
  float side = 0.0;
  int d; int k;
  if (isRoom > 0.5){
    vec3 a = abs(n);
    if (a.x >= a.y && a.x >= a.z) d = n.x > 0.0 ? 0 : 1; else if (a.y >= a.z) d = n.y > 0.0 ? 2 : 3; else d = n.z > 0.0 ? 4 : 5;
    k = d == 0 ? 3 : d == 1 ? 2 : d == 2 ? 4 : d == 4 ? 0 : d == 5 ? 1 : -1;
  } else {
    k = int(src + 0.5);
    d = k == 0 ? 4 : k == 1 ? 5 : k == 2 ? 1 : k == 3 ? 0 : 2;
    vec3 ax = k < 2 ? vec3(0.0, 0.0, 1.0) : k < 4 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
    float c = dot(n, ax);
    if (abs(c) < 0.5){
      side = 1.0;
      np = normalize(n - ax * c);
      if (lineOn < 0.5) P -= np * min(inset, 0.45 * dot(abs(np), pHi - pLo));
    }
  }

  vec2 size = vec2(1.0); vec4 A = vec4(0.0), B = vec4(0.0);
  for (int i = 0; i < 5; i++) if (i == k){ size = sizes[i]; A = frA[i]; B = frB[i]; }

  vec2 px = framePx(stOf(d, inBox(P)), A, B), off = vec2(0.0);
  if (side > 0.5 && lineOn > 0.5){
    vec2 dp = px - framePx(stOf(d, inBox(P - np * 0.01)), A, B);
    if (abs(dp.x) > abs(dp.y)) px.x = dp.x < 0.0 ? lines.x : lines.z; else px.y = dp.y < 0.0 ? lines.y : lines.w;
  }

  float wm = 0.0;
  if (isRoom > 0.5){
    for (int i = 0; i < NM; i++){
      vec4 m = maskR[i];
      vec4 e = vec4(px.x - m.x, px.y - m.y, m.z - px.x, m.w - px.y);
      if (abs(maskO[i].z - float(k)) < 0.5 && min(min(e.x, e.y), min(e.z, e.w)) > 0.0){
        vec4 g = clamp(e / max(maskF[i], vec4(1e-3)), 0.0, 1.0);
        float w = smoothstep(0.0, 1.0, min(min(g.x, g.y), min(g.z, g.w)));
        if (w > wm){ wm = w; off = maskO[i].xy; }
      }
    }
  }

  vec2 uv = vec2(px.x / size.x, 1.0 - px.y / size.y), uv2 = uv + vec2(off.x / size.x, -off.y / size.y);
  vec3 t0 = texture2D(map0, uv).rgb, t1 = texture2D(map1, uv).rgb, t2 = texture2D(map2, uv).rgb,
       t3 = texture2D(map3, uv).rgb, t4 = texture2D(map4, uv).rgb;
  vec3 s0 = texture2D(map0, uv2).rgb, s1 = texture2D(map1, uv2).rgb, s2 = texture2D(map2, uv2).rgb,
       s3 = texture2D(map3, uv2).rgb, s4 = texture2D(map4, uv2).rgb;
  vec3 tex = k == 0 ? t0 : k == 1 ? t1 : k == 2 ? t2 : k == 3 ? t3 : t4;
  vec3 cover = k == 0 ? s0 : k == 1 ? s1 : k == 2 ? s2 : k == 3 ? s3 : s4;
  tex = mix(tex, cover, wm);

  vec3 col;
  if (isRoom > 0.5){
    col = k >= 0 ? tex : paper * 0.96;
  } else {
    float m;
    if (extr > 0.5){
      float w = dot(vRoom, extrAxis);
      m = min(w - extrRange.x, extrRange.y - w);
      m = mix(m, 1e3, step(0.7, abs(dot(n, extrAxis))));
    } else {
      vec3 e = min(vRoom - pLo, pHi - vRoom);
      m = e.x + e.y + e.z - min(e.x, min(e.y, e.z)) - max(e.x, max(e.y, e.z));
    }
    float edge = 1.0 - smoothstep(0.7, 1.7, m / max(fwidth(m), 1e-5));
    float shade = side < 0.5 ? 1.0 : n.y > 0.7 ? 0.95 : n.y < -0.7 ? 0.78 : 0.87;
    col = mix(tex * shade, ink, edge * 0.45);
  }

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

  const shared = {
    map0: { value: maps[0] }, map1: { value: maps[1] }, map2: { value: maps[2] }, map3: { value: maps[3] }, map4: { value: maps[4] },
    sizes: { value: DRAWINGS.map(d => new THREE.Vector2(...d.size)) },
    frA: { value: DRAWINGS.map(({ frame: f }) => new THREE.Vector4(f[0][0], f[0][1], f[1][0], f[1][1])) },
    frB: { value: DRAWINGS.map(({ frame: f }) => new THREE.Vector4(f[2][0], f[2][1], f[3][0], f[3][1])) },
    maskR: { value: masks.map(m => new THREE.Vector4(m[1], m[2], m[3], m[4])) },
    maskO: { value: masks.map(m => new THREE.Vector3(m[5], m[6], m[0])) },
    maskF: { value: masks.map(m => new THREE.Vector4(m[7], m[8], m[9], m[10])) },
    bLo: { value: new THREE.Vector3(-HW, 0, -HL) }, bHi: { value: new THREE.Vector3(HW, ROOM.H, HL) },
    paper: { value: new THREE.Color(PAPER_COLOR) }, ink: { value: new THREE.Color(INK_COLOR) }, redInk: { value: new THREE.Color(RED) },
  };

  const material = (own, side = THREE.FrontSide) => new THREE.ShaderMaterial({
    vertexShader, fragmentShader, side,
    defines: { NM: masks.length },
    extensions: { derivatives: true },
    uniforms: Object.assign({}, shared, {
      isRoom: { value: 0 }, vis: { value: 1 }, src: { value: 0 }, inset: { value: 0.05 },
      lines: { value: new THREE.Vector4() }, lineOn: { value: 0 },
      pLo: { value: new THREE.Vector3() }, pHi: { value: new THREE.Vector3() },
      extr: { value: 0 }, extrAxis: { value: new THREE.Vector3(0, 0, 1) }, extrRange: { value: new THREE.Vector2() },
      rest: { value: new THREE.Matrix4() }, red: { value: 0 },
    }, own),
  });

  const partMaterial = (k, part, vis) => material({
    vis, src: { value: k },
    pLo: { value: new THREE.Vector3(...part.lo) }, pHi: { value: new THREE.Vector3(...part.hi) },
    lineOn: { value: part.rect ? 1 : 0 },
    extr: { value: part.box ? 0 : 1 },
    extrAxis: { value: new THREE.Vector3(part.axis === 'x' ? 1 : 0, part.axis === 'y' ? 1 : 0, part.axis === 'z' ? 1 : 0) },
    extrRange: { value: new THREE.Vector2(...(part.depth || [0, 0])) },
  });

  const traced = [];
  const trace = (mesh, k, part) => traced.push({ mesh, k, part });

  const ready = loaded.then(() => {
    for (const { mesh, k, part } of traced){
      const img = maps[k].image, u = mesh.material.uniforms;
      if (part.rect) u.lines.value.set(...sideLines(img, k, part.rect));
      if (part.outline) u.inset.value = outlineInset(img, k, part.outline);
    }
  });

  return { material, partMaterial, trace, ready };
}
