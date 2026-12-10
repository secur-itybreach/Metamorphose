import { room } from '../scene/Room.js';
import { director } from '../scene/Camera.js';
import { voiceAt } from '../systems/Texts.js';
import { animate } from '../utils.js';

const OPEN = 1.25, RISE_TIME = 2.5, OUT_TIME = 5, CLOSE_TIME = 2.2;
const easeIn = k => k * k, easeOut = k => 1 - (1 - k) ** 2;

const swing = opening => room.outside.casements.forEach(({ hinge, side }) => hinge.rotation.y = side * opening);

export async function leave(){
  swing(OPEN);
  room.outside.group.visible = true;
  director.cutaway = false;
  director.look();
  await director.to('fenetre', RISE_TIME, { ease: easeIn });
  await director.to('face', OUT_TIME, { ease: easeOut });
}

export async function fromWindow(lines){
  for (const html of lines) await voiceAt(room.outside.above, html);
}

export const closeWindow = () => animate(CLOSE_TIME, k => swing(OPEN * (1 - k)));
