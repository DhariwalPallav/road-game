import * as THREE from 'three';
import { CONFIG } from './config.js';
// STEP R4 CHANGED: the autopilot now reads the new road, not roadPath.js
import {
  roadPoint, nearestRoad, nearestRoadSlow, nearestRoadNear, curvatureAtS,
} from './world/roadCurve.js';

const clamp = THREE.MathUtils.clamp;
export const autopilot = { on: false, curv: 0, want: 0, offset: 0 };   // STEP R4: offset = metres from the road centre
let clock = 0;

// The SMOOTHED outputs live here between frames
const out = { steer: 0, throttle: 0, brake: 0 };
let lastCall = 0;                 // when driveAutopilot last ran (ms), to detect "just engaged"
const PREVIEW = [0, 0.5, 1];      // where to read the bend: fractions of the preview distance

// STEP R4 NEW
const FIND_RANGE = 80;            // metres either side of the last known position that we search
let sCar = 0;                     // the car's distance along the road (the autopilot's own copy)
const hit = { s: 0, dist: Infinity, x: 0, z: 0, theta: 0, offset: 0 };
const aim = { x: 0, z: 0, theta: 0 };

// Move `cur` toward `target`, but never by more than maxStep
const approach = (cur, target, maxStep) => cur + clamp(target - cur, -maxStep, maxStep);

// STEP R4 NEW: sharpest bend among 5 points between s0 and s0 + dist
function maxCurv(s0, dist) {
  let m = 0;
  for (let i = 0; i <= 4; i++) m = Math.max(m, curvatureAtS(s0 + (dist * i) / 4));
  return m;
}

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyP' && !e.repeat) autopilot.on = !autopilot.on;
});

// Returns { throttle, brake, steer }: the same shape a player's input has.
// v is the free-steering vehicle: { x, z, yaw, speed, steerAngle }
// maxSpeed is the shared set speed from cruise.js (m/s)
export function driveAutopilot(v, dt, maxSpeed = CONFIG.autopilot.maxSpeed) {
  const c = CONFIG.autopilot;
  clock += dt;

  // Just engaged (or resumed after a pause)? Restart the filters calmly and find the road.
  const nowMs = performance.now();
  const fresh = nowMs - lastCall > 250;
  lastCall = nowMs;

  if (fresh) {
    out.steer = 0;
    out.brake = 0;
    out.throttle = clamp(CONFIG.vehicle.drag * Math.max(0, v.speed) / CONFIG.vehicle.accel, 0, 1);
    // STEP R4 NEW: fast grid first; if we are more than 40 m from the road, scan the whole table once
    nearestRoad(v.x, v.z, hit);
    if (hit.dist === Infinity) nearestRoadSlow(v.x, v.z, hit);
  } else {
    // STEP R4 NEW: afterwards, only look near where we were (never jumps to another branch)
    nearestRoadNear(v.x, v.z, sCar, FIND_RANGE, hit);
  }
  sCar = hit.s;
  autopilot.offset = hit.offset;

  // STEP R4 NEW: how far ahead do we aim? Pure pursuit cuts a bend by about look^2 / (8 R),
  // so in a bend we shorten the look until the cut stays under cutMax metres.
  const lookWanted = c.lookBase + Math.abs(v.speed) * c.lookTime;
  const curvLook = maxCurv(sCar, lookWanted);
  const lookForBend = curvLook > 1e-6 ? Math.sqrt((8 * c.cutMax) / curvLook) : Infinity;
  const look = Math.max(c.lookMin, Math.min(lookWanted, lookForBend));

  // 1. The target point: on the road, `look` metres ahead, with a gentle sway across the lane.
  //    The road's right-hand normal is (cos theta, -sin theta), the same one road.js uses.
  roadPoint(sCar + look, aim);
  const sway = Math.sin(clock * 0.4) * c.drift;
  const tx = aim.x + Math.cos(aim.theta) * sway;
  const tz = aim.z - Math.sin(aim.theta) * sway;

  // 2. Which yaw would point straight at it? (forward = (-sin yaw, -cos yaw))
  const wantYaw = Math.atan2(-(tx - v.x), -(tz - v.z));

  // 3. Shortest signed angle from our heading to that yaw
  const err = Math.atan2(Math.sin(wantYaw - v.yaw), Math.cos(wantYaw - v.yaw));

  // 4. Steer in proportion (minus: positive error = target on the left = steer left)
  const steerWanted = clamp(-err * c.steerGain, -1, 1);

  // Low-pass filter. Each frame closes a fraction of the gap; tau = 0 means "off".
  const k = c.steerTau > 0.001 ? 1 - Math.exp(-dt / c.steerTau) : 1;
  out.steer += (steerWanted - out.steer) * k;

  // STEP R4 CHANGED: the bend check now reads the road table, and covers the whole stretch from
  // the car to (look distance + preview distance), so a fast car brakes earlier.
  const previewDist = Math.abs(v.speed) * c.preview;
  const curv = maxCurv(sCar, lookWanted + previewDist);
  const lowest = Math.min(c.minSpeed, maxSpeed);               // keeps clamp valid when the set speed is low
  const want = clamp(maxSpeed / (1 + curv * c.curveK), lowest, maxSpeed);
  autopilot.curv = curv;
  autopilot.want = want;

  // Feedforward baseline (cancels drag), then the error term on top
  const hold = (CONFIG.vehicle.drag * want) / CONFIG.vehicle.accel;
  const throttleWanted = clamp(hold + (want - v.speed) * c.speedGain, 0, 1);
  const brakeWanted = clamp((v.speed - want - 1) * 0.2, 0, 1);

  // Pedals move at a limited speed (units per second).
  // Lifting off the throttle when braking is instant; everything else ramps.
  out.brake = approach(out.brake, brakeWanted, c.brakeRate * dt);
  if (brakeWanted > 0) out.throttle = 0;
  else out.throttle = approach(out.throttle, throttleWanted, c.throttleRate * dt);

  return { throttle: out.throttle, brake: out.brake, steer: out.steer };
}