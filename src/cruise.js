// Cruise control. The set speed (cruise.target, in m/s) is shared with the autopilot.
import { CONFIG } from './config.js';
import { autopilot } from './autopilot.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export const cruise = {
  on: false,
  target: CONFIG.autopilot.maxSpeed,   // m/s; the autopilot's default speed until you change it
};

// Key presses only RECORD a request; updateCruise() acts on it inside the game loop,
// where the car's speed is known. Keys are ignored while the menu is open.
const pending = { toggle: false, delta: 0 };
window.addEventListener('keydown', (e) => {
  if (e.repeat || !document.body.classList.contains('playing')) return;
  if (e.code === 'KeyC') pending.toggle = true;
  if (e.code === 'KeyE') pending.delta += 1;
  if (e.code === 'KeyQ') pending.delta -= 1;
});

// Call once per frame, before the controls are built.
export function updateCruise(speed, input) {
  const c = CONFIG.cruise;
  if (pending.toggle) {
    cruise.on = !cruise.on;
    if (cruise.on) cruise.target = clamp(speed, c.min, c.max);   // "set speed here"
  }
  if (pending.delta !== 0 && (cruise.on || autopilot.on)) {
    cruise.target = clamp(cruise.target + pending.delta * c.step, c.min, c.max);
  }
  pending.toggle = false;
  pending.delta = 0;

  // Braking or the handbrake cancels cruise
  if (input.throttle < 0 || input.handbrake) cruise.on = false;
}

// Returns { throttle, brake } to chase the set speed.
export function cruiseControls(speed, input) {
  const c = CONFIG.cruise;
  const v = CONFIG.vehicle;
  const hold = (v.drag * cruise.target) / v.accel;        // feedforward: cancels drag at the target
  const throttle = clamp(hold + (cruise.target - speed) * c.gain, 0, 1);
  // Gentle brake only when well over the set speed, and never while W is held
  const brake = input.throttle > 0 ? 0 : clamp((speed - cruise.target - c.overspeed) * 0.2, 0, 1);
  return { throttle, brake };
}