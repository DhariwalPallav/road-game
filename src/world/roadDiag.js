// STEP R8 NEW (debug only): finds places where two parts of the road pass close together
// in space (x, z) but are far apart along the road (s). Delete before submission.
import { roadPoint, roadStats } from './roadCurve.js';   // STEP R9 CHANGED: roadStats imported here

const SAMPLE = 10;     // metres between test points
const MIN_GAP = 150;   // parts closer than this along the road are neighbours, not branches
const CLOSE = 55;      // anything under 55 m is a failure (minDist is 60)

export function findSelfApproaches(sMax = 9000) {
  const n = Math.floor(sMax / SAMPLE);
  const pts = [];
  for (let i = 0; i <= n; i++) pts.push(roadPoint(i * SAMPLE, { x: 0, z: 0, theta: 0 }));

  const found = [];
  for (let i = 0; i <= n; i++) {
    let bestJ = -1, bestD = Infinity;
    for (let j = i + MIN_GAP / SAMPLE; j <= n; j++) {          // only LATER parts: each pair once
      const d = Math.hypot(pts[i].x - pts[j].x, pts[i].z - pts[j].z);
      if (d < bestD) { bestD = d; bestJ = j; }
    }
    if (bestD >= CLOSE) continue;

    const last = found[found.length - 1];
    if (last && i * SAMPLE - last.s1End <= 3 * SAMPLE) {       // same encounter: merge
      last.s1End = i * SAMPLE;
      if (bestD < last.closest) { last.closest = Math.round(bestD); last.s2 = bestJ * SAMPLE; }
    } else {
      found.push({ s1: i * SAMPLE, s1End: i * SAMPLE, s2: bestJ * SAMPLE, closest: Math.round(bestD) });
    }
  }
  console.table(found);
  console.log(found.length + ' places where the road passes near an earlier part of itself');
  console.log('road stats (same copy the test used):', roadStats());   // STEP R9 CHANGED
  return found;
}