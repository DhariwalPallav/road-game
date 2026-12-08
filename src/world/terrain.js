// STEP R6 NEW: the raw hills (no road), in their own file so roadCurve.js can use them too.
import { CONFIG } from '../config.js';
import { createFbm } from './noise.js';

const fbm = createFbm(CONFIG.noise.seed);

export function rawHeight(x, z) {
  const n = fbm(x, z, CONFIG.noise);
  return ((n + 1) / 2 - 0.4) * CONFIG.chunk.heightScale;
}