// Dry grass tufts, low scrub bushes, and small pebbles beside the desert road. (src/world/)
// STEP D13 CHANGED: finer desert scrub twigs + lifted root shade (fixes dark spiky bush look at sunset/night).
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { nearestRoad } from './roadCurve.js';
import { createFbm, mulberry32 } from './noise.js';

export const DESERT_SIDE = {
  spacing: 1.9,
  near: 4.5, far: 15.5,
  grassChance: 0.58,
  scrubShare: 0.38,
  pebbleChance: 0.30,
  grassSize: [0.34, 0.72],
  scrubSize: [0.38, 0.80],
  pebbleSize: [0.05, 0.22],
  grassColors: [0xa69464, 0x938459, 0xb5a375],      // STEP D13 CHANGED: lighter sun-bleached straw
  scrubColors: [0x92845e, 0x827755, 0xa2936b],      // STEP D13 CHANGED: dusty warm desert sage (never black)
  pebbleColors: [0xd2c09e, 0xc4b08d, 0xb8a17e],
};

const patches = createFbm(CONFIG.noise.seed + 31);
const PATCH = { frequency: 0.05, octaves: 2, lacunarity: 2, gain: 0.5 };

function pushDoubleTri(pos, col, nor, a, b, c, low, high, n) {
  for (const [p, shade] of [[a, low], [b, low], [c, high], [b, low], [a, low], [c, high]]) {
    pos.push(...p);
    col.push(shade, shade, shade);
    nor.push(...n);
  }
}

function tuftGeometry() {
  const rng = mulberry32(9);
  const pos = [], col = [], nor = [];
  for (let i = 0; i < 32; i++) {
    const a = rng() * Math.PI * 2, x = Math.cos(a), z = Math.sin(a);
    const root = 0.04 + rng() * 0.24;
    const lean = 0.22 + rng() * 0.65;
    const h = 0.34 + rng() * 0.44, w = 0.028;
    const rx = x * root, rz = z * root;
    const left = [rx - z * w, 0, rz + x * w];
    const right = [rx + z * w, 0, rz - x * w];
    const tip = [rx + x * lean, h, rz + z * lean];
    pushDoubleTri(pos, col, nor, left, right, tip, 0.48, 1.15, [0, 1, 0]);   // STEP D13 CHANGED: lifted base shade
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.computeBoundingSphere();
  return geo;
}

// STEP D13 CHANGED: finer, softer twiggy desert scrub dome instead of chunky dark triangles
function scrubGeometry() {
  const rng = mulberry32(17);
  const pos = [], col = [], nor = [];
  const nVec = new THREE.Vector3();

  for (let i = 0; i < 64; i++) {
    const a = rng() * Math.PI * 2;
    const elev = rng() * 1.25;
    const r = 0.14 + rng() * 0.54;
    const cx = Math.cos(a) * Math.cos(elev) * r;
    const cy = Math.sin(elev) * r * 0.58;
    const cz = Math.sin(a) * Math.cos(elev) * r;
    const sz = 0.055 + rng() * 0.045;
    const tiltA = rng() * Math.PI * 2;
    const tx = Math.cos(tiltA) * sz, tz = Math.sin(tiltA) * sz;

    const p0 = [cx - tx, Math.max(0, cy - sz * 0.25), cz - tz];
    const p1 = [cx + tx, Math.max(0, cy - sz * 0.10), cz + tz];
    const p2 = [cx + cx * 0.30, cy + sz * 1.35, cz + cz * 0.30];
    const low = 0.48 + Math.min(0.38, cy * 0.85);
    const high = Math.min(1.18, low + 0.32);
    nVec.set(cx * 0.35, 0.94, cz * 0.35).normalize();
    pushDoubleTri(pos, col, nor, p0, p1, p2, low, high, [nVec.x, nVec.y, nVec.z]);
  }

  for (let i = 0; i < 20; i++) {
    const a = rng() * Math.PI * 2, x = Math.cos(a), z = Math.sin(a);
    const root = 0.10 + rng() * 0.26, lean = 0.30 + rng() * 0.40;
    const h = 0.22 + rng() * 0.34, w = 0.022;
    const left = [x * root - z * w, 0, z * root + x * w];
    const right = [x * root + z * w, 0, z * root - x * w];
    const tip = [x * (root + lean), h, z * (root + lean)];
    pushDoubleTri(pos, col, nor, left, right, tip, 0.46, 1.12, [0, 1, 0]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.computeBoundingSphere();
  return geo;
}

const tuftGeo = tuftGeometry();
const scrubGeo = scrubGeometry();
const pebbleGeo = new THREE.DodecahedronGeometry(1, 0).scale(1.15, 0.45, 0.85);
const tuftMat = new THREE.MeshLambertMaterial({ vertexColors: true });
const pebbleMat = new THREE.MeshLambertMaterial({ flatShading: true });
const dummy = new THREE.Object3D();
const hit = { s: 0, dist: Infinity, x: 0, z: 0, theta: 0, offset: 0 };
const color = new THREE.Color();

function instances(geo, mat, list) {
  if (list.length === 0) return null;
  const mesh = new THREE.InstancedMesh(geo, mat, list.length);
  list.forEach(([matrix, hex], i) => {
    mesh.setMatrixAt(i, matrix);
    mesh.setColorAt(i, color.set(hex));
  });
  mesh.computeBoundingSphere();
  return mesh;
}

export function createDesertRoadside(cx, cz, heightAt) {
  if (CONFIG.biome.current !== 'desert') return [];
  const { size } = CONFIG.chunk;
  const d = DESERT_SIDE;
  const rng = mulberry32(Math.imul(cx, 83492791) ^ Math.imul(cz, 73856093) ^ 123);
  const cells = Math.floor(size / d.spacing), step = size / cells;
  const thin = (1.4 / CONFIG.grass.spacing) ** 2;
  const grass = [], scrub = [], pebbles = [];
  const pick = (list) => list[Math.floor(rng() * list.length)];
  const between = ([a, b], t) => a + (b - a) * t;

  for (let i = 0; i < cells; i++) {
    for (let j = 0; j < cells; j++) {
      const x = cx * size - size / 2 + (i + rng()) * step;
      const z = cz * size - size / 2 + (j + rng()) * step;
      const roll = rng(), kindRoll = rng(), t = rng(), turn = rng() * 6.28;
      const tiltX = (rng() - 0.5) * 0.4, tiltZ = (rng() - 0.5) * 0.4;
      nearestRoad(x, z, hit);
      if (hit.dist < d.near || hit.dist > d.far) continue;
      const fade = 1 - (hit.dist - d.near) / (d.far - d.near);
      const patch = patches(x, z, PATCH);

      let list = null, scale = 0, colors = null, y = 0, isPebble = false;
      if (patch > 0.10 && roll < d.grassChance * thin * (0.35 + fade * 0.9)) {
        if (kindRoll < d.scrubShare) {
          list = scrub; colors = d.scrubColors; scale = between(d.scrubSize, t); y = -0.05;
        } else {
          list = grass; colors = d.grassColors; scale = between(d.grassSize, t); y = -0.04;
        }
      } else if (hit.dist < 11.5 && roll > 1 - d.pebbleChance * thin * (0.35 + fade * 0.9)) {
        list = pebbles; colors = d.pebbleColors; scale = between(d.pebbleSize, t * t); y = scale * 0.12;
        isPebble = true;
      }
      if (!list) continue;

      dummy.position.set(x - cx * size, heightAt(x, z) + y, z - cz * size);
      dummy.rotation.set(isPebble ? tiltX : 0, turn, isPebble ? tiltZ : 0);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      list.push([dummy.matrix.clone(), pick(colors)]);
    }
  }

  return [
    instances(tuftGeo, tuftMat, grass),
    instances(scrubGeo, tuftMat, scrub),
    instances(pebbleGeo, pebbleMat, pebbles),
  ].filter(Boolean);
}