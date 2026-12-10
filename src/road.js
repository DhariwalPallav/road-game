import * as THREE from 'three';
import { CONFIG } from './config.js';
import { roadPoint } from './world/roadCurve.js';
import { heightAt } from './world/chunks.js';

// STEP G4 NEW: draw the road picture once. Across = road width, along = one dash period.
function makeRoadTexture() {
  const m = CONFIG.roadMarks;
  const W = 256, H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  const pxPerM = W / CONFIG.road.width;               // pixels per metre across the road
  const pxAlong = H / m.period;                       // pixels per metre along the road

  g.fillStyle = m.asphalt;                            // base asphalt colour
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 7000; i++) {                    // fine grain: random light and dark specks
    const v = Math.random() < 0.5 ? 0 : 255;
    g.fillStyle = `rgba(${v},${v},${v},${0.03 + Math.random() * 0.05})`;
    g.fillRect(Math.random() * W, Math.random() * H, 1 + Math.random() * 1.5, 1 + Math.random() * 1.5);
  }

  const lw = m.lineWidth * pxPerM;
  g.fillStyle = m.edgeColor;                          // solid line near each edge
  g.fillRect(m.edgeInset * pxPerM, 0, lw, H);
  g.fillRect(W - m.edgeInset * pxPerM - lw, 0, lw, H);
  g.fillStyle = m.centreColor;                        // dashed centre line: one dash per period
  g.fillRect(W / 2 - lw / 2, 0, lw, m.dash * pxAlong);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapT = THREE.RepeatWrapping;                   // repeat along the road
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;                                 // keeps thin lines sharp at a flat angle (clamped by the GPU)
  return tex;
}

const material = new THREE.MeshStandardMaterial({
  color: 0xffffff,                                    // STEP G4 CHANGED: the colour now comes from the texture
  map: makeRoadTexture(),                             // STEP G4 NEW
  side: THREE.DoubleSide,   // visible from both sides, so a wrong triangle direction can't hide it
});

const p = { x: 0, z: 0, theta: 0 };   // scratch object, reused for every vertex

// Builds one piece of road covering arc lengths [index * segmentLength, (index + 1) * segmentLength]
function buildSegment(index) {
  const { segmentLength, width, step, lift, sink } = CONFIG.road;
  const { depth } = CONFIG.roadEdge;
  const period = CONFIG.roadMarks.period;                  // STEP G4 NEW
  const drop = lift + sink + depth;                        // wall height, from road top to below the dip
  const steps = Math.round(segmentLength / step);
  const half = width / 2;
  const positions = [];
  const uvs = [];                                          // STEP G4 NEW
  const indices = [];

  // Part 1: the road surface. Vertices 0 .. 2*steps+1 (left = 2j, right = 2j+1)
  for (let j = 0; j <= steps; j++) {
    const s = index * segmentLength + j * step;
    roadPoint(s, p);

    // forward = (-sin t, -cos t), so the road's RIGHT is (cos t, -sin t)
    const cosT = Math.cos(p.theta), sinT = Math.sin(p.theta);
    const lx = p.x - cosT * half, lz = p.z + sinT * half;   // left vertex
    const rx = p.x + cosT * half, rz = p.z - sinT * half;   // right vertex

    // each edge vertex gets the terrain height at ITS OWN position
    positions.push(lx, heightAt(lx, lz) + lift, lz);
    positions.push(rx, heightAt(rx, rz) + lift, rz);

    const v = s / period;                                  // STEP G4 NEW: distance along the road, in periods
    uvs.push(0, v, 1, v);                                  // left edge u = 0, right edge u = 1
  }

  for (let j = 0; j < steps; j++) {
    const a = 2 * j, b = 2 * j + 1, c = 2 * j + 2, d = 2 * j + 3;
    indices.push(a, b, c, b, d, c);                    // two triangles = one quad
  }

  // Part 2: the side walls. Per step 4 new vertices:
  // base + 4j = left top, +1 = left bottom, +2 = right top, +3 = right bottom
  const base = 2 * (steps + 1);
  for (let j = 0; j <= steps; j++) {
    const k = 2 * j;                                   // the ribbon vertex pair of this step
    const ly = positions[3 * k + 1], ry = positions[3 * (k + 1) + 1];
    positions.push(positions[3 * k], ly, positions[3 * k + 2]);                 // left top
    positions.push(positions[3 * k], ly - drop, positions[3 * k + 2]);          // left bottom
    positions.push(positions[3 * (k + 1)], ry, positions[3 * (k + 1) + 2]);     // right top
    positions.push(positions[3 * (k + 1)], ry - drop, positions[3 * (k + 1) + 2]); // right bottom
    const v = (index * segmentLength + j * step) / period;   // STEP G4 NEW: same v as the ribbon
    uvs.push(0, v, 0, v, 1, v, 1, v);                        // walls use the plain asphalt at the very edge
  }
  for (let j = 0; j < steps; j++) {
    for (let side = 0; side < 2; side++) {             // 0 = left wall, 1 = right wall
      const a = base + 4 * j + 2 * side;
      const c = base + 4 * (j + 1) + 2 * side;
      indices.push(a, a + 1, c, a + 1, c + 1, c);      // one quad = two triangles
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));   // STEP G4 NEW
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

// update() takes the car's distance ALONG THE ROAD (s), not its z.
export function createRoad(scene) {
  const segments = new Map();   // segment index -> mesh
  let lastIndex = null;

  function update(s) {
    const { segmentLength, segmentsBehind, segmentCount } = CONFIG.road;
    const index = Math.floor(s / segmentLength);       // which segment is the car on?
    if (index === lastIndex) return;
    lastIndex = index;

    const first = index - segmentsBehind;
    const last = first + segmentCount - 1;

    for (let i = first; i <= last; i++) {
      if (!segments.has(i)) {
        const mesh = new THREE.Mesh(buildSegment(i), material);
        scene.add(mesh);
        segments.set(i, mesh);
      }
    }
    for (const [i, mesh] of segments) {
      if (i < first || i > last) {
        scene.remove(mesh);
        mesh.geometry.dispose();
        segments.delete(i);
      }
    }
  }

  // STEP R5 NEW: throw away every piece and rebuild around distance s (after a NEW ROAD)
  function reset(s = 0) {
    for (const mesh of segments.values()) {
      scene.remove(mesh);
      mesh.geometry.dispose();       // the material is shared, so it stays
    }
    segments.clear();
    lastIndex = null;                // forget the old position, or update() would skip the rebuild
    update(s);
  }

  update(0);
  return { update, reset };
}