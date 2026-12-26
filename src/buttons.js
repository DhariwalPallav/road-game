// STEP U1 (whole file): the phone buttons from your design.
import './buttons.css';
import './icons.css';   // STEP U3 NEW
import { cruise, toggleCruise } from './cruise.js';
import { input, toggleParking } from './input.js';
import { getSpeedUnit } from './hud.js';
import { CONFIG } from './config.js';              // STEP U2 NEW
import { journey, formatDistance } from './journey.js';   // STEP U2 NEW

// STEP U3 CHANGED: the symbols come from icons.css
const ic = (name) => `<span class="ic"><i class="i-${name}"></i></span>`;
const key = (code) => window.dispatchEvent(new KeyboardEvent('keydown', { code }));

// id, action, picture
const LIST = [
  ['lights', () => key('KeyL'), ic('lights') + '<b class="line"></b>'],
  ['return', () => key('KeyR'), ic('ret')],
  ['full', null, ic('full')],
  ['cruise', toggleCruise, ic('cruise')],
  ['pilot', null, ic('pilot')],        // STEP U3: autopilot is switched off for now (red)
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
els.full.addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.().catch(() => {});
});
const dist = document.createElement('span');   // STEP U2 NEW: distance under the speed

// the SET SPEED box: left third = minus, right third = plus
els.speed = make('speed', '<b data-d="-1">−</b><span><small>SET SPEED</small><i></i></span><b data-d="1">+</b>');
press(els.speed, (e) => {
  const d = Number(e.target.closest('[data-d]')?.dataset.d);
  // STEP U2 CHANGED: works even while cruise is off
  const { min, max, step } = CONFIG.cruise;
  if (d) cruise.target = Math.min(max, Math.max(min, cruise.target + d * step));
});

// Returned function: called every frame. It only touches the page when something changed.
export function createButtons() {
  const number = els.speed.querySelector('i');
  let shown = '';
  // STEP U4 NEW: the blue lines climb the rim with speed and meet at the top
  const TOP_KMH = 108;   // speed at which the two lines meet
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
    const state = [lightMode, lampsOn, cruise.on, input.parking, value, unit].join();
    if (state === shown) return;
    shown = state;
    els.lights.classList.toggle('lit', lampsOn && lightMode !== 'off');   // symbol glows
    els.lights.classList.toggle('auto', lightMode === 'auto');            // line glows
    els.cruise.classList.toggle('lit', cruise.on);
    els.hand.classList.toggle('lit', input.parking);
    number.textContent = `${value} ${unit === 'mph' ? 'mph' : 'km/h'}`;
  };
}