// Massive flat-topped sandstone cliff ranges flanking the desert valley in alternating zones. (src/world/)
// STEP D16 CHANGED: eased night aerial haze slightly so moonlit mesas remain softly readable against the horizon.
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { ensureRoad, roadPoint } from './roadCurve.js';
import { rawHeight } from './terrain.js';
import { mulberry32 } from './noise.js';
import { groundTexture } from './groundTexture.js';

const ZONES = {
  firstDunes: 550,
  dunes: [900, 1600],
  cliffs: [380, 620],
  behind: 420,
  ahead: 540,
  keep3D: 680,
};

const MESA = {
  offset: [165, 225],
  width: [110, 158],
  depth: [44, 66],
  height: [28, 42],
  clearance: 55,
};

function makeMesaTextures() {
  const S = 512;
  const loader = new THREE.TextureLoader();
  const prep = (tex, isColor) => {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const g = canvas.getContext('2d');
  g.fillStyle = '#dec4a6';
  g.fillRect(0, 0, S, S);
  const map = prep(new THREE.CanvasTexture(canvas), true);

  const img = new Image();
  img.onload = () => {
    g.drawImage(img, 0, 0, S, S);
    const frame = g.getImageData(0, 0, S, S);
    const d = frame.data;
    for (let i = 0; i < d.length; i += 4) {
      const r  = Math.pow(d[i] / 255, 0.72) * 255;
      const gr = Math.pow(d[i + 1] / 255, 0.75) * 255;
      const b  = Math.pow(d[i + 2] / 255, 0.80) * 255;
      d[i]     = Math.min(255, r * 0.74 + 240 * 0.26);
      d[i + 1] = Math.min(255, gr * 0.72 + 216 * 0.26);
      d[i + 2] = Math.min(255, b * 0.68 + 190 * 0.26);
    }
    g.putImageData(frame, 0, 0);
    map.needsUpdate = true;
  };
  img.onerror = () => console.warn('Could not load ./textures/rock_color.jpg');
  img.src = './textures/rock_color.jpg';

  const normalMap = prep(loader.load(
    './textures/rock_normal.jpg',
    undefined,
    undefined,
    () => console.warn('Could not load ./textures/rock_normal.jpg')
  ), false);

  return { map, normalMap };
}

function makeMesaGeometry(seed, stepped) {
  const rng = mulberry32(seed);
  const RADIAL = 88;
  const profile = stepped
    ? [[-0.55, 1.32], [0.0, 1.26], [0.14, 1.12], [0.28, 0.96], [0.42, 0.82],
       [0.48, 0.72], [0.66, 0.70], [0.71, 0.64], [0.89, 0.62], [0.96, 0.59], [1.0, 0.55], [1.0, 0.0]]
    : [[-0.55, 1.32], [0.0, 1.25], [0.16, 1.10], [0.32, 0.93], [0.46, 0.76],
       [0.52, 0.70], [0.74, 0.68], [0.93, 0.65], [0.98, 0.60], [1.0, 0.0]];

  const p1 = rng() * 6.28, p2 = rng() * 6.28, p3 = rng() * 6.28, p4 = rng() * 6.28;
  const cliffLit = new THREE.Color(0xfbf1e4);
  const cliffBand = new THREE.Color(0xd7b898);
  const capCol = new THREE.Color(0xefe2cf);
  const tmp = new THREE.Color();

  const pos = [], uv = [], col = [], index = [];
  const rings = profile.length;

  for (let r = 0; r < rings; r++) {
    const [baseY, baseR] = profile[r];
    const isCenter = baseR === 0;
    const isTop = baseY >= 0.99;

    for (let i = 0; i <= RADIAL; i++) {
      const a = ((i % RADIAL) / RADIAL) * Math.PI * 2;
      const outline = 1.0
        + 0.14 * Math.sin(a * 2 + p1)
        + 0.09 * Math.sin(a * 3 + p2)
        + 0.05 * Math.sin(a * 5 + p3);
      const cleft = Math.abs(Math.sin(a * 9 + p4));
      const pillar = (cleft - 0.5) * 0.085
                   + Math.sin(a * 17 + p2) * 0.025
                   + Math.sin(a * 29 + p3) * 0.012;
      const cliffWeight = THREE.MathUtils.smoothstep(baseY, 0.24, 0.52);
      const rad = isCenter ? 0 : baseR * (outline + pillar * cliffWeight);

      const x = Math.cos(a) * rad;
      const z = Math.sin(a) * rad;
      const rim = isTop ? 0 : Math.sin(a * 4 + p1) * 0.012 * cliffWeight;
      pos.push(x, baseY + rim, z);

      uv.push((i / RADIAL) * 16.0, Math.max(0, baseY) * 1.8);

      if (baseY >= 0.97) {
        tmp.copy(capCol);
      } else {
        const band = 0.5 + 0.5 * Math.sin(baseY * 28 + p1);
        tmp.copy(cliffLit).lerp(cliffBand, band * 0.36);
        const creviceAO = 1.0 - (1.0 - cleft) * 0.24 * cliffWeight;
        tmp.multiplyScalar(creviceAO);
      }
      col.push(tmp.r, tmp.g, tmp.b);
    }
  }

  const stride = RADIAL + 1;
  for (let r = 0; r < rings - 1; r++) {
    for (let i = 0; i < RADIAL; i++) {
      const a = r * stride + i;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      index.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

const mesaGeos = [
  makeMesaGeometry(101, true),
  makeMesaGeometry(207, false),
  makeMesaGeometry(319, true),
];
const rockTex = makeMesaTextures();
const sandTex = groundTexture('desert');

const mesaUniforms = {
  uHazeColor: { value: new THREE.Color(0xf0e7d6) },
  uSandColor: { value: new THREE.Color(CONFIG.biomes.desert.ground) },
  uSandMap:   { value: sandTex.map },
  uSandBoost: { value: sandTex.boost },
  uFogRange:  { value: new THREE.Vector2(CONFIG.fogNear, CONFIG.fogFar) },
  uClear:     { value: 1 },
  uDim:       { value: 0 },
};

const mesaMat = new THREE.MeshStandardMaterial({
  map: rockTex.map,
  normalMap: rockTex.normalMap,
  normalScale: new THREE.Vector2(0.78, 0.78),
  vertexColors: true,
  roughness: 0.97,
  metalness: 0,
  fog: false,
});

mesaMat.onBeforeCompile = (shader) => {
  shader.uniforms.uHazeColor = mesaUniforms.uHazeColor;
  shader.uniforms.uSandColor = mesaUniforms.uSandColor;
  shader.uniforms.uSandMap   = mesaUniforms.uSandMap;
  shader.uniforms.uSandBoost = mesaUniforms.uSandBoost;
  shader.uniforms.uFogRange  = mesaUniforms.uFogRange;
  shader.uniforms.uClear     = mesaUniforms.uClear;
  shader.uniforms.uDim       = mesaUniforms.uDim;

  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vMesaWorldPos;\nvarying float vMesaLocalY;')
    .replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvMesaWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvMesaLocalY = position.y;'
    );

  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
       uniform vec3 uHazeColor;
       uniform vec3 uSandColor;
       uniform sampler2D uSandMap;
       uniform float uSandBoost;
       uniform vec2 uFogRange;
       uniform float uClear;
       uniform float uDim;
       varying vec3 vMesaWorldPos;
       varying float vMesaLocalY;`
    )
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
       {
         float driftWave = sin(vMesaWorldPos.x * 0.022 + vMesaWorldPos.z * 0.017) * 0.11
                         + sin(vMesaWorldPos.x * 0.061 - vMesaWorldPos.z * 0.049) * 0.05;
         float sandMask = 1.0 - smoothstep(0.06 + driftWave, 0.48 + driftWave, vMesaLocalY);
         vec2 sUvA = vMesaWorldPos.xz * 0.14;
         vec2 sUvB = (mat2(0.8, -0.6, 0.6, 0.8) * vMesaWorldPos.xz) * 0.052 + vec2(3.7, 1.9);
         float sBlend = 0.5 + 0.5 * sin(vMesaWorldPos.x * 0.045 + sin(vMesaWorldPos.z * 0.038));
         vec3 sandSample = mix(texture2D(uSandMap, sUvA).rgb, texture2D(uSandMap, sUvB).rgb, 0.35 + 0.35 * sBlend);
         vec3 duneSand = uSandColor * sandSample * uSandBoost;
         diffuseColor.rgb = mix(diffuseColor.rgb, duneSand, sandMask);
       }`
    )
    .replace(
      '#include <fog_fragment>',
      `{
         float mLuma = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
         vec3 mCol = mix(vec3(mLuma), gl_FragColor.rgb, 1.08);
         mCol = mix(mCol, mCol * mCol * (3.0 - 2.0 * mCol), 0.12);
         float mHi = smoothstep(0.25, 0.85, mLuma);
         mCol *= mix(vec3(0.96, 0.98, 1.03), vec3(1.03, 1.01, 0.97), mHi);
         gl_FragColor.rgb = clamp(mCol, 0.0, 1.0);

         float mDist = length(vMesaWorldPos - cameraPosition);
         float spawnFade = smoothstep(370.0, 500.0, mDist);
         // STEP D16 CHANGED: softer night aerial haze so moonlit cliff silhouettes stay readable
         float cliffHaze = mix(0.14, 0.24, uDim) + smoothstep(115.0, 430.0, mDist) * mix(0.68, 0.52, uDim);
         float beyondChunks = smoothstep(uFogRange.y - 45.0, uFogRange.y + 15.0, mDist);
         float baseFade = (1.0 - smoothstep(0.0, 0.52, vMesaLocalY)) * beyondChunks;
         float mFog = clamp(max(max(cliffHaze, baseFade), spawnFade), 0.0, 1.0);
         mFog = mix(1.0, mFog, uClear);
         gl_FragColor.rgb = mix(gl_FragColor.rgb, uHazeColor, mFog);
       }`
    );
};

const p = { x: 0, z: 0, theta: 0 };
const checkP = { x: 0, z: 0, theta: 0 };
const carP = { x: 0, z: 0, theta: 0 };

function isClearOfRoad(mx, mz, ry, width, depth, centerS) {
  const fromS = Math.max(-CONFIG.roadCurve.lead + 10, centerS - 600);
  const toS = centerS + 600;
  const cosR = Math.cos(ry), sinR = Math.sin(ry);
  const rx = width * 1.80 + MESA.clearance;
  const rz = depth * 1.80 + MESA.clearance;
  for (let s = fromS; s <= toS; s += 8) {
    roadPoint(s, checkP);
    const dx = checkP.x - mx;
    const dz = checkP.z - mz;
    const lx = dx * cosR - dz * sinR;
    const lz = dx * sinR + dz * cosR;
    if ((lx * lx) / (rx * rx) + (lz * lz) / (rz * rz) < 1.0) return false;
  }
  return true;
}

function lowestDuneAround(mx, mz, rx, rz) {
  return Math.min(
    rawHeight(mx, mz),
    rawHeight(mx + rx, mz), rawHeight(mx - rx, mz),
    rawHeight(mx, mz + rz), rawHeight(mx, mz - rz)
  ) - 3.5;
}

export function createMesas(scene) {
  const group = new THREE.Group();
  scene.add(group);

  let zones = [];
  const active = new Map();
  let nextZoneEnd = 0;
  let nextZoneId = 0;
  let zoneRng = mulberry32(1);

  const between = (rng, [a, b]) => a + rng() * (b - a);

  function initZones(seed) {
    zones = [];
    nextZoneId = 0;
    zoneRng = mulberry32(seed);
    nextZoneEnd = ZONES.firstDunes;
  }

  function ensureZones(upToS) {
    while (nextZoneEnd < upToS) {
      const cliffLen = between(zoneRng, ZONES.cliffs);
      zones.push({
        id: nextZoneId++,
        start: nextZoneEnd,
        end: nextZoneEnd + cliffLen,
        seed: Math.floor(zoneRng() * 1000000),
      });
      nextZoneEnd += cliffLen + between(zoneRng, ZONES.dunes);
    }
  }

  function buildZone(zone) {
    ensureRoad(zone.end + 620);

    const meshes = [];
    const rng = mulberry32(zone.seed);
    const span = zone.end - zone.start;
    const slots = span > 480 ? 3 : 2;

    const tryPlace = (slotS, side, offset, width, depth, height, yawJitter, geoIdx) => {
      roadPoint(slotS, p);
      const mx = p.x + Math.cos(p.theta) * side * offset;
      const mz = p.z - Math.sin(p.theta) * side * offset;
      const ry = p.theta + Math.PI * 0.5 + yawJitter;
      if (!isClearOfRoad(mx, mz, ry, width, depth, slotS)) return;

      const mesh = new THREE.Mesh(mesaGeos[geoIdx], mesaMat);
      mesh.frustumCulled = false;
      const footY = lowestDuneAround(mx, mz, width * 0.75, depth * 0.75);
      mesh.position.set(mx, footY, mz);
      mesh.rotation.y = ry;
      mesh.scale.set(width, height, depth);
      group.add(mesh);
      meshes.push(mesh);
    };

    for (const side of [-1, 1]) {
      for (let i = 0; i < slots; i++) {
        const frac = (i + 0.25 + rng() * 0.5) / slots;
        const slotS = zone.start + frac * span;
        const offset = between(rng, MESA.offset);
        const width = between(rng, MESA.width);
        const depth = between(rng, MESA.depth);
        const height = between(rng, MESA.height);
        const yawJitter = (rng() - 0.5) * 0.35;
        const geoIdx = Math.floor(rng() * mesaGeos.length);

        tryPlace(slotS, side, offset, width, depth, height, yawJitter, geoIdx);

        const spurOffset = offset + 38 + rng() * 45;
        const spurS = slotS + (rng() < 0.5 ? -1 : 1) * (55 + rng() * 45);
        tryPlace(
          spurS, side, spurOffset,
          width * (0.7 + rng() * 0.25),
          depth * (0.85 + rng() * 0.2),
          height * (0.65 + rng() * 0.25),
          yawJitter + (rng() - 0.5) * 0.4,
          (geoIdx + 1) % mesaGeos.length
        );
      }
    }
    return meshes;
  }

  function sync() {
    group.visible = CONFIG.biome.current === 'desert';
    if (!scene.fog) return;
    mesaUniforms.uHazeColor.value.copy(scene.fog.color).convertLinearToSRGB();
    mesaUniforms.uFogRange.value.set(scene.fog.near, scene.fog.far);
    mesaUniforms.uClear.value = THREE.MathUtils.clamp((scene.fog.far - 70) / 55, 0, 1);
    const lum = 0.2126 * scene.fog.color.r + 0.7152 * scene.fog.color.g + 0.0722 * scene.fog.color.b;
    mesaUniforms.uDim.value = 1 - THREE.MathUtils.smoothstep(lum, 0.08, 0.65);
  }

  function update(s) {
    sync();
    ensureZones(s + ZONES.ahead + 200);
    roadPoint(s, carP);
    const keepSq = ZONES.keep3D * ZONES.keep3D;

    for (const z of zones) {
      const inRange = z.end >= s - ZONES.behind && z.start <= s + ZONES.ahead;
      if (inRange && !active.has(z.id)) {
        active.set(z.id, buildZone(z));
      } else if (!inRange && active.has(z.id)) {
        const meshes = active.get(z.id);
        let stillNear = false;
        for (const m of meshes) {
          const dx = m.position.x - carP.x;
          const dz = m.position.z - carP.z;
          if (dx * dx + dz * dz < keepSq) { stillNear = true; break; }
        }
        if (!stillNear) {
          for (const m of meshes) group.remove(m);
          active.delete(z.id);
        }
      }
    }
  }

  function reset(s = 0) {
    for (const meshes of active.values()) {
      for (const m of meshes) group.remove(m);
    }
    active.clear();
    initZones(Math.floor(Math.random() * 100000));
    update(s);
  }

  initZones(Math.floor(Math.random() * 100000));
  update(0);
  return { update, reset, sync };
}
