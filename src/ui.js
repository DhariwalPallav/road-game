import './ui.css';
import { CONFIG } from './config.js';
import { quality, applyQuality } from './quality.js';
import { gameplayStart, gameplayStop } from './sdk.js';            // NEW

// Shared flag the game loop reads every frame
export const ui = { paused: true };

export function createUI(renderer) {
  const menu = document.createElement('div');
  menu.id = 'menu';
  menu.innerHTML = `
    <div class="panel">
      <h1>Road Game</h1>
      <p class="tagline">Chill by default.</p>
      <button id="play-btn">PLAY</button>
      <label class="row">Volume <input id="vol" type="range" min="0" max="1" step="0.01"></label>
      <label class="row">Quality
        <select id="quality">
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
        </select>
      </label>
      <p class="hint"><kbd>Esc</kbd> pause &nbsp; <kbd>P</kbd> autopilot</p>
    </div>`;

  const pauseBtn = document.createElement('button');
  pauseBtn.id = 'pause-btn';
  pauseBtn.textContent = 'II';
  pauseBtn.title = 'Pause (Esc)';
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
    applyQuality(renderer, qSel.value);
    qSel.blur();
  });

  let started = false;
  function setPaused(p, report = true) {                           // CHANGED: new argument
    ui.paused = p;
    menu.classList.toggle('hidden', !p);
    pauseBtn.classList.toggle('hidden', p);
    if (p && started) playBtn.textContent = 'RESUME';
    document.activeElement?.blur();
    if (report) (p ? gameplayStop : gameplayStart)();              // NEW: tell the portal
  }

  playBtn.addEventListener('click', () => { started = true; setPaused(false); });
  pauseBtn.addEventListener('click', () => setPaused(true));
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && started) setPaused(!ui.paused);
  });

  // Leaving the tab pauses the game. CrazyGames tracks tab switches itself,
  // so we do NOT report this one.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && started && !ui.paused) setPaused(true, false);  // CHANGED
  });

  setPaused(true); // game starts on the menu
}