// Keyboard + touch + gamepad -> one input state.
import { touch } from './touch.js'; // STEP M1 NEW: the old half-screen steering moved out

const keys = new Set(); // codes of keys currently held

window.addEventListener('keydown', (e) => {
  // STEP 2 NEW: while driving, Space must not scroll the page or "click" a focused button
  if (e.code === 'Space' && document.body.classList.contains('playing')) e.preventDefault();
  keys.add(e.code);
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear()); // STEP M1 CHANGED: avoid "stuck" input

const held = (...codes) => codes.some((c) => keys.has(c));

// STEP M6 NEW: parking brake = a handbrake that stays on until you toggle it off
let parking = false;
export function toggleParking() { parking = !parking; }

// NEW: gamepad (polled every frame)
const DEAD_ZONE = 0.15;
function readGamepad() {
  const pad = [...navigator.getGamepads()].find((p) => p && p.connected && p.mapping === 'standard');
  if (!pad) return { steer: 0, throttle: 0, handbrake: false };   // STEP 2 CHANGED
  const x = pad.axes[0];                                   // left stick, -1 left .. +1 right
  const steer = Math.abs(x) < DEAD_ZONE ? 0 : x;
  const throttle = pad.buttons[7].value - pad.buttons[6].value; // right trigger - left trigger
  const handbrake = pad.buttons[0].pressed;                // STEP 2 NEW: A button
  return { steer, throttle, handbrake };                   // STEP 2 CHANGED
}

export const input = {
  steer: 0,    // -1 (left) .. +1 (right)
  throttle: 0, // -1 (back) .. +1 (forward)
  handbrake: false, // STEP 2 NEW: Space or gamepad A, or the parking brake (STEP M6)
  get parking() { return parking; }, // STEP M6 NEW: read by the HUD buttons

  update() {
    const keySteer = (held('KeyD', 'ArrowRight') ? 1 : 0) - (held('KeyA', 'ArrowLeft') ? 1 : 0);
    const keyThrottle = (held('KeyW', 'ArrowUp') ? 1 : 0) - (held('KeyS', 'ArrowDown') ? 1 : 0);

    // STEP M1 CHANGED: touch now comes from the on-screen buttons
    const touchSteer = (touch.held('right') ? 1 : 0) - (touch.held('left') ? 1 : 0);

    const pad = readGamepad();                             // NEW

    // NEW: all three sources add together, then get clamped to -1..+1
    this.steer = Math.max(-1, Math.min(1, keySteer + touchSteer + pad.steer));
    const baseThrottle = keyThrottle !== 0 ? keyThrottle : pad.throttle;
    this.throttle = baseThrottle;                          // STEP M3 CHANGED: no auto gas
    if (touch.held('gas')) this.throttle = 1;              // same as holding W
    if (touch.held('brake')) this.throttle = -1;           // same as holding S; brake wins

    this.handbrake = held('Space') || pad.handbrake || parking; // STEP 2 NEW, STEP M6 CHANGED
  },
};