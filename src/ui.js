import './ui.css';
import { CONFIG } from './config.js';
import { quality } from './quality.js';   // STEP P3 CHANGED
import { gameplayStart, gameplayStop } from './sdk.js';
import { getSpeedUnit, setSpeedUnit } from './hud.js';
import { startHint } from './hint.js';    // STEP M8 NEW
import { input, toggleParking } from './input.js';   // CHANGED: to release the handbrake

import { startAudio } from './audio.js';   // CHANGED: phone sound fix

// CHANGED: phones only allow sound after a finger LIFTS or taps, so try again on those events.
// Calling startAudio() again is safe: it only resumes the sound.
for (const type of ['pointerup', 'touchend', 'click', 'keydown']) {
  window.addEventListener(type, startAudio, { capture: true });
}

// Shared flag the game loop reads every frame
export const ui = { paused: true };

// STEP M8 NEW: the controls a player needs differ by device, so the menu hint does too
const IS_TOUCH = window.matchMedia('(pointer: coarse)').matches;
function menuHint() {
  // CHANGED: text now matches the current controls (autopilot left out)
  return IS_TOUCH
    ? 'Hold the <b>right pedal</b> to drive &nbsp; Steer with the arrows<br>Tap the top buttons for cruise and lights'
    : '<kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> or arrows drive &nbsp; <kbd>Space</kbd> handbrake<br>' +
      '<kbd>M</kbd> cruise &nbsp; <kbd>,</kbd> <kbd>.</kbd> or <kbd>[</kbd> <kbd>]</kbd> set speed<br>' +
      '<kbd>C</kbd> camera &nbsp; <kbd>R</kbd> return to road<br>' +
      '<kbd>L</kbd> lights &nbsp; <kbd>H</kbd> low/high beam<br>' +
      '<kbd>Shift</kbd>+<kbd>F</kbd> fullscreen &nbsp; <kbd>O</kbd> or <kbd>Esc</kbd> menu';
}

// CHANGED: required licence credit for the car model (CC BY 4.0). Plain text, no clickable link.
const CREDIT =
  'Car model "Super Saloon" by vinish.dev (vinish.dev/free-3d-models), licensed CC BY 4.0 (modified)<br>' +
  'creativecommons.org/licenses/by/4.0/';

// STEP M9 NEW: which weather each biome allows. Snowfall belongs to the snow biome only.
// (A sandstorm for the desert will be added here later.)
const WEATHER_LABEL = { clear: 'Clear', fog: 'Fog', rain: 'Rain', snow: 'Snow' };
const weatherAllowed = (biome, weather) => weather !== 'snow' || biome === 'snow';

// Turns env.time (0..1, 0 = midnight) into "HH:MM"
function clockText(t) {
  const mins = Math.floor(t * 24 * 60) % (24 * 60);
  const h = String(Math.floor(mins / 60)).padStart(2, '0');
  const m = String(mins % 60).padStart(2, '0');
  return `${h}:${m}`;
}

// createUI receives the parts of the game the menu controls:
// game = { env, weatherState, setWeather, newRoad, setBiome }      // STEP B2 CHANGED
export function createUI(renderer, game) {
  const menu = document.createElement('div');
  menu.id = 'menu';
  menu.innerHTML = `
    <div class="panel">

      <div class="view" data-v="main">
        <h1>Low Poly Highway</h1>
        <p class="tagline">Chill by default.</p>
        <button id="play-btn">PLAY</button>
        <button class="btn2" data-go="garage">GARAGE</button>
        <button class="btn2" data-go="settings">SETTINGS</button>
        <p class="hint">${menuHint()}</p>
        <!-- CHANGED: car credit -->
        <p style="font-size:11px; opacity:0.6; margin:8px 0 0">${CREDIT}</p>
      </div>

      <div class="view" data-v="settings">
        <h2>Settings</h2>
        <label class="row">Volume <input id="vol" type="range" min="0" max="1" step="0.01"></label>
        <label class="row">Quality
          <select id="quality">
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
        </label>
        <label class="row">Speed units
          <select id="units">
            <option value="kmh">km/h</option>
            <option value="mph">mph</option>
          </select>
        </label>
        <!-- STEP B2 NEW: biome picker -->
        <label class="row">Biome
          <select id="biome">
            <option value="forest">Forest</option>
            <option value="desert">Desert</option>
            <option value="snow">Snow</option>
          </select>
        </label>
        <label class="row">Weather
          <select id="weather"></select>  <!-- STEP M9 CHANGED: filled by fillWeather() -->
        </label>
        <label class="row">Time
          <input id="time" type="range" min="0" max="1" step="0.001">
          <span id="clock">12:00</span>
        </label>
        <label class="row">Day cycle
          <select id="cycle">
            <option value="on">On</option>
            <option value="off">Off (frozen)</option>
          </select>
        </label>
        <!-- STEP R5 NEW: road style + NEW ROAD -->
        <label class="row">Road style
          <select id="roadstyle">
            <option value="straight">Straight</option>
            <option value="gentle">Gentle</option>
            <option value="winding" selected>Winding</option>
          </select>
        </label>
        <button class="btn2" id="newroad-btn">NEW ROAD</button>
        <button class="btn2" data-go="main">BACK</button>
      </div>

      <div class="view" data-v="garage">
        <h2>Garage</h2>
        <div id="garage-slot"></div>
        <button class="btn2" data-go="main">BACK</button>
      </div>

    </div>`;

  const pauseBtn = document.createElement('button');
  pauseBtn.id = 'pause-btn';
  pauseBtn.textContent = 'II';
  pauseBtn.title = 'Pause (O or Esc)';
  document.body.append(menu, pauseBtn);

  // Fullscreen button (only if the browser supports it)
  if (document.fullscreenEnabled) {
    const fsBtn = document.createElement('button');
    fsBtn.id = 'fs-btn';
    fsBtn.textContent = '⛶';
    fsBtn.title = 'Fullscreen';
    fsBtn.addEventListener('click', () => {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen().catch(() => {});
      fsBtn.blur();
    });
    document.body.append(fsBtn);
  }

  const playBtn = menu.querySelector('#play-btn');
  const vol = menu.querySelector('#vol');
  vol.value = CONFIG.audio.master;
  vol.addEventListener('input', () => {
    CONFIG.audio.master = Number(vol.value);
  });

  const qSel = menu.querySelector('#quality');
  qSel.value = quality.level;
  qSel.addEventListener('change', () => {
    game.setQuality(qSel.value);   // STEP P3 CHANGED: main.js also rebuilds the world
    qSel.blur();
  });

  // Speed units. The unit itself lives in hud.js.
  const unitSel = menu.querySelector('#units');
  unitSel.addEventListener('change', () => {
    setSpeedUnit(unitSel.value);
    unitSel.blur();
  });

  // STEP B2 NEW: biome picker (main.js rebuilds the world)
  const biomeSel = menu.querySelector('#biome');
  biomeSel.addEventListener('change', () => {
    game.setBiome(biomeSel.value);
    // STEP M9 NEW: if the current weather does not exist in this biome, go back to clear
    if (!weatherAllowed(CONFIG.biome.current, game.weatherState.type)) game.setWeather('clear');
    fillWeather();
    biomeSel.blur();
  });

  // Weather, time of day and day cycle
  const weatherSel = menu.querySelector('#weather');
  const timeInp = menu.querySelector('#time');
  const clock = menu.querySelector('#clock');
  const cycleSel = menu.querySelector('#cycle');

  // STEP M9 NEW: the weather list follows the biome
  function fillWeather() {
    weatherSel.innerHTML = Object.keys(WEATHER_LABEL)
      .filter((w) => weatherAllowed(CONFIG.biome.current, w))
      .map((w) => `<option value="${w}">${WEATHER_LABEL[w]}</option>`)
      .join('');
    weatherSel.value = game.weatherState.type;
  }
  fillWeather();

  weatherSel.addEventListener('change', () => {
    game.setWeather(weatherSel.value);
    weatherSel.blur();
  });
  timeInp.addEventListener('input', () => {
    game.env.time = Number(timeInp.value);
    game.env.update(0);                    // dt = 0: time stays, sky/fog/sun are recomputed NOW
    clock.textContent = clockText(game.env.time);
  });
  timeInp.addEventListener('change', () => timeInp.blur());   // give keys back to the game
  cycleSel.addEventListener('change', () => {
    game.env.cycle = cycleSel.value === 'on';
    cycleSel.blur();
  });

  // STEP R5 NEW: the dropdown only CHOOSES a style; the button builds the road
  const roadSel = menu.querySelector('#roadstyle');
  const newRoadBtn = menu.querySelector('#newroad-btn');
  roadSel.addEventListener('change', () => roadSel.blur());
  newRoadBtn.addEventListener('click', () => {
    game.newRoad(roadSel.value);
    if (input.parking) toggleParking();   // CHANGED: a new road starts with the handbrake off
    newRoadBtn.blur();
  });

  // Switch between main / settings / garage
  let currentView = 'main';
  function showView(name) {
    currentView = name;
    menu.dataset.view = name;
    // Re-read everything that something else may have changed while we were away
    unitSel.value = getSpeedUnit();
    qSel.value = quality.level;
    biomeSel.value = CONFIG.biome.current;              // STEP B2 NEW
    fillWeather();                                      // STEP M9 CHANGED
    timeInp.value = game.env.time;
    clock.textContent = clockText(game.env.time);
    cycleSel.value = game.env.cycle ? 'on' : 'off';
    document.activeElement?.blur();
  }
  menu.querySelectorAll('[data-go]').forEach((b) => {
    b.addEventListener('click', () => showView(b.dataset.go));
  });

  let started = false;
  function setPaused(p, report = true) {
    ui.paused = p;
    menu.classList.toggle('hidden', !p);
    pauseBtn.classList.toggle('hidden', p);
    document.body.classList.toggle('playing', !p);
    if (p && started) playBtn.textContent = 'RESUME';
    if (p) showView('main');                              // pause always opens the main view
    document.activeElement?.blur();
    if (report) (p ? gameplayStop : gameplayStart)();
  }

  playBtn.addEventListener('click', () => { started = true; setPaused(false); });
  pauseBtn.addEventListener('click', () => setPaused(true));

  // CHANGED: O (Options) works like Esc, but does not leave fullscreen.
  // Inside Settings or Garage it goes back; in the main view it pauses/resumes
  window.addEventListener('keydown', (e) => {
    const isO = e.code === 'KeyO' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey;
    if (e.key !== 'Escape' && !isO) return;
    if (ui.paused && currentView !== 'main') { showView('main'); return; }
    if (started) setPaused(!ui.paused);
  });

  // Leaving the tab pauses the game. CrazyGames tracks tab switches itself,
  // so we do NOT report this one.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && started && !ui.paused) setPaused(true, false);
  });

  setPaused(true); // game starts on the menu

  // CHANGED: phones play in landscape only. Held upright, a message covers the game and it pauses.
  const rotate = document.createElement('div');
  rotate.textContent = 'Please rotate your phone ↻';
  rotate.style.cssText = 'position:fixed; inset:0; z-index:3000; align-items:center; justify-content:center;' +
    'background:#0d1838; color:#fff; font:600 20px system-ui, sans-serif; text-align:center; padding:24px';
  document.body.append(rotate);
  const upright = window.matchMedia('(pointer: coarse) and (orientation: portrait)');
  function checkRotation() {
    rotate.style.display = upright.matches ? 'flex' : 'none';
    if (upright.matches && !ui.paused) setPaused(true);
  }
  upright.addEventListener('change', checkRotation);
  checkRotation();

  startHint();     // STEP M8 NEW: shows "Hold GAS to drive" on the first play
}