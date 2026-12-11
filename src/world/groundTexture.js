import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { mulberry32 } from './noise.js';

// STEP G10 NEW: small grey pictures that repeat over the ground. Painted in code, no download.
// Grey only: the vertex colours still decide the colour.
const SIZE = 256;
const cache = new Map();

export function paintGround(canvas, style) {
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
  const name = CONFIG.groundTexture.styles[biomeName] ? biomeName : 'forest';
  if (!cache.has(name)) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    paintGround(canvas, CONFIG.groundTexture.styles[name]);

    const data = canvas.getContext('2d').getImageData(0, 0, SIZE, SIZE).data;
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) sum += data[i];
    const average = sum / (data.length / 4);

    const map = new THREE.CanvasTexture(canvas);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    const repeat = CONFIG.chunk.size / CONFIG.groundTexture.tile;   // whole number = no seam between chunks
    map.repeat.set(repeat, repeat);
    map.anisotropy = 8;                                             // stays clear at a flat viewing angle
    cache.set(name, { map, boost: 255 / average });
  }
  return cache.get(name);
}