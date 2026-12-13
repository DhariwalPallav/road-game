import * as THREE from 'three';
import { CONFIG } from './config.js';
import { mulberry32 } from './world/noise.js';   // STEP S1c NEW
import { createClouds, createGradient } from './clouds.js';   // STEP S4 CHANGED

// Sun, moon and stars. They sit in one group that follows the camera,
// so you can never drive closer to them.

// "Sky object" material: ignores fog and tone mapping, never writes depth (hills can still hide it)
const flat = (color) => new THREE.MeshBasicMaterial({
  color, fog: false, toneMapped: false, transparent: true, depthWrite: false,
});

function makeStars(count, radius) {
  const pos = new Float32Array(count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    // random direction in the upper half of the sky
    v.set(Math.random() * 2 - 1, Math.random() * 0.95 + 0.05, Math.random() * 2 - 1)
      .normalize().multiplyScalar(radius);
    v.toArray(pos, i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xffffff, size: CONFIG.sky.starSize, sizeAttenuation: false,
    fog: false, transparent: true, depthWrite: false,
  });
  return new THREE.Points(geo, mat);   // all stars = one draw call
}

// STEP S1b NEW: a soft round halo, drawn once into a small canvas (no download)
function makeGlow(size, opacity) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(canvas), opacity, blending: THREE.AdditiveBlending,
    fog: false, toneMapped: false, transparent: true, depthWrite: false,
  }));
  sprite.scale.setScalar(size);
  return sprite;
}

// STEP S5 NEW: a plain round disc picture (white; the sprite colour tints it)
function makeDiscTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(64, 64, 62, 0, Math.PI * 2);
  g.fill();
  return new THREE.CanvasTexture(canvas);
}

// STEP S5 NEW: sun and moon are sprites: they always face the camera, so they stay round at the screen edge
const skySprite = (map) => new THREE.Sprite(new THREE.SpriteMaterial({
  map, fog: false, toneMapped: false, transparent: true, depthWrite: false,
}));

// STEP S1c NEW: paint the moon's face once (dark patches + craters)
function makeMoonTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const g = canvas.getContext('2d');
  g.beginPath();                              // STEP S5 NEW: paint only inside a circle, so the sprite is round
  g.arc(128, 128, 126, 0, Math.PI * 2);
  g.clip();
  const rng = mulberry32(7);   // fixed seed: the same moon every time

  const spot = (x, y, r, inner, outer) => {   // a soft round patch
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, inner);
    grad.addColorStop(1, outer);
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  };

  g.fillStyle = '#e9edf6';
  g.fillRect(0, 0, 256, 256);

  // large dark "seas": [x, y, radius]
  for (const [x, y, r] of [[90, 80, 55], [140, 105, 42], [170, 65, 28], [75, 150, 34], [150, 175, 24]]) {
    spot(x, y, r, 'rgba(120,132,160,0.65)', 'rgba(120,132,160,0)');
  }

  // craters: a dark bowl with a bright rim on one side
  for (let i = 0; i < 28; i++) {
    const x = 20 + rng() * 216, y = 20 + rng() * 216;
    const r = 4 + rng() * rng() * 18;
    spot(x, y, r, 'rgba(130,140,165,0.55)', 'rgba(150,160,185,0.35)');
    g.strokeStyle = 'rgba(255,255,255,0.8)';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(x, y, r, 0.1 * Math.PI, 0.9 * Math.PI);
    g.stroke();
  }

  // darker edge, so the flat disc looks round
  const limb = g.createRadialGradient(128, 128, 70, 128, 128, 128);
  limb.addColorStop(0, 'rgba(90,105,140,0)');
  limb.addColorStop(1, 'rgba(90,105,140,0.45)');
  g.fillStyle = limb;
  g.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;   // keep the painted colours true
  return tex;
}

export function createSky(scene) {
  const { radius, sunSize, moonSize, stars: count } = CONFIG.sky;
  const group = new THREE.Group();
  const sunDisc = skySprite(makeDiscTexture());      // STEP S5 CHANGED: sprites instead of a ball and a flat disc
  sunDisc.scale.setScalar(sunSize * 2);
  const moon = skySprite(makeMoonTexture());
  moon.scale.setScalar(moonSize * 2);
  const stars = makeStars(count, radius);
  // STEP S1b NEW: each glow is a child of its disc, so it moves and hides with it
  const { glowSize, sunGlow, moonGlow, sunLow, sunHigh } = CONFIG.sky;
  const halo = makeGlow(sunSize * glowSize, sunGlow);
  const moonHalo = makeGlow(moonSize * glowSize, moonGlow);
  moonHalo.material.color.set(0xbfd0ff);
  const low = new THREE.Color(sunLow);
  const high = new THREE.Color(sunHigh);
  const clouds = createClouds();                      // STEP S2 NEW
  const cloudColor = new THREE.Color();
  const warm = new THREE.Color();                             // STEP S3 NEW
  const night = new THREE.Color(CONFIG.sky.cloudNight);       // STEP S3 NEW
  const gradient = createGradient();                          // STEP S4 NEW
  const dayTop = new THREE.Color(CONFIG.sky.topDay);
  const duskTop = new THREE.Color(CONFIG.sky.topDusk);
  const nightTop = new THREE.Color(CONFIG.sky.topNight);
  const top = new THREE.Color();
  const greyTop = new THREE.Color();
  const shade = new THREE.Color();
  group.add(gradient.mesh, sunDisc, moon, halo, moonHalo, stars, clouds.mesh);   // STEP S5 CHANGED: halos follow their disc in update()
  group.traverse((o) => { o.frustumCulled = false; });
  // STEP S3 NEW: draw order (far to near): sun, moon, stars first, clouds on top of them
  for (const o of [sunDisc, halo, moon, moonHalo, stars]) o.renderOrder = -2;
  scene.add(group);

  const dir = new THREE.Vector3();
  return {
    // angle: the sun's position on its circle. darkness: 0 day .. 1 night
    update(angle, darkness, weather, dt, horizon) {   // STEP S4 CHANGED
      const x = -Math.cos(angle) * 50;     // STEP S1b CHANGED: rises on the LEFT, sets on the RIGHT
      const y = Math.sin(angle) * 50;
      sunDisc.position.copy(dir.set(x, y, CONFIG.sky.forward).normalize()).multiplyScalar(radius);
      moon.position.copy(dir.set(-x, -y, CONFIG.sky.forward).normalize()).multiplyScalar(radius);
      halo.position.copy(sunDisc.position);            // STEP S5 NEW
      moonHalo.position.copy(moon.position);
      sunDisc.visible = halo.visible = y > -3;
      moon.visible = moonHalo.visible = y < 3;         // the moon is opposite the sun
      // STEP S2 CHANGED: weather fades the stars, sun and moon
      const w = CONFIG.skyWeather[weather];
      stars.material.opacity = darkness * w.stars;
      stars.visible = darkness > 0.01;
      sunDisc.material.opacity = w.veil;
      moon.material.opacity = w.veil;
      halo.material.opacity = sunGlow * w.veil;
      moonHalo.material.opacity = moonGlow * w.veil;

      // STEP S1b: sun is orange near the horizon, pale when high
      const height = THREE.MathUtils.smoothstep(Math.sin(angle), 0, 0.6);
      sunDisc.material.color.copy(low).lerp(high, height);
      halo.material.color.copy(sunDisc.material.color);

      // STEP S3 CHANGED: white by day, warm at sunrise/sunset, dim blue at night
      const low01 = (1 - height) * (1 - darkness);
      cloudColor.set(w.color);
      cloudColor.lerp(warm.copy(low).multiply(cloudColor), low01 * 0.7);
      cloudColor.lerp(night, darkness);
      // STEP S4 NEW: colour at the top of the sky: day -> dusk -> night, greyer in bad weather
      top.copy(dayTop).lerp(duskTop, low01).lerp(nightTop, darkness);
      greyTop.copy(horizon).multiplyScalar(0.7);
      top.lerp(greyTop, w.overcast);
      gradient.uniforms.horizon.value.copy(horizon);   // same as the fog, so hills blend in
      gradient.uniforms.top.value.copy(top);

      // STEP S4 CHANGED: the shaded side of a cloud takes some of the sky colour
      shade.copy(cloudColor).lerp(top, 0.5);
      clouds.set(w.cover, cloudColor, shade, w.opacity);
      clouds.drift(dt);
    },
    follow(camera) {
      group.position.copy(camera.position);
    },
  };
}