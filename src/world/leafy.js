// STEP T6 NEW: leafy trees built in code (trunk, branches and painted leaf cards, no download).
import * as THREE from 'three';
import { mulberry32 } from './noise.js';

export const LEAFY = {
  share: 0.3,            // share of near-road forest trees that are leafy (0 = none)
  heightMin: 0.9,        // leafy trees stretch less than pines, so crowns stay full
  heightMax: 1.3,
};

// [crown half-width, crown half-height, crown centre height, number of cards, card size]
const SHAPES = [
  [2.0, 1.6, 4.3, 26, 1.4],    // STEP T7 CHANGED: as drawn, more and smaller cards
  [2.0, 2.0, 4.3, 28, 1.45],   // STEP T7 CHANGED: rounder
];

// One small picture for the whole tree: left half = leaves, far right = bark
function paintTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  const rng = mulberry32(4);
  const greens = ['#3f7a3a', '#4f9144', '#629f4a', '#76b155'];
  for (let i = 0; i < 130; i++) {
    const a = rng() * 6.283, d = Math.sqrt(rng()) * 53;
    g.fillStyle = greens[Math.floor(i * 4 / 130)];
    g.beginPath();
    g.ellipse(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 9, 5, rng() * 3.14, 0, 6.283);
    g.fill();
  }
  g.fillStyle = '#6b4a33';
  g.fillRect(192, 0, 64, 128);   // STEP T7 CHANGED: empty gap, so bark cannot bleed onto leaves
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function buildShape(rng, [rx, ry, cy, cards, size]) {
  const pos = [], uv = [], nor = [], col = [];
  const push = (p, u, v, n, shade = 1) => {   // STEP T7 CHANGED
    col.push(shade, shade, shade);
    pos.push(p.x, p.y, p.z);
    uv.push(u, v);
    nor.push(n.x, n.y, n.z);
  };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  // trunk and branches: tapered 5-sided tubes, coloured from the bark half
  const limb = (a, b, r1, r2) => {
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
    const ring = (i, r, at) => V(Math.cos(i / 5 * 6.283) * r, 0, Math.sin(i / 5 * 6.283) * r).applyQuaternion(q).add(at);
    for (let i = 0; i < 5; i++) {
      const n = V(Math.cos((i + 0.5) / 5 * 6.283), 0, Math.sin((i + 0.5) / 5 * 6.283)).applyQuaternion(q);
      const p0 = ring(i, r1, a), p1 = ring(i + 1, r1, a), p2 = ring(i + 1, r2, b), p3 = ring(i, r2, b);
      for (const p of [p0, p2, p1, p0, p3, p2]) push(p, 0.875, 0.5, n);
    }
  };
  const fork = V(0, 2.2, 0);
  limb(V(0, 0, 0), fork, 0.3, 0.2);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26;
    limb(fork, V(Math.cos(a) * rx * 0.6, cy + (i % 2 - 0.3) * ry * 0.5, Math.sin(a) * rx * 0.6), 0.15, 0.05);
  }

  // leaf cards spread evenly over the crown, each turned a bit differently
  for (let i = 0; i < cards; i++) {
    const y = 1 - 2 * (i + 0.5) / cards, r = Math.sqrt(1 - y * y), a = i * 2.4;
    const inner = i % 4 === 0;                  // STEP T7 NEW: every 4th card sits deeper inside
    const k = inner ? 0.4 : 0.8;
    const shade = inner ? 0.3 : 0.55 + (y + 1) * 0.35;   // STEP T7 NEW: darker inside and low down
    const c = V(Math.cos(a) * r * rx * k, cy + y * ry * k, Math.sin(a) * r * rx * k);
    const q = new THREE.Quaternion().setFromEuler(
      new THREE.Euler((rng() - 0.5) * 1.4, rng() * 6.283, (rng() - 0.5) * 1.4));
    const side = V(size / 2, 0, 0).applyQuaternion(q), up = V(0, size / 2, 0).applyQuaternion(q);
    const n = V(c.x, c.y - cy + 1, c.z).normalize();   // faces "outward", for soft even light
    const corner = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) =>
      [c.clone().addScaledVector(side, s).addScaledVector(up, t), (s + 1) / 4, (t + 1) / 2]);
    // front and back, so the card shows from both sides
    for (const k of [0, 1, 2, 0, 2, 3, 2, 1, 0, 3, 2, 0]) push(corner[k][0], corner[k][1], corner[k][2], n, shade);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));   // STEP T7 NEW
  return geo;
}

// Built once, the first time it is needed, then shared by every chunk
let cache = null;
export function leafyTrees() {
  if (!cache) {
    const material = new THREE.MeshLambertMaterial({ map: paintTexture(), alphaTest: 0.4, vertexColors: true });   // STEP T7 CHANGED
    const rng = mulberry32(11);
    cache = { material, shapes: SHAPES.map((shape) => buildShape(rng, shape)) };
  }
  return cache;
}