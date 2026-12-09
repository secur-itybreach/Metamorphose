import { camera, room } from './main.js';
import { CameraDirector } from './camera.js';
import { Narration } from './narration.js';
import { Doors } from './doors.js';
import { wait } from './fx.js';
import { inspect } from './interactions/inspect.js';
import { knock } from './interactions/knock.js';
import { ring } from './interactions/ring.js';
import { overhear } from './interactions/overhear.js';
import { getUp } from './interactions/getUp.js';
import { openDoor } from './interactions/openDoor.js';

const FREE_GAZE = { yaw: 1.7, pitch: 0.5, curve: 1.5, lag: 0.04 };
const DOOR_GAZE = { yaw: 0.8, pitch: 0.3, curve: 1.5, lag: 0.04 };
const SHOVE_TIME = 1.6;
const shoved = k => 1 - (1 - k) ** 4;

const director = new CameraDirector(camera);
const narration = new Narration();
const doors = new Doors();

const say = html => narration.say(html);

async function lookAroundFromBed(){
  if (director.view !== 'lit') await director.to('lit', 0);
  director.look(FREE_GAZE);
}

async function wakeUp(){
  director.to('lit-plafond', 0);
  const opening = Promise.all([
    narration.fadeFromBlack(3),
    wait(1).then(() => director.to('lit', 4)),
  ]);
  await wait(3.5);
  await say('Qu’est-ce qui m’est arrivé ? Ce dos, dur comme une carapace. Ce ventre brun, bombé. Et toutes ces petites pattes qui s’agitent sans que je puisse les arrêter.');
  await opening;
}

async function objects(){
  await lookAroundFromBed();

  say('Mon bureau est comme je l’ai laissé hier. Combien de nuits passées à remplir des bons de commande pour le patron. Ce travail m’a épuisé, j’en perds la tête.');
  await inspect(director, 'desk', {
    title: 'Le bureau',
    body: 'Un métier de représentant de commerce, toujours en route, toujours pressé. Mais il faut tenir : la dette des parents envers le patron n’est pas remboursée, et c’est Gregor qui la porte.',
  });

  say('Il fait déjà jour dehors…');
  await inspect(director, 'window', {
    title: 'La fenêtre',
    body: 'Une brume matinale qui n’inspire pas vraiment d’allégresse ou de confiance, mais il faut sortir pour aller prendre le train. Le fondé de pouvoir guette la moindre faute et viendra lui-même demander des comptes au moindre retard.',
  });

  say('Quel travail fatigant. Bon, quelle heure est-il ?');
  await inspect(director, 'clock', {
    title: 'La pendule',
    body: 'Il est six heures et demie, le réveil aurait dû sonner à quatre heures. Le train est parti à cinq heures et Gregor ne s’est pas réveillé, lui qui n’a jamais été absent. Le patron ne va pas être content du tout de ce retard.',
  });

  await say('Je pourrais me faire porter malade, mais c’est si inhabituel que le patron viendrait sûrement faire des reproches à mes parents !');
}

async function voices(){
  await lookAroundFromBed();

  await knock(doors, 'antichambre', 'Gregor, tu ne voulais pas prendre ton train ?');
  await knock(doors, 'salon', 'Gregor, qu’est-ce qui se passe ?');
  await knock(doors, 'grete', 'Gregor ? Tu ne te sens pas bien ? Tu as besoin de quelque chose ?');

  await say('Je devrais me lever, mais je n’arrive pas à me tourner sur le côté. Je retombe toujours sur le dos.');

  await ring(doors, 'salon', 'Bonjour, monsieur le fondé de pouvoir.', {
    onRemind: count => { if (count === 1) say('Quelqu’un a sonné, je me demande qui c’est.'); },
  });
  await overhear(doors, [
    ['salon', 'Où est M. Samsa ? Il devait prendre le train de cinq heures.'],
  ]);
  await knock(doors, 'salon', 'Monsieur Samsa, que se passe-t-il donc ? Vous manquez à vos obligations professionnelles de façon inouïe et causez de graves soucis à vos parents. Il est grand temps de vous lever et de fournir une explication claire.');
}

async function standUp(){
  director.look();
  say('Il faut absolument que je me lève !');
  await getUp(director);
  await wait(0.8);
}

async function livingRoomDoor(){
  director.look();
  await director.to('porte-salon', 3);
  director.look(DOOR_GAZE);

  await overhear(doors, [
    ['antichambre', 'Mon Dieu, il est peut-être gravement malade, et nous sommes là à le tourmenter. Grete ! Grete !'],
    ['grete', 'Maman ?'],
    ['antichambre', 'Tu vas tout de suite aller chercher le médecin. Gregor est malade. Vite, le médecin. Est-ce que tu as entendu Gregor parler à l’instant ? — C’était une voix d’animal.'],
    ['salon', 'Allez tout de suite chercher un serrurier !'],
  ]);

  say('Je dois absolument ouvrir cette porte.');
  await openDoor(doors, 'salon', { onGrab: grabbing => director.holdGaze(grabbing) });

  await narration.reactions([
    'OH !',
    'MON DIEU !',
    'Qu’est-ce que c’est ?',
    'Je m’en vais !',
    'Gregor ?!',
    'Au secours, au nom du ciel, au secours !',
    'Recule ! Recule ! Rentre dans ta chambre !',
    'Je n’hésiterai pas à frapper si tu ne rentres pas !',
  ]);

  director.look();
  await Promise.all([director.to('face', SHOVE_TIME, { ease: shoved }), doors.slam('salon')]);

  await say('Ils m’ont vu. Et ils ont eu peur de moi. Mon père n’a même pas essayé de comprendre. Il m’a juste repoussé.');
  await narration.fadeToBlack();
}

const chapters = [wakeUp, objects, voices, standUp, livingRoomDoor];

async function play(){
  const from = new URLSearchParams(location.search).get('from');
  const first = Math.max(0, chapters.findIndex(chapter => chapter.name === from));
  narration.start({ black: true });
  await room.ready;
  director.start();
  doors.start();
  if (first > 0) narration.fadeFromBlack(1);
  for (const chapter of chapters.slice(first)) await chapter();
}

play();
