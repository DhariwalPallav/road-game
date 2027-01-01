import * as THREE from 'three';
import { CONFIG } from './config.js';
import { createSky } from './sky.js';   // STEP S1 NEW

// STEP N1 NEW: moonlight. light = how bright the night is, color = its tint
const NIGHT = { light: 0.9, color: new THREE.Color(0x9fb4ff), horizon: new THREE.Color(0x18254a) };   // STEP N2 CHANGED

// STEP D13 CHANGED: brighter sunlit cream-sand horizon + split-temperature desert lighting colours
const DESERT_HAZE = { color: new THREE.Color(0xf0e7d6), amount: 0.90 };
const DESERT_SHADOW_DAY = new THREE.Color(0xc8daf0);   // cool desert sky fill for crisp dune shadows
const DESERT_SUN_WARM   = new THREE.Color(0xfff1d6);   // warm sunlit desert key light

// time: 0 = midnight, 0.25 = sunrise, 0.5 = noon, 0.75 = sunset
const day = new THREE.Color(CONFIG.skyColor);
const KEYS = [
  { t: 0.00, sky: NIGHT.horizon,             sun: 0,   amb: NIGHT.light },   // STEP N2 CHANGED
  { t: 0.23, sky: NIGHT.horizon,             sun: 0,   amb: NIGHT.light },   // STEP N2 CHANGED
  { t: 0.27, sky: new THREE.Color(0xf2a65a), sun: 1,   amb: CONFIG.time.duskLight },   // STEP G6 CHANGED
  { t: 0.35, sky: day,                       sun: 3,   amb: 0.5  },
  { t: 0.65, sky: day,                       sun: 3,   amb: 0.5  },
  { t: 0.73, sky: new THREE.Color(0xf2784b), sun: 1,   amb: CONFIG.time.duskLight },   // STEP G6 CHANGED
  { t: 0.77, sky: NIGHT.horizon,             sun: 0,   amb: NIGHT.light },   // STEP N2 CHANGED
  { t: 1.00, sky: NIGHT.horizon,             sun: 0,   amb: NIGHT.light },   // STEP N2 CHANGED
];

// STEP S1b NEW: sunlight colours (made once, reused every frame)
const lightLow = new THREE.Color(CONFIG.sky.lightLow);
const lightHigh = new THREE.Color(CONFIG.sky.lightHigh);

const overcast = new THREE.Color(CONFIG.sky.overcast);   // STEP S2 NEW
const grey = new THREE.Color();
const shadowTint = new THREE.Color();   // STEP G15 NEW: scratch colour for the shadow light

export function createEnvironment(scene, sun, ambient) {
  const sky = createSky(scene);   // STEP S1 NEW

  return {
    time: CONFIG.time.start,
    darkness: 0,   // 0 = full day .. 1 = full night (read by the headlights)
    cycle: true,   // STEP 7 NEW: false freezes the time of day
    weather: 'clear',   // STEP S2 NEW: set by main.js

    update(dt) {
      // STEP 7 CHANGED: time only advances while the day cycle is on
      if (this.cycle) this.time = (this.time + dt / CONFIG.time.dayLength) % 1;

      // find the two keyframes around the current time
      let i = 0;
      while (i < KEYS.length - 2 && this.time > KEYS[i + 1].t) i++;
      const a = KEYS[i], b = KEYS[i + 1];
      const k = (this.time - a.t) / (b.t - a.t);   // 0..1 between them

      scene.background.copy(a.sky).lerp(b.sky, k);
      sun.intensity = a.sun + (b.sun - a.sun) * k;
      ambient.intensity = a.amb + (b.amb - a.amb) * k;
      // STEP G13 NEW: the soft fill light can be tinted per biome (cool blue shadows in snow)
      const tint = CONFIG.biomes[CONFIG.biome.current]?.shadow;
      if (tint == null) {
        ambient.color.set(0xffffff);
      } else {
        const dusk = Math.max(0, 1 - sun.intensity / 3) * (1 - this.darkness);
        ambient.color.set(tint).lerp(scene.background, dusk * CONFIG.sky.duskTint);
      }

      // sun intensity 1 or more = day (0), sun intensity 0 = night (1)
      this.darkness = 1 - Math.min(1, sun.intensity);
      ambient.color.lerp(NIGHT.color, this.darkness);   // STEP N1 NEW: the fill light turns blue at night

      // STEP D13 CHANGED: desert split-temperature colour grading
      if (CONFIG.biome.current === 'desert') {
        const daylight = THREE.MathUtils.clamp((sun.intensity - 1) / 2, 0, 1);
        const dusk = Math.max(0, 1 - sun.intensity / 3) * (1 - this.darkness);
        sun.intensity *= 1 + 0.14 * daylight;
        ambient.intensity *= 1 - 0.14 * daylight;
        ambient.color.lerp(DESERT_SHADOW_DAY, 0.55 * daylight);
        ambient.color.lerp(scene.background, 0.50 * dusk);
        scene.background.lerp(DESERT_HAZE.color, DESERT_HAZE.amount * daylight);
      }

      // STEP S2 NEW: bad weather greys the sky, then the fog copies the final sky colour
      grey.copy(overcast).multiplyScalar(1 - 0.85 * this.darkness);
      scene.background.lerp(grey, CONFIG.skyWeather[this.weather].overcast);
      scene.fog.color.copy(scene.background);

      // STEP D13 NEW: keep clear desert road & mid-ground dunes crisp before horizon haze kicks in
      if (scene.fog && this.weather === 'clear') {
        scene.fog.near = CONFIG.biome.current === 'desert' ? 68 : CONFIG.weather.types.clear.fogNear;
      }

      // sun rises at time 0.25, peaks at 0.5, sets at 0.75
      const angle = (this.time - 0.25) * Math.PI * 2;
      sun.position.set(-Math.cos(angle) * 50, Math.sin(angle) * 50, 10);   // STEP S1b CHANGED: left to right
      const height = THREE.MathUtils.smoothstep(Math.sin(angle), 0, 0.6);
      sun.color.copy(lightLow).lerp(lightHigh, height);
      if (CONFIG.biome.current === 'desert') {
        sun.color.lerp(DESERT_SUN_WARM, height * (1 - this.darkness));
        // STEP D16 NEW: reuse directional light as crisp cool moonlight at night (0 extra lights)
        if (this.darkness > 0.94) {
          const clearSky = 1 - CONFIG.skyWeather[this.weather].overcast;
          const moonVis = THREE.MathUtils.smoothstep(this.darkness, 0.94, 1.0) * clearSky;
          sun.position.set(Math.cos(angle) * 40 + 22, Math.max(20, -Math.sin(angle) * 42), -26);
          sun.intensity = 0.88 * moonVis;
          sun.color.set(0xb4cbf5);
          ambient.intensity *= 1 - 0.44 * moonVis;
        }
      }

      // STEP U4 NEW: tell the phone UI how much backing it needs (bright day = more, night = little)
      const bright = { snow: 0.6, desert: 0.5, forest: 0.4 }[CONFIG.biome.current] ?? 0.4;
      const shade = (0.12 + (bright - 0.12) * (1 - this.darkness)).toFixed(2);
      if (shade !== this.shade) {
        this.shade = shade;
        document.documentElement.style.setProperty('--shade', shade);
      }

      sky.update(angle, this.darkness, this.weather, dt, scene.background);   // STEP S4 CHANGED
    },

    // STEP S1 NEW
    followCamera(camera) {
      sky.follow(camera);
    },
  };
}
