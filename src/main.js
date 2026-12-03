import * as THREE from 'three';
import GUI from 'lil-gui';
import { CONFIG } from './config.js';
import { input } from './input.js';
import { updateCamera } from './cameraRig.js';
import { createRoad } from './road.js';
import { createChunkManager, heightAt } from './world/chunks.js';
import { roadX } from './world/roadPath.js';
import { createVehicle, updateVehicle } from './vehicle.js';
import { createCar, disposeCar } from './carFactory.js';      // CHANGED
import { createGarage } from './garage.js';                   // CHANGED
import { loadGarage, saveGarage } from './save.js';           // CHANGED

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
document.body.appendChild(renderer.domElement);

// 2. The player's car. CHANGED: `let`, because the garage replaces it.
let car = null;
function setCar(opts) {
  const next = createCar('hatchback', opts);
  if (car) {
    next.position.copy(car.position);   // keep place and heading
    next.rotation.copy(car.rotation);
    scene.remove(car);
    disposeCar(car);                    // free GPU memory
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
scene.add(new THREE.AmbientLight(0xffffff, 0.5));

scene.background = new THREE.Color(CONFIG.skyColor);
scene.fog = new THREE.Fog(CONFIG.skyColor, CONFIG.fogNear, CONFIG.fogFar);

const road = createRoad(scene);
const chunkManager = createChunkManager(scene);

// TEMPORARY debug: prints GPU geometry count and triangle count every 2 seconds
setInterval(() => {
  console.log('geometries:', renderer.info.memory.geometries,
              'triangles:', renderer.info.render.triangles);
}, 2000);

const vehicle = createVehicle();

// Live tuning sliders
const gui = new GUI();
const f = gui.addFolder('Vehicle');
f.add(CONFIG.vehicle, 'accel', 5, 60);
f.add(CONFIG.vehicle, 'drag', 0.05, 1);
f.add(CONFIG.vehicle, 'grip', 1, 20);
f.add(CONFIG.vehicle, 'steerResponse', 10, 150);
f.add(CONFIG.vehicle, 'turnSmooth', 1, 20);

// 4. Game loop with delta time
let last = performance.now();

function frame(now) {
  const dt = Math.min((now - last) / 1000, CONFIG.maxDt);
  last = now;
  input.update();

  updateVehicle(vehicle, {
    throttle: Math.max(0, input.throttle),
    brake: Math.max(0, -input.throttle),
    steer: input.steer,
  }, dt);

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

  updateCamera(camera, car, dt, Math.abs(vehicle.speed));

  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);