import * as THREE from 'three';
import { CONFIG } from './config.js';
import { heightAt } from './world/chunks.js';

// Reused every frame so we don't allocate new objects 60 times 
const desired = new THREE.Vector3();
const lookPoint = new THREE.Vector3();

export function updateCamera(camera, target, dt, speed) {
  desired.set(
    target.position.x + CONFIG.camOffsetX,
    target.position.y + CONFIG.camOffsetY,
    target.position.z + CONFIG.camOffsetZ
  );

  // NEW: raise the DESIRED position above the ground, so the lerp glides there
    // Check the ground under the camera AND a few metres around it (the road may be higher nearby)
  let ground = heightAt(desired.x, desired.z);
  ground = Math.max(ground, heightAt(desired.x, desired.z + 3));   // behind the camera
  ground = Math.max(ground, heightAt(desired.x, desired.z - 3));   // ahead of the camera
  desired.y = Math.max(desired.y, ground + CONFIG.camClearance);

  const t = 1 - Math.exp(-CONFIG.camDamping * dt); // frame-rate independent
  camera.position.lerp(desired, t);

  // Last-resort safety clamp (should rarely trigger now)
  const minY = heightAt(camera.position.x, camera.position.z) + CONFIG.camSafeY;
  if (camera.position.y < minY) camera.position.y = minY;

  // NEW: look slightly ahead of the cube (-z is forward)
  lookPoint.set(
    target.position.x,
    target.position.y,
    target.position.z - CONFIG.camLookAhead
  );
  camera.lookAt(lookPoint);

  const speedRatio = Math.min(speed / CONFIG.fovSpeedMax, 1); // 0..1
  const targetFov = CONFIG.fovBase + speedRatio * CONFIG.fovBoost;
  camera.fov += (targetFov - camera.fov) * t; // same damping factor
  camera.updateProjectionMatrix();
}