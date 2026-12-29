// STEP C1 NEW: trees and rocks are solid. Each one is an invisible circle on the ground.
import { ROLL, startRoll } from './roll.js';   // STEP C2 NEW

export const COLLIDE = {
  trunk: 0.35,      // tree circle radius (metres, times the tree's size)
  rock: 0.85,       // rock circle radius (times the rock's size)
  carRadius: 0.95,  // the car is three circles of this size (half the car's width)...
  carHalf: 1.35,    // CHANGED: front and back circles this far from the middle (1.35 + 0.95 = half of 4.6 m)
  slow: 0.8,        // share of speed lost in a head-on hit
  bounce: 0.2,      // share of speed thrown back in a hard head-on hit
};

const CHUNK = 64;              // same as CONFIG.chunk.size
const chunks = new Map();      // "cx,cz" -> list of circles { x, z, r }

// scenery.js calls this every time it builds a chunk
export function setSolids(cx, cz, list) {
  chunks.set(`${cx},${cz}`, list);
}

// Call after the car has moved. Pushes it out of anything it overlaps.
export function collide(v) {
  const cx = Math.round(v.x / CHUNK), cz = Math.round(v.z / CHUNK);

  // forget chunks far behind, so the list does not grow forever
  if (chunks.size > 100) {
    for (const key of chunks.keys()) {
      const [x, z] = key.split(',').map(Number);
      if (Math.abs(x - cx) > 4 || Math.abs(z - cz) > 4) chunks.delete(key);
    }
  }

  const fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw);
  for (let i = cx - 1; i <= cx + 1; i++) {
    for (let j = cz - 1; j <= cz + 1; j++) {
      for (const s of chunks.get(`${i},${j}`) ?? []) {
        for (const end of [1, 0, -1]) {   // CHANGED: front, middle, back circle
          const dx = v.x + fx * end * COLLIDE.carHalf - s.x;
          const dz = v.z + fz * end * COLLIDE.carHalf - s.z;
          const min = s.r + COLLIDE.carRadius;
          const d = Math.hypot(dx, dz);
          if (d >= min || d === 0) continue;
          const nx = dx / d, nz = dz / d;          // direction away from the object
          v.x += nx * (min - d);
          v.z += nz * (min - d);
          // how directly are we driving into it? 0 = sliding past, 1 = head on
          const into = -(fx * nx + fz * nz) * Math.sign(v.speed);
          if (into <= 0) continue;
          if (into > 0.7 && Math.abs(v.speed) >= ROLL.from) {   // STEP C2 NEW: hard hit
            startRoll(Math.abs(v.speed), fx * nz - fz * nx >= 0 ? 1 : -1);
            v.speed = 0;
          } else if (into > 0.7 && Math.abs(v.speed) > 4) v.speed *= -COLLIDE.bounce;
          else v.speed *= 1 - COLLIDE.slow * into;
        }
      }
    }
  }
}