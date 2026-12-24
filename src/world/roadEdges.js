// STEP T3 NEW: the ground creeps over both edges of the road, so there is no hard line.
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { roadPoint } from './roadCurve.js';
import { heightAt } from './chunks.js';
import { groundTexture } from './groundTexture.js';

export const EDGES = {
  outside: 1.6,          // metres the strip reaches onto the ground
  inside: [0.35, 1.3],   // least and most it creeps onto the road
  color: { forest: 0x66754a, desert: 0xd9b26f, snow: 0xdde6ee },
};

const material = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false });
let current = null;

// Use the same little picture and colour as the ground of this biome
export function followEdges(biome) {
  if (biome === current) return;
  current = biome;
  const { map, boost } = groundTexture(biome);
  material.map = map;
  material.color.set(EDGES.color[biome] ?? EDGES.color.forest).multiplyScalar(boost);
}
followEdges(CONFIG.biome.current);

// smooth wiggly value 0..1 that depends only on the distance, so pieces join without gaps
const ragged = (s) => 0.5 + 0.25 * Math.sin(s * 0.37) + 0.15 * Math.sin(s * 1.13 + 2) + 0.1 * Math.sin(s * 2.9 + 5);

const p = { x: 0, z: 0, theta: 0 };

// One mesh with both edges of road piece `index`, added as a child of that piece
export function addEdges(roadMesh, index) {
  const { segmentLength, width, lift } = CONFIG.road;
  const rows = segmentLength;                      // one row per metre
  const pos = [], uv = [], col = [], tris = [];
  for (const side of [-1, 1]) {
    const first = pos.length / 3;
    for (let j = 0; j <= rows; j++) {
      const s = index * segmentLength + j;
      const k = ragged(s + side * 100);            // the two sides differ
      const creep = EDGES.inside[0] + (EDGES.inside[1] - EDGES.inside[0]) * k;
      roadPoint(s, p);
      // [metres inward from the road edge, how solid]
      for (const [inward, alpha] of [[-EDGES.outside, 0], [-0.5, 1], [creep * 0.45, 0.9], [creep, 0]]) {
        const offset = side * (width / 2 - inward);
        const x = p.x + Math.cos(p.theta) * offset, z = p.z - Math.sin(p.theta) * offset;
        pos.push(x, heightAt(x, z) + lift + 0.012, z);
        uv.push(x / CONFIG.chunk.size, -z / CONFIG.chunk.size);
        col.push(1, 1, 1, alpha);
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
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(tris);
  g.computeVertexNormals();
  roadMesh.add(new THREE.Mesh(g, material));
}