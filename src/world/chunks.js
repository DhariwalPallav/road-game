import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { nearestRoad } from './roadCurve.js';
import { rawHeight } from './terrain.js';
import { roadHeightSmooth, resetRoadHeight } from './roadHeight.js';
import { groundColorAt } from './biomes.js';
import { createScenery } from './scenery.js';

const material = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  vertexColors: true,
  flatShading: CONFIG.chunk.flatShading,
});

const gravelColor = new THREE.Color(CONFIG.roadShoulder.color);   // STEP G3 CHANGED (renamed)
const shoulderTarget = new THREE.Color();                          // STEP G3 NEW: scratch colour, reused

// The road surface height is the smoothed one
export function roadHeightAt(s) {
  return roadHeightSmooth(s);
}

// Ask the road query once per position. heightAt and terrainDip are called
// one after the other with the same (x, z), so the second call reuses the first answer.
const roadHit = { s: 0, dist: Infinity, x: 0, z: 0, theta: 0, offset: 0 };
let lastQx = NaN, lastQz = NaN;
function queryRoad(x, z) {
  if (x !== lastQx || z !== lastQz) {
    nearestRoad(x, z, roadHit);
    lastQx = x;
    lastQz = z;
  }
  return roadHit;
}

// Forget the cached answers (call after the road changed).
export function resetRoadCache() {
  lastQx = NaN;
  lastQz = NaN;
  resetRoadHeight();
}

// Hills near the road are flattened to the SMOOTHED road height at the nearest road point
export function heightAt(x, z) {
  const raw = rawHeight(x, z);
  const hit = queryRoad(x, z);
  const { flatWidth, blendWidth } = CONFIG.road;
  if (hit.dist >= flatWidth + blendWidth) return raw;     // far from the road (or Infinity)
  const t = THREE.MathUtils.smoothstep(hit.dist, flatWidth, flatWidth + blendWidth);
  return THREE.MathUtils.lerp(roadHeightSmooth(hit.s), raw, t);
}

// How far the terrain MESH dips under the road (full dip under the road, fading out by flatWidth).
// Only the visible mesh uses this. heightAt (car, camera, trees) stays unchanged.
function terrainDip(x, z) {
  const { width, flatWidth, sink } = CONFIG.road;
  const hit = queryRoad(x, z);
  if (hit.dist >= flatWidth) return 0;
  return sink * (1 - THREE.MathUtils.smoothstep(hit.dist, width / 2 + 1, flatWidth));
}

// How much of the shoulder look this point gets (0 = none, 1 = full strength).
// Full at the road edge (dist = width / 2), fading to 0 at `width` metres beyond it.
function shoulderAmount(x, z) {
  const { width } = CONFIG.road;
  const { width: sw, strength } = CONFIG.roadShoulder;
  const hit = queryRoad(x, z);
  const edge = width / 2;
  if (hit.dist >= edge + sw) return 0;                    // far from the road (or Infinity)
  return strength * (1 - THREE.MathUtils.smoothstep(hit.dist, edge, edge + sw));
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
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  const { darken, gravelMix } = CONFIG.roadShoulder;          // STEP G3 NEW
  for (let i = 0; i < pos.count; i++) {
    const worldX = pos.getX(i) + offsetX;
    const worldZ = pos.getZ(i) + offsetZ;
    pos.setY(i, heightAt(worldX, worldZ) - terrainDip(worldX, worldZ));
    groundColorAt(worldX, worldZ, c);
    // STEP G3 CHANGED: the shoulder is the LOCAL ground colour, darker, with a little gravel in it
    const amount = shoulderAmount(worldX, worldZ);
    if (amount > 0) {
      shoulderTarget.copy(c).multiplyScalar(darken).lerp(gravelColor, gravelMix);
      c.lerp(shoulderTarget, amount);
    }
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  if (!CONFIG.chunk.flatShading) {
    setSeamlessNormals(geometry, offsetX, offsetZ);
  }

  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(offsetX, 0, offsetZ);
  for (const inst of createScenery(cx, cz, heightAt)) mesh.add(inst);
  return mesh;
}

// Keeps a square of chunks around the car: creates new ones, disposes old ones.
export function createChunkManager(scene) {
  const chunks = new Map();
  let lastCx = null;
  let lastCz = null;

  // One place that frees a chunk (used by update and reset)
  function removeChunk(mesh) {
    scene.remove(mesh);
    mesh.geometry.dispose();
    mesh.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
  }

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
        removeChunk(mesh);
        chunks.delete(key);
      }
    }
  }

  // Dispose EVERY chunk. lastCx = null makes the next update() rebuild the whole ring.
  function reset() {
    for (const mesh of chunks.values()) removeChunk(mesh);
    chunks.clear();
    lastCx = null;
    lastCz = null;
  }

  return { update, reset };
}