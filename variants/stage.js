import { animate } from '../utils.js';
import { hush } from '../systems/Doors.js';

export const FREE_GAZE = { yaw: 1.7, pitch: 0.5, curve: 1.5, lag: 0.04 };
export const DOOR_GAZE = { yaw: 0.8, pitch: 0.3, curve: 1.5, lag: 0.04 };
export const LOOK_AROUND = { ...DOOR_GAZE, yaw: Math.PI };
export const ROOM_GAZE = { yaw: 1.9, pitch: 0.45, curve: 1.5, lag: 0.04 };
export const CEILING_GAZE = { yaw: 1.3, pitch: 0.5, curve: 1.5, lag: 0.04 };

const blackout = document.querySelector('.overlay');
export const fadeFromBlack = duration => animate(duration, k => blackout.style.opacity = 1 - k, k => k);
export const fadeToBlack = async duration => {
  await animate(duration, k => blackout.style.opacity = k);
  hush();
};
