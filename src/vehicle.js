import { CONFIG } from './config.js';

export function createVehicle() {
  return { speed: 0, lateralVel: 0, d: 0, offset: 0 };
}

export function updateVehicle(v, input, dt) {
  const c = CONFIG.vehicle;
  // Throttle accelerates, brake decelerates, drag always resists
  v.speed += (input.throttle * c.accel - input.brake * c.brakePower) * dt;
  v.speed -= c.drag * v.speed * dt;
  v.speed = Math.max(0, v.speed);

  // Steering pushes sideways; grip pulls sideways speed back to zero
  const steerPower = c.steerResponse * Math.min(v.speed / c.steerSpeedRef, 1);
  v.lateralVel += input.steer * steerPower * dt;
  v.lateralVel -= c.grip * v.lateralVel * dt;

  v.d += v.speed * dt;
  v.offset += v.lateralVel * dt;
}