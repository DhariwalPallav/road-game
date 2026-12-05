import * as THREE from 'three';
import { CONFIG } from './config.js';
import { heightAt } from './world/chunks.js';

// Reused every frame so we don't allocate new objects 60 times a second
const desired = new THREE.Vector3();
const lookPoint = new THREE.Vector3();

// NEW: the camera's own heading. It chases the car's yaw smoothly.
let camYaw = 0;

// NEW: shortest signed difference between two angles (handles the 359° -> 1° wrap)
function angleDiff(a, b) {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}

// NEW: extra parameter "yaw" (default 0, so old calls still work)
export function updateCamera(camera, target, dt, speed, yaw = 0) {
  const t = 1 - Math.exp(-CONFIG.camDamping * dt); // frame-rate independent

  // NEW: swing the camera heading toward the car's heading
  const tYaw = 1 - Math.exp(-CONFIG.camYawDamping * dt);
  camYaw += angleDiff(yaw, camYaw) * tYaw;
  const sin = Math.sin(camYaw);
  const cos = Math.cos(camYaw);
  const fx = -sin; // forward direction of the camera heading (x part)
  const fz = -cos; // forward direction (z part)

  // CHANGED: offset is rotated by camYaw, so the camera stays BEHIND the car
  const ox = CONFIG.camOffsetX;
  const oz = CONFIG.camOffsetZ;
  desired.set(
    target.position.x + ox * cos + oz * sin,
    target.position.y + CONFIG.camOffsetY,
    target.position.z - ox * sin + oz * cos
  );

  // Raise the DESIRED position above the ground, so the lerp glides there.
  // CHANGED: the extra samples are now 3 m ahead/behind along the heading, not along z
  let ground = heightAt(desired.x, desired.z);
  ground = Math.max(ground, heightAt(desired.x - fx * 3, desired.z - fz * 3)); // behind the camera
  ground = Math.max(ground, heightAt(desired.x + fx * 3, desired.z + fz * 3)); // ahead of the camera
  desired.y = Math.max(desired.y, ground + CONFIG.camClearance);

  camera.position.lerp(desired, t);

  // Last-resort safety clamp (should rarely trigger now)
  const minY = heightAt(camera.position.x, camera.position.z) + CONFIG.camSafeY;
  if (camera.position.y < minY) camera.position.y = minY;

  // CHANGED: look ahead of the car along the heading, not just toward -z
  lookPoint.set(
    target.position.x + fx * CONFIG.camLookAhead,
    target.position.y,
    target.position.z + fz * CONFIG.camLookAhead
  );
  camera.lookAt(lookPoint);

  const speedRatio = Math.min(speed / CONFIG.fovSpeedMax, 1); // 0..1
  const targetFov = CONFIG.fovBase + speedRatio * CONFIG.fovBoost;
  camera.fov += (targetFov - camera.fov) * t; // same damping factor
  camera.updateProjectionMatrix();
}