import { director } from '../scene/Camera.js';
import { say } from '../systems/Texts.js';
import { slam } from '../systems/Doors.js';
import { skip } from '../systems/Debug.js';
import { openDoor } from '../interactions/openDoor.js';
import { wait } from '../utils.js';
import { DOOR_GAZE, fadeToBlack } from './stage.js';

const shoved = k => 1 - (1 - k) ** 4;

export const sequences = {
  shove: {
    setup: async () => {
      await director.to('porte-salon', 0);
      director.look(DOOR_GAZE);
      const opening = openDoor('salon');
      skip();
      await opening;
    },
    original: async () => {
      director.look();
      await Promise.all([director.to('face', 1.6, { ease: shoved }), slam('salon')]);
      await say('Ils m’ont vu. Et ils ont eu peur de moi. Mon père n’a même pas essayé de comprendre. Il m’a juste repoussé.');
      await fadeToBlack(2.5);
    },
    lent: async () => {
      director.look();
      await Promise.all([director.to('face', 3.2, { ease: shoved }), slam('salon')]);
      await wait(1.2);
      await say('Ils m’ont vu. Et ils ont eu peur de moi. Mon père n’a même pas essayé de comprendre. Il m’a juste repoussé.');
      await fadeToBlack(4);
    },
  },
};
