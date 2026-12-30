// Cruise control. The set speed (cruise.target, in m/s) is shared with the autopilot.
import { CONFIG } from './config.js';

// CHANGED: limits in km/h (move to config.js at cleanup)
const MIN_KMH = 25;    // cruise cannot be switched on below this
const MAX_KMH = 125;
const STEP_KMH = 5;    // one + or - tap

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export const cruise = {
  on: false,
  target: CONFIG.autopilot.maxSpeed,   // m/s; shown in the box until you first use cruise
};

// Key presses only RECORD a request; updateCruise() acts on it inside the game loop,
// where the car's speed is known. Keys are ignored while the menu is open.
const pending = { toggle: false, delta: 0 };

// STEP M6 NEW: the same two requests, callable from on-screen buttons (see buttons.js)
export function toggleCruise() { pending.toggle = true; }
export function adjustSpeed(direction) { pending.delta += direction; }   // +1 faster, -1 slower

window.addEventListener('keydown', (e) => {
  if (e.repeat || !document.body.classList.contains('playing')) return;
  if (e.code === 'KeyM') toggleCruise();                                   // STEP U5 CHANGED
  if (e.code === 'Period' || e.code === 'BracketRight') adjustSpeed(1);     // STEP U5 CHANGED
  if (e.code === 'Comma' || e.code === 'BracketLeft') adjustSpeed(-1);      // STEP U5 CHANGED
});

// CHANGED: move to the next multiple of 5 km/h (67 + gives 70, 67 - gives 65)
function stepSpeed(kmh, delta) {
  const units = kmh / STEP_KMH;
  const base = delta > 0 ? Math.floor(units + 0.001) : Math.ceil(units - 0.001);
  return clamp((base + delta) * STEP_KMH, MIN_KMH, MAX_KMH);
}

// Call once per frame, before the controls are built.
export function updateCruise(speed, input) {
  if (pending.toggle) {
    const kmh = speed * 3.6;
    if (cruise.on) cruise.on = false;
    else if (kmh >= MIN_KMH - 0.5) {   // CHANGED: always starts at the speed you are driving
      cruise.on = true;
      cruise.target = clamp(kmh, MIN_KMH, MAX_KMH) / 3.6;
    }
  }
  // CHANGED: + and - only work while cruise is on
  if (pending.delta !== 0 && cruise.on) {
    cruise.target = stepSpeed(cruise.target * 3.6, pending.delta) / 3.6;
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