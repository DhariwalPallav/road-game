// STEP S1 NEW: tyre noise made in code. Road = smooth low rumble, grass = brighter rustle.
export const TYRES = {
  roadLevel: 0.12,    // loudness on asphalt at full speed
  grassLevel: 0.18,   // loudness on grass at full speed
  roadTone: [250, 900],     // filter frequency (Hz): standing still .. full speed
  grassTone: [1200, 2200],
  fullSpeed: 25,      // m/s where the noise is loudest
};

// ctx = AudioContext, out = the node the sound is sent to
export function createTyres(ctx, out) {
  // 2 seconds of random numbers = "white noise", played in a loop
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  noise.loop = true;

  // One noise source, two filters: each keeps a different part of the noise
  const makeLayer = (type) => {
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    noise.connect(filter).connect(gain).connect(out);
    return { filter, gain };
  };
  const road = makeLayer('lowpass');
  const grass = makeLayer('bandpass');
  noise.start();

  // surface: 0 = road, 1 = grass, in between = one wheel side on each
  function update(speed, surface, t) {
    const k = Math.min(1, Math.abs(speed) / TYRES.fullSpeed);
    const tone = ([low, high]) => low + (high - low) * k;
    road.filter.frequency.setTargetAtTime(tone(TYRES.roadTone), t, 0.1);
    grass.filter.frequency.setTargetAtTime(tone(TYRES.grassTone), t, 0.1);
    road.gain.gain.setTargetAtTime(TYRES.roadLevel * k * (1 - surface), t, 0.1);
    grass.gain.gain.setTargetAtTime(TYRES.grassLevel * k * surface, t, 0.1);
  }

  return { update };
}