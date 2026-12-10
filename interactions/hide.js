import { director } from '../scene/Camera.js';
import { press } from '../systems/Objects.js';

const UNDER_TIME = 1.6, OUT_TIME = 2;
const PEEK = { yaw: 0.5, pitch: 0.15, curve: 1, lag: 0.04 };

const bands = ['top', 'bottom'].map(side => {
  const el = document.createElement('div');
  el.className = 'band ' + side;
  document.body.append(el);
  return el;
});
const letterbox = on => bands.forEach(el => el.classList.toggle('on', on));

let gazeBefore = null;

export async function hide(){
  await press('sofa');
  gazeBefore = { ...director.gaze };
  director.look(PEEK);
  letterbox(true);
  await director.to('canape', UNDER_TIME);
}

export async function comeOut(){
  letterbox(false);
  if (gazeBefore) director.look(gazeBefore);
  await director.to('chambre', OUT_TIME);
}
