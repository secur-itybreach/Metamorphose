import { director } from '../scene/Camera.js';
import { say } from '../systems/Texts.js';
import { slam, overhear } from '../systems/Doors.js';
import { skip } from '../systems/Debug.js';
import { openDoor } from '../interactions/openDoor.js';
import { wait } from '../utils.js';
import { inspect } from '../systems/Objects.js';
import { DOOR_GAZE, FREE_GAZE, ROOM_GAZE, fadeToBlack } from './stage.js';
import { inspectAlone } from './alone.js';
import { stackBoxes } from './boxes.js';
import { redEdges } from './outline.js';
import { night, nightFall, lightUp, NIGHT, SUNLIGHT } from './night.js';
import { seamLine, seamCurve, seamBubble } from './seam.js';
import { wideShot, pushToDesk } from './dolly.js';

const shoved = k => 1 - (1 - k) ** 4;

const DESK = {
  title: 'Le bureau',
  body: 'Un métier de représentant de commerce, toujours en route, toujours pressé. Mais il faut tenir : la dette des parents envers le patron n’est pas remboursée, et c’est Gregor qui la porte.',
};
const BOXES = {
  title: 'Les cartons',
  body: 'La famille a pris des locataires, toutes les affaires de la chambre sont stockées ici, la chambre de Gregor devient un débarras.',
};
const VOICE = ['salon', 'Allez tout de suite chercher un serrurier !'];
const DESK_LINE = 'Mon bureau est comme je l’ai laissé hier. Combien de nuits passées à remplir des bons de commande pour le patron. Ce travail m’a épuisé, j’en perds la tête.';

export const sequences = {
  desk: {
    setup: async () => {
      await director.to('lit', 0);
      director.look(FREE_GAZE);
    },
    original: async () => {
      say(DESK_LINE);
      await inspect('desk', DESK);
    },
    seul: async () => {
      say(DESK_LINE);
      await inspectAlone('desk', DESK);
    },
    rouge: async () => {
      redEdges('desk');
      say(DESK_LINE.replace('bureau', '<span class="red">bureau</span>'));
      await inspect('desk', DESK);
    },
  },
  boxes: {
    setup: async () => {
      await stackBoxes();
      await director.to('chambre', 0);
      director.look(ROOM_GAZE);
    },
    original: () => inspect('boxes', BOXES),
  },
  nuit: {
    setup: async () => {
      night();
      await director.to('chambre', 0);
      director.look(ROOM_GAZE);
    },
    original: () => nightFall(NIGHT),
    soleil: async () => lightUp(SUNLIGHT),
  },
  voix: {
    cut: true,
    setup: async () => {
      await director.to('porte-salon', 0);
      director.look();
    },
    original: () => overhear([VOICE]),
    fente: () => overhear([[...VOICE, { line: seamLine }]]),
    courbe: () => overhear([[...VOICE, { line: seamCurve }]]),
    bulle: () => overhear([[...VOICE, { line: seamBubble }]]),
  },
  travelling: {
    setup: wideShot,
    original: pushToDesk,
  },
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
