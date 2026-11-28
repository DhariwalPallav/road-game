import * as THREE from 'three';
import GUI from 'lil-gui';
import { CONFIG } from './config.js';
import { input } from './input.js';
import { updateCamera } from './cameraRig.js';
import { createRoad } from './road.js';
import { createChunkManager, heightAt } from './world/chunks.js';
import { roadX } from './world/roadPath.js';
import { createVehicle, updateVehicle } from './vehicle.js';
import { createCar } from './carFactory.js';                        // CHANGED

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

// 2. The player's car (a Group of meshes built from code)
const car = createCar('hatchback');                                 // CHANGED
scene.add(car);                                                     // CHANGED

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

// The vehicle owns speed, distance (d) and sideways offset
const vehicle = createVehicle();

// Live tuning sliders
const gui = new GUI();
const f = gui.addFolder('Vehicle');
f.add(CONFIG.vehicle, 'accel', 5, 60);
f.add(CONFIG.vehicle, 'drag', 0.05, 1);
f.add(CONFIG.vehicle, 'grip', 1, 20);
f.add(CONFIG.vehicle, 'steerResponse', 10, 150);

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

  // Convert vehicle state back into world position
  car.position.z = -vehicle.d;                                      // CHANGED
  car.position.x = roadX(vehicle.d) + vehicle.offset;               // CHANGED

  chunkManager.update(car.position.x, car.position.z);              // CHANGED
  car.position.y = heightAt(car.position.x, car.position.z);        // CHANGED (no + 0.5)

  road.update(car.position.z);                                      // CHANGED

  // CHANGED: the two cube.rotation spin lines are deleted

  updateCamera(camera, car, dt, vehicle.speed);                     // CHANGED

  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);