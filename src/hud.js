// Speedometer HUD. Click it to switch km/h <-> mph.
import './hud.css';
import { input } from './input.js'; // STEP M5 NEW: the bar reads the pedal
import { createButtons } from './buttons.js'; // STEP M6 NEW: phone buttons
import { startFpsMeter } from './fpsMeter.js'; // STEP M7 NEW: ?fps counter
import { addDistance, journey, formatDistance } from './journey.js'; // STEP M11 NEW: lifetime distance
import { startToasts } from './toast.js'; // STEP M13 NEW: pop-up messages

const UNITS = {
  kmh: { label: 'km/h', factor: 3.6 },     // m/s -> km/h
  mph: { label: 'mph',  factor: 2.23694 }, // m/s -> mph
};

// STEP M5 CHANGED: the bar shows how far the gas pedal is pressed (move to config.js at cleanup)
const BAR_ATTACK = 0.12;  // seconds to rise when you press (bigger = slower fill)
const BAR_RELEASE = 0.2;  // seconds to fall when you let go

let unit = 'kmh';
try {
  const saved = localStorage.getItem('speedUnit');
  if (saved === 'kmh' || saved === 'mph') unit = saved;
} catch { /* storage blocked: keep the default */ }

// The unit lives HERE only. The menu reads and writes it through these two functions.
let onUnitChange = null;          // set by createHud, so the label refreshes when the unit changes
export function getSpeedUnit() { return unit; }
export function setSpeedUnit(u) {
  if (!UNITS[u]) return;
  unit = u;
  try { localStorage.setItem('speedUnit', unit); } catch { /* ignore */ }
  onUnitChange?.();
}

export function createHud() {
  const el = document.createElement('div');
  el.id = 'speedo';
  el.title = 'Click to change units';
  // STEP 8 CHANGED: a fourth element shows the cruise / autopilot set speed
  el.innerHTML = '<span id="speedo-num">0</span><span id="speedo-unit"></span>' +
                 '<span id="speedo-lamp"></span><span id="speedo-set"></span>' +
                 '<span id="speedo-dist"></span>' +                  // STEP M11 NEW
                 '<span id="speedo-bar"><i></i></span>';   // STEP M4 NEW
  document.body.append(el);

  const num = el.querySelector('#speedo-num');
  const lab = el.querySelector('#speedo-unit');
  const lamp = el.querySelector('#speedo-lamp');
  const setEl = el.querySelector('#speedo-set');       // STEP 8 NEW
  const fill = el.querySelector('#speedo-bar i');      // STEP M4 NEW
  const distEl = el.querySelector('#speedo-dist');     // STEP M11 NEW
  let distShown = '';                                  // STEP M11 NEW
  const updateButtons = createButtons(); // STEP M6 NEW
  startFpsMeter();                       // STEP M7 NEW: does nothing unless ?fps is in the URL
  startToasts();                         // STEP M13 NEW
  let shown = -1;       // last number written to the page
  let lampShown = '';   // last lamp state written to the page
  let setShown = '';    // STEP 8 NEW: last set-speed text written to the page
  let lastTime = performance.now();   // STEP M4 NEW
  let level = 0;                      // bar length, 0..1

  function showUnit() {
    lab.textContent = UNITS[unit].label;
    shown = -1; // force the number to refresh in the new unit
  }
  onUnitChange = showUnit;

  el.addEventListener('click', () => {
    setSpeedUnit(unit === 'kmh' ? 'mph' : 'kmh');
  });
  showUnit();

  // Returned function: call it every frame
  // speed in m/s; lightMode 'auto' | 'on' | 'off'; lampsOn = are the beams really on?
  // STEP 8 NEW: setMode '' | 'cruise' | 'autopilot'; setSpeed in m/s
  return function updateHud(speed, lightMode, lampsOn, setMode = '', setSpeed = 0) {
    updateButtons(lightMode, lampsOn);   // STEP M6 NEW: keep the phone buttons in sync

    // STEP M5 CHANGED: pedal amount (0 = off, 1 = fully pressed), eased so it fills smoothly
    const now = performance.now();
    const dt = (now - lastTime) / 1000;
    lastTime = now;
    addDistance(Math.abs(speed) * Math.min(dt, 0.05)); // STEP M11 NEW: capped, so a long pause adds nothing
    const target = Math.max(0, Math.min(1, input.throttle));
    const tau = target > level ? BAR_ATTACK : BAR_RELEASE;
    level += (target - level) * (1 - Math.exp(-dt / tau));
    fill.style.transform = `scaleX(${level.toFixed(3)})`;

    const value = Math.round(Math.abs(speed) * UNITS[unit].factor);
    if (value !== shown) {      // touch the page only when the number changes
      shown = value;
      num.textContent = value;
    }

    // STEP M11 NEW: lifetime distance, in km or miles to match the speed unit
    const dText = formatDistance(journey.total, unit);   // STEP M12 CHANGED: shared formatter
    if (dText !== distShown) {
      distShown = dText;
      distEl.textContent = 'TOTAL ' + dText;
    }

    const key = lightMode + (lampsOn ? '1' : '0');
    if (key !== lampShown) {
      lampShown = key;
      lamp.textContent = 'LIGHTS ' + lightMode.toUpperCase();
      lamp.classList.toggle('on', lampsOn);
    }

    // STEP 8 NEW: same dirty-check trick for the set-speed label
    const text = setMode
      ? `${setMode.toUpperCase()} ${Math.round(setSpeed * UNITS[unit].factor)} ${UNITS[unit].label}`
      : '';
    if (text !== setShown) {
      setShown = text;
      setEl.textContent = text;
      setEl.classList.toggle('on', text !== '');
    }
  };
}