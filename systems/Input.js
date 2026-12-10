const LONG_PRESS = 450, TAP_SLOP = 10;

const cursors = new Map();

export const lastPointer = { clientX: 0, clientY: 0, inside: false };
const track = e => {
  if (!e.isPrimary) return;
  lastPointer.clientX = e.clientX;
  lastPointer.clientY = e.clientY;
  lastPointer.inside = true;
};
addEventListener('pointermove', track);
addEventListener('pointerdown', track);
document.documentElement.addEventListener('pointerleave', () => lastPointer.inside = false);

export function cursor(owner, kind){
  if (kind) cursors.set(owner, kind); else cursors.delete(owner);
  document.body.style.cursor = [...cursors.values()].pop() || '';
}

export function pointer({ hover, tap, move, hold } = {}){
  let down = null, last = null, longPressed = false, timer = 0;
  const isTouch = e => e.pointerType === 'touch';
  const movedAway = e => Math.hypot(e.clientX - down.x, e.clientY - down.y) > TAP_SLOP;

  const release = e => {
    clearTimeout(timer);
    if (longPressed) hover?.(null);
    if (isTouch(e)) last = null;
    down = null;
    longPressed = false;
  };

  const onDown = e => {
    if (!e.isPrimary || (!isTouch(e) && e.button !== 0)) return;
    down = { x: e.clientX, y: e.clientY, touch: isTouch(e) };
    longPressed = false;
    if (down.touch){
      last = { x: e.clientX, y: e.clientY };
      timer = setTimeout(() => { longPressed = true; hover?.(e); }, LONG_PRESS);
    }
    hold?.(true, e);
  };

  const onMove = e => {
    if (!e.isPrimary) return;
    move?.(last ? e.clientX - last.x : 0, last ? e.clientY - last.y : 0, e);
    last = { x: e.clientX, y: e.clientY };
    if (!isTouch(e) || longPressed) hover?.(e);
    else if (down && movedAway(e)) clearTimeout(timer);
  };

  const onUp = e => {
    if (!e.isPrimary || !down) return;
    hold?.(false, e);
    if (!longPressed && !movedAway(e)) tap?.(e);
    release(e);
  };

  const onCancel = e => {
    if (!e.isPrimary || !down) return;
    hold?.(false, e);
    release(e);
  };

  const onMenu = e => { if (down?.touch) e.preventDefault(); };

  const listeners = { pointerdown: onDown, pointermove: onMove, pointerup: onUp, pointercancel: onCancel, contextmenu: onMenu };
  for (const [type, fn] of Object.entries(listeners)) addEventListener(type, fn);
  return () => {
    clearTimeout(timer);
    for (const [type, fn] of Object.entries(listeners)) removeEventListener(type, fn);
  };
}
