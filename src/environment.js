import * as THREE from 'three';
import { CONFIG } from './config.js';

// time: 0 = midnight, 0.25 = sunrise, 0.5 = noon, 0.75 = sunset
const day = new THREE.Color(CONFIG.skyColor);
const KEYS = [
  { t: 0.00, sky: new THREE.Color(0x0b1026), sun: 0,   amb: 0.15 },
  { t: 0.23, sky: new THREE.Color(0x0b1026), sun: 0,   amb: 0.15 },
  { t: 0.27, sky: new THREE.Color(0xf2a65a), sun: 1,   amb: 0.35 },
  { t: 0.35, sky: day,                       sun: 3,   amb: 0.5  },
  { t: 0.65, sky: day,                       sun: 3,   amb: 0.5  },
  { t: 0.73, sky: new THREE.Color(0xf2784b), sun: 1,   amb: 0.35 },
  { t: 0.77, sky: new THREE.Color(0x0b1026), sun: 0,   amb: 0.15 },
  { t: 1.00, sky: new THREE.Color(0x0b1026), sun: 0,   amb: 0.15 },
];

export function createEnvironment(scene, sun, ambient) {
  return {
    time: CONFIG.time.start,
    darkness: 0,   // 0 = full day .. 1 = full night (read by the headlights)
    cycle: true,   // STEP 7 NEW: false freezes the time of day

    update(dt) {
      // STEP 7 CHANGED: time only advances while the day cycle is on
      if (this.cycle) this.time = (this.time + dt / CONFIG.time.dayLength) % 1;

      // find the two keyframes around the current time
      let i = 0;
      while (i < KEYS.length - 2 && this.time > KEYS[i + 1].t) i++;
      const a = KEYS[i], b = KEYS[i + 1];
      const k = (this.time - a.t) / (b.t - a.t);   // 0..1 between them

      scene.background.copy(a.sky).lerp(b.sky, k);
      scene.fog.color.copy(scene.background);       // fog must match the sky
      sun.intensity = a.sun + (b.sun - a.sun) * k;
      ambient.intensity = a.amb + (b.amb - a.amb) * k;

      // sun intensity 1 or more = day (0), sun intensity 0 = night (1)
      this.darkness = 1 - Math.min(1, sun.intensity);

      // sun rises at time 0.25, peaks at 0.5, sets at 0.75
      const angle = (this.time - 0.25) * Math.PI * 2;
      sun.position.set(Math.cos(angle) * 50, Math.sin(angle) * 50, 10);
    },
  };
}