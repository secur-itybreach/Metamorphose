import { room } from '../scene/Room.js';

const LINE = 2.5;

const FILL = /col = mix\(col, mix\(paper, redInk, [^;]*\), red\);/;
const EDGES = `col = mix(col, redInk, red * (1.0 - smoothstep(${(LINE - 1).toFixed(1)}, ${LINE.toFixed(1)}, m / max(fwidth(m), 1e-5))));`;

export function redEdges(id){
  room.objects[id].traverse(o => {
    const material = o.material;
    if (!material?.uniforms?.red || !FILL.test(material.fragmentShader)) return;
    material.fragmentShader = material.fragmentShader.replace(FILL, EDGES);
    material.needsUpdate = true;
  });
}
