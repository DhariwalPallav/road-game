// Engine sound: warm layered synthesiser with 5 gears, throttle load, and smooth cabin resonance.

// Tuning (move to config.js at cleanup)
export const ENGINE = {
  level: 0.44,                          // STEP AUDIO3 CHANGED: fuller warm level
  gearTop: [8, 15, 23, 32, 45],         // m/s at which each gear would reach the rev limit
  shiftUp: 0.85,                        // shift up at this share of that speed
  idle: 750, redline: 4200,             // STEP AUDIO3 CHANGED: slightly calmer idle
  pulsesPerRev: 2,                      // 4-cylinder, 4-stroke: two firings per revolution
};

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Soft clipping adds natural mechanical warmth without harsh buzz
function shaperCurve(drive) {
  const n = 1024;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) curve[i] = Math.tanh(((i * 2) / (n - 1) - 1) * drive);
  return curve;
}

// STEP AUDIO3 NEW: pink noise for realistic intake/engine-bay air rush
function makePinkNoise(ctx, seconds = 2) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const out = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.96900 * b2 + w * 0.1538520;
    b3 = 0.86650 * b3 + w * 0.3104856;
    b4 = 0.55000 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.0168980;
    out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.08;
    b6 = w * 0.115926;
  }
  return buf;
}

// ctx = AudioContext, out = the node the sound is sent to.
export function createEngine(ctx, out) {
  // 1. STEP AUDIO3 CHANGED: warmer saloon harmonic blend (sub sine + triangle + detuned saws + 1.5x warmth)
  const mix = ctx.createGain();
  const oscs = [
    ['sine',     0.5,   0.42],
    ['triangle', 0.5,   0.26],
    ['sawtooth', 1.0,   0.38],
    ['sawtooth', 1.005, 0.28],
    ['triangle', 1.5,   0.14],
  ].map(([type, mult, level]) => {
    const o = ctx.createOscillator();
    o.type = type;
    const g = ctx.createGain();
    g.gain.value = level;
    o.connect(g).connect(mix);
    o.start();
    return { o, mult };
  });

  // 2. Gentle warmth -> highpass -> dual cabin/exhaust resonance -> lowpass -> volume
  const shaper = ctx.createWaveShaper();
  shaper.curve = shaperCurve(2.2);   // STEP AUDIO3 CHANGED: smoother, less chainsaw-like
  shaper.oversample = '2x';

  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 62;

  const body = ctx.createBiquadFilter();
  body.type = 'peaking';
  body.frequency.value = 145;
  body.gain.value = 6.5;
  body.Q.value = 1.1;

  // STEP AUDIO3 NEW: upper exhaust/cabin resonance
  const exhaust = ctx.createBiquadFilter();
  exhaust.type = 'peaking';
  exhaust.frequency.value = 290;
  exhaust.gain.value = 3.5;
  exhaust.Q.value = 1.4;

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 0.7;

  const gain = ctx.createGain();
  gain.gain.value = 0;
  mix.connect(shaper).connect(hp).connect(body).connect(exhaust).connect(lp).connect(gain).connect(out);

  // 3. STEP AUDIO3 CHANGED: pink-noise intake air rush
  const noise = ctx.createBufferSource();
  noise.buffer = makePinkNoise(ctx, 2);
  noise.loop = true;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 0.9;
  const noiseGain = ctx.createGain();
  noiseGain.gain.value = 0;
  noise.connect(bp).connect(noiseGain).connect(out);
  noise.start();

  const state = { gear: 0, rpm: ENGINE.idle, load: 0 };
  let lastSpeed = 0;
  let dip = 0;

  // STEP AUDIO3 CHANGED: accepts `throttle` (0..1) so gas pedal gives immediate load feel
  function update(speed, dt, t, volume, throttle = 0) {
    const e = ENGINE;
    const s = Math.abs(speed);

    const accel = dt > 0 ? (s - lastSpeed) / dt : 0;
    lastSpeed = s;
    const targetLoad = Math.max(clamp(accel / 6, 0, 1), clamp(throttle, 0, 1) * 0.85);
    state.load += (targetLoad - state.load) * (1 - Math.exp(-dt / 0.18));

    // Gears: shift up at the rev limit, shift down when the revs sag
    let shifted = false;
    while (state.gear < e.gearTop.length - 1 && s > e.gearTop[state.gear] * e.shiftUp) { state.gear++; shifted = true; }
    while (state.gear > 0 && s < e.gearTop[state.gear] * 0.3) { state.gear--; shifted = true; }
    if (shifted) dip = 1;
    dip = Math.max(0, dip - dt / 0.16);

    const targetRpm = e.idle + (e.redline - e.idle) * Math.min(1, s / e.gearTop[state.gear]) + throttle * 140;
    state.rpm += (targetRpm - state.rpm) * (1 - Math.exp(-dt / 0.08));
    const rpmN = clamp((state.rpm - e.idle) / (e.redline - e.idle), 0, 1);
    const fire = (state.rpm / 60) * e.pulsesPerRev;

    for (const { o, mult } of oscs) o.frequency.setTargetAtTime(fire * mult, t, 0.03);

    // Darker & smoother at cruise, opens up warmly when accelerating
    lp.frequency.setTargetAtTime(240 + rpmN * 720 + state.load * 950, t, 0.07);
    const power = volume * e.level * (0.30 + 0.34 * rpmN + 0.36 * state.load) * (1 - 0.55 * dip);
    gain.gain.setTargetAtTime(power, t, 0.04);

    bp.frequency.setTargetAtTime(260 + rpmN * 680 + state.load * 220, t, 0.1);
    noiseGain.gain.setTargetAtTime(volume * 0.32 * (0.08 + 0.92 * state.load) * (0.25 + rpmN), t, 0.1);
  }

  return { update, state };
}
