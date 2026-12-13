import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { mulberry32 } from './noise.js';

// STEP G10 NEW: small grey pictures that repeat over the ground. Painted in code, no download.
// Grey only: the vertex colours still decide the colour.
const SIZE = 256;
const cache = new Map();

// STEP G12 NEW: desert ripples and soft snow. Per-pixel maths made only of whole-number sine waves,
// so the picture repeats without seams.
const TAU = Math.PI * 2;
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

function paintRipples(canvas, style) {
  paintPixels(canvas, style, (nx, ny, rng) => {
    // slow wobble of the ripple lines, and slow changes in how strong they are
    const wobble = 0.45 * Math.sin(TAU * (2 * nx + 0.7)) + 0.3 * Math.sin(TAU * (3 * nx + 2 * ny + 0.2)) + 0.15 * Math.sin(TAU * (5 * nx + 0.1)) + 0.15 * Math.sin(TAU * (7 * nx + 3 * ny + 0.9));
    const strength = 0.65 + 0.35 * Math.sin(TAU * (2 * nx + ny + 0.4));
    const wave = Math.sin(TAU * (style.ripples * ny + style.warp * wobble));
    return 228 + wave * strength * 255 * style.contrast * 0.5 + (rng() - 0.5) * 255 * style.grain;
  });
}

// STEP G14 CHANGED: snow is now soft lumpy relief (random value noise that wraps around, so it tiles).
// No regular sine waves any more: those made a visible diagonal lattice on slopes.
function hash2(ix, iy, seed) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 1103515245);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const wrap = (i, n) => ((i % n) + n) % n;
function valueNoise(x, y, nx, ny, seed) {      // x, y in cells; the picture repeats every nx, ny cells
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const v = (i, j) => hash2(wrap(ix + i, nx), wrap(iy + j, ny), seed);
  return (v(0, 0) * (1 - sx) + v(1, 0) * sx) * (1 - sy) + (v(0, 1) * (1 - sx) + v(1, 1) * sx) * sy;
}

// Returns the height picture (values 0..1) of the snow, one number per pixel
export function snowHeights(style) {
  const h = new Float32Array(SIZE * SIZE);
  const octaves = [[8, 1], [16, 0.55], [32, 0.28], [64, 0.14]];     // [cells across, weight]
  let total = 0;
  for (const [, w] of octaves) total += w;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      let sum = 0;
      octaves.forEach(([n, w], i) => {
        const nx = Math.max(2, Math.round(n / style.stretch));     // fewer cells along x = longer lumps (wind)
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
  const scale = relief / Math.sqrt(sum / (SIZE * SIZE));       // so the average tilt is exactly `relief`
  const data = new Uint8ClampedArray(SIZE * SIZE * 4);
  for (let k = 0; k < SIZE * SIZE; k++) {
    const nx = -gx[k] * scale, ny = gy[k] * scale;              // (sign only decides which way lumps look lit)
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
  for (let i = 0; i < style.sparkle; i++) g.fillRect(Math.floor(rng() * SIZE), Math.floor(rng() * SIZE), 1, 1);   // tiny glints
}

export function paintGround(canvas, style) {
  if (style.kind === 'ripples') return paintRipples(canvas, style);   // STEP G12 NEW
  if (style.kind === 'snow') return paintSnow(canvas, style);         // STEP G12 NEW
  const g = canvas.getContext('2d');
  const rng = mulberry32(21);
  g.fillStyle = 'rgb(205,205,205)';
  g.fillRect(0, 0, SIZE, SIZE);

  // draw a shape, repeated across the edges, so the picture tiles without seams
  const wrapped = (x, y, reach, draw) => {
    for (const dx of [-SIZE, 0, SIZE]) {
      for (const dy of [-SIZE, 0, SIZE]) {
        if (x + dx > -reach && x + dx < SIZE + reach && y + dy > -reach && y + dy < SIZE + reach) draw(x + dx, y + dy);
      }
    }
  };

  // soft round blotches first: gentle light and dark variation about half a metre wide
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
    const grey = rng() < 0.5 ? 60 : 255;                 // half shadows, half highlights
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

// Returns { map, boost } for a biome. boost keeps the average brightness the same as before.
export function groundTexture(biomeName) {
  const styles = CONFIG.groundTexture.styles;
  if (styles[biomeName] === null) return { map: null, normalMap: null, boost: 1 };   // no detail picture
  const name = styles[biomeName] ? biomeName : 'forest';
  if (!cache.has(name)) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    paintGround(canvas, CONFIG.groundTexture.styles[name]);

    const data = canvas.getContext('2d').getImageData(0, 0, SIZE, SIZE).data;
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) sum += data[i];
    const average = sum / (data.length / 4);

    const style = CONFIG.groundTexture.styles[name];
    const repeat = CONFIG.chunk.size / (style.tile ?? CONFIG.groundTexture.tile);   // whole number = no seam between chunks
    const prepare = (texture) => {
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(repeat, repeat);
      texture.anisotropy = 8;                                       // stays clear at a flat viewing angle
      return texture;
    };
    const map = prepare(new THREE.CanvasTexture(canvas));

    // STEP G14 NEW: a normal map gives the surface soft lumps that the low sun can light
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