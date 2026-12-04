import * as THREE from 'three';
import { CONFIG } from './config.js';

export function createWeather(scene, camera) {
  const W = CONFIG.weather;
  const half = W.box / 2;

  // random start positions inside the box (visual only, so Math.random is fine)
  const pos = new Float32Array(W.maxParticles * 3);
  for (let i = 0; i < pos.length; i++) pos[i] = (Math.random() - 0.5) * W.box;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setDrawRange(0, 0);   // draw none until a state asks for some

  const mat = new THREE.PointsMaterial({ transparent: true, opacity: 0.8, depthWrite: false });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;   // the box moves with the camera, so never cull it
  scene.add(points);

  let target = W.types.clear;
  let clock = 0;

  return {
    set(name) {
      target = W.types[name];
      mat.size = target.size;
      mat.color.set(target.color);
      geo.setDrawRange(0, target.count);
    },

    update(dt) {
      clock += dt;
      // ease fog toward the target so a change takes about a second
      const k = Math.min(1, 2 * dt);
      scene.fog.near += (target.fogNear - scene.fog.near) * k;
      scene.fog.far += (target.fogFar - scene.fog.far) * k;

      if (target.count === 0) return;
      points.position.copy(camera.position);
      for (let i = 0; i < target.count; i++) {
        const j = i * 3;
        pos[j] += Math.sin(clock + i) * target.sway * dt;   // snow drifts sideways
        pos[j + 1] -= target.speed * dt;                    // fall
        if (pos[j + 1] < -half) pos[j + 1] += W.box;        // wrap to the top
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}