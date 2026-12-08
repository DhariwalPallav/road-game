// Debug-only top-down map of the new road, with sliders, a hover test and a benchmark.
// Created only with ?debug.
import GUI from 'lil-gui';
import { CONFIG } from './config.js';
import {
  resetRoadCurve, roadPoint, nearestRoad, nearestRoadSlow, tightestRadius, ROAD_QUERY_RANGE,
} from './world/roadCurve.js';

const W = 260, H = 520;
const SCALE = 0.26;   // pixels per metre: the canvas shows about 2000 m of road
const SHOW = 2000;    // metres of road to draw
const ox = W / 2, oy = H - 60;   // screen position of world (0, 0), the start line

export function createRoadMap() {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  // R2 CHANGED: the map now receives the mouse (hover test), so no pointer-events:none
  canvas.style.cssText =
    'position:fixed;left:12px;top:12px;z-index:1000;cursor:crosshair;' +
    'border:1px solid #567;border-radius:6px;';
  document.body.append(canvas);
  const g = canvas.getContext('2d');
  const p = { x: 0, z: 0, theta: 0 };
  const hit = { s: 0, dist: Infinity, x: 0, z: 0, theta: 0, offset: 0 };
  let mouse = null;   // { px, py } while the pointer is over the map

  function drawRoad() {
    g.fillStyle = '#0b1220';
    g.fillRect(0, 0, W, H);

    g.strokeStyle = '#7dd3fc';
    g.lineWidth = 2;
    g.beginPath();
    const first = -CONFIG.roadCurve.lead;
    for (let s = first; s <= SHOW; s += 4) {
      roadPoint(s, p);
      const px = ox + p.x * SCALE;
      const py = oy + p.z * SCALE;   // z is negative ahead, so "ahead" is up the screen
      if (s === first) g.moveTo(px, py); else g.lineTo(px, py);
    }
    g.stroke();

    g.font = '10px sans-serif';
    for (let s = 0; s <= SHOW; s += 500) {   // a dot every 500 m
      roadPoint(s, p);
      const px = ox + p.x * SCALE, py = oy + p.z * SCALE;
      g.fillStyle = s === 0 ? '#4ade80' : '#e2e8f0';
      g.beginPath();
      g.arc(px, py, 3, 0, Math.PI * 2);
      g.fill();
      g.fillText(s === 0 ? 'start' : s + ' m', px + 6, py + 3);
    }

    // R2 NEW: how tight is the sharpest bend?
    const r = tightestRadius(SHOW);
    g.fillStyle = '#e2e8f0';
    g.fillText('tightest bend: ' + (r > 999 ? 'none' : 'R = ' + Math.round(r) + ' m'), 6, 14);
  }

  // R2 NEW: ask the road query about the point under the mouse and show the answer
  function drawHover() {
    if (!mouse) return;
    const x = (mouse.px - ox) / SCALE;
    const z = (mouse.py - oy) / SCALE;
    nearestRoad(x, z, hit);

    g.fillStyle = '#fbbf24';
    g.strokeStyle = '#fbbf24';
    g.lineWidth = 1;
    g.beginPath();
    g.arc(mouse.px, mouse.py, 3, 0, Math.PI * 2);
    g.fill();

    let text;
    if (hit.dist === Infinity) {
      text = 'no road within ' + ROAD_QUERY_RANGE + ' m';
    } else {
      g.beginPath();
      g.moveTo(mouse.px, mouse.py);
      g.lineTo(ox + hit.x * SCALE, oy + hit.z * SCALE);
      g.stroke();
      text = hit.dist.toFixed(1) + ' m ' + (hit.offset >= 0 ? 'left' : 'right') +
             ' of road, s = ' + hit.s.toFixed(0) + ' m';
    }
    g.font = '10px sans-serif';
    g.fillText(text, 6, H - 8);
  }

  function draw() { drawRoad(); drawHover(); }

  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse = { px: e.clientX - r.left, py: e.clientY - r.top };
    draw();
  });
  canvas.addEventListener('pointerleave', () => { mouse = null; draw(); });

  // R2 NEW: speed and correctness test. 50,000 random points, timed, then 2,000 of them
  // checked against the slow reference that scans every sample.
  const bench = { result: 'press run' };
  function runBenchmark() {
    const N = 50000;
    const pts = new Float64Array(N * 2);
    for (let i = 0; i < N; i++) {
      roadPoint(Math.random() * 1800, p);                  // a random spot on the road ...
      pts[2 * i] = p.x + (Math.random() * 90 - 45);        // ... moved up to 45 m sideways
      pts[2 * i + 1] = p.z + (Math.random() * 90 - 45);
    }

    const t0 = performance.now();
    let near = 0;
    for (let i = 0; i < N; i++) {
      nearestRoad(pts[2 * i], pts[2 * i + 1], hit);
      if (hit.dist < Infinity) near++;
    }
    const ms = performance.now() - t0;

    let bad = 0, worst = 0;
    const slow = { s: 0, dist: Infinity, x: 0, z: 0, theta: 0, offset: 0 };
    for (let i = 0; i < 2000; i++) {
      const x = pts[2 * i], z = pts[2 * i + 1];
      nearestRoad(x, z, hit);
      nearestRoadSlow(x, z, slow);
      if (slow.dist <= ROAD_QUERY_RANGE - 2) {             // only inside the guaranteed range
        const diff = Math.abs(slow.dist - hit.dist);
        if (!(diff < 1e-6)) bad++;                         // also catches Infinity and NaN
        else worst = Math.max(worst, diff);
      }
    }
    bench.result = ms.toFixed(0) + ' ms, ' + bad + ' bad';
    console.log(N + ' queries in ' + ms.toFixed(1) + ' ms (' + (ms / N * 1000).toFixed(2) +
                ' microseconds each), ' + near + ' were near the road; ' +
                bad + ' mismatches against brute force in 2000 checks');
  }

  // Its own small slider panel, under the map, on the left
  const gui = new GUI({ title: 'Road curve' });
  gui.domElement.style.right = 'auto';
  gui.domElement.style.left = '12px';
  gui.domElement.style.top = (H + 24) + 'px';
  const c = CONFIG.roadCurve;
  const redraw = () => { resetRoadCurve(); draw(); };
  gui.add(c, 'windiness', 0, 1).onChange(redraw);
  gui.add(c, 'maxCurv', 0.005, 0.05).onChange(redraw);     // R2 CHANGED: max 0.03 -> 0.05
  gui.add(c, 'deadZone', 0, 0.8).onChange(redraw);
  gui.add(c, 'pull', 0, 0.01).onChange(redraw);
  gui.add(c.noise, 'frequency', 0.001, 0.015).onChange(redraw);
  gui.add(c, 'offset', 0, 10000, 1).name('variation').onChange(redraw);
  gui.add({ run: runBenchmark }, 'run').name('benchmark');
  gui.add(bench, 'result').listen().disable();

  draw();
}