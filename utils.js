export const ease = t => t * t * (3 - 2 * t);
export const clamp01 = t => Math.min(1, Math.max(0, t));

let speed = 1, realAt = performance.now(), elapsed = realAt;

export function clock(){
  const now = performance.now();
  elapsed += (now - realAt) * speed;
  realAt = now;
  return elapsed / 1000;
}

export function setSpeed(s){
  clock();
  speed = s;
}

const MAX_STEP = 0.1;
const frameFns = new Set();
let lastFrame = clock();

export function onFrame(fn){
  frameFns.add(fn);
  return () => frameFns.delete(fn);
}

export function runFrame(){
  const now = clock(), dt = Math.min(MAX_STEP, now - lastFrame);
  lastFrame = now;
  frameFns.forEach(fn => fn(dt, now));
}

export const wait = s => new Promise(done => {
  const end = clock() + s;
  const off = onFrame((dt, now) => {
    if (now < end) return;
    off();
    done();
  });
});

export const animate = (s, fn, curve = ease) => new Promise(done => {
  const t0 = clock();
  const off = onFrame((dt, now) => {
    const k = s > 0 ? clamp01((now - t0) / s) : 1;
    fn(curve(k));
    if (k === 1){ off(); done(); }
  });
});
