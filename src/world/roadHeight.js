// STEP R10 NEW: road height smoothed along the road (long gentle hills, no small bumps).
// Imports roadCurve.js and terrain.js only. It must NOT import chunks.js.
import { CONFIG } from '../config.js';
import { roadPoint } from './roadCurve.js';
import { rawHeight } from './terrain.js';

const p = { x: 0, z: 0, theta: 0 };   // scratch object, reused

// Hill height right under the road centre at arc length s (this is what the road uses today)
export function rawRoadHeight(s) {
  roadPoint(s, p);
  return rawHeight(p.x, p.z);
}

// Average of the raw height over smoothLength metres centred on s
export function smoothRoadHeight(s) {
  const { smoothLength, smoothStep } = CONFIG.road;
  const n = Math.round(smoothLength / smoothStep / 2);   // test points on each side
  let sum = 0;
  for (let i = -n; i <= n; i++) sum += rawRoadHeight(s + i * smoothStep);
  return sum / (2 * n + 1);
}

// DEBUG: compare raw and smoothed road between s0 and s1 (metres along the road)
export function compareProfile(s0, s1, d = 10) {
  let rawSlope = 0, smoothSlope = 0, gap = 0;
  let prevRaw = rawRoadHeight(s0), prevSm = smoothRoadHeight(s0);
  for (let s = s0 + d; s <= s1; s += d) {
    const r = rawRoadHeight(s), m = smoothRoadHeight(s);
    rawSlope = Math.max(rawSlope, Math.abs(r - prevRaw) / d);
    smoothSlope = Math.max(smoothSlope, Math.abs(m - prevSm) / d);
    gap = Math.max(gap, Math.abs(r - m));
    prevRaw = r; prevSm = m;
  }
  console.log(`s ${s0} to ${s1} | smoothLength ${CONFIG.road.smoothLength} m`);
  console.table({
    raw:    { 'steepest slope %': +(rawSlope * 100).toFixed(1) },
    smooth: { 'steepest slope %': +(smoothSlope * 100).toFixed(1) },
  });
  console.log('biggest gap between raw hill and smooth road (cut/fill height): ' + gap.toFixed(1) + ' m');
}