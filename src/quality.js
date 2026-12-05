const PRESETS = { low: 1, medium: 1.5, high: 2 }; // max pixel ratio per level
const KEY = 'roadgame.quality';

export const quality = { level: 'medium' };

export function loadQuality() {
  try {
    const v = localStorage.getItem(KEY);
    if (Object.hasOwn(PRESETS, v)) quality.level = v;
  } catch { /* storage blocked: keep default */ }
}

export function applyQuality(renderer, level = quality.level) {
  quality.level = level;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, PRESETS[level]));
  renderer.setSize(window.innerWidth, window.innerHeight);
  try { localStorage.setItem(KEY, level); } catch { /* ignore */ }
}