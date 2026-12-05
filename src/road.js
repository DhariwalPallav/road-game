import * as THREE from 'three';
import { CONFIG } from './config.js';
import { pointAt, roadX } from './world/roadPath.js';
import { heightAt } from './world/chunks.js';          // CHANGED: heightAt instead of roadHeightAt

const material = new THREE.MeshStandardMaterial({
  color: 0x3d3d45,
  side: THREE.DoubleSide,   // visible from both sides, so a wrong triangle direction can't hide it
});

// Builds one piece of road covering distances [index * segmentLength, (index + 1) * segmentLength]
function buildSegment(index) {
  const { segmentLength, width, step, lift } = CONFIG.road;
  const steps = Math.round(segmentLength / step);
  const half = width / 2;
  const positions = [];
  const indices = [];

  for (let j = 0; j <= steps; j++) {
    const d = index * segmentLength + j * step;
    const c = pointAt(d);                              // road centre
    const slope = (roadX(d + 1) - roadX(d - 1)) / 2;   // how fast the road drifts sideways
    const len = Math.hypot(1, slope);
    const px = 1 / len;                                // unit vector pointing to the road's right
    const pz = slope / len;

    // CHANGED: each edge vertex gets the terrain height at ITS OWN position
    const lx = c.x - px * half, lz = c.z - pz * half;  // left vertex
    const rx = c.x + px * half, rz = c.z + pz * half;  // right vertex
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

// Same interface as before: createRoad(scene) returns { update(z) }, so main.js doesn't change.
export function createRoad(scene) {
  const segments = new Map();   // segment index -> mesh
  let lastIndex = null;

  function update(z) {
    const { segmentLength, segmentsBehind, segmentCount } = CONFIG.road;
    const index = Math.floor(-z / segmentLength);      // which segment is the car on?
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

  update(0);
  return { update };
}