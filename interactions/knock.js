import { onFrame, room, doorAt } from '../main.js';
import { pointer, cursor } from '../input.js';
import { element, pinAboveDoor } from '../ui.js';

const MIN_OPEN = 0.5;

export function knock(doors, doorName, html, { sound = 'TOC TOC', remindAfter = 8 } = {}){
  const door = room.doorsByName[doorName];
  const leave = doors.arrive(doorName);
  const owner = {};
  doors.knock(doorName, sound);

  let knockedAt = performance.now() / 1000, openedAt = null, label = null, pointing = false;

  return new Promise(done => {
    const close = () => {
      offPointer();
      offFrame();
      doors.setAjar(doorName, false);
      label.remove();
      cursor(owner, null);
      leave();
      done();
    };

    const open = () => {
      openedAt = performance.now() / 1000;
      doors.setAjar(doorName, true);
      label = element('label');
      label.innerHTML = html;
      pinAboveDoor(label, door);
      cursor(owner, null);
    };

    const offPointer = pointer({ tap: e => {
      if (openedAt === null){ if (doorAt(e) === door) open(); }
      else if (performance.now() / 1000 - openedAt >= MIN_OPEN) close();
    } });

    const offFrame = onFrame(() => {
      if (openedAt !== null) return;
      const now = performance.now() / 1000;
      const over = doors.hovered === door;
      if (over !== pointing){ pointing = over; cursor(owner, over ? 'pointer' : null); }
      if (!over && now - knockedAt > remindAfter){ doors.knock(doorName, sound); knockedAt = now; }
    });
  });
}
