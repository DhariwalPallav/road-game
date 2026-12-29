import * as THREE from 'three';
import GUI from 'lil-gui';
import Stats from 'stats.js';
import { CONFIG } from './config.js';
import { input } from './input.js';
import { updateCamera } from './cameraRig.js';
import { createRoad } from './road.js';
import { createChunkManager, heightAt, resetRoadCache } from './world/chunks.js';
import { ensureRoad, roadPoint, nearestRoadNear } from './world/roadCurve.js';   // STEP R7 CHANGED (nearestRoad -> nearestRoadNear)
import { applyRoadStyle } from './world/roadStyle.js';
import { createVehicle, updateVehicle } from './vehicle.js';
import { createCar, disposeCar, setCarLights } from './carFactory.js';
import { createGarage } from './garage.js';
import { loadGarage, saveGarage, loadBiome, saveBiome } from './save.js';   // STEP B3 CHANGED
import { createEnvironment } from './environment.js';
import { createWeather } from './weather.js';
import { createBirds } from './birds.js';   // STEP BIRDS NEW
import { autopilot, driveAutopilot } from './autopilot.js';
import { cruise, updateCruise, cruiseControls } from './cruise.js';
import { startAudio, updateAudio } from './audio.js';
import { ui, createUI } from './ui.js';
import { quality, loadQuality, applyQuality } from './quality.js';   // STEP P3 CHANGED
import { createHud } from './hud.js';
import { createRoadMap } from './roadMap.js';

const DEBUG = new URLSearchParams(location.search).has('debug');

// STEP M10 NEW: the car never rolls more than this sideways (radians, 0.35 = about 20 degrees).
// Move to config.js at cleanup.
const MAX_ROLL = 0.35;

// 1. Scene, camera, renderer
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  60,
  window.innerWidth / window.innerHeight,
  0.1,
  1000
);
camera.position.set(0, 2, 6);
camera.lookAt(0, 0, 0);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
loadQuality();
applyQuality(renderer);
document.body.appendChild(renderer.domElement);

// Keep canvas and camera shape in sync with the window
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

window.addEventListener('pointerdown', startAudio, { once: true });
window.addEventListener('keydown', startAudio, { once: true });

// Light, sky, fog, environment and weather come BEFORE createUI,
// because the menu needs `env` and `weather`.
const sun = new THREE.DirectionalLight(0xffffff, 3);
sun.position.set(20, 40, 10);
scene.add(sun);
const ambient = new THREE.AmbientLight(0xffffff, 0.5);
scene.add(ambient);

scene.background = new THREE.Color(CONFIG.skyColor);
scene.fog = new THREE.Fog(CONFIG.skyColor, CONFIG.fogNear, CONFIG.fogFar);

const env = createEnvironment(scene, sun, ambient);
const weather = createWeather(scene, camera);
const birds = createBirds(scene);   // STEP BIRDS NEW

// ONE shared weather state, used by the menu AND the debug panel
const weatherState = { type: 'clear' };
function setWeather(name) {
  weatherState.type = name;
  weather.set(name);
  env.weather = name;   // STEP S2 NEW
  env.update(0);        // STEP S2 NEW: refresh the sky now, even while paused
}

// STEP B3 NEW: restore the saved biome BEFORE the menu and the chunks are built
CONFIG.biome.current = loadBiome(CONFIG.biome.current, Object.keys(CONFIG.biomes));

// The menu gets newRoad and setBiome. They are function declarations (hoisted),
// so they can be passed here even though they are defined further down.
// createUI must still run BEFORE createGarage (it makes the garage slot).
createUI(renderer, { env, weatherState, setWeather, newRoad, setBiome, setQuality });   // STEP P3 CHANGED
const updateHud = createHud();

// Headlights have three modes. L cycles AUTO -> ON -> OFF -> AUTO.
// Both lines are declared BEFORE setCar, which reads headsNow.
let lightMode = 'auto';   // 'auto' | 'on' | 'off'
let headsNow = false;     // are the beams on right now? (recomputed every frame)
const NEXT_MODE = { auto: 'on', on: 'off', off: 'auto' };
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyL' && !e.repeat && !ui.paused) lightMode = NEXT_MODE[lightMode];
});

// 2. The player's car (the garage replaces it when settings change)
let car = null;
function setCar(opts) {
  const next = createCar('hatchback', opts);
  if (car) {
    next.position.copy(car.position);
    next.rotation.copy(car.rotation);
    scene.remove(car);
    disposeCar(car);
  }
  car = next;
  setCarLights(car, headsNow, false);     // a new car keeps the light state
  scene.add(car);
}

const garageState = loadGarage(CONFIG.garage);
setCar(garageState);
createGarage(garageState, (state) => {
  saveGarage(state);
  setCar(state);
});

// Generate the road BEFORE anything asks about it
ensureRoad(CONFIG.roadCurve.ahead);
const road = createRoad(scene);
const chunkManager = createChunkManager(scene);

// Start on the new road at s = 0. The road's heading uses the same
// convention as the car's yaw, so yaw = theta.
const start = roadPoint(0);
const vehicle = createVehicle(start.x, start.z, start.theta);
const readout = { speed: 0, s: 0, offset: 0 };

// Where the car is relative to the road
const carRoad = { s: 0, dist: Infinity, x: 0, z: 0, theta: 0, offset: 0 };
let roadS = 0;   // car's distance along the road (also the starting point of the next search)

let warmup = 60; // frames to run normally even while the menu is showing

// STEP P3 NEW: switch quality while the game is running
function setQuality(level) {
  applyQuality(renderer, level);               // 1. set the numbers
  setWeather(weatherState.type);               // 2. restore this weather's normal fog
  chunkManager.reset();                        // 3. rebuild the world with the new numbers
  chunkManager.update(vehicle.x, vehicle.z);
  warmup = 5;                                  // 4. run a few frames so the menu shows the change
}

// STEP B2 NEW: switch the biome while the game is running
function setBiome(name) {
  CONFIG.biome.current = name;                 // 1. choose the preset
  chunkManager.reset();                        // 2. dispose the old chunks
  chunkManager.update(vehicle.x, vehicle.z);   // 3. build them again with the new colours and props
  saveBiome(name);                             // 4. remember it   // STEP B3 NEW
}

// Build a brand-new road and put the car back on it.
// The ORDER matters: each step needs what the step before it made.
function newRoad(styleName) {
  const seed = Math.floor(Math.random() * 100000);
  applyRoadStyle(styleName, seed);            // 1. style numbers + new seed + empty road table
  resetRoadCache();                           // 2. forget the old "nearest road" answer
  ensureRoad(CONFIG.roadCurve.ahead);         // 3. generate the new road BEFORE meshes ask about it
  chunkManager.reset();                       // 4. dispose all terrain chunks (rebuilt below)
  road.reset(0);                              //    rebuild the ribbon around s = 0

  // 5. put the car back at the start of the new road
  const p = roadPoint(0);
  vehicle.x = p.x;
  vehicle.z = p.z;
  vehicle.yaw = p.theta;
  vehicle.speed = 0;
  vehicle.steerAngle = 0;
  vehicle.roadDist = 0;                       // STEP G5 NEW: start on the road
  vehicle.surface = 0;                        // STEP G5 NEW
  roadS = 0;                                  // STEP R7: the search restarts at the start line
  autopilot.on = false;                       // old autopilot/cruise state belongs to the old road
  cruise.on = false;

  chunkManager.update(vehicle.x, vehicle.z);  // build the chunks around the new start
  car.position.set(vehicle.x, heightAt(vehicle.x, vehicle.z), vehicle.z);
  car.rotation.set(0, vehicle.yaw, 0);
  camera.position.set(vehicle.x, car.position.y + 3, vehicle.z);   // near the car; its smoothing does the rest

  warmup = 60;   // the loop runs normally for 60 frames even in the menu, so the new world shows
}

// Dev tools exist only with ?debug in the URL
let stats = null;
if (DEBUG) {
  stats = new Stats();
  stats.dom.style.top = 'auto';
  stats.dom.style.bottom = '0';
  document.body.appendChild(stats.dom);

  createRoadMap();

  // Draw-call / leak check every 2 seconds (replaces the old always-on timer)
  setInterval(() => {
    console.log('draw calls:', renderer.info.render.calls,
                'geometries:', renderer.info.memory.geometries,
                'triangles:', renderer.info.render.triangles);
  }, 2000);

  // Live tuning sliders
  const gui = new GUI();
  const rd = gui.addFolder('Road');
  rd.add(readout, 's').name('s along road (m)').listen();
  rd.add(readout, 'offset').name('offset (+ = left)').listen();
  rd.add(vehicle, 'surface', 0, 1).name('surface (0 road, 1 grass)').listen();   // STEP G5 NEW
  const f = gui.addFolder('Vehicle');
  f.add(CONFIG.vehicle, 'accel', 5, 60);
  f.add(CONFIG.vehicle, 'drag', 0.05, 1);
  f.add(CONFIG.vehicle, 'wheelBase', 1.5, 4);
  f.add(CONFIG.vehicle, 'steerLow', 0.2, 1);
  f.add(CONFIG.vehicle, 'steerHigh', 0.02, 0.5);
  f.add(CONFIG.vehicle, 'steerFalloffSpeed', 5, 50);
  f.add(CONFIG.vehicle, 'steerRate', 1, 20);
  f.add(CONFIG.vehicle, 'handbrakePower', 5, 80);
  f.add(CONFIG.vehicle, 'handbrakeTurnBoost', 1, 3);
  const lt = gui.addFolder('Lights');
  lt.add(CONFIG.lights, 'headOn', 0, 10);
  lt.add(CONFIG.lights, 'tailIdle', 0, 2);
  lt.add(CONFIG.lights, 'tailOn', 0, 5);
  lt.add(CONFIG.lights, 'brake', 0, 10);
  lt.add(CONFIG.lights, 'autoDarkness', 0, 1);
  const bm = lt.addFolder('Beam');
  bm.add(CONFIG.lights.beam, 'intensity', 0, 2000);
  bm.add(CONFIG.lights.beam, 'distance', 10, 150);
  bm.add(CONFIG.lights.beam, 'angle', 0.1, 1.2);
  bm.add(CONFIG.lights.beam, 'penumbra', 0, 1);
  bm.add(CONFIG.lights.beam, 'aim', 5, 60);
  const t = gui.addFolder('Time');
  t.add(env, 'time', 0, 1, 0.001).listen();
  t.add(env, 'darkness').listen();
  t.add(env, 'cycle').listen();
  t.add(CONFIG.time, 'dayLength', 10, 600);
  const w = gui.addFolder('Weather');
  // Uses the shared weatherState; .listen() follows menu changes
  w.add(weatherState, 'type', ['clear', 'fog', 'rain', 'snow'])
    .listen()
    .onChange(setWeather);   // STEP S2 CHANGED
  const a = gui.addFolder('Autopilot (P)');
  a.add(autopilot, 'on').listen();
  a.add(autopilot, 'offset').name('offset from centre (m)').listen();
  a.add(autopilot, 'want').listen();
  a.add(autopilot, 'curv').listen();
  // The autopilot's top speed is cruise.target (see the Cruise folder).
  a.add(CONFIG.autopilot, 'curveK', 0, 500);
  a.add(CONFIG.autopilot, 'steerGain', 0.2, 5);
  a.add(CONFIG.autopilot, 'lookBase', 4, 30);
  a.add(CONFIG.autopilot, 'lookTime', 0, 3);
  a.add(CONFIG.autopilot, 'cutMax', 0, 10);
  a.add(CONFIG.autopilot, 'lookMin', 3, 15);
  a.add(CONFIG.autopilot, 'drift', 0, 2);
  a.add(CONFIG.autopilot, 'steerTau', 0, 0.8);
  a.add(CONFIG.autopilot, 'throttleRate', 0.2, 10);
  a.add(CONFIG.autopilot, 'brakeRate', 0.5, 10);
  a.add(CONFIG.autopilot, 'preview', 0, 4);
  const cr = gui.addFolder('Cruise (C, Q/E)');
  cr.add(cruise, 'on').listen();
  cr.add(cruise, 'target', 5, 28).listen();
  cr.add(CONFIG.cruise, 'step', 0.5, 5);
  cr.add(CONFIG.cruise, 'gain', 0.1, 2);
  cr.add(CONFIG.cruise, 'overspeed', 0, 6);
  const au = gui.addFolder('Audio');
  au.add(CONFIG.audio, 'master', 0, 1);
  const orf = gui.addFolder('Off road');                       // STEP G5 CHANGED: sliders for the two new numbers
  orf.add(CONFIG.offRoad, 'slower', 0, 0.7);
  orf.add(CONFIG.offRoad, 'topLoss', 0, 0.4);
}

// STEP P2 NEW: with ?debug, warn when a job takes too long (to find the freezes)
function timed(label, job) {
  if (!DEBUG) return job();
  const start = performance.now();
  job();
  const ms = performance.now() - start;
  if (ms > 100) console.warn(`SLOW ${label}: ${ms.toFixed(0)} ms at s=${roadS.toFixed(0)}`);
}

// 4. Game loop with delta time
let last = performance.now();

function frame(now) {
  stats?.begin();
  if (DEBUG && !ui.paused && now - last > 300) {       // STEP P2 NEW: any long freeze, whatever the cause
    console.warn(`FREEZE: ${(now - last).toFixed(0)} ms at s=${roadS.toFixed(0)}`);
  }
  const dt = Math.min((now - last) / 1000, CONFIG.maxDt);
  last = now;

  // Freeze the simulation while paused, but only AFTER the warm-up,
  // so the world, ground and camera exist behind the menu.
  if (ui.paused && warmup <= 0) {
    updateAudio(0);
    renderer.render(scene, camera);
    stats?.end();
    requestAnimationFrame(frame);
    return;
  }
  if (warmup > 0) warmup--;

  input.update();
  updateCruise(vehicle.speed, input);

  // Autopilot: steering, braking or the handbrake by the player switches it off.
  if (autopilot.on && (Math.abs(input.steer) > 0.1 || input.throttle < 0 || input.handbrake)) {
    autopilot.on = false;
  }

  // Three ways to build the controls
  let controls;
  if (autopilot.on) {
    controls = driveAutopilot(vehicle, dt, cruise.target);         // autopilot speed = set speed
  } else {
    controls = {
      throttle: Math.max(0, input.throttle),
      brake: Math.max(0, -input.throttle),
      steer: input.steer,
      handbrake: input.handbrake,
    };
    if (cruise.on) {                                               // cruise adds to, never replaces, the player
      const cc = cruiseControls(vehicle.speed, input);
      controls.throttle = Math.max(controls.throttle, cc.throttle);
      controls.brake = Math.max(controls.brake, cc.brake);
    }
  }
  vehicle.roadDist = carRoad.dist;                                 // STEP G5 NEW: last frame's distance to the road centre
  updateVehicle(vehicle, controls, dt);
  readout.speed = vehicle.speed;

  // STEP R7 CHANGED: look only within 80 m (along the road) of the last known position,
  // so the answer never jumps to another branch of the road that passes close by.
  nearestRoadNear(vehicle.x, vehicle.z, roadS, 80, carRoad);
  if (carRoad.dist < Infinity) {
    roadS = carRoad.s;
    readout.s = carRoad.s;
    readout.offset = carRoad.offset;
  }
  timed('road generation', () => ensureRoad(roadS + CONFIG.roadCurve.ahead));   // STEP P2 CHANGED

  // Decide whether the beams are on, THEN apply lights and update the HUD
  headsNow = lightMode === 'on' ||
             (lightMode === 'auto' && env.darkness > CONFIG.lights.autoDarkness);
  // 0.05 instead of 0 so a tiny autopilot brake doesn't flicker the brake lights
  const braking = vehicle.speed > 0.5 && (controls.brake > 0.05 || !!controls.handbrake);
  setCarLights(car, headsNow, braking);
  const setMode = autopilot.on ? 'autopilot' : (cruise.on ? 'cruise' : '');
  updateHud(vehicle.speed, lightMode, headsNow, setMode, cruise.target);

  car.position.x = vehicle.x;
  car.position.z = vehicle.z;

  timed('chunk building', () => chunkManager.update(car.position.x, car.position.z));   // STEP P2 CHANGED

  // Sample the ground along the car's HEADING (front and rear) and ACROSS it (left and right)
  const L = car.userData.length;
  const W = car.userData.width ?? 1.8;                // STEP M10 NEW: car width (fallback if carFactory sets none)
  const fx = -Math.sin(vehicle.yaw);
  const fz = -Math.cos(vehicle.yaw);
  const rx = Math.cos(vehicle.yaw);                   // STEP M10 NEW: the car's right-hand direction
  const rz = -Math.sin(vehicle.yaw);                  //   (the same normal the road uses)
  const hFront = heightAt(car.position.x + fx * L / 2, car.position.z + fz * L / 2);
  const hRear  = heightAt(car.position.x - fx * L / 2, car.position.z - fz * L / 2);
  const hRight = heightAt(car.position.x + rx * W / 2, car.position.z + rz * W / 2);   // STEP M10 NEW
  const hLeft  = heightAt(car.position.x - rx * W / 2, car.position.z - rz * W / 2);   // STEP M10 NEW
  const hMid   = heightAt(car.position.x, car.position.z);
  car.position.y = Math.max(hMid, (hFront + hRear) / 2, (hLeft + hRight) / 2)          // STEP M10 CHANGED
                 + CONFIG.road.lift * (1 - vehicle.surface);       // STEP G5 CHANGED: on the asphalt the car rides on the raised ribbon
  const targetPitch = Math.atan2(hFront - hRear, L);
  car.rotation.x += (targetPitch - car.rotation.x) * Math.min(1, CONFIG.vehicle.pitchSmooth * dt);
  // STEP M10 NEW: roll. Positive roll lifts the car's right side (car.rotation.order is 'YXZ').
  const targetRoll = THREE.MathUtils.clamp(Math.atan2(hRight - hLeft, W), -MAX_ROLL, MAX_ROLL);
  car.rotation.z += (targetRoll - car.rotation.z) * Math.min(1, CONFIG.vehicle.pitchSmooth * dt);

  timed('road mesh', () => road.update(roadS));   // STEP P2 CHANGED

  car.rotation.y = vehicle.yaw;

  // Wheel spin, then front wheel steering
  const spin = (vehicle.speed / car.userData.wheelRadius) * dt;
  for (const wheel of car.userData.wheels) wheel.rotation.x -= spin;
  for (const pivot of car.userData.frontPivots) pivot.rotation.y = vehicle.steerAngle;

  env.update(dt);
  const birdSound = birds.update(dt, env, vehicle, weatherState.type);
  updateAudio(
    vehicle.speed,
    vehicle.surface,
    birdSound,
    { darkness: env.darkness, biome: CONFIG.biome.current, weather: weatherState.type },
    { throttle: controls.throttle, brake: controls.brake, handbrake: controls.handbrake, steer: controls.steer }   // STEP AUDIO3 CHANGED
  );

  updateCamera(camera, car, dt, Math.abs(vehicle.speed), vehicle.yaw);
  env.followCamera(camera);   // STEP S1 NEW: the sky stays around the camera
  weather.update(dt);
  // STEP P3 NEW: on Low, bring the fog closer so the nearer edge of the world stays hidden
  if (scene.fog.far > quality.fogFar) {
    scene.fog.far = quality.fogFar;
    scene.fog.near = Math.min(scene.fog.near, quality.fogFar * 0.25);
  }

  renderer.render(scene, camera);
  stats?.end();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
