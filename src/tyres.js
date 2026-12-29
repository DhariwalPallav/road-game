// Tyre, brake, and handbrake skid audio made in code.
// Pink noise gives a warm asphalt roll, off-road gravel/grass rustle, brake-pad rub, and realistic skids.

// Tuning (move to config.js at cleanup)
export const TYRES = {
  roadLevel: 0.16,          // STEP AUDIO3 CHANGED: warm asphalt rolling hum
  grassLevel: 0.24,         // off-road grass/gravel rustle
  brakeLevel: 0.14,         // STEP AUDIO3 NEW: low brake-pad rub while braking
  screechLevel: 0.11,       // STEP AUDIO3 NEW: asphalt tyre screech (handbrake / hard stop)
  dirtSkidLevel: 0.22,      // STEP AUDIO3 NEW: off-road dirt/grass slide
  roadTone: [190, 680],     // filter frequency (Hz): standing still .. full speed
  grassTone: [850, 1750],
  fullSpeed: 28,            // m/s where rolling noise is loudest
};

// STEP AUDIO3 NEW: warm pink noise instead of harsh white static
function makePinkNoise(ctx, seconds = 3) {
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

// ctx = AudioContext, out = the node the sound is sent to
export function createTyres(ctx, out) {
  const noise = ctx.createBufferSource();
  noise.buffer = makePinkNoise(ctx, 3);
  noise.loop = true;

  const makeLayer = (type, q = 1) => {
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    noise.connect(filter).connect(gain).connect(out);
    return { filter, gain };
  };

  // 1. Road rolling hum & off-road grass/gravel rustle
  const road = makeLayer('lowpass', 0.7);
  const grass = makeLayer('bandpass', 1.1);

  // 2. STEP AUDIO3 NEW: brake-pad rub (low-mid friction when slowing down)
  const brakeRub = makeLayer('bandpass', 1.6);
  brakeRub.filter.frequency.value = 310;

  // 3. STEP AUDIO3 NEW: asphalt tyre screech (two high-Q resonant rubber bands)
  const screechA = makeLayer('bandpass', 13);
  const screechB = makeLayer('bandpass', 10);
  screechA.filter.frequency.value = 1080;
  screechB.filter.frequency.value = 1520;

  // 4. STEP AUDIO3 NEW: off-road dirt/grass skid (wider crunchy slide, no rubber squeal)
  const dirtSkid = makeLayer('bandpass', 1.3);
  dirtSkid.filter.frequency.value = 680;

  noise.start();

  // surface: 0 = road, 1 = grass
  function update(speed, surface, t, brake = 0, handbrake = false, steer = 0) {
    const absSpeed = Math.abs(speed);
    const k = Math.min(1, absSpeed / TYRES.fullSpeed);
    const tone = ([low, high]) => low + (high - low) * k;

    // Rolling tyres
    road.filter.frequency.setTargetAtTime(tone(TYRES.roadTone), t, 0.1);
    grass.filter.frequency.setTargetAtTime(tone(TYRES.grassTone), t, 0.1);
    road.gain.gain.setTargetAtTime(TYRES.roadLevel * k * (1 - surface), t, 0.1);
    grass.gain.gain.setTargetAtTime(TYRES.grassLevel * k * surface, t, 0.1);

    // Brake-pad rub: audible when braking and still rolling
    const moving = Math.min(1, absSpeed / 4);
    const brakeAmt = Math.min(1, brake + (handbrake ? 0.6 : 0)) * moving;
    brakeRub.filter.frequency.setTargetAtTime(240 + k * 190, t, 0.08);
    brakeRub.gain.gain.setTargetAtTime(TYRES.brakeLevel * brakeAmt, t, 0.06);

    // Skid amount: handbrake at speed, hard braking at high speed, or hard fast cornering
    const hbSkid = handbrake ? Math.min(1, Math.max(0, (absSpeed - 2.5) / 10)) : 0;
    const hardBrakeSkid = brake > 0.7 ? Math.min(1, Math.max(0, (absSpeed - 12) / 16)) * 0.55 : 0;
    const cornerSkid = Math.abs(steer) > 0.65 && absSpeed > 16
      ? Math.min(1, (absSpeed - 16) / 14) * 0.45
      : 0;
    const skid = Math.max(hbSkid, hardBrakeSkid, cornerSkid);

    // Pitch shifts slightly with speed so the screech feels alive, not static
    const pitchShift = 0.88 + k * 0.28 + Math.abs(steer) * 0.08;
    screechA.filter.frequency.setTargetAtTime(1040 * pitchShift, t, 0.05);
    screechB.filter.frequency.setTargetAtTime(1490 * pitchShift, t, 0.05);

    const onRoad = 1 - surface;
    screechA.gain.gain.setTargetAtTime(TYRES.screechLevel * skid * onRoad, t, 0.045);
    screechB.gain.gain.setTargetAtTime(TYRES.screechLevel * 0.7 * skid * onRoad, t, 0.045);

    // Off-road gravel/grass slide
    dirtSkid.filter.frequency.setTargetAtTime(520 + k * 420, t, 0.07);
    dirtSkid.gain.gain.setTargetAtTime(TYRES.dirtSkidLevel * skid * surface, t, 0.05);
  }

  return { update };
}
