// Keyboard + touch + gamepad -> one input state.
const keys = new Set(); // codes of keys currently held

window.addEventListener('keydown', (e) => {
  // STEP 2 NEW: while driving, Space must not scroll the page or "click" a focused button
  if (e.code === 'Space' && document.body.classList.contains('playing')) e.preventDefault();
  keys.add(e.code);
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => { keys.clear(); fingers.clear(); }); // avoid "stuck" input

const held = (...codes) => codes.some((c) => keys.has(c));

// Touch state
const fingers = new Map(); // pointerId -> -1 (left half) or +1 (right half)
let touchMode = false;     // becomes true the first time a finger touches the page

const sideOf = (e) => (e.clientX < window.innerWidth / 2 ? -1 : 1);

window.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'touch') return;      // mouse and pen never steer
  touchMode = true;
  if (e.target.tagName === 'CANVAS') fingers.set(e.pointerId, sideOf(e));
});
window.addEventListener('pointermove', (e) => {
  if (fingers.has(e.pointerId)) fingers.set(e.pointerId, sideOf(e));
});
const lift = (e) => fingers.delete(e.pointerId);
window.addEventListener('pointerup', lift);
window.addEventListener('pointercancel', lift);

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
  handbrake: false, // STEP 2 NEW: Space or gamepad A

  update() {
    const keySteer = (held('KeyD', 'ArrowRight') ? 1 : 0) - (held('KeyA', 'ArrowLeft') ? 1 : 0);
    const keyThrottle = (held('KeyW', 'ArrowUp') ? 1 : 0) - (held('KeyS', 'ArrowDown') ? 1 : 0);

    const sides = [...fingers.values()];
    const touchSteer = (sides.includes(1) ? 1 : 0) - (sides.includes(-1) ? 1 : 0);

    const pad = readGamepad();                             // NEW

    // NEW: all three sources add together, then get clamped to -1..+1
    this.steer = Math.max(-1, Math.min(1, keySteer + touchSteer + pad.steer));
    const baseThrottle = keyThrottle !== 0 ? keyThrottle : pad.throttle;
    this.throttle = baseThrottle !== 0 ? baseThrottle : (touchMode ? 1 : 0);

    this.handbrake = held('Space') || pad.handbrake;       // STEP 2 NEW
  },
};