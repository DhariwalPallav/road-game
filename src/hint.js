// First-drive hint: shows until the player first drives, then never again. (STEP M8, whole file)
import './hint.css';
import { input } from './input.js';

const KEY = 'roadgame.hintSeen';
const GIVE_UP = 15; // seconds of play after which the hint fades (it returns next visit if you never drove)
const IS_TOUCH = window.matchMedia('(pointer: coarse)').matches;
// CHANGED: the phone pedals have no "GAS" label, so say which pedal
const TEXT = IS_TOUCH ? 'Hold the <b>right pedal</b> to drive' : 'Press <kbd>W</kbd> or <kbd>↑</kbd> to drive';

export function startHint() {
  try { if (localStorage.getItem(KEY) === '1') return; } catch { /* storage blocked: show it */ }

  const el = document.createElement('div');
  el.id = 'hint';
  el.innerHTML = TEXT;
  document.body.append(el);

  let played = 0;               // seconds spent in the game (menu time does not count)
  let last = performance.now();
  function tick(now) {
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    const playing = document.body.classList.contains('playing');
    if (playing) played += dt;

    if (input.throttle > 0) {   // the player drove: remember it and clean up
      try { localStorage.setItem(KEY, '1'); } catch { /* ignore */ }
      document.body.classList.remove('hint-on');
      el.remove();
      return;                   // the loop ends here
    }
    const show = playing && played < GIVE_UP;
    el.classList.toggle('show', show);
    document.body.classList.toggle('hint-on', show && IS_TOUCH); // pulses the Gas pedal (see hint.css)
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}