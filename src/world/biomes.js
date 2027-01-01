import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createFbm } from './noise.js';

// The whole world uses ONE biome preset, with colour patches inside it.

const largeNoise = createFbm(CONFIG.noise.seed + 5);   // STEP G6 NEW: where the patches are
const fineNoise = createFbm(CONFIG.noise.seed + 6);    // STEP G6 NEW: small light/dark speckle
const patchColor = new THREE.Color();                  // STEP G6 NEW: scratch colour, reused
const streakNoise = createFbm(CONFIG.noise.seed + 7);  // STEP G12 NEW: long streaks along the wind
const STREAK = { frequency: 1, octaves: 2, lacunarity: 2, gain: 0.5 };

// The preset that is selected now (falls back to forest if the name is misspelled).
export function currentBiome() {
  return CONFIG.biomes[CONFIG.biome.current] ?? CONFIG.biomes.forest;
}

// Writes the ground colour for world position (x, z) into `target` (no new objects).
export function groundColorAt(x, z, target) {
  const biome = currentBiome();
  const { large, fine, fineStrength } = CONFIG.groundPatch;

  // STEP G6 NEW: 1. blend toward the patch colour where the big noise is high
  const amount = THREE.MathUtils.smoothstep(largeNoise(x, z, large), -0.15, 0.35);
  target.set(biome.ground).lerp(patchColor.set(biome.patch), amount);

  // STEP D15 CHANGED: allow a biome (desert) to override fine speckle strength cleanly
  const fineStr = biome.fineStrength ?? fineStrength;
  target.multiplyScalar(1 + fineNoise(x, z, fine) * fineStr);

  // STEP G12 NEW: 3. long streaks of slightly different colour, stretched along the wind
  if (biome.streak) {
    const { angle, along, across } = CONFIG.groundStreak;
    const c = Math.cos(angle), s = Math.sin(angle);
    target.multiplyScalar(1 + streakNoise((x * c + z * s) * along, (-x * s + z * c) * across, STREAK) * biome.streak);
  }
  return target;
}
