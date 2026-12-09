import { wait } from '../fx.js';
import { overhear } from './overhear.js';

const LINE_DELAY = 1.2;

export async function ring(doors, doorName, html, { sound = 'DING-DONG', remindAfter, onRemind } = {}){
  doors.knock(doorName, sound, { rattle: false });
  await wait(LINE_DELAY);
  await overhear(doors, [[doorName, html, { untilSharp: true, remindAfter, onRemind }]]);
}
