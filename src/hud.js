// Speedometer HUD. Click it to switch km/h <-> mph.
import './hud.css';

const UNITS = {
  kmh: { label: 'km/h', factor: 3.6 },     // m/s -> km/h
  mph: { label: 'mph',  factor: 2.23694 }, // m/s -> mph
};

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
                 '<span id="speedo-lamp"></span><span id="speedo-set"></span>';
  document.body.append(el);

  const num = el.querySelector('#speedo-num');
  const lab = el.querySelector('#speedo-unit');
  const lamp = el.querySelector('#speedo-lamp');
  const setEl = el.querySelector('#speedo-set');       // STEP 8 NEW
  let shown = -1;       // last number written to the page
  let lampShown = '';   // last lamp state written to the page
  let setShown = '';    // STEP 8 NEW: last set-speed text written to the page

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
    const value = Math.round(Math.abs(speed) * UNITS[unit].factor);
    if (value !== shown) {      // touch the page only when the number changes
      shown = value;
      num.textContent = value;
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