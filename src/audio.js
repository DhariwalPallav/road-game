import { CONFIG } from './config.js';
import { createEngine } from './engine.js';
import { createTyres } from './tyres.js';

let ctx = null;
let master, engine, tyres;
let pinkBuffer = null;
let windFilter, windGain;                        // car aerodynamic wind rush
let buffetFilter, buffetGain;                    // low car cabin wind buffeting
let ambFilter, ambGain;                          // biome environment breeze
let rainLowFilter, rainLowGain;                  // STEP AUDIO3 NEW: cosy rainfall wash
let rainHighFilter, rainHighGain;                // STEP AUDIO3 NEW: soft rain droplet shimmer
let murmFilter, murmGain;                        // murmuration rushing wings
let nextCallTime = 0;
let nextCricketTime = 0;
let lastTime = 0;

// Pink noise sounds warm & natural like real air, leaves, and rain
function createPinkNoiseBuffer(audioCtx, seconds = 3) {
  const len = Math.floor(audioCtx.sampleRate * seconds);
  const buffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
  const out = buffer.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
    b6 = white * 0.115926;
  }
  return buffer;
}

function connectPanned(node, panValue) {
  if (ctx.createStereoPanner) {
    const pan = ctx.createStereoPanner();
    pan.pan.value = panValue;
    node.connect(pan).connect(master);
    return pan;
  }
  node.connect(master);
  return null;
}

// Soothing FM-trilled bird phrase (kept gentle so it sits naturally in the sky)
function triggerBirdPhrase(closeness, now, isMurm) {
  const syllables = isMurm ? 1 : (Math.random() < 0.65 ? 2 : 3);
  const baseHz = (isMurm ? 2100 : 2400) + Math.random() * 1200;
  const panVal = (Math.random() * 2 - 1) * 0.7;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = baseHz * 1.08;
  filter.Q.value = 1.8;
  const pan = connectPanned(filter, panVal);

  let cursor = now;
  for (let i = 0; i < syllables; i++) {
    const dur = 0.08 + Math.random() * 0.075;
    const carrier = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modGain = ctx.createGain();
    const env = ctx.createGain();

    carrier.type = 'sine';
    const noteHz = baseHz * (0.92 + Math.random() * 0.22);
    carrier.frequency.setValueAtTime(noteHz, cursor);
    carrier.frequency.exponentialRampToValueAtTime(noteHz * (1.14 + Math.random() * 0.16), cursor + dur * 0.42);
    carrier.frequency.exponentialRampToValueAtTime(noteHz * (0.87 + Math.random() * 0.09), cursor + dur);

    mod.type = 'sine';
    mod.frequency.value = 26 + Math.random() * 30;
    modGain.gain.value = noteHz * (0.035 + Math.random() * 0.04);

    // STEP AUDIO3 CHANGED: slightly softer so birds blend soothingly into the breeze
    const peak = (isMurm ? 0.011 : 0.018) * closeness * (0.75 + Math.random() * 0.4);
    env.gain.setValueAtTime(0.0001, cursor);
    env.gain.linearRampToValueAtTime(peak, cursor + dur * 0.25);
    env.gain.exponentialRampToValueAtTime(0.0001, cursor + dur);

    mod.connect(modGain).connect(carrier.frequency);
    carrier.connect(env).connect(filter);

    carrier.start(cursor);
    mod.start(cursor);
    carrier.stop(cursor + dur + 0.02);
    mod.stop(cursor + dur + 0.02);

    if (i === syllables - 1) {
      carrier.onended = () => {
        filter.disconnect();
        if (pan) pan.disconnect();
      };
    }
    cursor += dur + 0.05 + Math.random() * 0.055;
  }
}

// Soft breathy bat wing-flutter
function triggerBatFlutter(closeness, now) {
  const panVal = (Math.random() * 2 - 1) * 0.75;
  const src = ctx.createBufferSource();
  src.buffer = pinkBuffer;
  src.loop = true;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 620 + Math.random() * 280;
  filter.Q.value = 2.0;

  const env = ctx.createGain();
  const dur = 0.12 + Math.random() * 0.08;
  env.gain.setValueAtTime(0.0001, now);
  env.gain.linearRampToValueAtTime(0.028 * closeness, now + 0.03);
  env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

  src.connect(filter).connect(env);
  const pan = connectPanned(env, panVal);

  src.start(now, Math.random() * 2);
  src.stop(now + dur + 0.02);
  src.onended = () => {
    env.disconnect();
    if (pan) pan.disconnect();
  };
}

// Subtle distant night cricket pulse
function triggerCricket(vol, now) {
  const osc = ctx.createOscillator();
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  const env = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.value = 4000 + Math.random() * 320;

  lfo.type = 'sine';
  lfo.frequency.value = 32 + Math.random() * 6;
  lfoGain.gain.value = vol * 0.45;

  const dur = 0.26 + Math.random() * 0.14;
  env.gain.setValueAtTime(0.0001, now);
  env.gain.linearRampToValueAtTime(vol, now + 0.035);
  env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

  lfo.connect(lfoGain).connect(env.gain);
  osc.connect(env);
  const pan = connectPanned(env, (Math.random() * 2 - 1) * 0.85);

  osc.start(now);
  lfo.start(now);
  osc.stop(now + dur + 0.02);
  lfo.stop(now + dur + 0.02);
  osc.onended = () => {
    env.disconnect();
    if (pan) pan.disconnect();
  };
}

// Must run from a user gesture (click or key), or browsers keep audio muted.
export function startAudio() {
  if (ctx) { ctx.resume(); return; }
  ctx = new AudioContext();

  master = ctx.createGain();
  master.gain.value = CONFIG.audio.master;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -14;
  limiter.ratio.value = 4;
  master.connect(limiter).connect(ctx.destination);

  engine = createEngine(ctx, master);
  tyres = createTyres(ctx, master);

  pinkBuffer = createPinkNoiseBuffer(ctx, 3);
  const noise = ctx.createBufferSource();
  noise.buffer = pinkBuffer;
  noise.loop = true;

  // 1. Car aerodynamic wind rush
  windFilter = ctx.createBiquadFilter();
  windFilter.type = 'bandpass';
  windFilter.frequency.value = 400;
  windFilter.Q.value = 0.65;
  windGain = ctx.createGain();
  windGain.gain.value = 0;
  noise.connect(windFilter).connect(windGain).connect(master);

  // 2. Low-frequency car cabin wind buffeting
  buffetFilter = ctx.createBiquadFilter();
  buffetFilter.type = 'lowpass';
  buffetFilter.frequency.value = 105;
  buffetGain = ctx.createGain();
  buffetGain.gain.value = 0;
  noise.connect(buffetFilter).connect(buffetGain).connect(master);

  // 3. Soothing biome environment breeze with slow, gentle swells
  ambFilter = ctx.createBiquadFilter();
  ambFilter.type = 'bandpass';
  ambFilter.frequency.value = 340;
  ambFilter.Q.value = 0.9;
  ambGain = ctx.createGain();
  ambGain.gain.value = 0;
  const gustLfo = ctx.createOscillator();
  const gustDepth = ctx.createGain();
  gustLfo.frequency.value = 0.09;   // STEP AUDIO3 CHANGED: slower, calmer breathing breeze
  gustDepth.gain.value = 95;
  gustLfo.connect(gustDepth).connect(ambFilter.frequency);
  gustLfo.start();
  noise.connect(ambFilter).connect(ambGain).connect(master);

  // 4. STEP AUDIO3 NEW: cosy rainfall wash + gentle droplet shimmer
  rainLowFilter = ctx.createBiquadFilter();
  rainLowFilter.type = 'bandpass';
  rainLowFilter.frequency.value = 680;
  rainLowFilter.Q.value = 0.6;
  rainLowGain = ctx.createGain();
  rainLowGain.gain.value = 0;
  noise.connect(rainLowFilter).connect(rainLowGain).connect(master);

  rainHighFilter = ctx.createBiquadFilter();
  rainHighFilter.type = 'bandpass';
  rainHighFilter.frequency.value = 2400;
  rainHighFilter.Q.value = 1.2;
  rainHighGain = ctx.createGain();
  rainHighGain.gain.value = 0;
  noise.connect(rainHighFilter).connect(rainHighGain).connect(master);

  // 5. Starling murmuration rushing-wings wave
  murmFilter = ctx.createBiquadFilter();
  murmFilter.type = 'bandpass';
  murmFilter.frequency.value = 920;
  murmFilter.Q.value = 1.1;
  murmGain = ctx.createGain();
  murmGain.gain.value = 0;
  const wingWave = ctx.createOscillator();
  const wingWaveDepth = ctx.createGain();
  wingWave.frequency.value = 0.25;
  wingWaveDepth.gain.value = 240;
  wingWave.connect(wingWaveDepth).connect(murmFilter.frequency);
  wingWave.start();
  noise.connect(murmFilter).connect(murmGain).connect(master);

  noise.start();
  lastTime = ctx.currentTime;
}

const BIOME_WIND = {
  forest: { freq: 320, vol: 0.055 },
  desert: { freq: 520, vol: 0.068 },
  snow:   { freq: 740, vol: 0.075 },
};

// STEP AUDIO3 CHANGED: accepts `drive` ({ throttle, brake, handbrake, steer })
export function updateAudio(speed, surface = 0, birdSound = null, envState = null, drive = null) {
  if (!ctx) return;
  const a = CONFIG.audio;
  const t = ctx.currentTime;
  const dt = Math.min(Math.max(t - lastTime, 0), 0.1);
  lastTime = t;

  const absSpeed = Math.abs(speed);
  const k = Math.min(1, absSpeed / a.windMaxSpeed);

  master.gain.setTargetAtTime(a.master, t, 0.05);
  engine.update(speed, dt, t, a.engineVol, drive?.throttle ?? 0);
  tyres.update(speed, surface, t, drive?.brake ?? 0, !!drive?.handbrake, drive?.steer ?? 0);

  // Car aerodynamic wind rush + low cabin buffeting
  windFilter.frequency.setTargetAtTime(300 + k * 900, t, 0.2);
  windGain.gain.setTargetAtTime(a.windVol * k * k * 1.1, t, 0.2);

  const buffetK = Math.max(0, (k - 0.25) / 0.75);
  buffetFilter.frequency.setTargetAtTime(90 + buffetK * 120, t, 0.25);
  buffetGain.gain.setTargetAtTime(a.windVol * buffetK * buffetK * 0.85, t, 0.25);

  // Biome environment breeze + soothing rain + night crickets
  if (envState) {
    const bw = BIOME_WIND[envState.biome] ?? BIOME_WIND.forest;
    const isRain = envState.weather === 'rain';
    const isSnow = envState.weather === 'snow';
    const weatherBoost = isRain ? 1.25 : (isSnow ? 1.4 : 1.0);

    ambFilter.frequency.setTargetAtTime(bw.freq, t, 0.6);
    ambGain.gain.setTargetAtTime(bw.vol * weatherBoost, t, 0.5);

    rainLowGain.gain.setTargetAtTime(isRain ? 0.11 : 0, t, 0.6);
    rainHighGain.gain.setTargetAtTime(isRain ? 0.045 : 0, t, 0.6);

    if (envState.darkness > 0.55 && envState.biome !== 'snow' && !isRain && absSpeed < 22 && t >= nextCricketTime) {
      const calm = 1 - absSpeed / 22;
      triggerCricket(0.013 * envState.darkness * calm, t);
      nextCricketTime = t + 0.6 + Math.random() * 1.4;
    }
  } else {
    ambGain.gain.setTargetAtTime(0, t, 0.2);
    rainLowGain.gain.setTargetAtTime(0, t, 0.2);
    rainHighGain.gain.setTargetAtTime(0, t, 0.2);
  }

  // Murmuration rushing wings + wildlife calls
  const isMurm = birdSound?.kind === 'murmuration';
  murmGain.gain.setTargetAtTime(isMurm ? 0.08 * birdSound.closeness : 0, t, 0.45);

  if (birdSound && birdSound.kind && birdSound.closeness > 0.12 && t >= nextCallTime) {
    if (birdSound.kind === 'bat') {
      triggerBatFlutter(birdSound.closeness, t);
      nextCallTime = t + 0.4 + Math.random() * 0.65;
    } else {
      triggerBirdPhrase(birdSound.closeness, t, isMurm);
      nextCallTime = t + (isMurm ? 0.32 + Math.random() * 0.45 : 0.75 + Math.random() * 1.2);
    }
  }
}

// Mute when the tab is hidden, resume when it comes back
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend(); else ctx.resume();
});
