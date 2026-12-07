import * as THREE from 'three';
import { CONFIG } from './config.js';
import { roadX, curvatureAt } from './world/roadPath.js';

const clamp = THREE.MathUtils.clamp;
export const autopilot = { on: false, curv: 0, want: 0 };
let clock = 0;

// STEP 9 NEW: the SMOOTHED outputs live here between frames
const out = { steer: 0, throttle: 0, brake: 0 };
let lastCall = 0;                 // when driveAutopilot last ran (ms), to detect "just engaged"
const PREVIEW = [0, 0.5, 1];      // where to read the bend: fractions of the preview distance

// STEP 9 NEW: move `cur` toward `target`, but never by more than maxStep
const approach = (cur, target, maxStep) => cur + clamp(target - cur, -maxStep, maxStep);

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyP' && !e.repeat) autopilot.on = !autopilot.on;
});

// Returns { throttle, brake, steer }: the same shape a player's input has.
// v is the free-steering vehicle: { x, z, yaw, speed, steerAngle }
// maxSpeed is the shared set speed from cruise.js (m/s)
export function driveAutopilot(v, dt, maxSpeed = CONFIG.autopilot.maxSpeed) {
  const c = CONFIG.autopilot;
  clock += dt;

  // STEP 9 NEW: just engaged (or resumed after a pause)? Restart the filters calmly.
  const nowMs = performance.now();
  if (nowMs - lastCall > 250) {
    out.steer = 0;
    out.brake = 0;
    out.throttle = clamp(CONFIG.vehicle.drag * Math.max(0, v.speed) / CONFIG.vehicle.accel, 0, 1);
  }
  lastCall = nowMs;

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
  const steerWanted = clamp(-err * c.steerGain, -1, 1);

  // STEP 9 NEW: low-pass filter. Each frame closes a fraction of the gap; tau = 0 means "off".
  const k = c.steerTau > 0.001 ? 1 - Math.exp(-dt / c.steerTau) : 1;
  out.steer += (steerWanted - out.steer) * k;

  // STEP 9 CHANGED: read the bend at several points ahead and use the SHARPEST one.
  // The preview distance grows with speed, so a fast car brakes earlier.
  const previewDist = Math.abs(v.speed) * c.preview;
  let curv = 0;
  for (const f of PREVIEW) {
    curv = Math.max(curv, Math.abs(curvatureAt(dTarget + previewDist * f)));
  }
  const lowest = Math.min(c.minSpeed, maxSpeed);               // keeps clamp valid when the set speed is low
  const want = clamp(maxSpeed / (1 + curv * c.curveK), lowest, maxSpeed);
  autopilot.curv = curv;
  autopilot.want = want;

  // Feedforward baseline (cancels drag), then the error term on top
  const hold = (CONFIG.vehicle.drag * want) / CONFIG.vehicle.accel;
  const throttleWanted = clamp(hold + (want - v.speed) * c.speedGain, 0, 1);
  const brakeWanted = clamp((v.speed - want - 1) * 0.2, 0, 1);

  // STEP 9 NEW: pedals move at a limited speed (units per second).
  // Lifting off the throttle when braking is instant; everything else ramps.
  out.brake = approach(out.brake, brakeWanted, c.brakeRate * dt);
  if (brakeWanted > 0) out.throttle = 0;
  else out.throttle = approach(out.throttle, throttleWanted, c.throttleRate * dt);

  return { throttle: out.throttle, brake: out.brake, steer: out.steer };
}