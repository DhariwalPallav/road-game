// STEP T8 NEW: the forest changes as you drive: pine grove -> leafy grove -> open stretch -> repeat.
import { mulberry32 } from './noise.js';

export const FOREST_ZONES = {
  // density = multiplies the forest tree density, leafy = share of near-road trees that are leafy
  kinds: [
    { name: 'pine grove',   density: 1.3,  leafy: 0.12 },
    { name: 'leafy grove',  density: 1.2,  leafy: 0.7 },
    { name: 'open stretch', density: 0.35, leafy: 0.35 },
  ],
  minLength: 300,   // metres
  maxLength: 600,
  blend: 80,        // metres over which one zone fades into the next
  wobble: 50,       // metres: bends the zone borders so they are not straight lines
};

const rng = mulberry32(21);
const ends = [];    // where each zone ends, in metres from the start (same on every run)

// Returns { density, leafy } for a spot in the world
export function forestZoneAt(x, z) {
  const Z = FOREST_ZONES;
  const d = Math.max(0, -z + Math.sin(x * 0.02) * Z.wobble);   // the road mostly heads toward -z
  while (ends.length === 0 || ends[ends.length - 1] <= d) {
    ends.push((ends[ends.length - 1] ?? 0) + Z.minLength + rng() * (Z.maxLength - Z.minLength));
  }
  const i = ends.findIndex((end) => d < end);
  const here = Z.kinds[i % Z.kinds.length], next = Z.kinds[(i + 1) % Z.kinds.length];
  const t = Math.max(0, 1 - (ends[i] - d) / Z.blend);   // 0 inside the zone, rising to 1 at its end
  return {
    density: here.density + (next.density - here.density) * t,
    leafy: here.leafy + (next.leafy - here.leafy) * t,
  };
}