/* Test 3: the room draws itself as Gregor notices it.
   All furniture starts faded and blurry (the walls stay fully inked). A scripted subtitle plays;
   each line can bring one object up to full ink. Click or space = next line (or wait for the delay).
   Open with: index.html?seq=notice-room */
import { currentRoom, controls, onFrame } from '../main.js';
import { say, hideSubtitle } from '../ui.js';
import { makeFadeable, setLook, ease, clamp01 } from '../fx.js';

const FADED = 0.15;    // opacity of what hasn't been noticed yet
const BLUR  = 0.025;   // m: how far the ghost lines drift on a faded object
const START = 1.5;     // s before the first line

// reveal = object name in Room.js (or null) · delay = seconds before moving on by itself
const SCRIPT = [
  { text: 'Le lit. Mon lit. Il me semble immense.', reveal: 'bed',  delay: 4 },
  { text: 'Et là-bas, le canapé.',                  reveal: 'sofa', delay: 4 },
];

const FURNITURE = ['bed', 'chest', 'clock', 'desk', 'frame', 'sofa'];
const room = currentRoom();

/* ---------- fade everything ---------- */
const ink = {};   // per object: 0 = faded + blurry → 1 = fully drawn
const apply = name => setLook(room.objects[name], FADED + (1 - FADED) * ink[name], BLUR * (1 - ink[name]));
for (const name of FURNITURE){ makeFadeable(room.objects[name]); ink[name] = 0; apply(name); }

/* ---------- reveal: ease one object up to full ink over `duration` seconds ---------- */
const tweens = [];
export function revealObject(name, duration = 1.5){
  tweens.push({ name, from: ink[name], t0: performance.now(), duration });
}

onFrame(() => {
  for (let i = tweens.length - 1; i >= 0; i--){
    const tw = tweens[i];
    const k = clamp01((performance.now() - tw.t0) / 1000 / tw.duration);
    ink[tw.name] = tw.from + (1 - tw.from) * ease(k);
    apply(tw.name);
    if (k === 1) tweens.splice(i, 1);
  }
});

/* ---------- script player ---------- */
let line = -1, timer;
const playing = () => line >= 0 && line < SCRIPT.length;

function next(){
  clearTimeout(timer);
  line++;
  if (line >= SCRIPT.length){ hideSubtitle(); controls.doors = true; return; }   // done
  const { text, reveal, delay } = SCRIPT[line];
  say(text);
  if (reveal) revealObject(reveal);
  timer = setTimeout(next, delay * 1000);
}

controls.doors = false;                 // clicks advance the script, they don't open doors
setTimeout(next, START * 1000);
addEventListener('click', () => { if (playing()) next(); });
addEventListener('keydown', e => { if (e.code === 'Space' && playing()){ e.preventDefault(); next(); } });
