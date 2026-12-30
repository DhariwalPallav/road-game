// STEP U1 (whole file): the phone buttons from your design.
import './buttons.css';
import './icons.css';   // STEP U3 NEW
import './buttons-fix.css';   // CHANGED: phone lights tap + autopilot gap
import { autopilot } from './autopilot.js';   // STEP U5
import { cruise, toggleCruise, adjustSpeed } from './cruise.js';
import { input, toggleParking } from './input.js';
import { getSpeedUnit } from './hud.js';
import { CONFIG } from './config.js';              // STEP U2 NEW
import { journey, formatDistance } from './journey.js';   // STEP U2 NEW

// STEP U3 CHANGED: the symbols come from icons.css
const ic = (name) => `<span class="ic"><i class="i-${name}"></i></span>`;
const key = (code) => window.dispatchEvent(new KeyboardEvent('keydown', { code }));

// STEP U5 NEW: low and high beam
const BEAMS = {
  low:  { intensity: 500,  distance: 70,  angle: 0.55, aim: 25 },
  high: { intensity: 1600, distance: 130, angle: 0.45, aim: 45 },
};
let high = false;
function toggleBeam() {
  high = !high;
  Object.assign(CONFIG.lights.beam, high ? BEAMS.high : BEAMS.low);
}
const half = (name, rays) => `<span class="half" data-beam="${name}"><svg viewBox="0 0 24 24">` +
  `<path d="M13 5c6 0 8 3 8 7s-2 7-8 7z${rays}"/></svg><small>${name.toUpperCase()}</small></span>`;

// STEP U5 NEW: H = low/high beam, Shift+F = fullscreen
function toggleFull() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.().catch(() => {});
}
window.addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || !document.body.classList.contains('playing')) return;
  if (e.code === 'KeyH') toggleBeam();
  if (e.code === 'KeyF' && e.shiftKey) toggleFull();
});

// id, action, picture
const LIST = [
  // STEP U5: one button, two halves. Tap the other half to change beam, the same half to change AUTO/ON/OFF
  ['lights', (e) => {
    const half = e.target.closest('[data-beam]')?.dataset.beam;
    if (!half) return;
    if ((half === 'high') !== high) toggleBeam(); else key('KeyL');
  }, half('low', 'M10 7l-7 3M10 12l-7 3M10 17l-7 3') + half('high', 'M3 7h7M3 12h7M3 17h7')],
  ['return', () => key('KeyR'), ic('ret')],
  ['full', null, ic('full')],
  ['cruise', toggleCruise, ic('cruise')],
  // CHANGED: the autopilot button is removed until after launch
  ['gear', () => document.getElementById('pause-btn')?.click(), ic('gear')],
  ['hand', toggleParking, ic('hand')],
];

const make = (id, html) => {
  const el = document.createElement('div');
  el.id = 'hb-' + id;
  el.className = 'hb';
  el.setAttribute('role', 'button');
  el.setAttribute('aria-label', id);
  el.innerHTML = html;
  document.body.append(el);
  return el;
};
const press = (el, action) => {
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); action(e); });
  el.addEventListener('contextmenu', (e) => e.preventDefault());
};

const els = {};
for (const [id, action, html] of LIST) {
  els[id] = make(id, html);
  if (action) press(els[id], action);
}
// fullscreen needs a real "click": browsers refuse it on finger-down
els.full.addEventListener('click', toggleFull);
const dist = document.createElement('span');   // STEP U2 NEW: distance under the speed

// the SET SPEED box: left third = minus, right third = plus
els.speed = make('speed', '<b data-d="-1">−</b><span><small>SET SPEED</small><i></i></span><b data-d="1">+</b>');
press(els.speed, (e) => {
  const d = Number(e.target.closest('[data-d]')?.dataset.d);
  if (d) adjustSpeed(d);   // STEP U5 CHANGED: same path as the keys
});

// Returned function: called every frame. It only touches the page when something changed.
export function createButtons() {
  const number = els.speed.querySelector('i');
  let shown = '';
  // STEP U4 NEW: the blue lines climb the rim with speed and meet at the top
  const TOP_KMH = 140;   // speed at which the two lines meet
  let gauge = null, lastLen = 0;
  const climb = () => {
    const speedo = document.getElementById('speedo');
    if (!speedo) return;
    if (!gauge) {
      speedo.insertAdjacentHTML('beforeend', '<svg id="hb-gauge" viewBox="410 578 525 150" aria-hidden="true">' +
        '<path pathLength="100" d="M509.7 678A188 188 0 0 1 672.5 584"/>' +
        '<path pathLength="100" d="M835.3 678A188 188 0 0 0 672.5 584"/></svg>');
      gauge = [...speedo.querySelectorAll('#hb-gauge path')];
    }
    const shownSpeed = Number(document.getElementById('speedo-num')?.textContent) || 0;
    const kmh = shownSpeed * (getSpeedUnit() === 'mph' ? 1.609 : 1);
    const len = Math.round(14 + 86 * Math.min(1, kmh / TOP_KMH));
    if (len === lastLen) return;
    lastLen = len;
    for (const path of gauge) path.style.strokeDasharray = `${len} 200`;
  };
  return function update(lightMode, lampsOn) {
    climb();
    const unit = getSpeedUnit();
    // STEP U2 NEW: hud.js creates #speedo first, so the distance line can be added to it
    if (!dist.isConnected) { dist.id = 'hb-dist'; document.getElementById('speedo')?.append(dist); }
    const km = formatDistance(journey.total, unit);
    if (dist.textContent !== km) dist.textContent = km;
    const value = Math.round(cruise.target * (unit === 'mph' ? 2.23694 : 3.6));
    const state = [lightMode, lampsOn, cruise.on, autopilot.on, input.parking, high, value, unit].join();
    if (state === shown) return;
    shown = state;
    els.lights.classList.toggle('lit', lampsOn && lightMode !== 'off');   // symbol glows
    els.lights.classList.toggle('auto', lightMode === 'auto');            // line glows
    els.cruise.classList.toggle('lit', cruise.on);
    for (const h of els.lights.querySelectorAll('.half')) h.classList.toggle('sel', (h.dataset.beam === 'high') === high);
    els.speed.querySelector('small').textContent = autopilot.on ? 'AUTOPILOT' : (cruise.on ? 'CRUISE' : 'SET SPEED');
    els.hand.classList.toggle('lit', input.parking);
    number.textContent = `${value} ${unit === 'mph' ? 'mph' : 'km/h'}`;
  };
}