// STEP U2 NEW: mini map of the real road at the top of the phone screen. The car always points up.
import { roadPoint, nearestRoadNear, nearestRoad } from './world/roadCurve.js';

const box = document.createElement('div');
box.id = 'minimap';
box.innerHTML = '<svg viewBox="-80 -52 160 104"><path id="mm-road"/>' +
  '<circle cx="0" cy="24" r="9"/><path id="mm-car" d="M0 17l5 12-5-3-5 3Z"/></svg>';
document.body.append(box);
const line = box.querySelector('#mm-road');
const hit = { s: 0, dist: Infinity, x: 0, z: 0, theta: 0, offset: 0 };
let s = 0, last = 0;

export function updateMiniMap(v) {
  const now = performance.now();
  if (now - last < 100) return;   // 10 times a second is enough
  last = now;
  nearestRoadNear(v.x, v.z, s, 80, hit);
  // STEP U8 CHANGED: after NEW ROAD the old position is wrong, so search the whole road
  if (!(hit.dist < 40)) nearestRoad(v.x, v.z, hit);
  if (hit.dist < 40) s = hit.s;   // far off-road: keep the last position and still draw
  const cos = Math.cos(v.yaw), sin = Math.sin(v.yaw);
  let d = '';
  for (let a = Math.max(0, s - 60); a <= s + 220; a += 8) {
    const p = roadPoint(a);
    const dx = p.x - v.x, dz = p.z - v.z;
    const right = dx * cos - dz * sin, ahead = -dx * sin - dz * cos;
    d += `${d ? 'L' : 'M'}${(right * 0.4).toFixed(1)} ${(24 - ahead * 0.4).toFixed(1)}`;
  }
  line.setAttribute('d', d);
}