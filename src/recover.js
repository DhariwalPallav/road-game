// STEP R2 CHANGED: press R to return to the road at once. No pop-up, no countdown.
import { nearestRoad } from './world/roadCurve.js';
import { rollStep, resetRoll } from './world/roll.js';   // STEP C2 NEW
import { updateMiniMap } from './minimap.js';   // STEP U2 NEW
import { autopilot } from './autopilot.js';   // STEP U3 NEW

let asked = false;      // was R pressed?
let lastSpot = null;    // last place where the game knew where the road was
const hit = { s: 0, dist: Infinity, x: 0, z: 0, theta: 0, offset: 0 };

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyR' && !e.repeat && !e.ctrlKey && !e.metaKey
      && document.body.classList.contains('playing')) asked = true;
});

// Call once per frame. Returns true while the car is rolling or upside down.
export function recoverStep(v, dt) {
  if (v.roadDist < 7) lastSpot = { x: v.x, z: v.z };

  if (asked && lastSpot) {
    nearestRoad(lastSpot.x, lastSpot.z, hit);
    if (hit.dist !== Infinity) {
      v.x = hit.x;            // middle of the road
      v.z = hit.z;
      v.yaw = hit.theta;      // facing forward
      v.speed = 0;
      v.steerAngle = 0;
      resetRoll();            // STEP C2 NEW: back on its wheels
    }
  }
  asked = false;
  autopilot.on = false;        // STEP U3 NEW: autopilot is not ready yet (P key does nothing)
  updateMiniMap(v);            // STEP U2 NEW
  const busy = rollStep(dt);   // STEP C2 CHANGED
  if (busy) v.speed = 0;
  return busy;
}