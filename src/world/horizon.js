// Far distant desert mountain rim. Goes in src/world/
// STEP D11 CHANGED: much lower & softer so open sand-dune drives stay wide open and clean.
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createFbm } from './noise.js';

const LAYERS = [
  // radius = distance, low = foothills, top = extra mesa height, strength = how visible (0..1)
  { seed: 21, radius: 438, low: 2, top: 10, strength: 0.14 },   // very faint distant haze ridge
  { seed: 22, radius: 418, low: 1, top: 9,  strength: 0.22 },   // soft low plateau rim
];
const SEGMENTS = 360;

function ringGeometry({ seed, radius, low, top, strength }) {
  const fbm = createFbm(CONFIG.noise.seed + seed);
  const heights = new Float32Array(SEGMENTS);

  for (let i = 0; i < SEGMENTS; i++) {
    const a = (i / SEGMENTS) * Math.PI * 2;
    const x = Math.cos(a), z = Math.sin(a);
    const where = fbm(x * 1.9, z * 1.9, { frequency: 1, octaves: 3, lacunarity: 2.2, gain: 0.5 });
    const rough = fbm(x * 11, z * 11, { frequency: 1, octaves: 2, lacunarity: 2, gain: 0.5 });
    // Wider open gaps (0.12..0.24) so the horizon isn't one continuous wall
    const mesa = THREE.MathUtils.smoothstep(where, 0.12, 0.24);
    const shelf = THREE.MathUtils.smoothstep(where, 0.30, 0.40);
    const ripple = rough * (1 - mesa * 0.8) * 1.2;
    heights[i] = low + ripple + mesa * top * 0.8 + shelf * top * 0.25;
  }

  const pos = [], amount = [], detail = [], slopeAttr = [], index = [];
  for (let i = 0; i <= SEGMENTS; i++) {
    const idx = i % SEGMENTS;
    const a = (idx / SEGMENTS) * Math.PI * 2;
    const x = Math.cos(a), z = Math.sin(a);
    const h = heights[idx];

    const prev = heights[(idx - 1 + SEGMENTS) % SEGMENTS];
    const next = heights[(idx + 1) % SEGMENTS];
    const slope = THREE.MathUtils.clamp((next - prev) * 0.55, -1, 1);

    const rows = [
      [-25, radius - 14, 0.0, 0.0],
      [Math.max(0, h * 0.28), radius - 8, 0.14, 0.18],
      [h * 0.76, radius - 2, 0.78, 0.76],
      [h, radius, 1.0, 1.0],
    ];
    for (const [y, r, k, cliffT] of rows) {
      pos.push(x * r, y, z * r);
      amount.push(k * strength);
      detail.push(x, cliffT, z);
      slopeAttr.push(slope);
    }
    if (i < SEGMENTS) {
      const b = i * 4;
      for (let j = 0; j < 3; j++) {
        index.push(b + j, b + j + 4, b + j + 1, b + j + 1, b + j + 4, b + j + 5);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('amount', new THREE.Float32BufferAttribute(amount, 1));
  geo.setAttribute('detail', new THREE.Float32BufferAttribute(detail, 3));
  geo.setAttribute('slope', new THREE.Float32BufferAttribute(slopeAttr, 1));
  geo.setIndex(index);
  return geo;
}

export function createHorizon(scene) {
  const uniforms = {
    haze: { value: new THREE.Color() },
    litRock: { value: new THREE.Color(0xd5bca4) },
    shadeRock: { value: new THREE.Color(0x9a8f8c) },
    clear: { value: 1 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    vertexShader: `
      attribute float amount;
      attribute vec3 detail;
      attribute float slope;
      varying float vAmount;
      varying vec3 vDetail;
      varying float vSlope;
      void main() {
        vAmount = amount;
        vDetail = detail;
        vSlope = slope;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 haze;
      uniform vec3 litRock;
      uniform vec3 shadeRock;
      uniform float clear;
      varying float vAmount;
      varying vec3 vDetail;
      varying float vSlope;

      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }

      void main() {
        vec2 ring = vec2(vDetail.x, vDetail.z);
        float h = vDetail.y;

        float gullyA = noise(ring * 38.0 + vec2(0.0, h * 2.2));
        float gullyB = noise(ring * 85.0 + vec2(h * 1.4, -h * 1.1));
        float crevices = gullyA * 0.65 + gullyB * 0.35;

        float warp = noise(ring * 14.0) * 1.3;
        float strata = sin(h * 28.0 + warp * 4.5) * 0.5 + 0.5;
        float ledge = smoothstep(0.62, 0.85, h) * 0.14;

        float lightMix = clamp(0.45 + vSlope * 0.38 + (crevices - 0.5) * 0.55 + (strata - 0.5) * 0.22 + ledge, 0.0, 1.0);
        vec3 rockCol = mix(shadeRock, litRock, lightMix);

        float dayLight = clamp(dot(haze, vec3(0.333)) * 1.45, 0.06, 1.0);
        gl_FragColor = vec4(mix(haze, rockCol * dayLight, vAmount * clear), 1.0);
        #include <colorspace_fragment>
      }`,
  });

  const group = new THREE.Group();
  for (const layer of LAYERS) {
    const mesh = new THREE.Mesh(ringGeometry(layer), material);
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  scene.add(group);

  return {
    update(x, z) {
      group.visible = CONFIG.biome.current === 'desert';
      group.position.set(x, 0, z);
      if (!scene.fog) return;
      uniforms.haze.value.copy(scene.fog.color);
      uniforms.clear.value = THREE.MathUtils.clamp((scene.fog.far - 70) / 55, 0, 1);
    },
  };
}