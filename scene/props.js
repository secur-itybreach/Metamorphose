import * as THREE from 'three';
import { PAPER_COLOR, RED } from '../config.js';
import { DITHER } from './walls.js';

const PX_PER_METER = 1400;
const INK = '#141414', PENCIL = 'rgba(20, 20, 20, 0.3)', DARK_PENCIL = 'rgba(20, 20, 20, 0.55)';
const PAPER = '#ecebe5', MILK = '#fafaf6', SAUCE = 'rgba(20, 20, 20, 0.2)';

const rand = (a, b) => a + Math.random() * (b - a);

const oval = (cx, cy, rx, ry, from = 0, to = 2 * Math.PI, n = 40) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = from + (to - from) * i / n;
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
  });

const lumpy = (cx, cy, r, squash = 0.8, bumps = 9) =>
  Array.from({ length: bumps }, (_, i) => {
    const a = 2 * Math.PI * i / bumps + rand(-0.2, 0.2), k = rand(0.75, 1.15);
    return [cx + r * k * Math.cos(a), cy + r * squash * k * Math.sin(a)];
  });

function shape(pts){
  const path = new Path2D();
  pts.forEach(([x, y], i) => i ? path.lineTo(x, y) : path.moveTo(x, y));
  path.closePath();
  return path;
}

function fill(g, pts, color){
  g.fillStyle = color;
  g.fill(shape(pts));
}

function ink(g, pts, width, closed = true){
  for (const pass of [1, 0.55]){
    const phase = rand(0, 6);
    g.beginPath();
    pts.forEach(([x, y], i) => {
      const jx = x + Math.sin(i * 0.6 + phase) * width * 0.35, jy = y + Math.cos(i * 0.5 + phase) * width * 0.35;
      i ? g.lineTo(jx, jy) : g.moveTo(jx, jy);
    });
    if (closed) g.closePath();
    g.lineWidth = width * pass;
    g.strokeStyle = INK;
    g.stroke();
  }
}

function hatch(g, pts, gap, color = PENCIL, angle = -0.8, dash = []){
  const { width, height } = g.canvas, reach = Math.hypot(width, height);
  const dx = Math.cos(angle), dy = Math.sin(angle);
  g.save();
  g.clip(shape(pts));
  g.strokeStyle = color;
  g.lineWidth = Math.max(1.5, gap * 0.35);
  g.setLineDash(dash);
  for (let s = -reach; s < reach; s += gap * rand(0.8, 1.3)){
    const cx = width / 2 - dy * s, cy = height / 2 + dx * s;
    g.beginPath();
    g.moveTo(cx - dx * reach, cy - dy * reach);
    g.lineTo(cx + dx * reach, cy + dy * reach);
    g.stroke();
  }
  g.restore();
}

function drawBowl(g, w, h){
  const cx = w / 2, rimY = h * 0.3, rx = w * 0.44, ry = h * 0.14;
  const foot = [[cx - w * 0.17, h * 0.78], [cx + w * 0.17, h * 0.78], [cx + w * 0.2, h * 0.95], [cx - w * 0.2, h * 0.95]];
  fill(g, foot, PAPER);
  hatch(g, foot, 10);
  ink(g, foot, 6);

  const body = oval(cx, rimY, rx, h * 0.52, 0, Math.PI);
  const shade = [...oval(cx, rimY, rx, h * 0.52, 0, 1.3), [cx + rx * 0.3, rimY]];
  fill(g, body, PAPER);
  hatch(g, body, 14);
  hatch(g, shade, 9, PENCIL, 0.7);
  ink(g, body, 7);

  const rim = oval(cx, rimY, rx, ry);
  const milk = oval(cx, rimY + ry * 0.12, rx * 0.88, ry * 0.72);
  fill(g, rim, PAPER);
  fill(g, milk, MILK);
  ink(g, rim, 6);
  ink(g, milk, 3);

  for (let i = 0; i < 6; i++){
    const crumb = lumpy(cx + rx * rand(-0.62, 0.62), rimY + ry * rand(-0.15, 0.35), w * rand(0.025, 0.04), 0.55, 7);
    fill(g, crumb, PAPER);
    hatch(g, crumb, 5);
    ink(g, crumb, 2.5);
  }
}

function drawNewspaper(g, w, h){
  const sheet = [[w * 0.03, h * 0.84], [w * 0.9, h * 0.74], [w * 0.98, h * 0.92], [w * 0.07, h * 0.98]];
  fill(g, sheet, PAPER);
  hatch(g, sheet, 9, PENCIL, -0.115, [16, 5, 28, 6, 10, 5]);
  ink(g, sheet, 5);
  ink(g, [[w * 0.47, h * 0.79], [w * 0.52, h * 0.95]], 3, false);

  const sauce = lumpy(w * 0.5, h * 0.84, w * 0.1, 0.22);
  fill(g, sauce, SAUCE);
  hatch(g, sauce, 6, DARK_PENCIL, 0.4);
  ink(g, sauce, 2.5);

  for (const [x, y, r] of [[0.16, 0.78, 0.05], [0.25, 0.73, 0.045], [0.33, 0.8, 0.04]]){
    const rotten = lumpy(w * x, h * y, w * r, 0.75);
    fill(g, rotten, PAPER);
    hatch(g, rotten, 5, DARK_PENCIL, 0.9);
    ink(g, rotten, 4);
  }

  const bone = (x0, y0, x1, y1) => {
    const len = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / len * h * 0.035, ny = (x1 - x0) / len * h * 0.035;
    const shaft = [[x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny]];
    fill(g, shaft, PAPER);
    ink(g, shaft, 3.5);
    for (const [x, y] of [[x0, y0], [x1, y1]]){
      const knob = lumpy(x, y, h * 0.06, 1, 6);
      fill(g, knob, PAPER);
      ink(g, knob, 3.5);
    }
  };
  bone(w * 0.41, h * 0.72, w * 0.58, h * 0.62);
  bone(w * 0.45, h * 0.8, w * 0.6, h * 0.76);

  const cheese = [[w * 0.62, h * 0.82], [w * 0.8, h * 0.79], [w * 0.66, h * 0.5]];
  fill(g, cheese, PAPER);
  hatch(g, cheese, 8);
  ink(g, cheese, 4.5);
  for (const [x, y] of [[0.67, 0.7], [0.72, 0.76], [0.66, 0.6]]) ink(g, oval(w * x, h * y, w * 0.01, h * 0.025, 0, 2 * Math.PI, 12), 3);

  const bread = lumpy(w * 0.85, h * 0.68, w * 0.065, 0.75, 11);
  fill(g, bread, PAPER);
  hatch(g, bread, 7, PENCIL, 0.3);
  ink(g, bread, 4.5);
  for (const dx of [-0.03, 0, 0.03]) ink(g, [[w * (0.84 + dx), h * 0.58], [w * (0.86 + dx), h * 0.66]], 3, false);
}

function fly(g, x, y, size){
  for (const side of [-1, 1]) ink(g, oval(x + side * size, y - size * 0.9, size, size * 0.6, 0, 2 * Math.PI, 12), 2);
  fill(g, oval(x, y, size * 0.8, size * 0.55, 0, 2 * Math.PI, 12), INK);
}

function drawPlate(g, w, h){
  const cx = w / 2, rimY = h * 0.62, rx = w * 0.46, ry = h * 0.16;
  const foot = [[cx - w * 0.2, h * 0.8], [cx + w * 0.2, h * 0.8], [cx + w * 0.23, h * 0.93], [cx - w * 0.23, h * 0.93]];
  fill(g, foot, PAPER);
  hatch(g, foot, 9);
  ink(g, foot, 5);

  const body = oval(cx, rimY, rx, h * 0.24, 0, Math.PI);
  fill(g, body, PAPER);
  hatch(g, body, 13);
  ink(g, body, 6);

  const rim = oval(cx, rimY, rx, ry);
  const well = oval(cx, rimY + ry * 0.12, rx * 0.74, ry * 0.64);
  fill(g, rim, PAPER);
  fill(g, well, PAPER);
  hatch(g, well, 11, PENCIL, 0.25);
  ink(g, rim, 6);
  ink(g, well, 3);

  const crust = lumpy(cx + w * 0.04, rimY + ry * 0.2, w * 0.25, 0.2, 11);
  fill(g, crust, SAUCE);
  hatch(g, crust, 5, DARK_PENCIL, 0.5);
  ink(g, crust, 2.5);

  for (const [x, y, r] of [[-0.21, -0.03, 0.05], [-0.1, -0.08, 0.058], [-0.15, 0.03, 0.045]]){
    const potato = lumpy(cx + w * x, rimY + h * y, w * r, 0.72, 10);
    fill(g, potato, PAPER);
    hatch(g, potato, 6, DARK_PENCIL, 0.9);
    ink(g, potato, 4);
  }

  const meat = [[0.03, 0.0], [0.07, -0.17], [0.19, -0.22], [0.29, -0.14], [0.28, 0.02], [0.14, 0.05]]
    .map(([x, y]) => [cx + w * x, rimY + h * y]);
  fill(g, meat, PAPER);
  hatch(g, meat, 7, DARK_PENCIL, -0.3);
  ink(g, meat, 4.5);
  ink(g, [[cx + w * 0.09, rimY - h * 0.15], [cx + w * 0.2, rimY - h * 0.18], [cx + w * 0.26, rimY - h * 0.1]], 3, false);

  for (const [x, y] of [[0.12, 0.93], [0.17, 0.96], [0.83, 0.95]]){
    const crumb = lumpy(w * x, h * y, w * 0.014, 0.6, 6);
    fill(g, crumb, PAPER);
    ink(g, crumb, 2.5);
  }

  fly(g, cx + w * 0.02, h * 0.2, w * 0.016);
  fly(g, cx + w * 0.17, h * 0.1, w * 0.013);
}

const SKETCHES = {
  bowl:      { size: [0.38, 0.2],  draw: drawBowl },
  newspaper: { size: [0.72, 0.26], draw: drawNewspaper },
  plate:     { size: [0.46, 0.2],  draw: drawPlate },
};

function sketch([width, height], draw){
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * PX_PER_METER);
  canvas.height = Math.round(height * PX_PER_METER);
  const g = canvas.getContext('2d');
  g.lineCap = g.lineJoin = 'round';
  draw(g, canvas.width, canvas.height);
  return new THREE.CanvasTexture(canvas);
}

const vertexShader = `
varying vec2 vUv;
void main(){
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const fragmentShader = DITHER + `
uniform sampler2D map;
uniform float vis, red;
uniform vec3 paper, redInk;
varying vec2 vUv;
void main(){
  if (vis < 0.999 && vis <= bayer4(gl_FragCoord.xy)) discard;
  vec4 c = texture2D(map, vUv);
  if (c.a < 0.5) discard;
  float dark = 1.0 - dot(c.rgb, vec3(0.299, 0.587, 0.114));
  gl_FragColor = vec4(mix(c.rgb, mix(paper, redInk, clamp(dark * 1.6, 0.0, 1.0)), red), 1.0);
}`;

export function prop(id, vis){
  const sketched = SKETCHES[id];
  if (!sketched) throw new Error('props: unknown prop ' + id);
  const [width, height] = sketched.size;
  const material = new THREE.ShaderMaterial({
    vertexShader, fragmentShader,
    uniforms: {
      map: { value: sketch(sketched.size, sketched.draw) },
      vis, red: { value: 0 },
      paper: { value: new THREE.Color(PAPER_COLOR) }, redInk: { value: new THREE.Color(RED) },
    },
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height).translate(0, height / 2, 0), material);
}
