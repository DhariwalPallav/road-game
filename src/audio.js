import { CONFIG } from './config.js';

let ctx = null;
let engineOsc, engineFilter, engineGain, windFilter, windGain;

// Must run from a user gesture (click or key), or browsers keep audio muted.
export function startAudio() {
  if (ctx) { ctx.resume(); return; }
  ctx = new AudioContext();

  // Engine: sawtooth tone -> low-pass filter -> volume
  engineOsc = ctx.createOscillator();
  engineOsc.type = 'sawtooth';
  engineFilter = ctx.createBiquadFilter();
  engineFilter.type = 'lowpass';
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  engineOsc.connect(engineFilter).connect(engineGain).connect(ctx.destination);
  engineOsc.start();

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
  noise.connect(windFilter).connect(windGain).connect(ctx.destination);
  noise.start();
}

export function updateAudio(speed) {
  if (!ctx) return;
  const a = CONFIG.audio;
  const s = Math.abs(speed);
  const t = ctx.currentTime;
  const k = Math.min(1, s / a.windMaxSpeed);

  engineOsc.frequency.setTargetAtTime(a.engineBase + s * a.enginePitch, t, 0.1);
  engineFilter.frequency.setTargetAtTime(250 + s * 15, t, 0.1);
  engineGain.gain.setTargetAtTime(a.master * a.engineVol * (0.4 + 0.6 * k), t, 0.1);
  windFilter.frequency.setTargetAtTime(400 + k * 800, t, 0.2);
  windGain.gain.setTargetAtTime(a.master * a.windVol * k * k, t, 0.2);
}

// Mute when the tab is hidden, resume when it comes back
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend(); else ctx.resume();
});