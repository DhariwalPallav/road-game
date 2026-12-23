// Pop-up messages and the "new paint unlocked" announcement. (STEP M13, whole file)
import './toast.css';
import { onUnlock } from './journey.js';

let el = null;
let timer = 0;

// Shows a message for a few seconds. html may contain simple tags (b, small, span).
export function showToast(html, ms = 6000) {
  if (!el) return;
  el.innerHTML = html;
  el.classList.add('show');
  clearTimeout(timer);
  timer = setTimeout(() => el.classList.remove('show'), ms);
}

// Call once at start (hud.js does it).
export function startToasts() {
  if (el) return;
  el = document.createElement('div');
  el.id = 'toast';
  document.body.append(el);
  onUnlock((paint) => showToast(
    `<span class="dot" style="background:${paint.color}"></span>` +
    `<span class="text">New paint unlocked: <b>${paint.name}</b>` +
    `<small>Pause menu, then Garage</small></span>`));
}