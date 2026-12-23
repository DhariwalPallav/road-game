// Engine sound: a small synthesiser. Speed goes through 5 gears to make revs that rise and fall
// like a real car; pitch follows the firing rate; the tone brightens under load. (STEP A1, whole file)

// Tuning (move to config.js at cleanup)
export const ENGINE = {
  level: 0.4,                           // overall engine loudness, before the master volume
  gearTop: [8, 15, 23, 32, 45],         // m/s at which each gear would reach the rev limit
  shiftUp: 0.85,                        // shift up at this share of that speed (calmer cruising revs)
  idle: 800, redline: 4200,             // rpm (STEP A2 CHANGED: lower, so it sounds like a car, not a bike)
  pulsesPerRev: 2,                      // 4-cylinder, 4-stroke: two firings per revolution
};

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Soft clipping adds the harmonics that make a tone sound "mechanical" instead of pure
function shaperCurve(drive) {
  const n = 1024;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) curve[i] = Math.tanh(((i * 2) / (n - 1) - 1) * drive);
  return curve;
}

// ctx = AudioContext, out = the node the sound is sent to.
export function createEngine(ctx, out) {
  // 1. Three oscillators: two slightly detuned saws (a thicker tone) and a square one octave down
  const mix = ctx.createGain();
  const oscs = [['sawtooth', 1, 0.5], ['sawtooth', 1.004, 0.35], ['square', 0.5, 0.25]].map(([type, mult, level]) => {
    const o = ctx.createOscillator();
    o.type = type;
    const g = ctx.createGain();
    g.gain.value = level;
    o.connect(g).connect(mix);
    o.start();
    return { o, mult };
  });

  // 2. Distortion -> highpass (phone speakers cannot play deep bass) -> body resonance -> lowpass (brightness) -> volume
  const shaper = ctx.createWaveShaper();
  shaper.curve = shaperCurve(3);
  shaper.oversample = '2x';
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 70;
  // STEP A2 NEW: a boost around 160 Hz, like the body and exhaust of a car resonating
  const body = ctx.createBiquadFilter();
  body.type = 'peaking';
  body.frequency.value = 160;
  body.gain.value = 6;
  body.Q.value = 1;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  const gain = ctx.createGain();
  gain.gain.value = 0;
  mix.connect(shaper).connect(hp).connect(body).connect(lp).connect(gain).connect(out);

  // STEP A2 REMOVED: the idle volume wobble (it sounded like distant helicopter blades)

  // 3. Intake hiss: looped noise through a band-pass that follows the revs
  const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource();
  noise.buffer = buf;
  noise.loop = true;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 0.8;
  const noiseGain = ctx.createGain();
  noiseGain.gain.value = 0;
  noise.connect(bp).connect(noiseGain).connect(out);
  noise.start();

  const state = { gear: 0, rpm: ENGINE.idle, load: 0 };
  let lastSpeed = 0;
  let dip = 0;   // 1 right after a gear change, fades to 0 (a brief dip in power)

  // speed in m/s, dt = seconds since the last call, t = audio time to schedule at, volume = CONFIG.audio.engineVol
  function update(speed, dt, t, volume) {
    const e = ENGINE;
    const s = Math.abs(speed);

    // How hard is the engine working? Smoothed acceleration (works with cruise and autopilot too)
    const accel = dt > 0 ? (s - lastSpeed) / dt : 0;
    lastSpeed = s;
    state.load += (clamp(accel / 6, 0, 1) - state.load) * (1 - Math.exp(-dt / 0.25));

    // Gears: shift up at the rev limit, shift down when the revs sag
    let shifted = false;
    while (state.gear < e.gearTop.length - 1 && s > e.gearTop[state.gear] * e.shiftUp) { state.gear++; shifted = true; }
    while (state.gear > 0 && s < e.gearTop[state.gear] * 0.3) { state.gear--; shifted = true; }
    if (shifted) dip = 1;
    dip = Math.max(0, dip - dt / 0.15);

    const targetRpm = e.idle + (e.redline - e.idle) * Math.min(1, s / e.gearTop[state.gear]);
    state.rpm += (targetRpm - state.rpm) * (1 - Math.exp(-dt / 0.07));
    const rpmN = (state.rpm - e.idle) / (e.redline - e.idle);   // 0 at idle .. 1 at the limit
    const fire = (state.rpm / 60) * e.pulsesPerRev;            // firing frequency in Hz

    for (const { o, mult } of oscs) o.frequency.setTargetAtTime(fire * mult, t, 0.03);
    lp.frequency.setTargetAtTime(350 + rpmN * 900 + state.load * 1100, t, 0.08);   // STEP A2 CHANGED: darker, fuller
    const power = volume * e.level * (0.35 + 0.35 * rpmN + 0.3 * state.load) * (1 - 0.6 * dip);
    gain.gain.setTargetAtTime(power, t, 0.04);
    bp.frequency.setTargetAtTime(300 + rpmN * 800, t, 0.1);
    noiseGain.gain.setTargetAtTime(volume * 0.3 * (0.1 + 0.9 * state.load) * (0.3 + rpmN), t, 0.1);   // STEP A2 CHANGED: less hiss
  }

  return { update, state };
}