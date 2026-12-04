import * as THREE from 'three';
import { CONFIG } from './config.js';
import { curvatureAt } from './world/roadPath.js';

const clamp = THREE.MathUtils.clamp;
export const autopilot = { on: false, curv: 0, want: 0 };
let clock = 0;

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyP' && !e.repeat) autopilot.on = !autopilot.on;
});

// Returns { throttle, brake, steer }: the same shape a player's input has.
export function driveAutopilot(v, dt) {
  const c = CONFIG.autopilot;
  clock += dt;

  // Steer: aim for a gently swaying lane target, damped by sideways speed
  const target = Math.sin(clock * 0.4) * c.drift;
  const steer = clamp(-((v.offset - target) * c.kp + v.lateralVel * c.kd), -1, 1);

  // Speed: read the bend ahead and slow down for it
  const look = c.lookBase + Math.abs(v.speed) * c.lookTime;
  const curv = curvatureAt(v.d + look);
  const want = clamp(c.maxSpeed / (1 + curv * c.curveK), c.minSpeed, c.maxSpeed);
  autopilot.curv = curv;
  autopilot.want = want;
  const throttle = clamp((want - v.speed) * c.speedGain, 0, 1);
  const brake = clamp((v.speed - want - 1) * 0.2, 0, 1);

  return { throttle, brake, steer };
}