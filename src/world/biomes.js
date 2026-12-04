import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createFbm } from './noise.js';

const fbm = createFbm(CONFIG.noise.seed + 2);   // own seed: independent of hills and road
const forest = new THREE.Color(CONFIG.biome.forestColor);
const desert = new THREE.Color(CONFIG.biome.desertColor);

// 0 = forest, 1 = desert. Depends only on distance along the road.
export function biomeAt(d) {
  const n = fbm(d, CONFIG.biome.yOffset, CONFIG.biomeNoise);
  const b = CONFIG.biome.blend;
  return THREE.MathUtils.smoothstep(n, -b, b);
}

// Writes the ground color for world position z into `target` (no new objects).
export function groundColorAt(z, target) {
  return target.copy(forest).lerp(desert, biomeAt(-z));
}