import * as THREE from 'three';
import { CONFIG } from './config.js';
import { ZOOM, ORBIT, VIEWS } from './cameraConfig.js';
import { setupPinch } from './pinch.js';
import { createViewButton } from './viewButton.js';   // STEP C8 NEW
import { heightAt } from './world/chunks.js';
import { stage, useCamera } from './garageStage.js';   // STEP G4 NEW

// STEP C7 CHANGED (whole file): ONE pivot. The camera circles it and always looks at it.

// STEP C10 NEW: how much bonnet and road view lean with the car (1 = fully, 0 = stay level)
const TILT = 1;

const pivot = new THREE.Vector3(); // reused every frame

let camYaw = 0;      // swings softly behind the car when it turns
let baseY = null;    // the car's height with bumps smoothed out
let trail = 0;       // extra distance at speed
let hillLift = 0;    // extra height so a hill never hides the camera

// What the player asked for (...Target) and what the camera uses now
let zoomTarget = 1, zoom = 1;
let yawTarget = 0, orbitYaw = 0;
let pitchTarget = 0, orbitPitch = 0;

// STEP C9 CHANGED: four views. V or the VIEW button goes to the next one.
const VIEW_KEY = 'roadgame.view';
const ORDER = ['near', 'far', 'bonnet', 'road'];
let view = 'near';
try {
  const saved = localStorage.getItem(VIEW_KEY);
  if (ORDER.includes(saved)) view = saved;
} catch { /* storage blocked */ }

const canMove = () => view === 'near' || view === 'far'; // the others are fixed

function applyView() {
  yawTarget = orbitYaw = pitchTarget = orbitPitch = 0; // each view starts looking forward
  if (canMove()) zoomTarget = zoom = VIEWS[view].zoom;
}
applyView();

function toggleView() {
  view = ORDER[(ORDER.indexOf(view) + 1) % ORDER.length];
  applyView();
  try { localStorage.setItem(VIEW_KEY, view); } catch { /* storage blocked */ }
}
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyC' && !e.repeat && document.body.classList.contains('playing')) toggleView();
});
createViewButton(toggleView);

const eye = new THREE.Vector3();   // STEP C8 NEW: reused every frame
const aim = new THREE.Vector3();
// STEP C10 NEW: scratch values for the tilt
const UP = new THREE.Vector3(0, 1, 0);
const carUp = new THREE.Vector3();
const carTurn = new THREE.Quaternion();
const lean = new THREE.Quaternion();
const level = new THREE.Quaternion();

// STEP C9 CHANGED: bonnet and road view are bolted to the car. No dragging, no zoom.
function fixedCamera(camera, car) {
  // STEP M1 CHANGED: positions for the new car's shape
  const spot = view === 'bonnet' ? { y: 1.28, z: -1.0, drop: 0.55 } : { y: 0.72, z: -2.55, drop: 0.4 };
  // STEP C10 CHANGED: follow the car's visible body, so hops and rolls are included
  const shell = car.userData.roll?.group.children[0] ?? car;
  car.updateMatrixWorld(true);
  eye.set(0, spot.y, spot.z);
  aim.set(0, spot.y - spot.drop, spot.z - 10);
  camera.position.copy(shell.localToWorld(eye));
  // never let the camera go under the ground (car upside down)
  camera.position.y = Math.max(camera.position.y, heightAt(camera.position.x, camera.position.z) + 0.25);

  // STEP C10 NEW: the camera's "up" leans with the car
  carUp.copy(UP).applyQuaternion(shell.getWorldQuaternion(carTurn));
  if (TILT < 1) {
    lean.setFromUnitVectors(UP, carUp);
    carUp.copy(UP).applyQuaternion(level.identity().slerp(lean, TILT));
  }
  camera.up.copy(carUp);
  camera.lookAt(shell.localToWorld(aim));
}

function zoomBy(factor) {
  if (!canMove()) return;
  zoomTarget = THREE.MathUtils.clamp(zoomTarget * factor, ZOOM.min, ZOOM.max);
}
function orbitBy(dx, dy, type) {
  if (!canMove()) return;   // STEP C9 NEW
  const speed = type === 'mouse' ? ORBIT.mouseSpeed : ORBIT.speed;
  yawTarget -= dx * speed;    // drag right = look right
  pitchTarget += dy * speed;  // drag up = camera goes down
}
function resetOrbit() {
  yawTarget = Math.round(orbitYaw / (2 * Math.PI)) * 2 * Math.PI; // shortest way back
  pitchTarget = 0;
}
setupPinch(zoomBy, orbitBy, resetOrbit);

function onWheel(e) {
  if (e.target.tagName !== 'CANVAS') return; // the menu must still scroll
  e.preventDefault();                        // no browser page zoom
  let delta = e.deltaY;
  if (e.deltaMode === 1) delta *= 16;
  if (e.ctrlKey) delta *= ZOOM.pinchBoost;   // trackpad pinch
  zoomBy(Math.exp(delta * ZOOM.wheelSpeed));
}
window.addEventListener('wheel', onWheel, { passive: false });

const ease = (rate, dt) => 1 - Math.exp(-rate * dt); // same feel at any frame rate
const angleDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

export function updateCamera(camera, target, dt, speed, yaw = 0) {
  useCamera(camera);        // STEP G4 NEW
  if (stage.open) return;   // the garage is moving the camera
  const t = ease(CONFIG.camDamping, dt);
  camYaw += angleDiff(yaw, camYaw) * ease(CONFIG.camYawDamping, dt);
  if (baseY === null) baseY = target.position.y;
  baseY += (target.position.y - baseY) * t;
  trail += (speed * ZOOM.trail - trail) * t;
  if (!canMove()) {
    fixedCamera(camera, target);
  } else {
    camera.up.copy(UP);   // STEP C10 NEW: near and far stay level
    zoom += (zoomTarget - zoom) * ease(ZOOM.damping, dt);

    const dist = ZOOM.distance * zoom + trail;

    // Stop the drag exactly at the limits, so there is no "dead" dragging past them
    const nearGround = Math.asin(Math.max(-1, (ORBIT.minHeight - ORBIT.pivotHeight) / dist));
    const lowest = Math.max(ORBIT.lowest, nearGround);
    pitchTarget = THREE.MathUtils.clamp(pitchTarget, lowest - ORBIT.startAngle, ORBIT.highest - ORBIT.startAngle);

    orbitYaw += (yawTarget - orbitYaw) * ease(ORBIT.damping, dt);
    orbitPitch += (pitchTarget - orbitPitch) * ease(ORBIT.damping, dt);

    // A point on a ball around the pivot
    const heading = camYaw + orbitYaw;
    const angle = ORBIT.startAngle + orbitPitch;
    const flat = dist * Math.cos(angle);
    pivot.set(target.position.x, baseY + ORBIT.pivotHeight, target.position.z);
    camera.position.set(
      pivot.x + Math.sin(heading) * flat,
      pivot.y + dist * Math.sin(angle),
      pivot.z + Math.cos(heading) * flat
    );

    const floor = heightAt(camera.position.x, camera.position.z) + ORBIT.minHeight;
    hillLift += (Math.max(0, floor - camera.position.y) - hillLift) * t;
    camera.position.y += hillLift;
    camera.lookAt(pivot);
  }

  const speedRatio = Math.min(speed / CONFIG.fovSpeedMax, 1);
  const targetFov = CONFIG.fovBase + speedRatio * CONFIG.fovBoost;
  camera.fov += (targetFov - camera.fov) * t;
  camera.updateProjectionMatrix();
}