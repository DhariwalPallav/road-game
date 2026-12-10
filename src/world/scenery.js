import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CONFIG } from '../config.js';
import { mulberry32 } from './noise.js';
import { nearestRoad } from './roadCurve.js';              // STEP R3 CHANGED
import { currentBiome } from './biomes.js';                // STEP B1 CHANGED (was biomeAt)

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
function treeGeoFor(crownHex) {
  if (!treeCache.has(crownHex)) {
    const crown = paint(new THREE.ConeGeometry(1.4, 3.5, 6).translate(0, 2.95, 0), crownHex);
    treeCache.set(crownHex, mergeGeometries([trunk, crown]));   // one shape = one draw call
  }
  return treeCache.get(crownHex);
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
  return [makeInstances(treeGeoFor(biome.crown), treeMat, trees), makeInstances(rockGeo, rockMat, rocks)]   // STEP B1 CHANGED
    .filter(Boolean);
}