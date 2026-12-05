// A small DOM panel (top-left). Press G to hide or show it. Only visible while the menu is open.
export function createGarage(state, onChange) {
  const panel = document.createElement('div');
  panel.id = 'garage';                                             // NEW
  panel.style.cssText =
    'position:fixed;left:12px;top:12px;padding:12px;background:rgba(0,0,0,.6);' +
    'color:#fff;font:14px sans-serif;border-radius:8px;display:flex;' +
    'flex-direction:column;gap:8px;';

  function add(text, el, key, parse = (v) => v) {
    const row = document.createElement('label');
    row.style.cssText = 'display:flex;justify-content:space-between;gap:12px;align-items:center;';
    row.append(text, el);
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

  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyG') panel.style.display = panel.style.display === 'none' ? 'flex' : 'none';
  });
  document.body.append(panel);
}