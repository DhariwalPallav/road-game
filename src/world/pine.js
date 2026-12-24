// STEP T4 NEW: a pine made of drooping branches, built in code (no download).
import * as THREE from 'three';

export const PINE = {
  range: 32,        // pines grow within this many metres of the road; simple cones farther out
  height: 6.2,
  tiers: 11,
  snowChance: 0.45, // share of branches that carry snow (snow biome)
};

const color = new THREE.Color();

export function pineGeometry(rng, green, snow) {
  const pos = [], col = [];
  // adds one triangle, turned so that its front faces up or away from the trunk
  const add = (a, b, c, hex, shade) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const nx = u[1] * v[2] - u[2] * v[1], ny = u[2] * v[0] - u[0] * v[2], nz = u[0] * v[1] - u[1] * v[0];
    const out = ny + 0.3 * (nx * (a[0] + b[0] + c[0]) + nz * (a[2] + b[2] + c[2])) / 3;
    color.set(hex).multiplyScalar(shade);
    for (const p of out >= 0 ? [a, b, c] : [a, c, b]) {
      pos.push(...p);
      col.push(color.r, color.g, color.b);
    }
  };
  const H = PINE.height;
  const ring = (i, n, r, y) => [Math.cos(i / n * 6.283) * r, y, Math.sin(i / n * 6.283) * r];

  for (let i = 0; i < 6; i++) {   // trunk
    add(ring(i, 6, 0.24, 0), ring(i + 1, 6, 0.24, 0), ring(i, 6, 0.05, H * 0.9), 0x4a3426, 1);
    add(ring(i + 1, 6, 0.24, 0), ring(i + 1, 6, 0.05, H * 0.9), ring(i, 6, 0.05, H * 0.9), 0x4a3426, 1);
  }
  for (let t = 0; t < PINE.tiers; t++) {
    const k = t / (PINE.tiers - 1);                          // 0 bottom .. 1 top
    const y = 1.4 + k * (H - 1.8);
    const reach = (1.75 * (1 - k) + 0.35) * (0.9 + rng() * 0.2);
    const count = k > 0.75 ? 6 : 8, turn = rng() * 6.283;
    for (let n = 0; n < count; n++) {
      const a = turn + n / count * 6.283 + (rng() - 0.5) * 0.35;
      const len = reach * (0.8 + rng() * 0.35), w = len * 0.42, drop = len * (0.28 + rng() * 0.15);
      const at = (d, side, h) => [Math.cos(a) * d - Math.sin(a) * side, y + h, Math.sin(a) * d + Math.cos(a) * side];
      const root = at(0, 0, 0.45), tip = at(len, 0, -drop), ridge = at(len * 0.5, 0, -drop * 0.2);
      const left = at(len * 0.55, -w, -drop * 0.75), right = at(len * 0.55, w, -drop * 0.75);
      const shade = 0.72 + k * 0.35 + rng() * 0.15;
      const top = snow != null && rng() < PINE.snowChance ? snow : green;
      add(root, left, ridge, green, shade * 0.9);
      add(root, ridge, right, green, shade);
      add(ridge, left, tip, top, shade * 1.1);
      add(ridge, tip, right, top, shade * 1.15);
    }
  }
  for (let i = 0; i < 5; i++) add(ring(i, 5, 0.3, H - 0.6), ring(i + 1, 5, 0.3, H - 0.6), [0, H + 0.25, 0], snow ?? green, 1.1);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();   // no shared corners, so every face gets its own flat normal
  return geo;
}