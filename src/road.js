import * as THREE from 'three';
import { CONFIG } from './config.js';
import { roadPoint } from './world/roadCurve.js';
import { heightAt } from './world/chunks.js';

const material = new THREE.MeshStandardMaterial({
  color: 0x3d3d45,
  side: THREE.DoubleSide,   // visible from both sides, so a wrong triangle direction can't hide it
});

const p = { x: 0, z: 0, theta: 0 };   // scratch object, reused for every vertex

// Builds one piece of road covering arc lengths [index * segmentLength, (index + 1) * segmentLength]
function buildSegment(index) {
  const { segmentLength, width, step, lift } = CONFIG.road;
  const steps = Math.round(segmentLength / step);
  const half = width / 2;
  const positions = [];
  const indices = [];

  for (let j = 0; j <= steps; j++) {
    const s = index * segmentLength + j * step;
    roadPoint(s, p);

    // forward = (-sin t, -cos t), so the road's RIGHT is (cos t, -sin t)
    const cosT = Math.cos(p.theta), sinT = Math.sin(p.theta);
    const lx = p.x - cosT * half, lz = p.z + sinT * half;   // left vertex
    const rx = p.x + cosT * half, rz = p.z - sinT * half;   // right vertex

    // each edge vertex gets the terrain height at ITS OWN position
    positions.push(lx, heightAt(lx, lz) + lift, lz);
    positions.push(rx, heightAt(rx, rz) + lift, rz);
  }

  for (let j = 0; j < steps; j++) {
    const a = 2 * j, b = 2 * j + 1, c = 2 * j + 2, d = 2 * j + 3;
    indices.push(a, b, c, b, d, c);                    // two triangles = one quad
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

// update() takes the car's distance ALONG THE ROAD (s), not its z.
export function createRoad(scene) {
  const segments = new Map();   // segment index -> mesh
  let lastIndex = null;

  function update(s) {
    const { segmentLength, segmentsBehind, segmentCount } = CONFIG.road;
    const index = Math.floor(s / segmentLength);       // which segment is the car on?
    if (index === lastIndex) return;
    lastIndex = index;

    const first = index - segmentsBehind;
    const last = first + segmentCount - 1;

    for (let i = first; i <= last; i++) {
      if (!segments.has(i)) {
        const mesh = new THREE.Mesh(buildSegment(i), material);
        scene.add(mesh);
        segments.set(i, mesh);
      }
    }
    for (const [i, mesh] of segments) {
      if (i < first || i > last) {
        scene.remove(mesh);
        mesh.geometry.dispose();
        segments.delete(i);
      }
    }
  }

  // STEP R5 NEW: throw away every piece and rebuild around distance s (after a NEW ROAD)
  function reset(s = 0) {
    for (const mesh of segments.values()) {
      scene.remove(mesh);
      mesh.geometry.dispose();       // the material is shared, so it stays
    }
    segments.clear();
    lastIndex = null;                // forget the old position, or update() would skip the rebuild
    update(s);
  }

  update(0);
  return { update, reset };
}