// STEP R5 NEW: apply a road style preset and restart the road from a new seed.
import { CONFIG } from '../config.js';
import { resetRoadCurve } from './roadCurve.js';

export function applyRoadStyle(name, seedOffset) {
  const preset = CONFIG.roadStyles[name] ?? CONFIG.roadStyles.winding;
  CONFIG.roadCurve.windiness = preset.windiness;
  CONFIG.roadCurve.deadZone = preset.deadZone;
  if (seedOffset !== undefined) CONFIG.roadCurve.offset = seedOffset;   // different offset = different road
  resetRoadCurve();   // throw away the cached samples and the grid
}