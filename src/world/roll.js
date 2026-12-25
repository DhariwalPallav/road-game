// STEP C2 NEW: a fake roll. Only the car's visible body turns; the driving position stays flat.
export const ROLL = {
  from: 16.7,      // m/s (60 km/h): a head-on hit this fast rolls the car
  overFrom: 22.2,  // m/s (80 km/h): this fast, it ends upside down
  time: 1.4,       // seconds the roll takes
  hop: 1.8,        // metres the car jumps
  wait: 5,         // seconds upside down before it flips back by itself
  flipTime: 0.7,   // seconds to flip back
};

let state = 'none';   // 'none' | 'rolling' | 'over' | 'flipping'
let t = 0, dir = 1, turn = 0;
export const pose = { angle: 0, lift: 0 };   // read by carFactory.js

export function startRoll(speed, side) {
  if (state !== 'none') return;
  state = 'rolling';
  t = 0;
  dir = side;
  turn = speed >= ROLL.overFrom ? Math.PI : Math.PI * 2;   // half turn or full turn
}

export function resetRoll() {
  state = 'none';
  pose.angle = 0;
  pose.lift = 0;
}

// Call once per frame. Returns true while the driver has no control.
export function rollStep(dt) {
  if (state === 'none') return false;
  t += dt;
  if (state === 'rolling') {
    const k = Math.min(1, t / ROLL.time);
    pose.angle = dir * turn * (1 - (1 - k) * (1 - k));   // fast at first, then settles
    pose.lift = ROLL.hop * Math.sin(Math.PI * k);
    if (k === 1) {
      if (turn === Math.PI) { state = 'over'; t = 0; }
      else resetRoll();
    }
  } else if (state === 'over') {
    if (t >= ROLL.wait) { state = 'flipping'; t = 0; }
  } else {
    const k = Math.min(1, t / ROLL.flipTime);
    pose.angle = dir * Math.PI * (1 - k);
    pose.lift = 0.8 * Math.sin(Math.PI * k);
    if (k === 1) resetRoll();
  }
  return state !== 'none';
}