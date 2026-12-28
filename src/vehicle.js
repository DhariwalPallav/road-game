import { CONFIG } from './config.js';
import { recoverStep } from './recover.js';   // STEP R1 NEW
import { collide } from './world/colliders.js';   // STEP C1 NEW

// STEP S1 NEW: top speed about 140 km/h (accel / drag = 39 m/s). Move to config.js at cleanup
CONFIG.vehicle.accel = 15.6;
CONFIG.cruise.max = 39;

// CHANGED: world-space state. Start position and heading are passed in.
// STEP G5 NEW: roadDist = distance to the road centre (set by main.js each frame),
// surface = 0 on the road .. 1 on grass (smoothed).
export function createVehicle(x = 0, z = 0, yaw = 0) {
  return { x, z, yaw, speed: 0, steerAngle: 0, roadDist: 0, surface: 0 };
}

export function updateVehicle(v, input, dt) {
  if (recoverStep(v, dt)) return;   // STEP R1 NEW: the car waits during the countdown

  const c = CONFIG.vehicle;

  // STEP G5 NEW: how much of the car is on grass. Road edge is at half the road width.
  const o = CONFIG.offRoad;
  const edge = CONFIG.road.width / 2;
  const far = v.roadDist === Infinity ? 1 : Math.min(1, Math.max(0, (v.roadDist - edge) / o.blend));
  const wantSurface = far * far * (3 - 2 * far);                  // smoothstep 0..1
  v.surface += (wantSurface - v.surface) * Math.min(1, o.rate * dt);

  // STEP G5 CHANGED: scaling accel AND drag by the same factor keeps the top speed but
  // makes the car take longer to reach it. topLoss then lowers the top speed a little.
  const k = 1 - o.slower * v.surface;
  const accel = c.accel * k * (1 - o.topLoss * v.surface);
  const drag = c.drag * k;

  // STEP 2 CHANGED: while the handbrake is held, the throttle is ignored
  const throttle = input.handbrake ? 0 : input.throttle;

  // UNCHANGED: throttle, brake, reverse, drag
  let push = throttle * accel;
  if (input.brake > 0) {
    push -= input.brake * (v.speed > 0.5 ? c.brakePower : c.reverseAccel);
  }
  v.speed += push * dt;
  v.speed -= drag * v.speed * dt;

  // STEP 2 NEW: handbrake pulls speed toward zero, but never past it (no reversing)
  if (input.handbrake) {
    const cut = c.handbrakePower * dt;
    v.speed = v.speed > 0 ? Math.max(0, v.speed - cut) : Math.min(0, v.speed + cut);
  }

  v.speed = Math.max(v.speed, -c.maxReverse);

  // NEW: the faster you go, the smaller the maximum wheel angle
  const speedRatio = Math.min(Math.abs(v.speed) / c.steerFalloffSpeed, 1);
  const maxSteer = c.steerLow + (c.steerHigh - c.steerLow) * speedRatio;

  // NEW: wheels ease toward the target angle (minus: right key = turn right = yaw decreases)
  const target = -input.steer * maxSteer;
  v.steerAngle += (target - v.steerAngle) * Math.min(1, c.steerRate * dt);

  // STEP 2 NEW: the handbrake makes the car rotate faster (fake "rear end swings out")
  const turnBoost = input.handbrake ? c.handbrakeTurnBoost : 1;

  // NEW: bicycle model: the car rotates, then moves along its new heading
  v.yaw += (v.speed / c.wheelBase) * Math.tan(v.steerAngle) * turnBoost * dt;  // STEP 2 CHANGED
  // STEP C1 CHANGED: move in small steps, so a fast car cannot jump through a trunk
  const steps = Math.max(1, Math.ceil(Math.abs(v.speed) * dt / 0.4));
  for (let i = 0; i < steps; i++) {
    v.x += -Math.sin(v.yaw) * v.speed * dt / steps;
    v.z += -Math.cos(v.yaw) * v.speed * dt / steps;
    collide(v);   // bump off trees and rocks
  }
}