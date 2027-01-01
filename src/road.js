import * as THREE from 'three';
import { CONFIG } from './config.js';
import { roadPoint } from './world/roadCurve.js';
import { heightAt } from './world/chunks.js';
import { paintRoadCover } from './world/roadCover.js';
import { addDrifts, showDrifts, reseedDrifts } from './world/roadDrifts.js';
import { addEdges, followEdges } from './world/roadEdges.js';
import { createMesas } from './world/mesas.js';
import { groundTexture } from './world/groundTexture.js';

const roadTexLoader = new THREE.TextureLoader();
const asphaltNormal = roadTexLoader.load(
  './textures/asphalt_normal.jpg',
  undefined,
  undefined,
  () => console.warn('Could not load ./textures/asphalt_normal.jpg')
);
asphaltNormal.wrapS = asphaltNormal.wrapT = THREE.RepeatWrapping;
asphaltNormal.repeat.set(2, 2.5);
asphaltNormal.anisotropy = 8;

// STEP D16 CHANGED: lift crushed blacks in asphalt_color.jpg so sunset & night tarmac stays readable dark-grey
function paintDesertCanvas(g, W, H, photo) {
  const m = CONFIG.roadMarks;
  const pxPerM = W / CONFIG.road.width;

  if (photo) {
    const tw = W / 2, th = H / 2;
    for (let y = 0; y < 2; y++) {
      for (let x = 0; x < 2; x++) g.drawImage(photo, x * tw, y * th, tw, th);
    }
    const frame = g.getImageData(0, 0, W, H);
    const d = frame.data;
    for (let i = 0; i < d.length; i += 4) {
      d[i]     = Math.min(255, Math.pow(d[i] / 255, 0.78) * 182 + 18);
      d[i + 1] = Math.min(255, Math.pow(d[i + 1] / 255, 0.78) * 180 + 18);
      d[i + 2] = Math.min(255, Math.pow(d[i + 2] / 255, 0.78) * 184 + 20);
    }
    g.putImageData(frame, 0, 0);
  } else {
    g.fillStyle = '#48484c';
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 22000; i++) {
      const v = Math.random() < 0.5 ? 0 : 255;
      g.fillStyle = `rgba(${v},${v},${v},${0.025 + Math.random() * 0.04})`;
      g.fillRect(Math.random() * W, Math.random() * H, 1.5, 1.5);
    }
  }

  // Subtle worn tyre tracks in both lanes
  for (const cx of [0.18, 0.32, 0.68, 0.82]) {
    const half = W * 0.05;
    const x = W * cx;
    const tr = g.createLinearGradient(x - half, 0, x + half, 0);
    tr.addColorStop(0, 'rgba(18, 17, 16, 0)');
    tr.addColorStop(0.5, 'rgba(18, 17, 16, 0.14)');
    tr.addColorStop(1, 'rgba(18, 17, 16, 0)');
    g.fillStyle = tr;
    g.fillRect(x - half, 0, half * 2, H);
  }

  // Solid crisp white outer edge lines
  const edgeW = 0.14 * pxPerM;
  const inset = m.edgeInset * pxPerM;
  g.fillStyle = '#ebe6dc';
  g.fillRect(inset, 0, edgeW, H);
  g.fillRect(W - inset - edgeW, 0, edgeW, H);

  // Double solid yellow centre highway lines (desert highway style)
  const yw = 0.13 * pxPerM;
  const yGap = 0.14 * pxPerM;
  g.fillStyle = '#e4b024';
  g.fillRect(W / 2 - yGap / 2 - yw, 0, yw, H);
  g.fillRect(W / 2 + yGap / 2, 0, yw, H);

  // Fine asphalt grain poking through painted lines so they look weathered, not flat stickers
  for (let i = 0; i < 2400; i++) {
    g.fillStyle = Math.random() < 0.6 ? 'rgba(66, 65, 64, 0.24)' : 'rgba(222, 196, 150, 0.14)';
    g.fillRect(Math.random() * W, Math.random() * H, 1.8, 1.8);
  }

  paintRoadCover(g, W, H, 'desert', CONFIG.road.width);
}

// Draw the road picture for one biome. Across = road width, along = one dash period.
function makeRoadTexture(biome) {
  const isDesert = biome === 'desert';
  if (isDesert) {
    const W = 1024, H = 1024;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const g = canvas.getContext('2d');
    paintDesertCanvas(g, W, H, null);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;

    const img = new Image();
    img.onload = () => {
      paintDesertCanvas(g, W, H, img);
      tex.needsUpdate = true;
    };
    img.onerror = () => console.warn('Could not load ./textures/asphalt_color.jpg');
    img.src = './textures/asphalt_color.jpg';
    return tex;
  }

  // Forest & Snow stay 100% untouched
  const m = CONFIG.roadMarks;
  const W = 512, H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  const pxPerM = W / CONFIG.road.width;
  const pxAlong = H / m.period;

  g.fillStyle = m.asphalt;
  g.fillRect(0, 0, W, H);

  for (let i = 0; i < 36; i++) {
    const shade = Math.random() < 0.5 ? 255 : 0;
    g.fillStyle = `rgba(${shade},${shade},${shade},0.025)`;
    g.beginPath();
    g.ellipse(Math.random() * W, Math.random() * H, 20 + Math.random() * 55, 30 + Math.random() * 75, 0, 0, Math.PI * 2);
    g.fill();
  }

  for (let i = 0; i < 22000; i++) {
    const v = Math.random() < 0.5 ? 0 : 255;
    g.fillStyle = `rgba(${v},${v},${v},${0.025 + Math.random() * 0.045})`;
    const s = 1 + Math.random() * 1.2;
    g.fillRect(Math.random() * W, Math.random() * H, s, s);
  }

  const lw = m.lineWidth * pxPerM;
  g.fillStyle = m.edgeColor;
  g.fillRect(m.edgeInset * pxPerM, 0, lw, H);
  g.fillRect(W - m.edgeInset * pxPerM - lw, 0, lw, H);
  g.fillStyle = m.centreColor;
  g.fillRect(W / 2 - lw / 2, 0, lw, m.dash * pxAlong);

  paintRoadCover(g, W, H, biome, CONFIG.road.width);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

const textures = new Map();
function textureFor(biome) {
  if (!textures.has(biome)) textures.set(biome, makeRoadTexture(biome));
  return textures.get(biome);
}

const desertSand = groundTexture('desert');
const roadUniforms = {
  uIsDesert:  { value: CONFIG.biome.current === 'desert' ? 1 : 0 },
  uSandMap:   { value: desertSand.map },
  uSandColor: { value: new THREE.Color(CONFIG.biomes.desert.ground) },
  uSandBoost: { value: desertSand.boost },
};

const material = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  map: textureFor(CONFIG.biome.current),
  normalMap: asphaltNormal,
  normalScale: new THREE.Vector2(CONFIG.biome.current === 'desert' ? 0.34 : 0, CONFIG.biome.current === 'desert' ? 0.34 : 0),
  roughness: 0.85,                                          // STEP D16 CHANGED: catches soft headlight & moon sheen
  metalness: 0,
  side: THREE.DoubleSide,
});

material.onBeforeCompile = (shader) => {
  shader.uniforms.uIsDesert  = roadUniforms.uIsDesert;
  shader.uniforms.uSandMap   = roadUniforms.uSandMap;
  shader.uniforms.uSandColor = roadUniforms.uSandColor;
  shader.uniforms.uSandBoost = roadUniforms.uSandBoost;

  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vRoadWorldPos;\nvarying vec2 vRoadUv;')
    .replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvRoadWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvRoadUv = uv;'
    );

  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
       uniform float uIsDesert;
       uniform sampler2D uSandMap;
       uniform vec3 uSandColor;
       uniform float uSandBoost;
       varying vec3 vRoadWorldPos;
       varying vec2 vRoadUv;

       float roadHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
       float roadNoise(vec2 p) {
         vec2 i = floor(p), f = fract(p);
         f = f * f * (3.0 - 2.0 * f);
         return mix(mix(roadHash(i), roadHash(i + vec2(1.0, 0.0)), f.x),
                    mix(roadHash(i + vec2(0.0, 1.0)), roadHash(i + vec2(1.0, 1.0)), f.x), f.y);
       }
       float roadFbm(vec2 p) {
         float v = 0.0, a = 0.5;
         for (int i = 0; i < 3; i++) {
           v += a * roadNoise(p);
           p = p * 2.05 + vec2(13.7, 7.1);
           a *= 0.5;
         }
         return v;
       }`
    )
    .replace(
      '#include <map_fragment>',
      `#include <map_fragment>
       float roadSandMask = 0.0;
       if (uIsDesert > 0.5) {
         float distFromEdge = min(vRoadUv.x, 1.0 - vRoadUv.x);
         vec2 sideShift = vRoadUv.x < 0.5 ? vec2(0.0, 0.0) : vec2(41.7, 19.3);
         float patchMask = smoothstep(0.46, 0.78, roadFbm(vRoadWorldPos.xz * 0.036 + sideShift));
         float fineEdge  = roadFbm(vRoadWorldPos.xz * 0.25 + sideShift * 0.5);
         float tongueReach = patchMask * (0.04 + fineEdge * 0.14);

         float edgeFeather = 1.0 - smoothstep(0.0, 0.024, distFromEdge);
         float edgeDrift = (1.0 - smoothstep(0.015, 0.068, distFromEdge - tongueReach)) * patchMask;

         vec2 windP = mat2(0.877, 0.479, -0.479, 0.877) * vRoadWorldPos.xz;
         float crossDust = smoothstep(0.58, 0.88, roadFbm(windP * vec2(0.028, 0.085) + vec2(5.2, 1.8))) * 0.22;
         roadSandMask = clamp(max(max(edgeFeather, edgeDrift), crossDust), 0.0, 1.0);

         vec2 sUvA = vRoadWorldPos.xz * 0.14;
         vec2 sUvB = (mat2(0.8, -0.6, 0.6, 0.8) * vRoadWorldPos.xz) * 0.052 + vec2(3.7, 1.9);
         float sB = 0.5 + 0.5 * sin(vRoadWorldPos.x * 0.045 + sin(vRoadWorldPos.z * 0.038));
         vec3 sTex = mix(texture2D(uSandMap, sUvA).rgb, texture2D(uSandMap, sUvB).rgb, 0.35 + 0.35 * sB);
         vec3 sandCol = uSandColor * sTex * uSandBoost;
         diffuseColor.rgb = mix(diffuseColor.rgb, sandCol, roadSandMask);
       }`
    )
    .replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
       if (uIsDesert > 0.5) {
         float tL1 = exp(-pow((vRoadUv.x - 0.18) / 0.045, 2.0));
         float tL2 = exp(-pow((vRoadUv.x - 0.32) / 0.045, 2.0));
         float tR1 = exp(-pow((vRoadUv.x - 0.68) / 0.045, 2.0));
         float tR2 = exp(-pow((vRoadUv.x - 0.82) / 0.045, 2.0));
         float tracks = clamp(tL1 + tL2 + tR1 + tR2, 0.0, 1.0);
         // STEP D16 CHANGED: worn tyre lanes catch subtle headlight & moonlight sheen; sand stays matte
         float asphaltRough = mix(roughnessFactor, 0.66, tracks * 0.85);
         roughnessFactor = mix(asphaltRough, 0.96, roadSandMask);
       }`
    );
};

let activeMesas = null;

function followBiome() {
  const isDesert = CONFIG.biome.current === 'desert';
  material.map = textureFor(CONFIG.biome.current);
  material.normalScale.setScalar(isDesert ? 0.34 : 0);
  material.roughness = isDesert ? 0.85 : 0.92;              // STEP D16 CHANGED
  roadUniforms.uIsDesert.value = isDesert ? 1 : 0;
  showDrifts(isDesert);
  followEdges(CONFIG.biome.current);
  activeMesas?.sync();
}

const p = { x: 0, z: 0, theta: 0 };

function buildSegment(index) {
  const { segmentLength, width, step, lift, sink } = CONFIG.road;
  const { depth } = CONFIG.roadEdge;
  const period = CONFIG.roadMarks.period;
  const drop = lift + sink + depth;
  const steps = Math.round(segmentLength / step);
  const half = width / 2;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let j = 0; j <= steps; j++) {
    const s = index * segmentLength + j * step;
    roadPoint(s, p);

    const cosT = Math.cos(p.theta), sinT = Math.sin(p.theta);
    const lx = p.x - cosT * half, lz = p.z + sinT * half;
    const rx = p.x + cosT * half, rz = p.z - sinT * half;

    positions.push(lx, heightAt(lx, lz) + lift, lz);
    positions.push(rx, heightAt(rx, rz) + lift, rz);

    const v = s / period;
    uvs.push(0, v, 1, v);
  }

  for (let j = 0; j < steps; j++) {
    const a = 2 * j, b = 2 * j + 1, c = 2 * j + 2, d = 2 * j + 3;
    indices.push(a, b, c, b, d, c);
  }

  const base = 2 * (steps + 1);
  for (let j = 0; j <= steps; j++) {
    const k = 2 * j;
    const ly = positions[3 * k + 1], ry = positions[3 * (k + 1) + 1];
    positions.push(positions[3 * k], ly, positions[3 * k + 2]);
    positions.push(positions[3 * k], ly - drop, positions[3 * k + 2]);
    positions.push(positions[3 * (k + 1)], ry, positions[3 * (k + 1) + 2]);
    positions.push(positions[3 * (k + 1)], ry - drop, positions[3 * (k + 1) + 2]);
    const v = (index * segmentLength + j * step) / period;
    uvs.push(0, v, 0, v, 1, v, 1, v);
  }
  for (let j = 0; j < steps; j++) {
    for (let side = 0; side < 2; side++) {
      const a = base + 4 * j + 2 * side;
      const c = base + 4 * (j + 1) + 2 * side;
      indices.push(a, a + 1, c, a + 1, c + 1, c);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function createRoad(scene) {
  const segments = new Map();
  const mesas = createMesas(scene);
  activeMesas = mesas;
  let lastIndex = null;

  function update(s) {
    mesas.update(s);
    const { segmentLength, segmentsBehind, segmentCount } = CONFIG.road;
    const index = Math.floor(s / segmentLength);
    if (index === lastIndex) return;
    lastIndex = index;

    const first = index - segmentsBehind;
    const last = first + segmentCount - 1;

    for (let i = first; i <= last; i++) {
      if (!segments.has(i)) {
        const mesh = new THREE.Mesh(buildSegment(i), material);
        mesh.onBeforeRender = followBiome;
        addEdges(mesh, i);
        addDrifts(mesh, i);
        scene.add(mesh);
        segments.set(i, mesh);
      }
    }
    for (const [i, mesh] of segments) {
      if (i < first || i > last) {
        scene.remove(mesh);
        mesh.geometry.dispose();
        for (const drift of mesh.children) drift.geometry.dispose();
        segments.delete(i);
      }
    }
  }

  function reset(s = 0) {
    for (const mesh of segments.values()) {
      scene.remove(mesh);
      mesh.geometry.dispose();
      for (const drift of mesh.children) drift.geometry.dispose();
    }
    segments.clear();
    reseedDrifts();
    mesas.reset(s);
    lastIndex = null;
    update(s);
  }

  update(0);
  return { update, reset };
}
