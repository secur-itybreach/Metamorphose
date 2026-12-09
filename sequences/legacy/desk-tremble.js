/* Test 1: the desk's outline trembles, like a hand-drawn line that won't settle.
   Hover: trembles a little more, pointer cursor. Click: an info card opens next to it.
   Click anywhere else: the card closes and the object, now read, stops trembling.
   Open with: index.html?seq=desk-tremble */
import { currentRoom, pick, onFrame } from '../main.js';
import { makeCard, openCard, pin, topOf } from '../ui.js';

const AMP       = 0.004;   // m: how far each point wanders (4 mm)
const AMP_HOVER = 0.007;   // m: same, with the mouse on it
const WOBBLE    = 1.6;     // how fast the line wobbles (higher = more nervous)

// objects that tremble until they're read. Add more { id, title, body } here (id = name in Room.js)
const INFO = [
  {
    id: 'desk',
    title: 'Le bureau',
    body: 'Les échantillons de tissu sont encore étalés dessus, prêts pour la tournée. Depuis cinq ans, Gregor voyage pour la maison de commerce : des trains à l’aube, des hôtels froids, des clients qui ne le connaissent pas. Ce matin, le train de cinq heures est parti sans lui.',
  },
];

const room = currentRoom();
const items = INFO.map(info => {
  const obj = room.objects[info.id];
  // ink version: every outline, with a copy of its original points and a random phase per coordinate
  // drawing version: every picture, with its original position and a random phase per axis
  const lines = [], pics = [];
  obj.traverse(o => {
    if (o.userData.drawing) pics.push({ mesh: o, base: o.position.clone(), rot: o.rotation.z, phase: [0, 1, 2, 3].map(() => Math.random() * 100) });
    if (!o.isLineSegments) return;
    const pos = o.geometry.attributes.position;
    lines.push({ pos, base: pos.array.slice(), phase: pos.array.map(() => Math.random() * 100) });
  });
  return { info, obj, lines, pics, amp: AMP, read: false, still: false };
});

// smooth wobble: two slow sine waves, different for every point
const wobble = (t, p) => 0.5 * (Math.sin(t * WOBBLE + p) + Math.sin(t * WOBBLE * 1.7 + p * 1.3));

function tremble(item, t){
  for (const { pos, base, phase } of item.lines){
    const a = pos.array;
    for (let i = 0; i < a.length; i++) a[i] = base[i] + item.amp * wobble(t, phase[i]);
    pos.needsUpdate = true;
  }
  // pictures can't bend, so the whole sheet shivers: tiny shift + tiny turn
  for (const { mesh, base, rot, phase } of item.pics){
    mesh.position.set(base.x + item.amp * wobble(t, phase[0]), base.y + item.amp * wobble(t, phase[1]), base.z + item.amp * wobble(t, phase[2]));
    mesh.rotation.z = rot + item.amp * 1.5 * wobble(t, phase[3]);
  }
}

/* ---------- hover + click ---------- */
const card = makeCard();
let hovered = null, open = null, anchor = null;
const itemAt = e => { const o = pick(e, items.map(i => i.obj)); return items.find(i => i.obj === o) || null; };

addEventListener('pointermove', e => {
  hovered = itemAt(e);
  document.body.style.cursor = hovered ? 'pointer' : '';
});

addEventListener('click', e => {
  if (e.target.closest('.card')) return;                    // clicking the card itself keeps it open
  if (open){ open.read = true; card.hidden = true; open = null; }   // closing the card = it's been read
  const item = itemAt(e);
  if (item){ open = item; anchor = topOf(item.obj); openCard(card, item.info); }
});

/* ---------- every frame ---------- */
onFrame(() => {
  const t = performance.now() / 1000;
  for (const item of items){
    if (item.still) continue;
    const target = item.read ? 0 : item === hovered ? AMP_HOVER : AMP;
    item.amp += (target - item.amp) * 0.08;
    tremble(item, t);
    if (item.read && item.amp < 0.0001){ item.amp = 0; tremble(item, t); item.still = true; }   // settled for good
  }
  if (open) pin(card, anchor);   // stays attached when the window resizes
});
