// STEP T1 NEW: snow or sand lying on the road. Painted in code, no download.
export const ROAD_COVER = {
  // middle = strip between the lanes, lane = between a car's two wheels,
  // track = where tyres roll, edge = roadside. Each is 0 (bare) .. 1 (fully covered)
  snow:   { middle: 0.85, lane: 0.65, track: 0.3, edge: 1, patchy: 0.28, color: 0xdde6ee },
  // STEP T2: desert has a clean road; its sand patches are in roadDrifts.js
};

const hash = (x, y) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
// smooth random value 0..1. It repeats every `rows` cells along the road, so there is no seam.
function noise(x, y, rows) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const v = (i, j) => hash(ix + i, (iy + j) % rows);
  return (v(0, 0) * (1 - sx) + v(1, 0) * sx) * (1 - sy) + (v(0, 1) * (1 - sx) + v(1, 1) * sx) * sy;
}

const mix = (a, b, t) => a + (b - a) * Math.min(1, Math.max(0, t));

// How much cover is at `d` metres from the road centre (the road is 4 m to each side)
function profile(c, d) {
  if (d < 1.2) return mix(c.middle, c.track, (d - 0.35) / 0.65);   // middle strip -> tyre track
  if (d < 2.8) return mix(c.track, c.lane, 1 - Math.abs(d - 2) / 0.6); // between the wheels
  return mix(c.track, c.edge, (d - 3) / 0.8);                      // tyre track -> roadside
}

// g = canvas context that already holds the asphalt and lines
export function paintRoadCover(g, W, H, name, roadWidth) {
  const c = ROAD_COVER[name];
  if (!c) return;   // forest: clean road
  const img = g.getImageData(0, 0, W, H);
  const rgb = [(c.color >> 16) & 255, (c.color >> 8) & 255, c.color & 255];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const d = Math.abs(x / (W - 1) - 0.5) * roadWidth;
      // STEP T2 CHANGED: stretched along the road, so the snow lies in streaks
      const n = 0.5 * noise(x / 10, y / 64, H / 64) + 0.25 * noise(x / 4, y / 16, H / 16) + 0.25 * hash(x, y);
      const a = Math.min(0.95, Math.max(0, profile(c, d) + (n - 0.5) * 2 * c.patchy));
      const k = (y * W + x) * 4;
      for (let i = 0; i < 3; i++) img.data[k + i] = mix(img.data[k + i], rgb[i], a);
    }
  }
  g.putImageData(img, 0, 0);
}