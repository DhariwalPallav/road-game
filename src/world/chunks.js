import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { nearestRoad } from './roadCurve.js';
import { rawHeight } from './terrain.js';
import { roadHeightSmooth, resetRoadHeight } from './roadHeight.js';
import { groundColorAt, currentBiome } from './biomes.js';
import { createScenery } from './scenery.js';
import { groundTexture } from './groundTexture.js';
import { createHorizon } from './horizon.js';
import { createDesertRoadside } from './desertRoadside.js';

const material = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  vertexColors: true,
  flatShading: CONFIG.chunk.flatShading,
});

// STEP D16 CHANGED: calm grazing normal inside close night headlights (< 30 m) while keeping moonlit dune ripples
const desertUniform = { value: CONFIG.biome.current === 'desert' ? 1 : 0 };
const desertDayUniform = { value: 1 };
material.onBeforeCompile = (shader) => {
  shader.uniforms.uIsDesert = desertUniform;
  shader.uniforms.uDesertDay = desertDayUniform;
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      '#include <common>\nvarying vec3 vWorldPos;\nvarying float vNormY;'
    )
    .replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvNormY = normal.y;'
    );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      '#include <common>\nuniform float uIsDesert;\nuniform float uDesertDay;\nvarying vec3 vWorldPos;\nvarying float vNormY;'
    )
    .replace(
      '#include <map_fragment>',
      `#ifdef USE_MAP
        if (uIsDesert > 0.5) {
          vec2 uvA = vWorldPos.xz * 0.14;
          vec2 uvB = (mat2(0.8, -0.6, 0.6, 0.8) * vWorldPos.xz) * 0.052 + vec2(3.7, 1.9);
          float blend = 0.5 + 0.5 * sin(vWorldPos.x * 0.045 + sin(vWorldPos.z * 0.038));
          vec4 sA = texture2D(map, uvA);
          vec4 sB = texture2D(map, uvB);
          diffuseColor *= mix(sA, sB, 0.35 + 0.35 * blend);
        } else {
      #endif
      #include <map_fragment>
      #ifdef USE_MAP
        }
      #endif`
    )
    .replace(
      '#include <normal_fragment_maps>',
      `#ifdef USE_NORMALMAP
        if (uIsDesert > 0.5) {
          vec2 wUv = vec2(vWorldPos.x, -vWorldPos.z);
          vec2 nUvFine = wUv * 0.24;
          vec2 nUvBroad = (mat2(0.866, -0.5, 0.5, 0.866) * wUv) * 0.075 + vec2(2.3, 5.1);
          vec3 nFine = texture2D(normalMap, nUvFine).xyz * 2.0 - 1.0;
          vec3 nBroad = texture2D(normalMap, nUvBroad).xyz * 2.0 - 1.0;
          nBroad.xy = mat2(0.866, 0.5, -0.5, 0.866) * nBroad.xy;
          float camDist = length(vWorldPos - cameraPosition);
          float nearMask = 1.0 - smoothstep(14.0, 95.0, camDist);
          float nightCalm = mix(smoothstep(10.0, 32.0, camDist), 1.0, uDesertDay);
          float fineMix = (0.25 + 0.55 * nearMask) * mix(0.22, 1.0, uDesertDay);
          vec3 mapN = normalize(mix(nBroad, nFine, fineMix));
          float nStr = mix(0.28 * nightCalm, 0.36 * (0.28 + 0.72 * nearMask), uDesertDay);
          mapN.xy *= normalScale * nStr;
          vec3 vT = normalize(mat3(viewMatrix) * vec3(1.0, 0.0, 0.0));
          vT = normalize(vT - normal * dot(vT, normal));
          vec3 vB = normalize(cross(normal, vT));
          normal = normalize(vT * mapN.x + vB * mapN.y + normal * mapN.z);
        } else {
      #endif
      #include <normal_fragment_maps>
      #ifdef USE_NORMALMAP
        }
      #endif`
    )
    .replace(
      '#include <fog_fragment>',
      `if (uIsDesert > 0.5) {
        float slopeMask = smoothstep(0.998, 0.965, vNormY);
        float dLuma = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
        vec3 dCol = mix(vec3(dLuma), gl_FragColor.rgb, 1.04);
        dCol = mix(dCol, dCol * dCol * (3.0 - 2.0 * dCol), 0.06);
        float dHi = smoothstep(0.30, 0.85, dLuma);
        dCol *= mix(vec3(0.98, 0.99, 1.02), vec3(1.02, 1.01, 0.98), dHi);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, clamp(dCol, 0.0, 1.0), slopeMask);
      }
      #include <fog_fragment>`
    );
};

const gravelColor = new THREE.Color(CONFIG.roadShoulder.color);
const shoulderTarget = new THREE.Color();

function shoulderStyle() {
  return currentBiome().shoulder ?? CONFIG.roadShoulder;
}

export function roadHeightAt(s) {
  return roadHeightSmooth(s);
}

const roadHit = { s: 0, dist: Infinity, x: 0, z: 0, theta: 0, offset: 0 };
let lastQx = NaN, lastQz = NaN;
function queryRoad(x, z) {
  if (x !== lastQx || z !== lastQz) {
    nearestRoad(x, z, roadHit);
    lastQx = x;
    lastQz = z;
  }
  return roadHit;
}

export function resetRoadCache() {
  lastQx = NaN;
  lastQz = NaN;
  resetRoadHeight();
}

export function heightAt(x, z) {
  const raw = rawHeight(x, z);
  const hit = queryRoad(x, z);
  const { flatWidth, blendWidth } = CONFIG.road;
  if (hit.dist >= flatWidth + blendWidth) return raw;
  const t = THREE.MathUtils.smoothstep(hit.dist, flatWidth, flatWidth + blendWidth);
  return THREE.MathUtils.lerp(roadHeightSmooth(hit.s), raw, t);
}

function terrainDip(x, z) {
  const { width, flatWidth, sink } = CONFIG.road;
  const hit = queryRoad(x, z);
  if (hit.dist >= flatWidth) return 0;
  return sink * (1 - THREE.MathUtils.smoothstep(hit.dist, width / 2 + 1, flatWidth));
}

function shoulderAmount(x, z) {
  const { width } = CONFIG.road;
  const { width: sw, strength } = shoulderStyle();
  const hit = queryRoad(x, z);
  const edge = width / 2;
  if (hit.dist >= edge + sw) return 0;
  return strength * (1 - THREE.MathUtils.smoothstep(hit.dist, edge, edge + sw));
}

export function createChunk(cx, cz) {
  const { size, segments, flatShading } = CONFIG.chunk;
  const geometry = new THREE.PlaneGeometry(size, size, segments, segments);
  geometry.rotateX(-Math.PI / 2);

  const pos = geometry.attributes.position;
  const normal = geometry.attributes.normal;
  const offsetX = cx * size;
  const offsetZ = cz * size;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  const n = new THREE.Vector3();
  const { darken, gravelMix, color } = shoulderStyle();
  gravelColor.set(color);

  const step = size / segments;
  const row = segments + 3;
  const heights = new Float32Array(row * row);
  const dips = new Float32Array(row * row);
  const shoulders = new Float32Array(row * row);
  for (let iz = 0; iz < row; iz++) {
    for (let ix = 0; ix < row; ix++) {
      const x = offsetX - size / 2 + (ix - 1) * step;
      const z = offsetZ - size / 2 + (iz - 1) * step;
      const k = iz * row + ix;
      heights[k] = heightAt(x, z);
      dips[k] = terrainDip(x, z);
      shoulders[k] = shoulderAmount(x, z);
    }
  }

  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i), lz = pos.getZ(i);
    const ix = Math.round((lx + size / 2) / step) + 1;
    const iz = Math.round((lz + size / 2) / step) + 1;
    const k = iz * row + ix;
    pos.setY(i, heights[k] - dips[k]);

    if (!flatShading) {
      const dhdx = (heights[k + 1] - heights[k - 1]) / (2 * step);
      const dhdz = (heights[k + row] - heights[k - row]) / (2 * step);
      n.set(-dhdx, 1, -dhdz).normalize();
      normal.setXYZ(i, n.x, n.y, n.z);
    }

    groundColorAt(offsetX + lx, offsetZ + lz, c);
    const amount = shoulders[k];
    if (amount > 0) {
      shoulderTarget.copy(c).multiplyScalar(darken).lerp(gravelColor, gravelMix);
      c.lerp(shoulderTarget, amount);
    }
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const isDesert = CONFIG.biome.current === 'desert';
  desertUniform.value = isDesert ? 1 : 0;
  const detail = groundTexture(CONFIG.biome.current);
  const normalMap = detail.normalMap ?? null;
  if (material.map !== detail.map || material.normalMap !== normalMap) {
    material.map = detail.map;
    material.normalMap = normalMap;
    material.needsUpdate = true;
  }
  material.normalScale.setScalar(1);
  material.roughness = isDesert ? 0.96 : 1;
  material.color.setScalar(detail.boost);

  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(offsetX, 0, offsetZ);
  for (const inst of createScenery(cx, cz, heightAt)) mesh.add(inst);
  for (const inst of createDesertRoadside(cx, cz, heightAt)) mesh.add(inst);
  return mesh;
}

export function createChunkManager(scene) {
  const chunks = new Map();
  const horizon = createHorizon(scene);
  let queue = [];
  let lastCx = null;
  let lastCz = null;

  function removeChunk(mesh) {
    scene.remove(mesh);
    mesh.geometry.dispose();
    mesh.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
  }

  function buildSome(count) {
    while (count > 0 && queue.length > 0) {
      const { cx, cz, key } = queue.shift();
      const mesh = createChunk(cx, cz);
      scene.add(mesh);
      chunks.set(key, mesh);
      count--;
    }
  }

  function update(x, z) {
    horizon.update(x, z);
    if (scene.fog) {
      const c = scene.fog.color;
      const lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
      desertDayUniform.value = THREE.MathUtils.smoothstep(lum, 0.06, 0.45);
    }

    const { size, viewRadius, perFrame } = CONFIG.chunk;
    const carCx = Math.round(x / size);
    const carCz = Math.round(z / size);

    if (carCx === lastCx && carCz === lastCz) {
      buildSome(perFrame);
      return;
    }
    const first = lastCx === null;
    lastCx = carCx;
    lastCz = carCz;

    queue = [];
    for (let cz = carCz - viewRadius; cz <= carCz + viewRadius; cz++) {
      for (let cx = carCx - viewRadius; cx <= carCx + viewRadius; cx++) {
        const key = `${cx},${cz}`;
        if (!chunks.has(key)) queue.push({ cx, cz, key, far: Math.hypot(cx - carCx, cz - carCz) });
      }
    }
    queue.sort((a, b) => a.far - b.far);

    for (const [key, mesh] of chunks) {
      const [cx, cz] = key.split(',').map(Number);
      if (Math.abs(cx - carCx) > viewRadius || Math.abs(cz - carCz) > viewRadius) {
        removeChunk(mesh);
        chunks.delete(key);
      }
    }

    buildSome(first ? queue.length : perFrame);
  }

  function reset() {
    for (const mesh of chunks.values()) removeChunk(mesh);
    chunks.clear();
    queue = [];
    lastCx = null;
    lastCz = null;
  }

  return { update, reset };
}
