import * as THREE from 'three';
import { CONFIG } from './config.js';
import { roadX, curvatureAt } from './world/roadPath.js';

const clamp = THREE.MathUtils.clamp;
export const autopilot = { on: false, curv: 0, want: 0 };
let clock = 0;

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyP' && !e.repeat) autopilot.on = !autopilot.on;
});

// Returns { throttle, brake, steer }: the same shape a player's input has.
// v is the free-steering vehicle: { x, z, yaw, speed, steerAngle }
export function driveAutopilot(v, dt) {
  const c = CONFIG.autopilot;
  clock += dt;

  // 1. Pick a target point on the road, a bit ahead (road distance d = -z)
  const look = c.lookBase + Math.abs(v.speed) * c.lookTime;
  const dTarget = -v.z + look;
  const tx = roadX(dTarget) + Math.sin(clock * 0.4) * c.drift; // gentle lane sway
  const tz = -dTarget;

  // 2. Which yaw would point straight at it? (forward = (-sin yaw, -cos yaw))
  const wantYaw = Math.atan2(-(tx - v.x), -(tz - v.z));

  // 3. Shortest signed angle from our heading to that yaw
  const err = Math.atan2(Math.sin(wantYaw - v.yaw), Math.cos(wantYaw - v.yaw));

  // 4. Steer in proportion (minus: positive error = target on the left = steer left)
  const steer = clamp(-err * c.steerGain, -1, 1);

  // Speed: read the bend ahead and slow down for it (unchanged idea)
  const curv = curvatureAt(dTarget);
  const want = clamp(c.maxSpeed / (1 + curv * c.curveK), c.minSpeed, c.maxSpeed);
  autopilot.curv = curv;
  autopilot.want = want;
  const throttle = clamp((want - v.speed) * c.speedGain, 0, 1);
  const brake = clamp((v.speed - want - 1) * 0.2, 0, 1);

  return { throttle, brake, steer };
}