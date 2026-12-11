import { room } from '../scene/Room.js';
import { skip } from '../systems/Debug.js';
import { setSpeed } from '../utils.js';
import { fadeFromBlack } from './stage.js';
import { sequences } from './sequences.js';

const SKIP_KEY = ' ', FAST_KEY = 'f', REPLAY_KEY = 'r', FAST_SPEED = 4;
const HELP = '← → séquence · ↑ ↓ variante · espace : passer · F maintenu : accélérer · R : rejouer';

const params = new URLSearchParams(location.search);
const names = Object.keys(sequences);
const name = names.includes(params.get('s')) ? params.get('s') : names[0];
const { setup, cut, ...takes } = sequences[name] ?? {};
const versions = Object.keys(takes);
const version = versions.includes(params.get('v')) ? params.get('v') : versions[0];

const around = (list, item, step) => list[(list.indexOf(item) + step + list.length) % list.length];
const counted = (list, item) => `${item} ${list.indexOf(item) + 1}/${list.length}`;
const open = (s, v) => location.search = `?s=${encodeURIComponent(s)}${v ? `&v=${encodeURIComponent(v)}` : ''}`;

const moves = {
  ArrowLeft: () => open(around(names, name, -1)),
  ArrowRight: () => open(around(names, name, 1)),
  ArrowUp: () => open(name, around(versions, version, -1)),
  ArrowDown: () => open(name, around(versions, version, 1)),
  [REPLAY_KEY]: () => location.reload(),
};

const hud = document.createElement('div');
hud.className = 'debug';
document.body.append(hud);
let status = name ? `${counted(names, name)} · ${counted(versions, version)}` : 'aucune séquence', fast = false;
const show = () => hud.textContent = `variantes · ${status}${fast ? ` · ×${FAST_SPEED}` : ''} · ${HELP}`;
show();

function setFast(on){
  if (on === fast) return;
  fast = on;
  setSpeed(on ? FAST_SPEED : 1);
  show();
}

addEventListener('keydown', e => {
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (key === FAST_KEY) return setFast(true);
  if (e.repeat) return;
  if (key === SKIP_KEY){ e.preventDefault(); skip(); }
  else if (moves[key] && name){ e.preventDefault(); moves[key](); }
});
addEventListener('keyup', e => { if (e.key.toLowerCase() === FAST_KEY) setFast(false); });
addEventListener('blur', () => setFast(false));

await room.ready;
if (name){
  await setup?.();
  fadeFromBlack(cut ? 0 : 1);
  await takes[version]();
  status += ' · fin';
  show();
}
