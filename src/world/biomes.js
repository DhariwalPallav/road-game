import * as THREE from 'three';
import { CONFIG } from '../config.js';

// STEP B1 CHANGED: no more noise mixing. The whole world uses ONE biome preset.

// The preset that is selected now (falls back to forest if the name is misspelled).
export function currentBiome() {
  return CONFIG.biomes[CONFIG.biome.current] ?? CONFIG.biomes.forest;
}

// Writes the ground colour into `target` (no new objects).
// x and z are not needed now, but chunks.js passes them, so the signature stays the same.
export function groundColorAt(x, z, target) {
  return target.set(currentBiome().ground);   // STEP B1 CHANGED
}