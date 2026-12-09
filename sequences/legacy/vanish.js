/* Test 7: everything goes except the sofa and the doors.
   Space: the next object fades to 0.15 and smears; the ones before it fade out completely.
   One extra press after the last object clears it too. R: reset.
   Open with: index.html?seq=vanish */
import { currentRoom, onFrame } from '../main.js';
import { makeFadeable, setLook } from '../fx.js';

const ORDER  = ['frame', 'clock', 'chest', 'desk', 'bed'];   // reorder freely (names from Room.js)
const COPIES = 5;      // ghost outlines per line (the fake blur)
const SPEED  = 0.04;   // 0..1 per frame, how fast objects change (lower = slower)

// look per level: 0 = untouched, 1 = leaving now, 2 = gone
const LEVELS = [
  { opacity: 1,    spread: 0 },
  { opacity: 0.15, spread: 0.02 },   // m: ghost lines drift 2 cm
  { opacity: 0,    spread: 0.07 },   // …and keep smearing as they disappear
];

const room = currentRoom();
const items = ORDER.map(name => {
  const obj = room.objects[name];
  makeFadeable(obj, COPIES);
  return { obj, opacity: 1, spread: 0 };
});

let stage = 0;   // number of presses
addEventListener('keydown', e => {
  if (e.code === 'Space'){ e.preventDefault(); stage = Math.min(stage + 1, ORDER.length + 1); }
  if (e.key.toLowerCase() === 'r') stage = 0;
});

onFrame(() => {
  items.forEach((it, i) => {
    const target = LEVELS[Math.max(0, Math.min(2, stage - i))];   // press i+1 starts object i, press i+2 removes it
    it.opacity += (target.opacity - it.opacity) * SPEED;
    it.spread  += (target.spread  - it.spread)  * SPEED;
    setLook(it.obj, it.opacity, it.spread);
  });
});
