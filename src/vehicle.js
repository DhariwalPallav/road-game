import { CONFIG } from './config.js';

// CHANGED: world-space state. Start position and heading are passed in.
export function createVehicle(x = 0, z = 0, yaw = 0) {
  return { x, z, yaw, speed: 0, steerAngle: 0 };
}

export function updateVehicle(v, input, dt) {
  const c = CONFIG.vehicle;

  // UNCHANGED: throttle, brake, reverse, drag
  let push = input.throttle * c.accel;
  if (input.brake > 0) {
    push -= input.brake * (v.speed > 0.5 ? c.brakePower : c.reverseAccel);
  }
  v.speed += push * dt;
  v.speed -= c.drag * v.speed * dt;
  v.speed = Math.max(v.speed, -c.maxReverse);

  // NEW: the faster you go, the smaller the maximum wheel angle
  const speedRatio = Math.min(Math.abs(v.speed) / c.steerFalloffSpeed, 1);
  const maxSteer = c.steerLow + (c.steerHigh - c.steerLow) * speedRatio;

  // NEW: wheels ease toward the target angle (minus: right key = turn right = yaw decreases)
  const target = -input.steer * maxSteer;
  v.steerAngle += (target - v.steerAngle) * Math.min(1, c.steerRate * dt);

  // NEW: bicycle model: the car rotates, then moves along its new heading
  v.yaw += (v.speed / c.wheelBase) * Math.tan(v.steerAngle) * dt;
  v.x += -Math.sin(v.yaw) * v.speed * dt;
  v.z += -Math.cos(v.yaw) * v.speed * dt;
}