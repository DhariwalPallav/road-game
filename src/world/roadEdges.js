// STEP T3 NEW: the ground creeps over both edges of the road, so there is no hard line.
// CHANGED: the strip now uses the SAME colours as the ground under it, so it no longer looks yellow.
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { roadPoint } from './roadCurve.js';
import { heightAt } from './chunks.js';
import { groundTexture } from './groundTexture.js';
import { groundColorAt, currentBiome } from './biomes.js';   // NEW

// STEP D2 CHANGED: slightly wider irregular creep so sand gently breaks up the white edge line
export const EDGES = {
  outside: 1.8,          // metres the strip reaches onto the ground
  inside: [0.22, 1.15],  // least and most it creeps onto the road
};

const material = new THREE.MeshStandardMaterial({
  vertexColors: true,
  transparent: true,
  depthWrite: false,
  polygonOffset: true,        // STEP D2 NEW: stops far-distance flicker against the road
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -1,
});
let current = null;

// Use the same little picture as the ground of this biome
export function followEdges(biome) {
  if (biome === current) return;
  current = biome;
  const { map, normalMap, boost } = groundTexture(biome);
  material.normalMap = normalMap ?? null;   // NEW: same ripple lighting as the ground
  material.needsUpdate = true;
  material.map = map;
  material.color.setScalar(boost);   // CHANGED: colour now comes from the vertices
}
followEdges(CONFIG.biome.current);

const color = new THREE.Color();
const shoulderColor = new THREE.Color();

// NEW: give every vertex the ground colour at its spot, shoulder included (same maths as chunks.js)
function paint(geometry) {
  const { spots } = geometry.userData;
  const col = geometry.attributes.color;
  const s = currentBiome().shoulder ?? CONFIG.roadShoulder;
  const edge = CONFIG.road.width / 2;
  spots.forEach(([x, z, dist, alpha], i) => {
    groundColorAt(x, z, color);
    const amount = s.strength * (1 - THREE.MathUtils.smoothstep(dist, edge, edge + s.width));
    shoulderColor.set(s.color);
    shoulderColor.lerp(color.clone().multiplyScalar(s.darken), 1 - s.gravelMix);
    color.lerp(shoulderColor, amount);
    col.setXYZW(i, color.r, color.g, color.b, alpha);
  });
  col.needsUpdate = true;
  geometry.userData.biome = CONFIG.biome.current;
}

// STEP D2 CHANGED: slower + finer mixed waves so edge creep feels organic, not repetitive scallops
const ragged = (s) => THREE.MathUtils.clamp(
  0.5 + 0.24 * Math.sin(s * 0.19) + 0.14 * Math.sin(s * 0.61 + 2) + 0.08 * Math.sin(s * 1.43 + 5) + 0.04 * Math.sin(s * 2.9 + 1),
  0, 1
);

const p = { x: 0, z: 0, theta: 0 };

// One mesh with both edges of road piece `index`, added as a child of that piece
export function addEdges(roadMesh, index) {
  const { segmentLength, width, lift } = CONFIG.road;
  const rows = segmentLength;                      // one row per metre
  const pos = [], uv = [], tris = [], spots = [];
  for (const side of [-1, 1]) {
    const first = pos.length / 3;
    for (let j = 0; j <= rows; j++) {
      const s = index * segmentLength + j;
      const k = ragged(s + side * 100);            // the two sides differ
      const creep = EDGES.inside[0] + (EDGES.inside[1] - EDGES.inside[0]) * k;
      roadPoint(s, p);
      // STEP D2 CHANGED: [metres inward from the road edge, how solid]
      for (const [inward, alpha] of [[-EDGES.outside, 0], [-0.4, 1], [creep * 0.55, 0.88], [creep, 0]]) {
        const offset = side * (width / 2 - inward);
        const x = p.x + Math.cos(p.theta) * offset, z = p.z - Math.sin(p.theta) * offset;
        pos.push(x, heightAt(x, z) + lift + 0.012, z);
        uv.push(x / CONFIG.chunk.size, -z / CONFIG.chunk.size);
        spots.push([x, z, Math.abs(offset), alpha]);
      }
    }
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < 3; i++) {
        const a = first + j * 4 + i;
        if (side > 0) tris.push(a, a + 4, a + 1, a + 1, a + 4, a + 5);
        else tris.push(a, a + 1, a + 4, a + 1, a + 5, a + 4);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(spots.length * 4), 4));
  g.setIndex(tris);
  g.computeVertexNormals();
  g.userData.spots = spots;
  paint(g);
  const mesh = new THREE.Mesh(g, material);
  mesh.onBeforeRender = () => { if (g.userData.biome !== CONFIG.biome.current) paint(g); };   // NEW: biome changed
  roadMesh.add(mesh);
}