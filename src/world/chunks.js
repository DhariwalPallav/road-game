import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createFbm } from './noise.js';
import { roadX } from './roadPath.js';
import { groundColorAt } from './biomes.js';                 // CHANGED

const fbm = createFbm(CONFIG.noise.seed);
const material = new THREE.MeshStandardMaterial({
  color: 0xffffff,                                            // CHANGED: white, so vertex colors show true
  vertexColors: true,                                         // CHANGED
  flatShading: CONFIG.chunk.flatShading,
});

// Pure hills, ignoring the road.
function rawHeight(x, z) {
  const n = fbm(x, z, CONFIG.noise);
  return ((n + 1) / 2 - 0.4) * CONFIG.chunk.heightScale;
}

// Height of the road surface after d metres (hill height under the centerline)
export function roadHeightAt(d) {
  return rawHeight(roadX(d), -d);
}

// Hills near the road are flattened to the road's height
export function heightAt(x, z) {
  const raw = rawHeight(x, z);
  const d = -z;
  const dist = Math.abs(x - roadX(d));
  const { flatWidth, blendWidth } = CONFIG.road;
  if (dist >= flatWidth + blendWidth) return raw;
  const t = THREE.MathUtils.smoothstep(dist, flatWidth, flatWidth + blendWidth);
  return THREE.MathUtils.lerp(roadHeightAt(d), raw, t);
}

// Smooth normals from the height function itself, so chunk edges always agree.
function setSeamlessNormals(geometry, offsetX, offsetZ) {
  const pos = geometry.attributes.position;
  const normal = geometry.attributes.normal;
  const e = 1;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + offsetX;
    const z = pos.getZ(i) + offsetZ;
    const dhdx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e);
    const dhdz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);
    const n = new THREE.Vector3(-dhdx, 1, -dhdz).normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
  }
  normal.needsUpdate = true;
}

export function createChunk(cx, cz) {
  const { size, segments } = CONFIG.chunk;
  const geometry = new THREE.PlaneGeometry(size, size, segments, segments);
  geometry.rotateX(-Math.PI / 2);

  const pos = geometry.attributes.position;
  const offsetX = cx * size;
  const offsetZ = cz * size;
  const colors = new Float32Array(pos.count * 3);             // CHANGED: one RGB per vertex
  const c = new THREE.Color();                                // CHANGED: scratch color, reused
  for (let i = 0; i < pos.count; i++) {
    const worldX = pos.getX(i) + offsetX;
    const worldZ = pos.getZ(i) + offsetZ;
    pos.setY(i, heightAt(worldX, worldZ));
    groundColorAt(worldZ, c);                                 // CHANGED
    colors[i * 3] = c.r;                                      // CHANGED
    colors[i * 3 + 1] = c.g;                                  // CHANGED
    colors[i * 3 + 2] = c.b;                                  // CHANGED
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));   // CHANGED

  if (!CONFIG.chunk.flatShading) {
    setSeamlessNormals(geometry, offsetX, offsetZ);
  }

  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(offsetX, 0, offsetZ);
  return mesh;
}

// Keeps a square of chunks around the car: creates new ones, disposes old ones.
export function createChunkManager(scene) {
  const chunks = new Map();
  let lastCx = null;
  let lastCz = null;

  function update(x, z) {
    const { size, viewRadius } = CONFIG.chunk;
    const carCx = Math.round(x / size);
    const carCz = Math.round(z / size);

    if (carCx === lastCx && carCz === lastCz) return;
    lastCx = carCx;
    lastCz = carCz;

    for (let cz = carCz - viewRadius; cz <= carCz + viewRadius; cz++) {
      for (let cx = carCx - viewRadius; cx <= carCx + viewRadius; cx++) {
        const key = `${cx},${cz}`;
        if (!chunks.has(key)) {
          const mesh = createChunk(cx, cz);
          scene.add(mesh);
          chunks.set(key, mesh);
        }
      }
    }

    for (const [key, mesh] of chunks) {
      const [cx, cz] = key.split(',').map(Number);
      if (Math.abs(cx - carCx) > viewRadius || Math.abs(cz - carCz) > viewRadius) {
        scene.remove(mesh);
        mesh.geometry.dispose();   // also frees the color attribute
        chunks.delete(key);
      }
    }
  }

  return { update };
}