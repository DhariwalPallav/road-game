import * as THREE from 'three';
import GUI from 'lil-gui';
import Stats from 'stats.js';
import { CONFIG } from './config.js';
import { input } from './input.js';
import { updateCamera } from './cameraRig.js';
import { createRoad } from './road.js';
import { createChunkManager, heightAt } from './world/chunks.js';
import { roadX } from './world/roadPath.js';
import { createVehicle, updateVehicle } from './vehicle.js';
import { createCar, disposeCar } from './carFactory.js';
import { createGarage } from './garage.js';
import { loadGarage, saveGarage } from './save.js';
import { createEnvironment } from './environment.js';
import { createWeather } from './weather.js';
import { autopilot, driveAutopilot } from './autopilot.js';
import { startAudio, updateAudio } from './audio.js';
import { ui, createUI } from './ui.js';
import { loadQuality, applyQuality } from './quality.js';

const DEBUG = new URLSearchParams(location.search).has('debug');   // NEW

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

createUI(renderer);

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
  scene.add(car);
}

const garageState = loadGarage(CONFIG.garage);
setCar(garageState);
createGarage(garageState, (state) => {
  saveGarage(state);
  setCar(state);
});

// 3. Light, sky, fog
const sun = new THREE.DirectionalLight(0xffffff, 3);
sun.position.set(20, 40, 10);
scene.add(sun);
const ambient = new THREE.AmbientLight(0xffffff, 0.5);
scene.add(ambient);

scene.background = new THREE.Color(CONFIG.skyColor);
scene.fog = new THREE.Fog(CONFIG.skyColor, CONFIG.fogNear, CONFIG.fogFar);

const env = createEnvironment(scene, sun, ambient);
const weather = createWeather(scene, camera);

const road = createRoad(scene);
const chunkManager = createChunkManager(scene);

// Start on the road, facing along it (yaw = -atan(road slope))
const startYaw = -Math.atan(roadX(1) - roadX(0));
const vehicle = createVehicle(roadX(0), 0, startYaw);
const readout = { speed: 0 };

// NEW: dev tools exist only with ?debug in the URL
let stats = null;
if (DEBUG) {
  stats = new Stats();
  stats.dom.style.top = 'auto';
  stats.dom.style.bottom = '0';
  document.body.appendChild(stats.dom);

  // Draw-call / leak check every 2 seconds (replaces the old always-on timer)
  setInterval(() => {
    console.log('draw calls:', renderer.info.render.calls,
                'geometries:', renderer.info.memory.geometries,
                'triangles:', renderer.info.render.triangles);
  }, 2000);

  // Live tuning sliders
  const gui = new GUI();
  const f = gui.addFolder('Vehicle');
  f.add(CONFIG.vehicle, 'accel', 5, 60);
  f.add(CONFIG.vehicle, 'drag', 0.05, 1);
  f.add(CONFIG.vehicle, 'wheelBase', 1.5, 4);
  f.add(CONFIG.vehicle, 'steerLow', 0.2, 1);
  f.add(CONFIG.vehicle, 'steerHigh', 0.02, 0.5);
  f.add(CONFIG.vehicle, 'steerFalloffSpeed', 5, 50);
  f.add(CONFIG.vehicle, 'steerRate', 1, 20);
  const t = gui.addFolder('Time');
  t.add(env, 'time', 0, 1, 0.001).listen();
  t.add(CONFIG.time, 'dayLength', 10, 600);
  const w = gui.addFolder('Weather');
  const weatherUI = { type: 'clear' };
  w.add(weatherUI, 'type', ['clear', 'fog', 'rain', 'snow'])
    .onChange((name) => weather.set(name));
  const a = gui.addFolder('Autopilot (P)');
  a.add(autopilot, 'on').listen();
  a.add(readout, 'speed').listen();
  a.add(autopilot, 'want').listen();
  a.add(autopilot, 'curv').listen();
  a.add(CONFIG.autopilot, 'maxSpeed', 5, 30);
  a.add(CONFIG.autopilot, 'curveK', 0, 500);
  a.add(CONFIG.autopilot, 'steerGain', 0.5, 5);
  a.add(CONFIG.autopilot, 'lookBase', 4, 30);
  a.add(CONFIG.autopilot, 'lookTime', 0, 3);
  a.add(CONFIG.autopilot, 'drift', 0, 2);
  const au = gui.addFolder('Audio');
  au.add(CONFIG.audio, 'master', 0, 1);
}

// 4. Game loop with delta time
let last = performance.now();
let warmup = 60; // frames to run normally even while the menu is showing

function frame(now) {
  stats?.begin();                                                  // CHANGED
  const dt = Math.min((now - last) / 1000, CONFIG.maxDt);
  last = now;

  // Freeze the simulation while paused, but only AFTER the warm-up,
  // so the world, ground and camera exist behind the menu.
  if (ui.paused && warmup <= 0) {
    updateAudio(0);
    renderer.render(scene, camera);
    stats?.end();                                                  // CHANGED
    requestAnimationFrame(frame);
    return;
  }
  if (warmup > 0) warmup--;

  input.update();

  // Autopilot: steering or braking by the player switches it off.
  if (autopilot.on && (Math.abs(input.steer) > 0.1 || input.throttle < 0)) {
    autopilot.on = false;
  }
  const controls = autopilot.on
    ? driveAutopilot(vehicle, dt)
    : {
        throttle: Math.max(0, input.throttle),
        brake: Math.max(0, -input.throttle),
        steer: input.steer,
      };
  updateVehicle(vehicle, controls, dt);
  readout.speed = vehicle.speed;

  car.position.x = vehicle.x;
  car.position.z = vehicle.z;

  chunkManager.update(car.position.x, car.position.z);

  // Sample ground along the car's HEADING
  const L = car.userData.length;
  const fx = -Math.sin(vehicle.yaw);
  const fz = -Math.cos(vehicle.yaw);
  const hFront = heightAt(car.position.x + fx * L / 2, car.position.z + fz * L / 2);
  const hRear  = heightAt(car.position.x - fx * L / 2, car.position.z - fz * L / 2);
  const hMid   = heightAt(car.position.x, car.position.z);
  car.position.y = Math.max(hMid, (hFront + hRear) / 2);
  const targetPitch = Math.atan2(hFront - hRear, L);
  car.rotation.x += (targetPitch - car.rotation.x) * Math.min(1, CONFIG.vehicle.pitchSmooth * dt);

  road.update(car.position.z);

  car.rotation.y = vehicle.yaw;

  // Wheel spin, then front wheel steering
  const spin = (vehicle.speed / car.userData.wheelRadius) * dt;
  for (const wheel of car.userData.wheels) wheel.rotation.x -= spin;
  for (const pivot of car.userData.frontPivots) pivot.rotation.y = vehicle.steerAngle;

  env.update(dt);
  updateAudio(vehicle.speed);

  updateCamera(camera, car, dt, Math.abs(vehicle.speed), vehicle.yaw);
  weather.update(dt);

  renderer.render(scene, camera);
  stats?.end();                                                    // CHANGED
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);