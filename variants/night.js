import * as THREE from 'three';
import { room } from '../scene/Room.js';
import { ROOM } from '../config.js';
import { BACK, FRONT, HW, HL, pxRoom } from '../scene/walls.js';
import { animate } from '../utils.js';

const DARK = 0.3, MID = 0.3, LIT = 0.7, FACING_FROM = 0.2, FACING_TO = 1;
const MOON = 1, MOON_SLANT = [0, 0.74], SOFT = 0.01, SPREAD = 0.012, BAR = 0.025, BAR_SHADE = 0.85;
const SUN_BASE = 0.2, SUN = 1.15, SUN_SLANT = [0.1, 0.8], SUN_WINDOW = 1;
const SUN_AREA = 2, SUN_REACH = 40, SUN_BOUNCE = 0.12, SUN_CORNER = 0.35, CORNER_REACH = 0.6, WINDOW_SAMPLES = 1;
const DAY = 1, MOON_FROM = [0, 1.6], FALL_TIME = 6, MOON_FADE = 0.4;
const WINDOW_GLASS = [1165, 470, 1722, 1008], WINDOW_SPLIT = 1432;

export const NIGHT = { dark: DARK, mid: MID, lit: LIT, fill: 0, area: 0, bounce: 0, corner: 0, patch: MOON, slant: MOON_SLANT };
export const SUNLIGHT = { dark: SUN_BASE, mid: SUN_BASE, lit: SUN_BASE, fill: 0, area: SUN_AREA, bounce: SUN_BOUNCE, corner: SUN_CORNER, patch: SUN, slant: SUN_SLANT, window: SUN_WINDOW };
const START = { dark: DAY, mid: DAY, lit: DAY, fill: 0, area: 0, bounce: 0, corner: 0, slant: MOON_FROM };

const [[X0, Y1], [X1, Y0]] = [pxRoom(BACK, WINDOW_GLASS[0], WINDOW_GLASS[1]), pxRoom(BACK, WINDOW_GLASS[2], WINDOW_GLASS[3])];
const [SPLIT] = pxRoom(BACK, WINDOW_SPLIT, 0);
const WINDOW_AREA = Math.abs(X1 - X0) * Math.abs(Y1 - Y0);
const glsl = x => x.toFixed(4);
const inside = (v, lo, hi) => `(smoothstep(${lo} - s, ${lo} + s, ${v}) * (1.0 - smoothstep(${hi} - s, ${hi} + s, ${v})))`;
const lerp = (a, b, k) => a + (b - a) * k;

const uniforms = {
  nightDark: { value: DAY }, nightMid: { value: DAY }, nightLit: { value: DAY }, nightFill: { value: 0 },
  nightArea: { value: 0 }, nightBounce: { value: 0 }, nightCorner: { value: 0 },
  nightPatch: { value: MOON }, nightMoon: { value: 0 }, nightSlant: { value: new THREE.Vector2(...MOON_FROM) },
};
const DECLARE = 'uniform float nightDark, nightMid, nightLit, nightFill, nightArea, nightBounce, nightCorner, nightPatch, nightMoon;\nuniform vec2 nightSlant;\n';
const n = WINDOW_SAMPLES;

const BY_FACING = `
  vec3 nightNormal = normalize(cross(dFdx(vRoom), dFdy(vRoom)));
  float facing = dot(nightNormal, vec3(0.0, 0.0, -1.0));
  float light = mix(nightDark, nightLit, smoothstep(${glsl(FACING_FROM)}, ${glsl(FACING_TO)}, facing));
  #ifdef NIGHT_SOURCE
  if (abs(NIGHT_SOURCE - ${glsl(FRONT)}) < 0.5) light = nightMid;
  #endif

  vec3 ray = normalize(vec3(nightSlant, -1.0));
  light += nightFill * max(dot(nightNormal, ray), 0.0);

  if (nightArea > 0.0){
    float windowSeen = 0.0;
    for (int i = 0; i < ${n}; i++) for (int j = 0; j < ${n}; j++){
      vec3 q = vec3(mix(${glsl(X0)}, ${glsl(X1)}, (float(i) + 0.5) / ${glsl(n)}), mix(${glsl(Y0)}, ${glsl(Y1)}, (float(j) + 0.5) / ${glsl(n)}), ${glsl(-HL)});
      vec3 d = q - vRoom;
      float r2 = max(dot(d, d), 0.01);
      vec3 l = d * inversesqrt(r2);
      windowSeen += max(dot(nightNormal, l), 0.0) * max(-l.z, 0.0) / r2;
    }
    windowSeen *= ${glsl(WINDOW_AREA / (n * n * Math.PI))};
    light += nightArea * (1.0 - exp(-${glsl(SUN_REACH)} * windowSeen));
  }

  light += nightBounce * (0.5 - 0.5 * nightNormal.y);

  vec3 nearLo = vRoom - vec3(${glsl(-HW)}, 0.0, ${glsl(-HL)}), nearHi = vec3(${glsl(HW)}, ${glsl(ROOM.H)}, ${glsl(HL)}) - vRoom;
  vec3 across = 1.0 - abs(nightNormal);
  vec3 closeLo = 1.0 - smoothstep(0.0, ${glsl(CORNER_REACH)}, nearLo), closeHi = 1.0 - smoothstep(0.0, ${glsl(CORNER_REACH)}, nearHi);
  vec3 shade = (1.0 - nightCorner * across * closeLo) * (1.0 - nightCorner * across * closeHi);
  light *= shade.x * shade.y * shade.z;
  float t = (${glsl(-HL)} - vRoom.z) / ray.z;
  vec3 hit = vRoom + ray * t;
  float s = ${glsl(SOFT)} + ${glsl(SPREAD)} * t;
  float glass = ${inside('hit.x', glsl(Math.min(X0, X1)), glsl(Math.max(X0, X1)))} * ${inside('hit.y', glsl(Y0), glsl(Y1))};
  float bar = 1.0 - smoothstep(${glsl(BAR)} - s, ${glsl(BAR)} + s, abs(hit.x - ${glsl(SPLIT)}));
  float moon = glass * (1.0 - bar * ${glsl(BAR_SHADE)}) * step(0.0, t) * smoothstep(0.0, 0.3, dot(nightNormal, ray));
  gl_FragColor.rgb *= mix(light, nightPatch, moon * nightMoon);
`;
const FLAT = `
  gl_FragColor.rgb *= nightDark;
`;

const unlit = [];

function darken(material){
  if (material.isShaderMaterial){
    const source = material.fragmentShader, end = source.lastIndexOf('}');
    const lighting = source.includes('vRoom') ? `{${BY_FACING}}` : FLAT;
    const photo = source.includes('uniform float src;') ? 'src' : source.includes('uniform float from') ? 'from' : null;
    if (photo) material.defines = { ...material.defines, NIGHT_SOURCE: photo };
    material.fragmentShader = DECLARE + source.slice(0, end) + lighting + source.slice(end);
    Object.assign(material.uniforms, uniforms);
    material.needsUpdate = true;
  }
  else if (material.color) unlit.push({ material, day: material.color.clone() });
}

function setLight(look, k){
  uniforms.nightDark.value = lerp(START.dark, look.dark, k);
  uniforms.nightMid.value = lerp(START.mid, look.mid, k);
  uniforms.nightLit.value = lerp(START.lit, look.lit, k);
  uniforms.nightFill.value = lerp(START.fill, look.fill, k);
  uniforms.nightArea.value = lerp(START.area, look.area, k);
  uniforms.nightBounce.value = lerp(START.bounce, look.bounce, k);
  uniforms.nightCorner.value = lerp(START.corner, look.corner, k);
  uniforms.nightPatch.value = look.patch;
  uniforms.nightMoon.value = (look.window ?? 1) * Math.min(1, k / MOON_FADE);
  uniforms.nightSlant.value.set(lerp(START.slant[0], look.slant[0], k), lerp(START.slant[1], look.slant[1], k));
  for (const { material, day } of unlit) material.color.copy(day).multiplyScalar(uniforms.nightDark.value);
}

export function night(look = NIGHT, k = 0){
  const done = new Set();
  room.group.traverse(o => [o.material].flat().forEach(material => {
    if (!material || done.has(material)) return;
    done.add(material);
    darken(material);
  }));
  setLight(look, k);
}

export const lightUp = look => setLight(look, 1);

export const nightFall = (look = NIGHT, duration = FALL_TIME) => animate(duration, k => setLight(look, k));
