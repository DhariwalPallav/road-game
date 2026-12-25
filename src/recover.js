// STEP R2 CHANGED: press R to return to the road at once. No pop-up, no countdown.
import { nearestRoad } from './world/roadCurve.js';

let asked = false;      // was R pressed?
let lastSpot = null;    // last place where the game knew where the road was
const hit = { s: 0, dist: Infinity, x: 0, z: 0, theta: 0, offset: 0 };

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyR' && !e.repeat && !e.ctrlKey && !e.metaKey
      && document.body.classList.contains('playing')) asked = true;
});

// Call once per frame. Returns true while the car must stay still
// (never for now; the flipped-car timer will use it when crashes exist).
export function recoverStep(v) {
  if (v.roadDist !== Infinity) lastSpot = { x: v.x, z: v.z };

  if (asked && lastSpot) {
    nearestRoad(lastSpot.x, lastSpot.z, hit);
    if (hit.dist !== Infinity) {
      v.x = hit.x;            // middle of the road
      v.z = hit.z;
      v.yaw = hit.theta;      // facing forward
      v.speed = 0;
      v.steerAngle = 0;
    }
  }
  asked = false;
  return false;
}