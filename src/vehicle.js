import { CONFIG } from './config.js';

export function createVehicle() {
  return { speed: 0, lateralVel: 0, d: 0, offset: 0 };
}

export function updateVehicle(v, input, dt) {
  const c = CONFIG.vehicle;

  // Throttle pushes forward. Brake slows you while moving, reverses you once stopped.
  let push = input.throttle * c.accel;
  if (input.brake > 0) {
    push -= input.brake * (v.speed > 0.5 ? c.brakePower : c.reverseAccel);
  }
  v.speed += push * dt;
  v.speed -= c.drag * v.speed * dt;
  v.speed = Math.max(v.speed, -c.maxReverse);   // speed can now be negative

  // Steering uses |speed| so A/D keep the same meaning in reverse
  const steerPower = c.steerResponse * Math.min(Math.abs(v.speed) / c.steerSpeedRef, 1);
  v.lateralVel += input.steer * steerPower * dt;
  v.lateralVel -= c.grip * v.lateralVel * dt;

  v.d += v.speed * dt;
  v.offset += v.lateralVel * dt;
}