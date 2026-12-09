// The new road: a heading-integrated curve, plus a fast "nearest road" query.
// Heading follows the car's convention: forward = (-sin theta, -cos theta), positive = left.
import { CONFIG } from '../config.js';
import { createFbm } from './noise.js';
import { rawHeight } from './terrain.js';                  // STEP R6 NEW

const fbm = createFbm(CONFIG.noise.seed + 3);   // its own noise: not tied to the hills or the old road

// nearestRoad() only sees road within this many metres. It must be at least
// flatWidth + blendWidth (32), because that is how far the road affects the terrain.
export const ROAD_QUERY_RANGE = 40;
const CELL = ROAD_QUERY_RANGE;   // grid cell size in metres

let xs, zs, th;   // samples every `step` metres: position and heading
let sEnd;         // arc length (metres along the road) of the last sample
let grid;         // Map from a grid cell to the list of sample indices inside it
let shift = 0;    // STEP R9 NEW: grows by 1 on every rewind; changes the noise for the retry
let rewinds = 0;  // STEP R9 NEW: how many rewinds happened (debug)

// One number per cell (plain arithmetic, no bitwise ops, so it stays exact)
const cellKey = (i, j) => (i + 32768) * 65536 + (j + 32768);

function addToGrid(k) {
  const key = cellKey(Math.floor(xs[k] / CELL), Math.floor(zs[k] / CELL));
  const list = grid.get(key);
  if (list) list.push(k); else grid.set(key, [k]);
}

// How hard the road turns at arc length s (1/metres, positive = left)
function curvature(s) {
  if (s < 0) return 0;                          // straight lead-in behind the start
  const c = CONFIG.roadCurve;
  const n = fbm(s + c.offset + shift * 1000, 0, c.noise);   // STEP R9 CHANGED: + shift * 1000
  const a = Math.min(1, Math.max(0, Math.abs(n) - c.deadZone) / (1 - c.deadZone)); // 0 inside the dead zone
  return Math.sign(n) * a * c.maxCurv * c.windiness;
}

// STEP R6 NEW: extra bend (1/metres, positive = left) that turns the road toward the LOWER side.
// Sample point: `look` metres ahead of sample i, then `side` metres to its left and right.
function slopeBend(i) {
  const c = CONFIG.roadCurve;
  const { look, side, gain } = c.slope;
  if (gain === 0 || c.windiness === 0) return 0;      // off, or a straight road stays straight
  const t = th[i];
  const px = xs[i] - Math.sin(t) * look;              // the point ahead (forward = (-sin t, -cos t))
  const pz = zs[i] - Math.cos(t) * look;
  const lx = -Math.cos(t), lz = Math.sin(t);          // unit vector pointing LEFT
  const hLeft  = rawHeight(px + lx * side, pz + lz * side);
  const hRight = rawHeight(px - lx * side, pz - lz * side);
  const cross = (hLeft - hRight) / (2 * side);        // > 0: ground is higher on the left
  return -gain * cross * c.windiness;                 // higher on the left -> bend RIGHT (negative)
}

// STEP R9 NEW: is sample n closer than minDist to an OLD part of the road?
// "Old" = more than `gap` metres behind along the road (so our own tail does not count).
function tooClose(n) {
  const c = CONFIG.roadCurve;
  const nc = c.noCross;
  const gapN = Math.round(nc.gap / c.step);           // the gap measured in samples
  const lim = nc.minDist * nc.minDist;
  const ci = Math.floor(xs[n] / CELL), cj = Math.floor(zs[n] / CELL);
  const reach = Math.ceil(nc.minDist / CELL);         // grid cells to search around us
  for (let di = -reach; di <= reach; di++) {
    for (let dj = -reach; dj <= reach; dj++) {
      const list = grid.get(cellKey(ci + di, cj + dj));
      if (!list) continue;
      for (let m = 0; m < list.length; m++) {
        const k = list[m];
        if (n - k <= gapN) continue;                  // too recent: our own tail
        const ex = xs[k] - xs[n], ez = zs[k] - zs[n];
        if (ex * ex + ez * ez < lim) return true;
      }
    }
  }
  return false;
}

// STEP R9 NEW: throw away every sample after index n (from the arrays AND from the grid)
function rewindTo(n) {
  while (xs.length - 1 > n) {
    const k = xs.length - 1;
    // the newest sample is always the LAST entry of its cell list, so pop() removes exactly it
    grid.get(cellKey(Math.floor(xs[k] / CELL), Math.floor(zs[k] / CELL))).pop();
    xs.pop(); zs.pop(); th.pop();
  }
  sEnd = -CONFIG.roadCurve.lead + n * CONFIG.roadCurve.step;
}

// STEP R9 NEW: debug numbers
export const roadStats = () => ({ rewinds, shift, samples: xs.length });

// Throw the table away and start again (call after changing any road setting)
export function resetRoadCurve() {
  const c = CONFIG.roadCurve;
  xs = [0]; zs = [c.lead]; th = [0];            // the road starts `lead` metres behind (0, 0)
  sEnd = -c.lead;
  grid = new Map();
  shift = 0;                                    // STEP R9 NEW
  rewinds = 0;                                  // STEP R9 NEW
  addToGrid(0);
  ensureRoad(0);                                // always have at least the lead-in ready
}

// Extend the table until it reaches arc length s (plus a safety margin)
export function ensureRoad(s) {
  const c = CONFIG.roadCurve;
  const nc = c.noCross;
  // No bend may be tighter than the terrain flattening can handle (radius 33 m)
  const kLimit = 1 / (CONFIG.road.flatWidth + CONFIG.road.blendWidth + 1);
  const goal = s + nc.margin;                    // STEP R9 CHANGED: generate beyond what was asked
  while (sEnd < goal) {
    const i = xs.length - 1;
    let k = curvature(sEnd) + (sEnd < 0 ? 0 : slopeBend(i)) - c.pull * th[i];   // heading change per metre
    k = Math.max(-kLimit, Math.min(kLimit, k));
    const next = th[i] + k * c.step;
    const mid = (th[i] + next) / 2;              // step along the AVERAGE heading: more accurate
    xs.push(xs[i] - Math.sin(mid) * c.step);
    zs.push(zs[i] - Math.cos(mid) * c.step);
    th.push(next);
    sEnd += c.step;
    addToGrid(xs.length - 1);

    // STEP R9 NEW: came too near an old part? Rewind and try again with different noise.
    if (rewinds < nc.maxRewinds && tooClose(xs.length - 1)) {
      rewindTo(Math.max(1, xs.length - 1 - Math.round(nc.back / c.step)));
      shift += 1;
      rewinds += 1;
    }
  }
}

// Position and heading at arc length s (s = 0 is the start line)
export function roadPoint(s, out = { x: 0, z: 0, theta: 0 }) {
  const c = CONFIG.roadCurve;
  ensureRoad(Math.max(s, -c.lead) + 2 * c.step);
  const f = (s + c.lead) / c.step;               // fractional sample index
  const i = Math.min(Math.max(0, Math.floor(f)), xs.length - 2);
  const t = Math.min(1, Math.max(0, f - i));
  out.x = xs[i] + (xs[i + 1] - xs[i]) * t;
  out.z = zs[i] + (zs[i + 1] - zs[i]) * t;
  out.theta = th[i] + (th[i + 1] - th[i]) * t;
  return out;
}

// How sharply the road bends at arc length s (1/metres, always positive).
// 0.03 = a bend of radius 33 m.
export function curvatureAtS(s) {
  const c = CONFIG.roadCurve;
  ensureRoad(Math.max(s, -c.lead) + 2 * c.step);
  const i = Math.min(Math.max(0, Math.floor((s + c.lead) / c.step)), xs.length - 2);
  return Math.abs(th[i + 1] - th[i]) / c.step;
}

// ---------- nearest-road query ----------

// Given the nearest sample `best`, find the exact closest point on the two segments touching it.
// Writes into `out`: { s, dist, x, z, theta, offset }. offset > 0 = left of the road.
function refine(best, x, z, out) {
  const c = CONFIG.roadCurve;
  const lastSeg = xs.length - 2;
  let bestK = -1, bestT = 0, bestD2 = Infinity, bx = 0, bz = 0;

  for (let k = Math.max(0, best - 1); k <= Math.min(lastSeg, best); k++) {
    const ax = xs[k], az = zs[k];
    const sx = xs[k + 1] - ax, sz = zs[k + 1] - az;      // the segment k -> k+1
    let t = ((x - ax) * sx + (z - az) * sz) / (sx * sx + sz * sz);   // where the point projects (0..1)
    t = t < 0 ? 0 : (t > 1 ? 1 : t);                     // stay on the segment
    const px = ax + sx * t, pz = az + sz * t;            // closest point on the segment
    const d2 = (x - px) * (x - px) + (z - pz) * (z - pz);
    if (d2 < bestD2) { bestD2 = d2; bestK = k; bestT = t; bx = px; bz = pz; }
  }
  if (bestK < 0) { out.dist = Infinity; return out; }

  const dx = xs[bestK + 1] - xs[bestK], dz = zs[bestK + 1] - zs[bestK];
  const len = Math.sqrt(dx * dx + dz * dz);
  const fx = dx / len, fz = dz / len;                    // road direction (forward)
  out.dist = Math.sqrt(bestD2);
  out.s = -c.lead + (bestK + bestT) * c.step;
  out.x = bx;
  out.z = bz;
  out.theta = th[bestK] + (th[bestK + 1] - th[bestK]) * bestT;
  out.offset = (x - bx) * fz - (z - bz) * fx;            // left of forward = (fz, -fx)
  return out;
}

const DEFAULT_HIT = { s: 0, dist: Infinity, x: 0, z: 0, theta: 0, offset: 0 };

// Fast query (grid). If no road is within ROAD_QUERY_RANGE, out.dist is Infinity.
// Pass your own `out` object to avoid creating garbage in hot loops.
export function nearestRoad(x, z, out = DEFAULT_HIT) {
  const ci = Math.floor(x / CELL), cj = Math.floor(z / CELL);
  let best = -1, bestD2 = Infinity;
  for (let di = -1; di <= 1; di++) {
    for (let dj = -1; dj <= 1; dj++) {
      const list = grid.get(cellKey(ci + di, cj + dj));
      if (!list) continue;
      for (let n = 0; n < list.length; n++) {
        const k = list[n];
        const ex = xs[k] - x, ez = zs[k] - z;
        const d2 = ex * ex + ez * ez;
        if (d2 < bestD2) { bestD2 = d2; best = k; }
      }
    }
  }
  if (best < 0 || bestD2 > CELL * CELL) { out.dist = Infinity; return out; }
  return refine(best, x, z, out);
}

// Nearest road, but ONLY looking within `range` metres (along the road) of sHint.
// Works at any distance from the road, and never jumps to another branch of the road.
export function nearestRoadNear(x, z, sHint, range, out = { s: 0, dist: Infinity, x: 0, z: 0, theta: 0, offset: 0 }) {
  const c = CONFIG.roadCurve;
  ensureRoad(sHint + range + 2 * c.step);
  const k0 = Math.max(0, Math.floor((sHint - range + c.lead) / c.step));
  const k1 = Math.min(xs.length - 1, Math.ceil((sHint + range + c.lead) / c.step));
  let best = -1, bestD2 = Infinity;
  for (let k = k0; k <= k1; k++) {
    const ex = xs[k] - x, ez = zs[k] - z;
    const d2 = ex * ex + ez * ez;
    if (d2 < bestD2) { bestD2 = d2; best = k; }
  }
  if (best < 0) { out.dist = Infinity; return out; }
  return refine(best, x, z, out);
}

// Slow version (scans EVERY sample, at any distance). Used by the debug benchmark, and by the
// autopilot once, when it is switched on more than 40 m from the road.
export function nearestRoadSlow(x, z, out = { s: 0, dist: Infinity, x: 0, z: 0, theta: 0, offset: 0 }) {
  let best = -1, bestD2 = Infinity;
  for (let k = 0; k < xs.length; k++) {
    const ex = xs[k] - x, ez = zs[k] - z;
    const d2 = ex * ex + ez * ez;
    if (d2 < bestD2) { bestD2 = d2; best = k; }
  }
  return refine(best, x, z, out);
}

// Debug: radius in metres of the tightest bend in the first sMax metres of road
export function tightestRadius(sMax) {
  ensureRoad(sMax);
  const c = CONFIG.roadCurve;
  const last = Math.min(xs.length - 2, Math.floor((sMax + c.lead) / c.step));
  let kMax = 1e-9;
  for (let i = 0; i <= last; i++) kMax = Math.max(kMax, Math.abs(th[i + 1] - th[i]) / c.step);
  return 1 / kMax;
}

resetRoadCurve();