import { room } from './scene/Room.js';
import { director } from './scene/Camera.js';
import { say, reactions } from './systems/Texts.js';
import { knock, overhear, overheard, slam, shut, visit, play, openOnBlack, hush } from './systems/Doors.js';
import { inspect, appear, vanish } from './systems/Objects.js';
import { inChapter } from './systems/Debug.js';
import { getUp } from './interactions/getUp.js';
import { openDoor } from './interactions/openDoor.js';
import { hide, comeOut } from './interactions/hide.js';
import { climb } from './interactions/climb.js';
import { saveOne } from './interactions/saveOne.js';
import { leave, fromWindow, closeWindow } from './interactions/leave.js';
import { wait, animate } from './utils.js';

const FREE_GAZE = { yaw: 1.7, pitch: 0.5, curve: 1.5, lag: 0.04 };
const DOOR_GAZE = { yaw: 0.8, pitch: 0.3, curve: 1.5, lag: 0.04 };
const LOOK_AROUND = { ...DOOR_GAZE, yaw: Math.PI };
const ROOM_GAZE = { yaw: 1.9, pitch: 0.45, curve: 1.5, lag: 0.04 };
const CEILING_GAZE = { yaw: 1.3, pitch: 0.5, curve: 1.5, lag: 0.04 };
const SHOVE_TIME = 1.6;
const shoved = k => 1 - (1 - k) ** 4;
const SCENE_FADE = 2.5, PAUSE = 1.5, TURN_TIME = 1.4, GRETE_STAY = 3.5, CLIMB_DOWN_TIME = 3;
const TO_DOOR_TIME = 3, BACK_TO_ROOM_TIME = 3, END_FADE = 4;
const MOVED_OUT = ['chest', 'clock', 'desk', 'frame'];

let kept = null;

const blackout = document.querySelector('.overlay');
const fadeFromBlack = duration => animate(duration, k => blackout.style.opacity = 1 - k, k => k);
const fadeToBlack = async duration => {
  await animate(duration, k => blackout.style.opacity = k);
  hush();
};

async function enterRoom(){
  director.to('chambre', 0);
  director.look(ROOM_GAZE);
  await fadeFromBlack(SCENE_FADE);
}

async function inRoom(){
  if (director.view !== 'chambre') await director.to('chambre', 0);
  director.look(ROOM_GAZE);
}

function lastDays(){
  vanish('bowl');
  vanish('newspaper');
  appear('plate');
  shut('antichambre');
  if (!kept) MOVED_OUT.forEach(id => vanish(id));
}

async function lookAroundFromBed(){
  if (director.view !== 'lit') await director.to('lit', 0);
  director.look(FREE_GAZE);
}

async function wakeUp(){
  director.to('lit-plafond', 0);
  const opening = Promise.all([
    fadeFromBlack(3),
    wait(1).then(() => director.to('lit', 4)),
  ]);
  await wait(3.5);
  await say('Qu’est-ce qui m’est arrivé ? Ce dos, dur comme une carapace. Ce ventre brun, bombé. Et toutes ces petites pattes qui s’agitent sans que je puisse les arrêter.');
  await opening;
}

async function objects(){
  await lookAroundFromBed();

  say('Mon bureau est comme je l’ai laissé hier. Combien de nuits passées à remplir des bons de commande pour le patron. Ce travail m’a épuisé, j’en perds la tête.');
  await inspect('desk', {
    title: 'Le bureau',
    body: 'Un métier de représentant de commerce, toujours en route, toujours pressé. Mais il faut tenir : la dette des parents envers le patron n’est pas remboursée, et c’est Gregor qui la porte.',
  });

  say('Il fait déjà jour dehors…');
  await inspect('window', {
    title: 'La fenêtre',
    body: 'Une brume matinale qui n’inspire pas vraiment d’allégresse ou de confiance, mais il faut sortir pour aller prendre le train. Le fondé de pouvoir guette la moindre faute et viendra lui-même demander des comptes au moindre retard.',
  });

  say('Quel travail fatigant. Bon, quelle heure est-il ?');
  await inspect('clock', {
    title: 'La pendule',
    body: 'Il est six heures et demie, le réveil aurait dû sonner à quatre heures. Le train est parti à cinq heures et Gregor ne s’est pas réveillé, lui qui n’a jamais été absent. Le patron ne va pas être content du tout de ce retard.',
  });

  await say('Je pourrais me faire porter malade, mais c’est si inhabituel que le patron viendrait sûrement faire des reproches à mes parents !');
}

async function voices(){
  await lookAroundFromBed();

  await knock('antichambre', 'Gregor, tu ne voulais pas prendre ton train ?');
  await knock('salon', 'Gregor, qu’est-ce qui se passe ?');
  await knock('grete', 'Gregor ? Tu ne te sens pas bien ? Tu as besoin de quelque chose ?');

  await say('Je devrais me lever, mais je n’arrive pas à me tourner sur le côté. Je retombe toujours sur le dos.');

  await overhear([
    ['salon', 'Bonjour, monsieur le fondé de pouvoir.', { ring: true, remind: 'Quelqu’un a sonné, je me demande qui c’est.' }],
    ['salon', 'Où est M. Samsa ? Il devait prendre le train de cinq heures.'],
  ]);
  await knock('salon', 'Monsieur Samsa, que se passe-t-il donc ? Vous manquez à vos obligations professionnelles de façon inouïe et causez de graves soucis à vos parents. Il est grand temps de vous lever et de fournir une explication claire.');
}

async function standUp(){
  director.look();
  say('Il faut absolument que je me lève !');
  await getUp();
  await wait(0.8);
}

async function livingRoomDoor(){
  director.look();
  await director.to('porte-salon', 3);
  director.look(LOOK_AROUND);

  await overhear([
    ['antichambre', 'Mon Dieu, il est peut-être gravement malade, et nous sommes là à le tourmenter. Grete ! Grete !'],
    ['grete', 'Maman ?'],
    ['antichambre', 'Tu vas tout de suite aller chercher le médecin. Gregor est malade. Vite, le médecin. Est-ce que tu as entendu Gregor parler à l’instant ? — C’était une voix d’animal.'],
    ['salon', 'Allez tout de suite chercher un serrurier !'],
  ]);

  director.look(DOOR_GAZE);
  say('Je dois absolument ouvrir cette porte.');
  await openDoor('salon');

  await reactions([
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
  await Promise.all([director.to('face', SHOVE_TIME, { ease: shoved }), slam('salon')]);

  await say('Ils m’ont vu. Et ils ont eu peur de moi. Mon père n’a même pas essayé de comprendre. Il m’a juste repoussé.');
  await fadeToBlack(2.5);
}

async function milk(){
  appear('bowl');
  await enterRoom();

  say('Ça sent la nourriture, près de la porte…');
  await inspect('bowl', {
    title: 'L’écuelle',
    body: 'Une écuelle de lait sucré avec des morceaux de pain blanc. C’était la boisson préférée de Gregor : Grete s’en est souvenue. Mais Gregor ne mangera pas.',
  });
  await say('Je ne peux plus. Ça me dégoûte.');

  await overhear([
    ['salon', 'Il nous reste un petit capital de l’ancienne affaire. Et l’argent que Gregor rapportait, on ne l’a pas tout dépensé.'],
    ['salon', 'Mais ça ne suffira pas. Un an, deux peut-être. Après, il faudra travailler.'],
  ]);
  await say('Depuis cinq ans, c’est moi qui fais vivre la maison. Je voulais rembourser la dette de mon père mais maintenant, je ne suis plus qu’une bouche à nourrir.');
  await fadeToBlack(SCENE_FADE);
}

async function hiding(){
  appear('bowl');
  vanish('newspaper');
  await enterRoom();

  await knock('antichambre');
  await say('Quelqu’un va rentrer, il faut que je me cache !');
  await wait(PAUSE);
  director.to('vers-canape', TURN_TIME);
  say('Peut-être sous le canapé ?');
  await hide();

  await visit('antichambre', GRETE_STAY);
  vanish('bowl');
  appear('newspaper');
  await say('C’est bon, elle ne m’a pas vu.');
  await comeOut();
}

async function meal(){
  vanish('bowl');
  appear('newspaper');
  await inRoom();

  say('Qu’est-ce qu’elle m’a apporté ?');
  await inspect('newspaper', {
    title: 'Le journal',
    body: 'Sur un vieux journal : des légumes à moitié pourris, des os en sauce, un fromage immangeable, du pain sec. Grete a tout essayé pour découvrir ses goûts.',
  });
  await say('Le fromage, les restes… c’est justement ça qui me fait envie.');

  const violin = play('grete');
  await violin.heard;
  await say('Elle joue si bien du violon… Je voulais l’envoyer au conservatoire. C’est fini, ça aussi.');
  await fadeToBlack(SCENE_FADE);
  violin.stop();
}

async function walls(){
  vanish('bowl');
  vanish('newspaper');
  await enterRoom();

  say('Le sol est trop étroit. Est-ce que les murs seraient plus confortables ?');
  await climb();
  director.look(CEILING_GAZE);

  say('Ici, je respire mieux. C’est comme à la fenêtre.');
  await inspect('window', {
    title: 'La fenêtre',
    body: 'Gregor y pousse parfois une chaise pour regarder dehors. Il voit de moins en moins loin : l’hôpital d’en face a disparu dans le gris.',
  });

  await overhear([
    ['antichambre', 'Il faudrait enlever les meubles. Ils le gênent pour ramper partout.'],
    ['antichambre', 'Tu ne crois pas qu’il penserait qu’on l’abandonne ? Il faudrait tout laisser comme avant.'],
  ]);
  await say('Une chambre vide… J’y ramperais partout. Et j’oublierais que j’ai été un homme. Il ne faut rien enlever !');
}

async function furniture(){
  vanish('newspaper');
  director.look();
  await Promise.all([director.to('chambre', CLIMB_DOWN_TIME), openOnBlack('antichambre')]);
  director.look(ROOM_GAZE);

  const moving = saveOne({
    chest: {
      title: 'La commode',
      body: 'La commode : dedans, la scie à découper avec laquelle Gregor occupait ses soirées.',
    },
    desk: {
      title: 'Le bureau',
      body: 'Le bureau où Gregor a fait ses devoirs à l’école primaire, au lycée, puis à l’école de commerce.',
    },
    frame: {
      title: 'Le portrait',
      body: 'Une image découpée dans un magazine : une dame en toque et boa de fourrure. Gregor lui a fabriqué le cadre lui-même.',
    },
  });
  say('Elles emportent tout…');

  kept = await moving;
  if (kept === 'frame') await say('Pas elle. Elle, personne ne me la prendra.');
  else if (kept) await say('Au moins ça. Ils ne l’auront pas.');
  else await say('Il ne reste rien de moi ici.');
  await fadeToBlack(SCENE_FADE);
}

async function lodgers(){
  lastDays();
  await enterRoom();

  say('Je ne mange presque plus. Je n’ai plus faim de rien.');
  await inspect('plate', {
    title: 'Le plat',
    body: 'Le matin, Grete pousse le plat du pied dans la chambre ; le soir, elle le ramasse d’un coup de balai, sans regarder s’il a été touché.',
  });

  await overhear([
    ['grete', 'C’est pas du luxe…'],
    ['grete', 'Oui, mais au moins c’est pas trop cher…'],
    ['grete', 'Allons manger !'],
  ]);
  await say('La famille a loué la chambre de Grete à trois messieurs pour gagner un peu d’argent. Quels sacrifices ils doivent faire à cause de moi…');
}

async function concert(){
  lastDays();
  await inRoom();

  const kitchen = play('antichambre');
  await kitchen.heard;
  await overhear([
    ['salon', 'Mademoiselle, venez donc jouer ici, c’est plus confortable.'],
  ]);
  await say('Elle va jouer pour des inconnus, et moi je ne l’ai pas vue depuis des mois.');

  kitchen.fadeOut();
  const livingRoom = play('salon');
  await livingRoom.heard;
  director.to('vers-salon', TURN_TIME);
  director.look(DOOR_GAZE);
  await say('J’ai quand même le droit d’écouter ma sœur jouer… Je vais ouvrir la porte.');
  await openDoor('salon');
  livingRoom.stop();

  director.look();
  await director.to('porte-salon', TO_DOOR_TIME);
  await reactions([
    'Gregor !',
    'Qu’est-ce que c’est que ça ?',
    'Rentrez dans votre chambre, messieurs !',
    'Je m’en vais de cette maison de fous !',
    'Nous aussi !',
    'Et je ne paierai rien !',
  ]);

  director.look(DOOR_GAZE);
  await overhear([
    ['salon', 'Ça ne peut plus durer. Ce monstre n’est pas mon frère. Nous devons essayer de nous en débarrasser.'],
    ['salon', 'Si c’était Gregor, il aurait compris depuis longtemps qu’on ne peut pas vivre avec une bête pareille. Il serait parti de lui-même.'],
  ]);
  await overheard('salon');

  director.look();
  await Promise.all([director.to('chambre', BACK_TO_ROOM_TIME), shut('salon', BACK_TO_ROOM_TIME)]);
  director.look(ROOM_GAZE);
}

async function ending(){
  lastDays();
  await inRoom();

  await say('Elles ont raison. Je dois disparaître.');
  await leave();
  await fromWindow([
    'Venez voir ! Il ne bouge plus. C’est fini.',
    'Eh bien, maintenant, on peut remercier Dieu.',
    'Allons, venez. Oubliez ces vieilles histoires.',
  ]);
  await closeWindow();
  await wait(PAUSE);
  await fadeToBlack(END_FADE);
}

const scenes = [
  [wakeUp, objects, voices, standUp, livingRoomDoor],
  [milk],
  [hiding, meal],
  [walls, furniture],
  [lodgers, concert, ending],
];
const sceneStart = i => scenes[Math.min(scenes.length - 1, Math.max(0, i))][0].name;

async function perform(){
  const chapters = scenes.flat();
  const from = new URLSearchParams(location.search).get('from');
  const first = Math.max(0, chapters.findIndex(chapter => chapter.name === from));
  if (first > 0) fadeFromBlack(1);
  for (const chapter of chapters.slice(first)){
    const scene = scenes.findIndex(group => group.includes(chapter));
    inChapter(chapter.name, { previous: sceneStart(scene - 1), next: sceneStart(scene + 1) });
    await chapter();
  }
}

await room.ready;
await perform();
