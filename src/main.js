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
import { startAudio, updateAudio } from './audio.js';              // CHANGED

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
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);

// CHANGED: audio may only start after the first click or key press
window.addEventListener('pointerdown', startAudio, { once: true });
window.addEventListener('keydown', startAudio, { once: true });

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

// TEMPORARY debug: prints draw calls, GPU geometry count and triangle count every 2 seconds
setInterval(() => {
  console.log('draw calls:', renderer.info.render.calls,
              'geometries:', renderer.info.memory.geometries,
              'triangles:', renderer.info.render.triangles);
}, 2000);

const vehicle = createVehicle();
const readout = { speed: 0 };                                        // CHANGED

// FPS panel in the bottom-left corner
const stats = new Stats();
stats.dom.style.top = 'auto';
stats.dom.style.bottom = '0';
document.body.appendChild(stats.dom);

// Live tuning sliders
const gui = new GUI();
const f = gui.addFolder('Vehicle');
f.add(CONFIG.vehicle, 'accel', 5, 60);
f.add(CONFIG.vehicle, 'drag', 0.05, 1);
f.add(CONFIG.vehicle, 'grip', 1, 20);
f.add(CONFIG.vehicle, 'steerResponse', 10, 150);
f.add(CONFIG.vehicle, 'turnSmooth', 1, 20);
const t = gui.addFolder('Time');
t.add(env, 'time', 0, 1, 0.001).listen();
t.add(CONFIG.time, 'dayLength', 10, 600);
const w = gui.addFolder('Weather');
const weatherUI = { type: 'clear' };
w.add(weatherUI, 'type', ['clear', 'fog', 'rain', 'snow'])
  .onChange((name) => weather.set(name));
const a = gui.addFolder('Autopilot (P)');
a.add(autopilot, 'on').listen();
a.add(readout, 'speed').listen();                                    // CHANGED
a.add(autopilot, 'want').listen();                                   // CHANGED
a.add(autopilot, 'curv').listen();                                   // CHANGED
a.add(CONFIG.autopilot, 'maxSpeed', 5, 30);
a.add(CONFIG.autopilot, 'curveK', 0, 500);                           // CHANGED: wider range
a.add(CONFIG.autopilot, 'kp', 0, 1);
a.add(CONFIG.autopilot, 'kd', 0, 0.5);
a.add(CONFIG.autopilot, 'drift', 0, 2);
const au = gui.addFolder('Audio');                                   // CHANGED
au.add(CONFIG.audio, 'master', 0, 1);                                // CHANGED

// 4. Game loop with delta time
let last = performance.now();

function frame(now) {
  stats.begin();
  const dt = Math.min((now - last) / 1000, CONFIG.maxDt);
  last = now;
  input.update();

  // Steering or braking by the player switches autopilot off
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
  readout.speed = vehicle.speed;                                     // CHANGED

  car.position.z = -vehicle.d;
  car.position.x = roadX(vehicle.d) + vehicle.offset;

  chunkManager.update(car.position.x, car.position.z);

  // Sample ground at front and rear, sit at their average, tilt to match
  const L = car.userData.length;
  const hFront = heightAt(car.position.x, car.position.z - L / 2);
  const hRear  = heightAt(car.position.x, car.position.z + L / 2);
  const hMid   = heightAt(car.position.x, car.position.z);
  car.position.y = Math.max(hMid, (hFront + hRear) / 2);
  const targetPitch = Math.atan2(hFront - hRear, L);
  car.rotation.x += (targetPitch - car.rotation.x) * Math.min(1, CONFIG.vehicle.turnSmooth * dt);

  road.update(car.position.z);

  // Heading = road direction + sideways slide, eased toward the target
  const roadSlope = roadX(vehicle.d + 1) - roadX(vehicle.d);
  const slide = vehicle.lateralVel / Math.max(Math.abs(vehicle.speed), 1);
  const targetYaw = -Math.atan(roadSlope + slide);
  car.rotation.y += (targetYaw - car.rotation.y) * Math.min(1, CONFIG.vehicle.turnSmooth * dt);

  // Wheel spin
  const spin = (vehicle.speed / car.userData.wheelRadius) * dt;
  for (const wheel of car.userData.wheels) wheel.rotation.x -= spin;

  env.update(dt);
  updateAudio(vehicle.speed);                                        // CHANGED

  updateCamera(camera, car, dt, Math.abs(vehicle.speed));
  weather.update(dt);

  renderer.render(scene, camera);
  stats.end();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);