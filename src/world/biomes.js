import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createFbm } from './noise.js';

const fbm = createFbm(CONFIG.noise.seed + 2);   // own seed: independent of hills and road
const forest = new THREE.Color(CONFIG.biome.forestColor);
const desert = new THREE.Color(CONFIG.biome.desertColor);

// STEP R3 CHANGED: 0 = forest, 1 = desert. Now depends on the map position (x, z), not on
// distance along z, because the road no longer runs along -z.
// (CONFIG.biome.yOffset is not used any more.)
export function biomeAt(x, z) {
  const n = fbm(x, z, CONFIG.biomeNoise);
  const b = CONFIG.biome.blend;
  return THREE.MathUtils.smoothstep(n, -b, b);
}

// Writes the ground color for world position (x, z) into `target` (no new objects).
export function groundColorAt(x, z, target) {            // STEP R3 CHANGED: takes x and z
  return target.copy(forest).lerp(desert, biomeAt(x, z));
}