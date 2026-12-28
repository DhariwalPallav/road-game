// STEP G4 NEW: while the garage is open, the camera shows the whole car and you can drag to turn it.
import * as THREE from 'three';
import { latestCar } from './carFactory.js';
import { heightAt } from './world/chunks.js';

let camera = null, saved = null;
let yaw = 0.7, pitch = 0.16, zoom = 1, spinning = true, drag = null, idleFrom = 0, before = 0;
const look = new THREE.Vector3();
export const stage = { open: false };

export function useCamera(c) { camera = c; }   // cameraRig.js tells us which camera to move

const menuEl = () => document.getElementById('menu');
const isOpen = () => { const m = menuEl(); return !!m && m.dataset.view === 'garage' && !m.classList.contains('hidden'); };

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - before) / 1000, 0.05);
  before = now;
  stage.open = isOpen() && !!camera && !!latestCar;
  if (!stage.open) {
    if (saved) {   // put the driving camera back
      camera.position.copy(saved.position);
      camera.quaternion.copy(saved.quaternion);
      camera.up.copy(saved.up);
      camera.fov = saved.fov;
      camera.clearViewOffset();
      saved = null;
    }
    return;
  }
  if (!saved) {
    saved = { position: camera.position.clone(), quaternion: camera.quaternion.clone(), up: camera.up.clone(), fov: camera.fov };
    yaw = latestCar.rotation.y + Math.PI + 0.7;   // start at the front corner
    zoom = 1;
    spinning = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  if (spinning && !drag && now > idleFrom) yaw += dt * 0.16;   // STEP G5: one slow turn in about 40 s

  // keep the car in the part of the screen the panel does not cover
  const w = window.innerWidth, h = window.innerHeight;
  const panel = menuEl().querySelector('.panel')?.getBoundingClientRect();
  const sheet = w < h;
  const freeW = sheet ? w : w - (panel?.right ?? 0);
  const freeH = sheet ? h - (panel?.height ?? 0) : h;
  camera.fov = 40;
  camera.setViewOffset(w, h, (freeW - w) / 2 * (sheet ? 0 : 1), (h - freeH) / 2, w, h);
  const distance = Math.max(8.5, 7.5 * h / Math.max(freeW, 200)) * zoom;

  const car = latestCar.position;
  look.set(car.x, car.y + 0.6, car.z);
  camera.position.set(look.x + Math.sin(yaw) * Math.cos(pitch) * distance,
    look.y + Math.sin(pitch) * distance, look.z + Math.cos(yaw) * Math.cos(pitch) * distance);
  camera.position.y = Math.max(camera.position.y, heightAt(camera.position.x, camera.position.z) + 0.8);
  camera.up.set(0, 1, 0);
  camera.lookAt(look);
}
requestAnimationFrame(frame);

// drag on the empty part of the screen to turn the car, scroll to zoom
const outside = (e) => stage.open && !e.target.closest('.panel');
window.addEventListener('pointerdown', (e) => {
  if (outside(e)) drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
});
window.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  yaw -= (e.clientX - drag.x) * 0.008;
  pitch = THREE.MathUtils.clamp(pitch + (e.clientY - drag.y) * 0.004, 0.04, 0.9);
  drag.x = e.clientX;
  drag.y = e.clientY;
});
const release = () => { if (drag) idleFrom = performance.now() + 3000; drag = null; };   // turns again after 3 s
window.addEventListener('pointerup', release);
window.addEventListener('pointercancel', release);
window.addEventListener('wheel', (e) => {
  if (outside(e)) zoom = THREE.MathUtils.clamp(zoom * Math.exp(e.deltaY * 0.001), 0.65, 1.6);
}, { passive: true });