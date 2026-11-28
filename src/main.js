import * as THREE from 'three';
import { CONFIG } from './config.js';
import { input } from './input.js';
import { updateCamera } from './cameraRig.js';
import { createRoad } from './road.js';
import { createChunkManager, heightAt } from './world/chunks.js';
import { pointAt, curvatureAt } from './world/roadPath.js';   // NEW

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

// 2. A mesh = geometry + material
const cube = new THREE.Mesh(
  new THREE.BoxGeometry(1, 1, 1),
  new THREE.MeshStandardMaterial({ color: 0x44aa88 })
);
scene.add(cube);

// 3. Light, sky, fog
const sun = new THREE.DirectionalLight(0xffffff, 3);
sun.position.set(20, 40, 10);
scene.add(sun);
scene.add(new THREE.AmbientLight(0xffffff, 0.5));

scene.background = new THREE.Color(CONFIG.skyColor);
scene.fog = new THREE.Fog(CONFIG.skyColor, CONFIG.fogNear, CONFIG.fogFar);

const road = createRoad(scene);
const chunkManager = createChunkManager(scene);

// NEW: TEMPORARY debug line showing the road centerline path (remove later)
const pathPoints = [];
for (let d = -100; d <= 1000; d += 4) {
  const p = pointAt(d);
  pathPoints.push(new THREE.Vector3(p.x, heightAt(p.x, p.z) + 1.5, p.z));
}
scene.add(new THREE.Line(
  new THREE.BufferGeometry().setFromPoints(pathPoints),
  new THREE.LineBasicMaterial({ color: 0xff3366, fog: false })
));
console.log('pointAt(100):', pointAt(100), 'curvatureAt(100):', curvatureAt(100));

// TEMPORARY debug: prints GPU geometry count and triangle count every 2 seconds
setInterval(() => {
  console.log('geometries:', renderer.info.memory.geometries,
              'triangles:', renderer.info.render.triangles);
}, 2000);

// 4. Game loop with delta time
let last = performance.now();

function frame(now) {
  const dt = Math.min((now - last) / 1000, CONFIG.maxDt);
  last = now;
  input.update();
  cube.position.x += input.steer * CONFIG.moveSpeed * dt;
  cube.position.z -= input.throttle * CONFIG.moveSpeed * dt;

  chunkManager.update(cube.position.x, cube.position.z);
  cube.position.y = heightAt(cube.position.x, cube.position.z) + 0.5;

  road.update(cube.position.z);

  cube.rotation.x += CONFIG.cubeSpinSpeed * dt;
  cube.rotation.y += CONFIG.cubeSpinSpeed * dt;

  const speed = Math.hypot(input.steer, input.throttle) * CONFIG.moveSpeed;
  updateCamera(camera, cube, dt, speed);

  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);