// STEP C7: all camera numbers for the one-pivot camera.
export const ZOOM = {
  distance: 6.1,      // metres from the pivot at zoom 1
  min: 0.65,          // closest (about 4 m)
  max: 12,            // farthest (about 73 m)
  wheelSpeed: 0.0015, // zoom change per wheel pixel
  pinchBoost: 8,      // trackpad pinch sends tiny numbers, so multiply them
  damping: 12,        // higher = reaches the new zoom faster
  trail: 0.1,         // extra metres of distance per m/s of speed
};

// Angles are in radians (1 radian is about 57 degrees)
export const ORBIT = {
  pivotHeight: 1.8,   // the point we circle and look at: metres above the car's base
  startAngle: 0.17,   // how far above the pivot the camera starts
  lowest: -0.2,       // below the pivot, to look up at the sky
  highest: 1.54,      // almost straight down on the roof
  minHeight: 0.6,     // metres above the ground, never lower
  speed: 0.006,       // finger: radians per pixel dragged
  mouseSpeed: 0.003,  // mouse and trackpad
  damping: 20,        // higher = more direct, lower = more floaty
};

// STEP C9 NEW: one entry per view
export const VIEWS = {
  near:   { zoom: 1 },     // outside, close
  far:    { zoom: 2 },     // outside, farther back
  // Fixed views: y = height above the car's base, z = metres from its middle (negative = front),
  // drop = how far the camera looks down over 10 m
  bonnet: { y: 1.42, z: -0.6, drop: 0.6 },
  road:   { y: 0.8,  z: -2.0, drop: 0.5 },  // just ahead of the front bumper, so no car in view
};