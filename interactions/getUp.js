import { REFERENCE_FPS } from '../config.js';
import { VIEWS, director } from '../scene/Camera.js';
import { pointer, cursor } from '../systems/Input.js';
import { onSkip } from '../systems/Debug.js';
import { clamp01, clock, onFrame } from '../utils.js';

const GAIN      = 0.0004;
const LOSE      = 0.002;
const FRICTION  = 0.05;
const MAX_ANGLE = 0.35;
const TIP       = 0.7;
const LEAN = 0.3, TURN = 0.4;
const TO_BED_TIME = 1.5, FALL_TIME = 1.1;
const BED_AXIS_X = VIEWS.lit.pos[0];

const LET_GO    = 0.6;
const LIFTED    = 0.25;
const DROP_TIME = 0.3;
const THUD_DROP = 0.06, THUD_NOD = 0.08, THUD_TIME = 0.7, THUD_FREQ = 22;

const mirrored = ({ pos, look, up }) => ({
  pos:  [2 * BED_AXIS_X - pos[0], pos[1], pos[2]],
  look: [2 * BED_AXIS_X - look[0], look[1], look[2]],
  up:   [-up[0], up[1], up[2]],
});

const thud = t => t < 0 || t >= THUD_TIME ? 0 : Math.cos(t * THUD_FREQ) * (1 - t / THUD_TIME) ** 2;

export async function getUp(){
  if (director.view !== 'lit') await director.to('lit', TO_BED_TIME);
  const owner = {};
  cursor(owner, 'ew-resize');

  return new Promise(done => {
    let push = 0, angle = 0, momentum = 0, dir = 0;
    let lastPushAt = clock(), drop = null, thudAt = -Infinity, thudSize = 0, skipped = false;
    const offPointer = pointer({ move: dx => push += dx });
    const offSkip = onSkip(() => skipped = true);

    const offFrame = onFrame((dt, now) => {
      const frames = dt * REFERENCE_FPS;

      if (drop){
        const k = (now - drop.at) / DROP_TIME;
        angle = k < 1 ? drop.from * (1 - k * k) : 0;
        if (k >= 1){
          thudAt = now;
          thudSize = Math.abs(drop.from) / MAX_ANGLE;
          lastPushAt = now;
          drop = null;
        }
      }
      else {
        if (push) lastPushAt = now;
        momentum = clamp01(momentum + Math.abs(push) * GAIN - LOSE * frames);
        if (push) dir = Math.sign(push);
        angle += (dir * momentum * MAX_ANGLE - angle) * (1 - (1 - FRICTION) ** frames);
        if (now - lastPushAt > LET_GO && Math.abs(angle) > MAX_ANGLE * LIFTED){
          drop = { from: angle, at: now };
          momentum = 0;
        }
      }
      push = 0;

      const bump = thud(now - thudAt) * thudSize;
      director.offset.pos.set(-angle * LEAN, -bump * THUD_DROP, 0);
      director.offset.rot.set(bump * THUD_NOD, -angle * TURN, -angle);

      if (skipped || (!drop && momentum > 0.95 && Math.abs(angle) > MAX_ANGLE * TIP)){
        offPointer();
        offFrame();
        offSkip();
        cursor(owner, null);
        director.to(angle > 0 ? 'sol' : mirrored(VIEWS.sol), FALL_TIME, { ease: k => k * k }).then(done);
      }
    });
  });
}
