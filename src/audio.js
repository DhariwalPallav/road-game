import { CONFIG } from './config.js';
import { createEngine } from './engine.js';   // STEP A1 NEW: the engine lives in its own file

let ctx = null;
let master, engine, windFilter, windGain;
let lastTime = 0;

// Must run from a user gesture (click or key), or browsers keep audio muted.
export function startAudio() {
  if (ctx) { ctx.resume(); return; }
  ctx = new AudioContext();

  // STEP A1 NEW: everything goes through one master volume and a gentle limiter,
  // so loud moments can never clip and the Volume slider is one number.
  master = ctx.createGain();
  master.gain.value = CONFIG.audio.master;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -14;
  limiter.ratio.value = 4;
  master.connect(limiter).connect(ctx.destination);

  engine = createEngine(ctx, master);   // STEP A1 CHANGED

  // Wind: 2 seconds of random noise, looped -> band-pass filter -> volume
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  noise.loop = true;
  windFilter = ctx.createBiquadFilter();
  windFilter.type = 'bandpass';
  windFilter.frequency.value = 500;
  windGain = ctx.createGain();
  windGain.gain.value = 0;
  noise.connect(windFilter).connect(windGain).connect(master);   // STEP A1 CHANGED: via the master
  noise.start();
  lastTime = ctx.currentTime;
}

export function updateAudio(speed) {
  if (!ctx) return;
  const a = CONFIG.audio;
  const t = ctx.currentTime;
  const dt = Math.min(Math.max(t - lastTime, 0), 0.1);   // seconds since the last call
  lastTime = t;
  const k = Math.min(1, Math.abs(speed) / a.windMaxSpeed);

  master.gain.setTargetAtTime(a.master, t, 0.05);                 // STEP A1 CHANGED: one place for volume
  engine.update(speed, dt, t, a.engineVol);                       // STEP A1 CHANGED
  windFilter.frequency.setTargetAtTime(400 + k * 800, t, 0.2);
  windGain.gain.setTargetAtTime(a.windVol * k * k, t, 0.2);       // STEP A1 CHANGED: no master here any more
}

// Mute when the tab is hidden, resume when it comes back
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend(); else ctx.resume();
});