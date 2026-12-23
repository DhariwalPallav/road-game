// The garage panel. It lives INSIDE the menu (in the element with id "garage-slot"),
// so it is shown and hidden together with the menu. Styling is in ui.css (#garage) and garage.css.
import './garage.css';
import { PAINTS, isUnlocked } from './paints.js';                 // STEP M12 NEW
import { journey, formatDistance } from './journey.js';           // STEP M12 NEW
import { getSpeedUnit } from './hud.js';                          // STEP M12 NEW

const LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';

export function createGarage(state, onChange) {
  const panel = document.createElement('div');
  panel.id = 'garage';

  function add(text, el, key, parse = (v) => v) {
    const row = document.createElement('label');
    const name = document.createElement('span');     // STEP 6 NEW: fixed-width name for tidy rows
    name.textContent = text;
    row.append(name, el);
    panel.append(row);
    el.addEventListener('input', () => { state[key] = parse(el.value); onChange(state); });
    el.addEventListener('change', () => el.blur());   // give keys back to the game
  }

  // STEP M12 CHANGED: paint is a row of swatches; some unlock with lifetime distance
  const block = document.createElement('div');
  block.className = 'paint-block';
  block.innerHTML = '<span>Paint</span><div class="paints"></div>' +
                    '<div class="paint-info"></div><div class="paint-bar"><i></i></div>';
  const paintsEl = block.querySelector('.paints');
  const infoEl = block.querySelector('.paint-info');
  const barEl = block.querySelector('.paint-bar i');

  const swatches = PAINTS.map((paint) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch';
    b.style.background = paint.color;
    b.title = paint.name;
    b.innerHTML = LOCK;
    b.addEventListener('click', () => {
      const open = isUnlocked(paint, journey.total);
      if (open) {
        state.color = paint.color;
        onChange(state);
      }
      refreshPaints();                       // redraw first...
      if (!open) {                           // ...then show the message, so it is not wiped
        const left = formatDistance(paint.unlockAt - journey.total, getSpeedUnit());
        infoEl.textContent = `${paint.name} unlocks after ${left} more driving.`;
      }
      b.blur();
    });
    paintsEl.append(b);
    return b;
  });

  // Re-reads the distance and the chosen colour. Called at start and whenever the garage opens.
  function refreshPaints() {
    const total = journey.total;
    const unit = getSpeedUnit();
    PAINTS.forEach((paint, i) => {
      swatches[i].classList.toggle('locked', !isUnlocked(paint, total));
      swatches[i].setAttribute('aria-pressed', String(state.color?.toLowerCase() === paint.color));
    });
    const next = PAINTS.find((p) => !isUnlocked(p, total));
    if (next) {
      infoEl.textContent = `Next paint: ${next.name} at ${formatDistance(next.unlockAt, unit)} ` +
                           `(${formatDistance(next.unlockAt - total, unit)} to go)`;
      barEl.style.width = `${Math.min(100, (total / next.unlockAt) * 100)}%`;
    } else {
      infoEl.textContent = 'All paints unlocked!';
      barEl.style.width = '100%';
    }
  }
  panel.append(block);
  refreshPaints();

  const wheels = Object.assign(document.createElement('input'),
    { type: 'range', min: 0.8, max: 1.4, step: 0.05, value: state.wheelScale });
  const ride = Object.assign(document.createElement('input'),
    { type: 'range', min: 0, max: 0.3, step: 0.01, value: state.rideHeight });
  const spoiler = document.createElement('select');
  for (const s of ['none', 'small', 'large']) spoiler.add(new Option(s, s));
  spoiler.value = state.spoiler;

  add('Wheel size', wheels, 'wheelScale', Number);
  add('Ride height', ride, 'rideHeight', Number);
  add('Spoiler', spoiler, 'spoiler');

  // STEP 6 CHANGED: no position:fixed box and no G key any more.
  // createUI() runs first and makes the slot; the fallback keeps the garage alive if it is missing.
  (document.getElementById('garage-slot') ?? document.body).append(panel);

  // STEP M12 NEW: refresh the locks each time the menu switches to the garage view
  const menu = document.getElementById('menu');
  if (menu) {
    new MutationObserver(() => { if (menu.dataset.view === 'garage') refreshPaints(); })
      .observe(menu, { attributes: true, attributeFilter: ['data-view'] });
  }
}