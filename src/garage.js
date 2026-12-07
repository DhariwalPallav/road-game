// The garage panel. It now lives INSIDE the menu (in the element with id "garage-slot"),
// so it is shown and hidden together with the menu. Styling is in ui.css (#garage).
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

  const color = Object.assign(document.createElement('input'), { type: 'color', value: state.color });
  const wheels = Object.assign(document.createElement('input'),
    { type: 'range', min: 0.8, max: 1.4, step: 0.05, value: state.wheelScale });
  const ride = Object.assign(document.createElement('input'),
    { type: 'range', min: 0, max: 0.3, step: 0.01, value: state.rideHeight });
  const spoiler = document.createElement('select');
  for (const s of ['none', 'small', 'large']) spoiler.add(new Option(s, s));
  spoiler.value = state.spoiler;

  add('Paint', color, 'color');
  add('Wheel size', wheels, 'wheelScale', Number);
  add('Ride height', ride, 'rideHeight', Number);
  add('Spoiler', spoiler, 'spoiler');

  // STEP 6 CHANGED: no position:fixed box and no G key any more.
  // createUI() runs first and makes the slot; the fallback keeps the garage alive if it is missing.
  (document.getElementById('garage-slot') ?? document.body).append(panel);
}