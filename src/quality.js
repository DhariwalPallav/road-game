import { CONFIG } from './config.js';

// STEP P3 CHANGED: a quality level now changes how much WORK the game does, not only the sharpness.
// The numbers live in CONFIG.quality.
const KEY = 'roadgame.quality';

// STEP M7 NEW: players who never chose a level get one by device. A saved choice always wins.
// Measured on a real Android phone: Medium 59 FPS, Low 66-68 but visibly blurry, so phones
// start on Medium. Change PHONE_DEFAULT here if a weaker phone needs Low.
const PHONE_DEFAULT = 'medium';
const DESKTOP_DEFAULT = 'medium';

export const quality = { level: DESKTOP_DEFAULT, fogFar: Infinity };

export function loadQuality() {
  const isTouch = window.matchMedia('(pointer: coarse)').matches;
  quality.level = isTouch ? PHONE_DEFAULT : DESKTOP_DEFAULT;
  try {
    const v = localStorage.getItem(KEY);
    if (Object.hasOwn(CONFIG.quality, v)) quality.level = v;
  } catch { /* storage blocked: keep the device default */ }
}

// level is given only when the player picks one in Settings. Starting the game calls
// this WITHOUT a level, so the device default is never saved as if the player chose it.
export function applyQuality(renderer, level) {
  if (level !== undefined) quality.level = level;
  const q = CONFIG.quality[quality.level];
  CONFIG.chunk.viewRadius = q.viewRadius;     // used the next time chunks are updated
  CONFIG.grass.spacing = q.grassSpacing;      // used the next time chunks are built
  quality.fogFar = q.fogFar;                  // main.js keeps the fog inside this
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, q.pixelRatio));
  renderer.setSize(window.innerWidth, window.innerHeight);
  if (level !== undefined) {
    try { localStorage.setItem(KEY, level); } catch { /* ignore */ }
  }
}