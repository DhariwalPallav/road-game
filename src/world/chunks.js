import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { nearestRoad } from './roadCurve.js';
import { rawHeight } from './terrain.js';
import { roadHeightSmooth, resetRoadHeight } from './roadHeight.js';
import { groundColorAt } from './biomes.js';
import { createScenery } from './scenery.js';
import { groundTexture } from './groundTexture.js';   // STEP G10 NEW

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

export function createChunk(cx, cz) {
  const { size, segments, flatShading } = CONFIG.chunk;
  const geometry = new THREE.PlaneGeometry(size, size, segments, segments);
  geometry.rotateX(-Math.PI / 2);

  const pos = geometry.attributes.position;
  const normal = geometry.attributes.normal;
  const offsetX = cx * size;
  const offsetZ = cz * size;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  const n = new THREE.Vector3();
  const { darken, gravelMix } = CONFIG.roadShoulder;          // STEP G3 NEW

  // STEP P1 NEW: ONE height per grid point, with one extra ring around the chunk.
  // Smooth normals then read neighbours from this table instead of asking heightAt 4 more times.
  const step = size / segments;
  const row = segments + 3;                                   // vertices per side + 2 (the ring)
  const heights = new Float32Array(row * row);
  const dips = new Float32Array(row * row);
  const shoulders = new Float32Array(row * row);
  for (let iz = 0; iz < row; iz++) {
    for (let ix = 0; ix < row; ix++) {
      const x = offsetX - size / 2 + (ix - 1) * step;
      const z = offsetZ - size / 2 + (iz - 1) * step;
      const k = iz * row + ix;
      heights[k] = heightAt(x, z);
      dips[k] = terrainDip(x, z);               // same (x, z): reuses the road answer
      shoulders[k] = shoulderAmount(x, z);
    }
  }

  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i), lz = pos.getZ(i);
    const ix = Math.round((lx + size / 2) / step) + 1;
    const iz = Math.round((lz + size / 2) / step) + 1;
    const k = iz * row + ix;
    pos.setY(i, heights[k] - dips[k]);

    if (!flatShading) {                          // STEP P1 CHANGED: slope from the neighbours
      const dhdx = (heights[k + 1] - heights[k - 1]) / (2 * step);
      const dhdz = (heights[k + row] - heights[k - row]) / (2 * step);
      n.set(-dhdx, 1, -dhdz).normalize();
      normal.setXYZ(i, n.x, n.y, n.z);
    }

    groundColorAt(offsetX + lx, offsetZ + lz, c);
    // STEP G3 CHANGED: the shoulder is the LOCAL ground colour, darker, with a little gravel in it
    const amount = shoulders[k];
    if (amount > 0) {
      shoulderTarget.copy(c).multiplyScalar(darken).lerp(gravelColor, gravelMix);
      c.lerp(shoulderTarget, amount);
    }
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  // STEP G10 NEW: the detail picture for this biome
  const detail = groundTexture(CONFIG.biome.current);
  const normalMap = detail.normalMap ?? null;                       // STEP G14 NEW
  if (material.map !== detail.map || material.normalMap !== normalMap) {   // switching pictures needs a new shader
    material.map = detail.map;
    material.normalMap = normalMap;
    material.needsUpdate = true;
  }
  material.color.setScalar(detail.boost);

  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(offsetX, 0, offsetZ);
  for (const inst of createScenery(cx, cz, heightAt)) mesh.add(inst);
  return mesh;
}

// Keeps a square of chunks around the car: creates new ones, disposes old ones.
export function createChunkManager(scene) {
  const chunks = new Map();
  let queue = [];              // STEP P1 NEW: chunks still waiting to be built
  let lastCx = null;
  let lastCz = null;

  // One place that frees a chunk (used by update and reset)
  function removeChunk(mesh) {
    scene.remove(mesh);
    mesh.geometry.dispose();
    mesh.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
  }

  // STEP P1 NEW: build up to `count` waiting chunks, nearest first
  function buildSome(count) {
    while (count > 0 && queue.length > 0) {
      const { cx, cz, key } = queue.shift();
      const mesh = createChunk(cx, cz);
      scene.add(mesh);
      chunks.set(key, mesh);
      count--;
    }
  }

  function update(x, z) {
    const { size, viewRadius, perFrame } = CONFIG.chunk;
    const carCx = Math.round(x / size);
    const carCz = Math.round(z / size);

    if (carCx === lastCx && carCz === lastCz) {
      buildSome(perFrame);     // STEP P1 CHANGED: keep working through the queue
      return;
    }
    const first = lastCx === null;   // first call, NEW ROAD or biome change
    lastCx = carCx;
    lastCz = carCz;

    queue = [];
    for (let cz = carCz - viewRadius; cz <= carCz + viewRadius; cz++) {
      for (let cx = carCx - viewRadius; cx <= carCx + viewRadius; cx++) {
        const key = `${cx},${cz}`;
        if (!chunks.has(key)) queue.push({ cx, cz, key, far: Math.hypot(cx - carCx, cz - carCz) });
      }
    }
    queue.sort((a, b) => a.far - b.far);

    for (const [key, mesh] of chunks) {
      const [cx, cz] = key.split(',').map(Number);
      if (Math.abs(cx - carCx) > viewRadius || Math.abs(cz - carCz) > viewRadius) {
        removeChunk(mesh);
        chunks.delete(key);
      }
    }

    // build everything at once only when the world is empty; otherwise a little per frame
    buildSome(first ? queue.length : perFrame);
  }

  // Dispose EVERY chunk. lastCx = null makes the next update() rebuild the whole ring.
  function reset() {
    for (const mesh of chunks.values()) removeChunk(mesh);
    chunks.clear();
    queue = [];
    lastCx = null;
    lastCz = null;
  }

  return { update, reset };
}