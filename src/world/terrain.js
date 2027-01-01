// The raw ground shape (no road). roadCurve.js and roadHeight.js use this too.
// Desert has soft sweeping dunes. Forest has plains and hills. Snow has wider, smoother ones.
import { CONFIG } from '../config.js';
import { createFbm } from './noise.js';

// STEP D15 CHANGED: softer, wider, silky rolling dunes (removed hard ridged peaks)
const DUNES = {
  spacing: 125,     // crest to crest
  height: 9.5,      // gentle sweeping height
  round: 0.34,      // STEP D15 CHANGED: soft rounded crest so sunlight rolls smoothly over each dune
  windward: 0.74,   // long gentle sunlit slope, smooth shaded face
  curve: 1.45,      // soft valleys and smooth crests
  bend: 42,         // organic wandering dune lines
  swell: 3.5,       // gentle slow rise and fall under the dunes
  base: -2,         // moves the whole desert up or down
};

const bendNoise  = createFbm(CONFIG.noise.seed + 11);
const sizeNoise  = createFbm(CONFIG.noise.seed + 12);
const swellNoise = createFbm(CONFIG.noise.seed + 13);
const BEND  = { frequency: 0.006,  octaves: 2, lacunarity: 2, gain: 0.4 };
const SIZE  = { frequency: 0.007,  octaves: 1, lacunarity: 2, gain: 0.5 };
const SWELL = { frequency: 0.0025, octaves: 2, lacunarity: 2, gain: 0.5 };

function duneHeight(x, z) {
  const a = CONFIG.groundStreak.angle;
  const along = x * Math.cos(a) + z * Math.sin(a) + bendNoise(x, z, BEND) * DUNES.bend;
  const p = along / DUNES.spacing;
  const t = p - Math.floor(p);

  const up = t / DUNES.windward;
  const down = (1 - t) / (1 - DUNES.windward);
  const h = Math.max(0, Math.min(1, 0.5 + 0.5 * (down - up) / DUNES.round));
  const side = Math.max(0, down + (up - down) * h - DUNES.round * h * (1 - h));
  const profile = Math.pow(side, DUNES.curve);

  const size = 0.6 + 0.4 * Math.max(-1, Math.min(1, sizeNoise(x, z, SIZE) * 1.8));
  return DUNES.base + profile * size * DUNES.height + swellNoise(x, z, SWELL) * DUNES.swell;
}

// Forest and snow settings (metres). frequency: smaller = wider shapes
const FOREST = {
  hillHeight: 16,
  plainBump: 1.5,
  base: -1,
  maskFrequency: 0.0035,
  hillFrequency: 0.008,
  octaves: 3,
};

const SNOW = {
  hillHeight: 13,
  plainBump: 0.8,
  base: -1,
  maskFrequency: 0.003,
  hillFrequency: 0.006,
  octaves: 2,
};

const maskNoise = createFbm(CONFIG.noise.seed + 14);
const hillNoise = createFbm(CONFIG.noise.seed + 15);
const bumpNoise = createFbm(CONFIG.noise.seed + 16);
const MASK = { frequency: 0, octaves: 1, lacunarity: 2, gain: 0.5 };
const HILL = { frequency: 0, octaves: 1, lacunarity: 2, gain: 0.4 };
const BUMP = { frequency: 0.02, octaves: 1, lacunarity: 2, gain: 0.5 };

function hillsAndPlains(x, z, set) {
  MASK.frequency = set.maskFrequency;
  HILL.frequency = set.hillFrequency;
  HILL.octaves = set.octaves;
  const m = Math.max(0, Math.min(1, (maskNoise(x, z, MASK) + 0.2) / 0.7));
  const mask = m * m * (3 - 2 * m);
  const hill = (hillNoise(x, z, HILL) + 1) / 2;
  return set.base + bumpNoise(x, z, BUMP) * set.plainBump + mask * hill * set.hillHeight;
}

export function rawHeight(x, z) {
  const biome = CONFIG.biome.current;
  if (biome === 'desert') return duneHeight(x, z);
  return hillsAndPlains(x, z, biome === 'snow' ? SNOW : FOREST);
}
