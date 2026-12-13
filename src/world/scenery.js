import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CONFIG } from '../config.js';
import { mulberry32 } from './noise.js';
import { nearestRoad } from './roadCurve.js';              // STEP R3 CHANGED
import { currentBiome, groundColorAt } from './biomes.js';   // STEP G8 CHANGED

// Shared by every chunk: built once, never disposed while the game runs.
function paint(geo, hex) {
  const c = new THREE.Color(hex);
  const arr = new Float32Array(geo.attributes.position.count * 3);
  for (let i = 0; i < arr.length; i += 3) { arr[i] = c.r; arr[i + 1] = c.g; arr[i + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

// STEP B1 CHANGED: one tree shape per crown colour, built the first time it is needed, then reused
const trunk = paint(new THREE.CylinderGeometry(0.2, 0.3, 1.2, 5).translate(0, 0.6, 0), 0x5a3d2b);
const treeCache = new Map();
// STEP G13 CHANGED: capHex (optional) adds a snow cap on top of the crown
function treeGeoFor(crownHex, capHex) {
  const key = `${crownHex}-${capHex ?? 'none'}`;
  if (!treeCache.has(key)) {
    const parts = [trunk, paint(new THREE.ConeGeometry(1.4, 3.5, 6).translate(0, 2.95, 0), crownHex)];
    // a cone with the same slope as the crown tip, a little wider, so it sits on top like snow
    if (capHex != null) parts.push(paint(new THREE.ConeGeometry(0.74, 1.75, 6).translate(0, 4.7 - 1.75 / 2, 0), capHex));
    treeCache.set(key, mergeGeometries(parts));   // one shape = one draw call
  }
  return treeCache.get(key);
}

const rockGeo = new THREE.DodecahedronGeometry(1, 0).scale(1, 0.6, 1).translate(0, 0.3, 0);
const treeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, flatShading: true });
const rockMat = new THREE.MeshStandardMaterial({ color: 0x8a7f73, flatShading: true });
const dummy = new THREE.Object3D();   // scratch object used to build transform matrices
const roadHit = { s: 0, dist: Infinity, x: 0, z: 0, theta: 0, offset: 0 };   // STEP R3 NEW

function makeInstances(geo, mat, matrices) {
  if (matrices.length === 0) return null;
  const inst = new THREE.InstancedMesh(geo, mat, matrices.length);
  matrices.forEach((m, i) => inst.setMatrixAt(i, m));
  inst.computeBoundingSphere();   // so the camera culls by where the instances really are
  return inst;
}

// STEP G9 CHANGED: roadside plants made of many small blades and leaves.

// Builds one shape from triangles. Each is added twice (front and back) and "faces up",
// so it is lit like the ground.
function plantGeometry(triangles) {
  const pos = [], col = [], nor = [];
  for (const [a, b, c, low, high] of triangles) {
    for (const [p, shade] of [[a, low], [b, low], [c, high], [b, low], [a, low], [c, high]]) {
      pos.push(...p);
      col.push(shade, shade, shade);   // multiplies the plant colour: dark base, light tip
      nor.push(0, 1, 0);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return geo;
}

// A grass clump: 7 thin blades spread over a small circle (height 1, scaled later)
function tuftTriangles(rng) {
  return Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2 + rng();
    const x = Math.cos(a), z = Math.sin(a);
    const r = 0.05 + rng() * 0.3, w = 0.05, lean = 0.05 + rng() * 0.2;   // thin, upright blades
    return [
      [x * r - z * w, 0, z * r + x * w],
      [x * r + z * w, 0, z * r - x * w],
      [x * (r + lean), 0.6 + rng() * 0.4, z * (r + lean)],
      0.55, 1.2,
    ];
  });
}

// A bush: many small leaves on a low dome
function leafTriangles(rng, count, size, lift) {
  return Array.from({ length: count }, () => {
    const a = rng() * Math.PI * 2, up = rng() * 1.45, r = 0.55 + rng() * 0.45;
    const x = Math.cos(a) * Math.cos(up) * r, y = Math.sin(up) * r * 0.9 + lift, z = Math.sin(a) * Math.cos(up) * r;
    const shade = 0.55 + y * 0.7;
    return [[x - size, y, z], [x + size, y + size * 0.4, z + size * 0.5], [x, y + size * 1.4, z - size * 0.6],
            shade, shade + 0.2];
  });
}

const shapeRng = mulberry32(5);
const tuftGeo = plantGeometry(tuftTriangles(shapeRng));
const bushGeo = plantGeometry(leafTriangles(shapeRng, 70, 0.17, 0));
const flowerGeo = plantGeometry(leafTriangles(shapeRng, 14, 0.07, 0.15));   // small blooms on top of a bush
const plantMat = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true });
const flowerMat = new THREE.MeshLambertMaterial({ color: 0xf4f1e4, vertexColors: true });
const plantColor = new THREE.Color();

// Thick grass and bushes in a band beside the road. Returns a list of meshes.
function makeRoadside(cx, cz, heightAt, biome) {
  const { size } = CONFIG.chunk;
  const g = CONFIG.grass;
  const rng = mulberry32(Math.imul(cx, 19349663) ^ Math.imul(cz, 83492791) ^ 99);
  const tufts = [], tuftColors = [], bushes = [], bushColors = [], flowers = [];
  const block = 8;                                   // metres
  const cells = Math.round(block / g.spacing);
  const step = block / cells;

  const place = (list, colors, wx, wz, scale, turn, tint) => {
    dummy.position.set(wx - cx * size, heightAt(wx, wz) - 0.05, wz - cz * size);
    dummy.rotation.y = turn;
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    const m = dummy.matrix.clone();
    list.push(m);
    colors.push(groundColorAt(wx, wz, plantColor).multiplyScalar(tint).clone());
    return m;
  };

  for (let bx = -size / 2; bx < size / 2; bx += block) {
    for (let bz = -size / 2; bz < size / 2; bz += block) {
      const ox = cx * size + bx, oz = cz * size + bz;
      nearestRoad(ox + block / 2, oz + block / 2, roadHit);
      const near = roadHit.dist < g.farEdge + 6;     // skip whole blocks far from the road (saves time)

      for (let i = 0; i < cells; i++) {
        for (let j = 0; j < cells; j++) {
          const rx = rng(), rz = rng(), chance = rng(), rSize = rng(), rTurn = rng(), rBush = rng();
          if (!near) continue;
          const wx = ox + (i + rx) * step, wz = oz + (j + rz) * step;
          nearestRoad(wx, wz, roadHit);
          const d = roadHit.dist;
          if (d < g.roadClear || d > g.farEdge) continue;
          const turn = rTurn * Math.PI * 2;

          if (d > g.bushFrom && d < g.bushTo && rBush < biome.bush * g.bushChance) {
            const m = place(bushes, bushColors, wx, wz, 0.4 + rSize * 0.5, turn, 0.8);
            if (biome.flowers && rSize > 0.6) flowers.push(m);
          } else if (chance < biome.grass) {
            // full height near the road, shrinking to nothing at the far edge
            const fade = 1 - THREE.MathUtils.smoothstep(d, g.farEdge * 0.55, g.farEdge);
            if (fade > 0.15) place(tufts, tuftColors, wx, wz, g.height * fade * (0.7 + rSize * 0.6), turn, g.tint * (0.85 + rSize * 0.3));
          }
        }
      }
    }
  }

  const withColors = (geo, matrices, colors) => {
    const mesh = makeInstances(geo, plantMat, matrices);
    if (mesh) colors.forEach((c, i) => mesh.setColorAt(i, c));
    return mesh;
  };
  return [withColors(tuftGeo, tufts, tuftColors), withColors(bushGeo, bushes, bushColors),
          makeInstances(flowerGeo, flowerMat, flowers)];
}

// Returns an array of InstancedMesh for chunk (cx, cz). Positions are chunk-local.
export function createScenery(cx, cz, heightAt) {
  const { size } = CONFIG.chunk;
  const s = CONFIG.scenery;
  const biome = currentBiome();                            // STEP B1 NEW
  const rng = mulberry32(Math.imul(cx, 73856093) ^ Math.imul(cz, 19349663) ^ CONFIG.noise.seed);
  const trees = [];
  const rocks = [];
  const cells = Math.floor(size / s.spacing);

  for (let i = 0; i < cells; i++) {
    for (let j = 0; j < cells; j++) {
      // always draw the same 5 random numbers per cell, so skipping a cell never shifts the others
      const rx = rng(), rz = rng(), chance = rng(), rSize = rng(), rTurn = rng();
      const lx = -size / 2 + (i + rx) * s.spacing;
      const lz = -size / 2 + (j + rz) * s.spacing;
      const wx = cx * size + lx;
      const wz = cz * size + lz;

      // STEP R3 CHANGED: keep the road clear, wherever the nearest piece of road is
      nearestRoad(wx, wz, roadHit);
      if (roadHit.dist < s.roadClear) continue;

      // STEP B1 CHANGED: the preset decides. chance 0..treeDensity = tree, the next slice = rock
      let list = null;
      if (chance < biome.treeDensity) list = trees;
      else if (chance < biome.treeDensity + biome.rockDensity) list = rocks;
      if (!list) continue;

      dummy.position.set(lx, heightAt(wx, wz), lz);
      dummy.rotation.y = rTurn * Math.PI * 2;
      dummy.scale.setScalar(s.scaleMin + rSize * (s.scaleMax - s.scaleMin));
      dummy.updateMatrix();
      list.push(dummy.matrix.clone());
    }
  }
  return [makeInstances(treeGeoFor(biome.crown, biome.cap), treeMat, trees), makeInstances(rockGeo, rockMat, rocks),
          ...makeRoadside(cx, cz, heightAt, biome)]   // STEP G9 CHANGED
    .filter(Boolean);
}