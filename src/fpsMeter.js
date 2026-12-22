// Tiny FPS counter for real-device tests. Add ?fps to the URL (NOT ?debug: that slows the game).
// It runs its own loop, so it costs almost nothing. (STEP M7, whole file)
import { quality } from './quality.js';

export function startFpsMeter() {
  if (!new URLSearchParams(location.search).has('fps')) return;
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;left:12px;top:72px;z-index:3000;padding:3px 9px;' +
    'border-radius:8px;font:600 13px system-ui,sans-serif;color:#fff;background:rgba(0,0,0,.5);pointer-events:none';
  document.body.append(el);

  let frames = 0;
  let since = performance.now();
  function tick(now) {
    frames++;
    if (now - since >= 500) {   // update the text twice a second
      el.textContent = `FPS ${Math.round((frames * 1000) / (now - since))} · ${quality.level}`;
      frames = 0;
      since = now;
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}