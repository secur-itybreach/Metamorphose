/* Test 2: Gregor's inner voice. After 2 s a subtitle is typed out about the desk.
   The desk is clickable: a card about his job opens, and the subtitle fades out.
   Open with: index.html?seq=desk-voice */
import { currentRoom, pick, onFrame } from '../main.js';
import { makeCard, openCard, pin, topOf, say, hideSubtitle } from '../ui.js';

const HIGHLIGHT_KEYWORDS = true;   // true: "bureau" and the desk's lines in red · false: both ink black
const KEYWORD_COLOR = HIGHLIGHT_KEYWORDS ? '#b3261e' : '#141414';   // read by the subtitle AND the desk

const VOICE = `Ce <span class="kw" style="color:${KEYWORD_COLOR}">bureau</span>… combien de nuits passées à remplir des bons de commande pour le patron.`;
const JOB = {
  id: 'desk',
  title: 'Le métier',
  body: 'Debout à quatre heures pour le train de cinq heures, toujours en route, toujours pressé. Le fondé de pouvoir guette la moindre faute et viendra lui-même demander des comptes au moindre retard. Mais il faut tenir : la dette des parents envers le patron n’est pas remboursée, et c’est Gregor qui la porte.',
};

/* ---------- the desk: its own (cloned) line material, so only the desk changes colour ---------- */
const desk = currentRoom().objects.desk;
let deskInk = null;
desk.traverse(o => {
  if (o.userData.drawing && HIGHLIGHT_KEYWORDS){            // drawing version: tint the pencil pictures red
    o.material = o.material.clone();
    o.material.color.set(KEYWORD_COLOR);
  }
  if (!o.isLineSegments) return;
  deskInk = deskInk || o.material.clone();
  o.material = deskInk;
});
deskInk.color.set(KEYWORD_COLOR);

/* ---------- voice ---------- */
setTimeout(() => say(VOICE), 2000);

/* ---------- hover + click ---------- */
const card = makeCard();
const anchor = topOf(desk);
let clicked = false;

addEventListener('pointermove', e => {
  document.body.style.cursor = pick(e, [desk]) ? 'pointer' : '';
});

addEventListener('click', e => {
  if (e.target.closest('.card')) return;   // clicking the card itself keeps it open
  card.hidden = true;                      // any other click closes it…
  if (!pick(e, [desk])) return;
  openCard(card, JOB);                     // …except on the desk, which (re)opens it
  if (!clicked){ clicked = true; hideSubtitle(); }
});

onFrame(() => { if (!card.hidden) pin(card, anchor); });
