import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createFbm } from './noise.js';

// A separate noise function (seed + 1) so the road is not tied to the hills.
const fbm = createFbm(CONFIG.noise.seed + 1);

function rawX(d) {
  return fbm(d * CONFIG.road.freqMul, 0, CONFIG.roadNoise);   // CHANGED: calmer road noise
}
const startX = rawX(0);   // subtract this so the road always starts at x = 0

// Sideways offset of the road centre after d metres.
export function roadX(d) {
  return (rawX(d) - startX) * CONFIG.road.amplitude;
}

// Road centre at distance d. (-z is forward in Three.js.)
export function pointAt(d) {
  return new THREE.Vector3(roadX(d), 0, -d);
}

// How sharply the road bends at d (0 = straight).
export function curvatureAt(d) {
  const h = CONFIG.road.curveStep;
  return Math.abs(roadX(d + h) - 2 * roadX(d) + roadX(d - h)) / (h * h);
}