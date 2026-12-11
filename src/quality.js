import { CONFIG } from './config.js';

// STEP P3 CHANGED: a quality level now changes how much WORK the game does, not only the sharpness.
// The numbers live in CONFIG.quality.
const KEY = 'roadgame.quality';

export const quality = { level: 'medium', fogFar: Infinity };

export function loadQuality() {
  try {
    const v = localStorage.getItem(KEY);
    if (Object.hasOwn(CONFIG.quality, v)) quality.level = v;
  } catch { /* storage blocked: keep default */ }
}

export function applyQuality(renderer, level = quality.level) {
  quality.level = level;
  const q = CONFIG.quality[level];
  CONFIG.chunk.viewRadius = q.viewRadius;     // used the next time chunks are updated
  CONFIG.grass.spacing = q.grassSpacing;      // used the next time chunks are built
  quality.fogFar = q.fogFar;                  // main.js keeps the fog inside this
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, q.pixelRatio));
  renderer.setSize(window.innerWidth, window.innerHeight);
  try { localStorage.setItem(KEY, level); } catch { /* ignore */ }
}