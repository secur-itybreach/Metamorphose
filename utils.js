export const ease = t => t * t * (3 - 2 * t);
export const clamp01 = t => Math.min(1, Math.max(0, t));
export const clock = () => performance.now() / 1000;
export const wait = s => new Promise(done => setTimeout(done, s * 1000));

export const animate = (s, fn, curve = ease) => new Promise(done => {
  const t0 = clock();
  (function step(){
    const k = s > 0 ? clamp01((clock() - t0) / s) : 1;
    fn(curve(k));
    if (k < 1) requestAnimationFrame(step); else done();
  })();
});

const frameFns = new Set();

export function onFrame(fn){
  frameFns.add(fn);
  return () => frameFns.delete(fn);
}

export const runFrame = () => frameFns.forEach(fn => fn());
