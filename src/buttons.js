// Tap buttons for phones: lights, cruise, autopilot, handbrake. (STEP M6, whole file)
import './buttons.css';
import { autopilot } from './autopilot.js';
import { cruise, toggleCruise, adjustSpeed } from './cruise.js';
import { input, toggleParking } from './input.js';

const svg = (inner, fill = 'none') =>
  `<svg viewBox="0 0 24 24" fill="${fill}" aria-hidden="true">${inner}</svg>`;
const ICON = {
  lamp:  svg('<path d="M13 5c6 0 8 3 8 7s-2 7-8 7z"/><path d="M3 7h7M3 12h7M3 17h7"/>'),
  gauge: svg('<path d="M3.5 17a9 9 0 1 1 17 0"/><path d="M12 15l4-6"/>'),
  wheel: svg('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/><path d="M3 12h6.5M14.5 12H21M12 14.5V21"/>'),
  brake: svg('<circle cx="12" cy="12" r="6"/><path d="M12 9v3.4M12 15v.1"/><path d="M5 6.5a9.5 9.5 0 0 0 0 11M19 6.5a9.5 9.5 0 0 1 0 11"/>'),
  up:    svg('<path d="M6 15l6-7 6 7z"/>', 'currentColor'),
  down:  svg('<path d="M6 9l6 7 6-7z"/>', 'currentColor'),
};

// One button = one action. A future button = one line here + one element below.
const ACTIONS = {
  lights: () => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyL' })), // same as pressing L
  cruise: toggleCruise,
  pilot: () => { autopilot.on = !autopilot.on; },    // same as pressing P
  up: () => adjustSpeed(1),
  down: () => adjustSpeed(-1),
  hand: toggleParking,
};

const steps = `<div class="steps"><div class="act" data-act="up">${ICON.up}</div>` +
              `<div class="act" data-act="down">${ICON.down}</div></div>`;
const pill = (id, act, icon, label) =>
  `<div class="tb pill" id="${id}"><div class="act main" data-act="${act}">${icon}<b>${label}</b></div>${steps}</div>`;

const light = document.createElement('div');
light.id = 'lightbtn'; light.className = 'tb act'; light.dataset.act = 'lights';
light.innerHTML = `${ICON.lamp}<span><b>AUTO</b><i></i></span>`;

const bar = document.createElement('div');
bar.id = 'topbar';
bar.innerHTML = pill('pill-cruise', 'cruise', ICON.gauge, 'CRUISE') +
                pill('pill-pilot', 'pilot', ICON.wheel, 'AUTOPILOT') +
                `<div class="tb act solo" id="hand" data-act="hand">${ICON.brake}<b>HANDBRAKE</b></div>`;
document.body.append(light, bar);

for (const root of [light, bar]) {
  root.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    e.preventDefault();
    ACTIONS[el.dataset.act]?.();
  });
  root.addEventListener('contextmenu', (e) => e.preventDefault());
}

// Returned function: call it every frame. It only touches the page when something changed.
export function createButtons() {
  const label = light.querySelector('b');
  let shown = '';
  return function update(lightMode, lampsOn) {
    const key = [lightMode, lampsOn, cruise.on, autopilot.on, input.parking].join();
    if (key === shown) return;
    shown = key;
    light.dataset.mode = lightMode;
    light.classList.toggle('lit', lampsOn);
    label.textContent = lightMode.toUpperCase();
    bar.querySelector('#pill-cruise').classList.toggle('on', cruise.on);
    bar.querySelector('#pill-pilot').classList.toggle('on', autopilot.on);
    bar.querySelector('#hand').classList.toggle('on', input.parking);
    bar.classList.toggle('speedable', cruise.on || autopilot.on); // ▲▼ only do something then
  };
}