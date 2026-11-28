import * as THREE from 'three';
import { CONFIG } from './config.js';
import { heightAt } from './world/chunks.js';

// Reused every frame so we don't allocate new objects 60 times a second.
const desired = new THREE.Vector3();

export function updateCamera(camera, target, dt, speed) {
  desired.set(
    target.position.x + CONFIG.camOffsetX,
    target.position.y + CONFIG.camOffsetY,
    target.position.z + CONFIG.camOffsetZ
  );
  const t = 1 - Math.exp(-CONFIG.camDamping * dt); // frame-rate independent
  camera.position.lerp(desired, t);
    // Keep the camera above the ground (and the road, which sits on the ground)
  const minY = heightAt(camera.position.x, camera.position.z) + 1.5;
  if (camera.position.y < minY) camera.position.y = minY;
  camera.lookAt(target.position);
  const speedRatio = Math.min(speed / CONFIG.fovSpeedMax, 1); // 0..1
  const targetFov = CONFIG.fovBase + speedRatio * CONFIG.fovBoost;
  camera.fov += (targetFov - camera.fov) * t; // same damping factor
  camera.updateProjectionMatrix();

}