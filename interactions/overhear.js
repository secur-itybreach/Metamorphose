import { onFrame, room } from '../main.js';
import { element, pinAboveDoor, readTime } from '../ui.js';
import { ease } from '../fx.js';

const BLUR = 2.2;
const PATIENCE = 1.5;

function overhearLine(doors, doorName, html, { untilSharp = false, remindAfter = 8, onRemind } = {}){
  const door = room.doorsByName[doorName];
  const leave = doors.arrive(doorName);
  const label = element('label');
  label.innerHTML = html;
  pinAboveDoor(label, door);

  const shownAt = performance.now() / 1000;
  let remindedAt = shownAt, reminders = 0, sharpAt = null;

  return new Promise(done => {
    const offFrame = onFrame(() => {
      const now = performance.now() / 1000;
      const listening = doors.hovered === door;
      if (sharpAt === null && doors.focus(doorName) === 1) sharpAt = now;

      const clarity = sharpAt === null ? doors.focus(doorName) : 1;
      label.style.filter = clarity < 1 ? `blur(${BLUR * (1 - ease(clarity))}px)` : '';
      label.classList.toggle('muffled', clarity < 1);

      if (untilSharp && sharpAt === null && !listening && now - remindedAt > remindAfter){
        remindedAt = now;
        onRemind?.(++reminders);
      }

      const heard = sharpAt !== null && now - sharpAt >= readTime(html);
      const missed = !untilSharp && sharpAt === null && !listening && now - shownAt >= readTime(html) + PATIENCE;
      if (heard || missed){
        offFrame();
        label.remove();
        leave();
        done();
      }
    });
  });
}

export async function overhear(doors, lines, options = {}){
  for (const [doorName, html, lineOptions] of lines) await overhearLine(doors, doorName, html, { ...options, ...lineOptions });
}
