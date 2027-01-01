import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { mulberry32 } from './noise.js';

// STEP G10 NEW: ground detail pictures. Forest and snow are painted in code;
// STEP D8 CHANGED: desert now loads real CC0 photo textures (sand_color.jpg + sand_normal.jpg).
const SIZE = 256;
const cache = new Map();
const loader = new THREE.TextureLoader();

function hash2(ix, iy, seed) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 1103515245);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const wrap = (i, n) => ((i % n) + n) % n;
function valueNoise(x, y, nx, ny, seed) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const v = (i, j) => hash2(wrap(ix + i, nx), wrap(iy + j, ny), seed);
  return (v(0, 0) * (1 - sx) + v(1, 0) * sx) * (1 - sy) + (v(0, 1) * (1 - sx) + v(1, 1) * sx) * sy;
}

function paintPixels(canvas, style, valueAt) {
  const g = canvas.getContext('2d');
  const img = g.createImageData(SIZE, SIZE);
  const rng = mulberry32(33);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const grey = valueAt(x / SIZE, y / SIZE, rng);
      const k = (y * SIZE + x) * 4;
      img.data[k] = img.data[k + 1] = img.data[k + 2] = Math.max(0, Math.min(255, grey));
      img.data[k + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
}

// STEP D8 NEW: load real CC0 sand photo and normalize its average RGB to (230,230,230)
// so vertex colours stay pale sunlit sand instead of turning dark/orange, with zero road-edge seams.
function makeDesertPhotoTextures() {
  const S = 512;
  const repeat = CONFIG.chunk.size / 8;   // 8 m tile -> exact whole-number repeat per 64 m chunk
  const prep = (tex) => {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
    tex.anisotropy = 8;
    return tex;
  };

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const g = canvas.getContext('2d');
  g.fillStyle = 'rgb(230,230,230)';       // clean neutral base while the JPG loads
  g.fillRect(0, 0, S, S);
  const map = prep(new THREE.CanvasTexture(canvas));

  const img = new Image();
  img.onload = () => {
    g.drawImage(img, 0, 0, S, S);
    const frame = g.getImageData(0, 0, S, S);
    const d = frame.data;
    let rSum = 0, gSum = 0, bSum = 0;
    const count = S * S;
    for (let i = 0; i < d.length; i += 4) {
      rSum += d[i];
      gSum += d[i + 1];
      bSum += d[i + 2];
    }
    const rMul = 230 / Math.max(1, rSum / count);
    const gMul = 230 / Math.max(1, gSum / count);
    const bMul = 230 / Math.max(1, bSum / count);
    for (let i = 0; i < d.length; i += 4) {
      d[i]     = Math.min(255, d[i] * rMul);
      d[i + 1] = Math.min(255, d[i + 1] * gMul);
      d[i + 2] = Math.min(255, d[i + 2] * bMul);
    }
    g.putImageData(frame, 0, 0);
    map.needsUpdate = true;
  };
  img.onerror = () => console.warn('Could not load ./textures/sand_color.jpg');
  img.src = './textures/sand_color.jpg';

  const normalMap = prep(loader.load(
    './textures/sand_normal.jpg',
    undefined,
    undefined,
    () => console.warn('Could not load ./textures/sand_normal.jpg')
  ));

  return { map, normalMap, boost: 255 / 230 };
}

// Returns the height picture (values 0..1) of the snow, one number per pixel
export function snowHeights(style) {
  const h = new Float32Array(SIZE * SIZE);
  const octaves = [[8, 1], [16, 0.55], [32, 0.28], [64, 0.14]];
  let total = 0;
  for (const [, w] of octaves) total += w;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      let sum = 0;
      octaves.forEach(([n, w], i) => {
        const nx = Math.max(2, Math.round(n / style.stretch));
        sum += w * valueNoise((x / SIZE) * nx, (y / SIZE) * n, nx, n, 100 + i);
      });
      h[y * SIZE + x] = sum / total;
    }
  }
  return h;
}

// Turns heights into a normal map. relief = average tilt of the surface (0.15 is about 8 degrees).
export function snowNormalData(heights, relief) {
  const gx = new Float32Array(SIZE * SIZE), gy = new Float32Array(SIZE * SIZE);
  let sum = 0;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const k = y * SIZE + x;
      gx[k] = heights[y * SIZE + wrap(x + 1, SIZE)] - heights[y * SIZE + wrap(x - 1, SIZE)];
      gy[k] = heights[wrap(y + 1, SIZE) * SIZE + x] - heights[wrap(y - 1, SIZE) * SIZE + x];
      sum += gx[k] * gx[k] + gy[k] * gy[k];
    }
  }
  const scale = relief / Math.sqrt(sum / (SIZE * SIZE));
  const data = new Uint8ClampedArray(SIZE * SIZE * 4);
  for (let k = 0; k < SIZE * SIZE; k++) {
    const nx = -gx[k] * scale, ny = gy[k] * scale;
    const len = Math.hypot(nx, ny, 1);
    data[k * 4] = (nx / len * 0.5 + 0.5) * 255;
    data[k * 4 + 1] = (ny / len * 0.5 + 0.5) * 255;
    data[k * 4 + 2] = (1 / len * 0.5 + 0.5) * 255;
    data[k * 4 + 3] = 255;
  }
  return data;
}

function paintSnow(canvas, style) {
  const heights = snowHeights(style);
  paintPixels(canvas, style, (nx, ny, rng) => {
    const h = heights[Math.floor(ny * SIZE) * SIZE + Math.floor(nx * SIZE)];
    return 215 + (h - 0.5) * 255 * style.contrast + (rng() - 0.5) * 255 * style.grain;
  });
  const g = canvas.getContext('2d');
  const rng = mulberry32(44);
  g.fillStyle = 'rgb(255,255,255)';
  for (let i = 0; i < style.sparkle; i++) g.fillRect(Math.floor(rng() * SIZE), Math.floor(rng() * SIZE), 1, 1);
}

export function paintGround(canvas, style) {
  if (style.kind === 'snow') return paintSnow(canvas, style);
  const g = canvas.getContext('2d');
  const rng = mulberry32(21);
  g.fillStyle = 'rgb(205,205,205)';
  g.fillRect(0, 0, SIZE, SIZE);

  const wrapped = (x, y, reach, draw) => {
    for (const dx of [-SIZE, 0, SIZE]) {
      for (const dy of [-SIZE, 0, SIZE]) {
        if (x + dx > -reach && x + dx < SIZE + reach && y + dy > -reach && y + dy < SIZE + reach) draw(x + dx, y + dy);
      }
    }
  };

  for (let i = 0; i < (style.blotches ?? 0); i++) {
    const x = rng() * SIZE, y = rng() * SIZE, r = style.blotchSize * (0.6 + rng() * 0.8);
    const grey = rng() < 0.5 ? 90 : 255;
    wrapped(x, y, r, (px, py) => {
      const grad = g.createRadialGradient(px, py, 0, px, py, r);
      grad.addColorStop(0, `rgba(${grey},${grey},${grey},${style.contrast * 0.55})`);
      grad.addColorStop(1, `rgba(${grey},${grey},${grey},0)`);
      g.fillStyle = grad;
      g.fillRect(px - r, py - r, r * 2, r * 2);
    });
  }

  for (let i = 0; i < style.count; i++) {
    const x = rng() * SIZE, y = rng() * SIZE;
    const grey = rng() < 0.5 ? 60 : 255;
    const alpha = style.contrast * (0.4 + rng() * 0.6);
    const length = style.length * (0.5 + rng());
    const angle = rng() * Math.PI * 2;
    wrapped(x, y, length + 4, (px, py) => {
      g.strokeStyle = `rgba(${grey},${grey},${grey},${alpha})`;
      g.lineWidth = style.width;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(px, py);
      g.lineTo(px + Math.cos(angle) * length, py + Math.sin(angle) * length);
      g.stroke();
    });
  }
}

// Returns { map, normalMap, boost } for a biome. boost keeps the average brightness the same as before.
export function groundTexture(biomeName) {
  const styles = CONFIG.groundTexture.styles;
  if (styles[biomeName] === null) return { map: null, normalMap: null, boost: 1 };
  const name = styles[biomeName] ? biomeName : 'forest';
  if (!cache.has(name)) {
    // STEP D8 NEW: use real CC0 sand photos for desert
    if (name === 'desert') {
      cache.set(name, makeDesertPhotoTextures());
      return cache.get(name);
    }

    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    paintGround(canvas, CONFIG.groundTexture.styles[name]);

    const data = canvas.getContext('2d').getImageData(0, 0, SIZE, SIZE).data;
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) sum += data[i];
    const average = sum / (data.length / 4);

    const style = CONFIG.groundTexture.styles[name];
    const repeat = CONFIG.chunk.size / (style.tile ?? CONFIG.groundTexture.tile);
    const prepare = (texture) => {
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(repeat, repeat);
      texture.anisotropy = 8;
      return texture;
    };
    const map = prepare(new THREE.CanvasTexture(canvas));

    let normalMap = null;
    if (style.relief) {
      const nc = document.createElement('canvas');
      nc.width = nc.height = SIZE;
      const ng = nc.getContext('2d');
      const img = ng.createImageData(SIZE, SIZE);
      img.data.set(snowNormalData(snowHeights(style), style.relief));
      ng.putImageData(img, 0, 0);
      normalMap = prepare(new THREE.CanvasTexture(nc));
    }
    cache.set(name, { map, normalMap, boost: 255 / average });
  }
  return cache.get(name);
}