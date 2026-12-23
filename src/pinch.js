// Gestures on the 3D view (not on the buttons): pinch, drag, double tap
import './pinch.css';

export function setupPinch(onPinch, onDrag, onReset) {   // STEP C4 CHANGED
  const fingers = new Map(); // pointerId -> last position of a finger (or mouse) on the canvas
  let lastDist = 0;          // gap between the two fingers last time (0 = not pinching)
  let lastTap = { time: 0, x: 0, y: 0 };                 // STEP C4 NEW

  window.addEventListener('pointerdown', (e) => {
    // Gas, brake and steering are not the canvas, so those thumbs are ignored
    if (e.target.tagName !== 'CANVAS' || e.button > 0) return;   // STEP C4 CHANGED: mouse too, left button only
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    lastDist = 0; // the number of fingers changed: start measuring again

    // STEP C4 NEW: two quick taps at nearly the same spot reset the view
    const quick = e.timeStamp - lastTap.time < 300;
    const near = Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30;
    if (fingers.size === 1 && quick && near) onReset();
    lastTap = { time: e.timeStamp, x: e.clientX, y: e.clientY };
  });

  window.addEventListener('pointermove', (e) => {
    const before = fingers.get(e.pointerId);
    if (!before) return;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size === 1) {                            // STEP C4 NEW: one finger = look around
      onDrag(e.clientX - before.x, e.clientY - before.y, e.pointerType);   // STEP C6 CHANGED
      return;
    }
    if (fingers.size !== 2) return;
    const [a, b] = [...fingers.values()];
    const dist = Math.hypot(a.x - b.x, a.y - b.y);
    // fingers apart -> ratio below 1 -> camera closer
    if (lastDist > 0 && dist > 0) onPinch(lastDist / dist);
    lastDist = dist;
  });

  const lift = (e) => { if (fingers.delete(e.pointerId)) lastDist = 0; };
  window.addEventListener('pointerup', lift);
  window.addEventListener('pointercancel', lift);
  window.addEventListener('blur', () => { fingers.clear(); lastDist = 0; });
}