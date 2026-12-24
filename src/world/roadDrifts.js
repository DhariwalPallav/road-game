// STEP T2 NEW: now and then, wind-blown sand lies across part of the desert road.
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { roadPoint } from './roadCurve.js';
import { heightAt } from './chunks.js';
import { mulberry32 } from './noise.js';

export const DRIFTS = {
  every: 800,          // metres of road per patch (sometimes there are two)
  twoChance: 0.35,
  length: [6, 26],     // shortest and longest patch, metres along the road
  reach: [1.5, 7],     // how far it spreads across the 8 m road
  height: 0.07,        // metres the sand is heaped up
  color: 0xd9b26f,
};

let seed = Math.floor(Math.random() * 100000);
export function reseedDrifts() { seed = Math.floor(Math.random() * 100000); }

const material = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false });
export function showDrifts(on) { material.opacity = on ? 1 : 0; }

// The patches inside one stretch of road. The same seed always gives the same answer.
export function driftsIn(cell) {
  const rng = mulberry32(seed + cell * 7919);
  const between = ([a, b]) => a + rng() * (b - a);
  const count = rng() < DRIFTS.twoChance ? 2 : 1;
  return Array.from({ length: count }, (_, i) => ({
    start: (cell + (i + 0.1 + rng() * 0.6) / count) * DRIFTS.every,
    length: between(DRIFTS.length),
    reach: between(DRIFTS.reach),
    side: rng() < 0.5 ? -1 : 1,   // which side the sand blows in from
    wobble: rng() * 6.28,
    skew: 0.6 + rng(),            // moves the widest point forwards or back
  }));
}

const p = { x: 0, z: 0, theta: 0 };
const color = new THREE.Color();

function build(d, from, to) {
  const half = CONFIG.road.width / 2;
  const rows = Math.max(2, Math.ceil(to - from));
  const pos = [], col = [], index = [];
  color.set(DRIFTS.color);
  for (let j = 0; j <= rows; j++) {
    const s = from + (to - from) * (j / rows);
    const t = (s - d.start) / d.length;                       // 0..1 through the patch
    const bulge = Math.sin(Math.PI * Math.pow(Math.min(1, Math.max(0, t)), d.skew)) ** 0.7;
    const ragged = 1 + 0.25 * Math.sin(s * 1.3 + d.wobble) + 0.15 * Math.sin(s * 3.1 + d.wobble);
    const reach = d.reach * bulge * ragged;
    roadPoint(s, p);
    // four points across: off the roadside, heap, thinning, soft tip
    [[-0.5, 0, 1], [0.25, 1, 1], [0.7, 0.45, 0.85], [1, 0, 0]].forEach(([f, h, alpha], i) => {
      const inward = i === 0 ? -0.5 : f * reach;              // metres in from the edge
      const offset = d.side * (half - inward);                // metres right of the centre
      const x = p.x + Math.cos(p.theta) * offset, z = p.z - Math.sin(p.theta) * offset;
      pos.push(x, heightAt(x, z) + CONFIG.road.lift + 0.02 + h * DRIFTS.height * bulge, z);
      const shade = 0.94 + 0.1 * Math.abs(Math.sin(s * 5.7 + i * 2.3));   // a little grain
      col.push(color.r * shade, color.g * shade, color.b * shade, alpha * Math.min(1, bulge * 3));
    });
  }
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < 3; i++) {
      const a = j * 4 + i;
      // the winding order decides which face is the top; it flips with the side
      if (d.side > 0) index.push(a, a + 4, a + 1, a + 1, a + 4, a + 5);
      else index.push(a, a + 1, a + 4, a + 1, a + 5, a + 4);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// Adds the sand for road piece `index` as children of that piece
export function addDrifts(roadMesh, index) {
  const a = index * CONFIG.road.segmentLength, b = a + CONFIG.road.segmentLength;
  for (let cell = Math.floor(a / DRIFTS.every) - 1; cell <= Math.floor(b / DRIFTS.every); cell++) {
    if (cell < 0) continue;
    for (const d of driftsIn(cell)) {
      const from = Math.max(a, d.start), to = Math.min(b, d.start + d.length);
      if (to > from) roadMesh.add(new THREE.Mesh(build(d, from, to), material));
    }
  }
}