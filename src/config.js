// All tunable numbers live here.
export const CONFIG = {
  cubeSpinSpeed: 0.6, // radians per second (matches old 0.01/frame at 60 FPS)
  maxDt: 0.05,        // seconds; caps the time step after tab switches or lag
  moveSpeed: 8,       // units per second (temporary, for the input test)
  skyColor: 0xbfd8e8,    // also used as fog color so the horizon blends
  groundColor: 0x6a9955,
  fogNear: 30,           // fog starts here (world units)
  fogFar: 200,           // fully fogged here

  camOffsetX: 0,     // camera position relative to the car (in the car's own frame)
  camOffsetY: 2,
  camOffsetZ: 6,
  camDamping: 5,     // higher = stiffer follow, lower = floatier
  camYawDamping: 3,  // NEW: how fast the camera swings behind a turning car (lower = lazier)
  camClearance: 2.5,   // desired camera height above the ground (metres)
  camSafeY: 0.6,       // hard minimum above the ground, last-resort clamp
  camLookAhead: 8,     // camera looks this many metres ahead of the car

  fovBase: 60,       // degrees at standstill
  fovBoost: 15,      // extra degrees at top speed
  fovSpeedMax: 8,    // speed at which the full boost applies (matches moveSpeed for now)

  noise: { seed: 1, frequency: 0.01, octaves: 4, lacunarity: 2, gain: 0.45 },
  roadNoise: { frequency: 0.01, octaves: 2, lacunarity: 2, gain: 0.3 },

  patch: { size: 100, segments: 64, heightScale: 30, x: 70, z: -60 },

  chunk: { size: 64, segments: 32, heightScale: 22, viewRadius: 3, flatShading: false, perFrame: 1 },   // STEP G7 CHANGED: false = smooth ground

  road: { width: 8, segmentLength: 40, segmentCount: 8, segmentsBehind: 2, y: -0.48, amplitude: 40, freqMul: 0.25, curveStep: 2, flatWidth: 8, blendWidth: 24, step: 2, lift: 0.03, sink: 0.05, smoothLength: 100, smoothStep: 5 },

  roadEdge: { depth: 0.1 },   // STEP G2 NEW (replaces roadCurb): how far the road side wall goes below the terrain dip

  roadShoulder: { width: 6, color: 0x6e665c, strength: 0.75, darken: 0.8, gravelMix: 0.3 },   // STEP G3 CHANGED: darken = local ground colour times this; gravelMix = how much gravel colour is added (0..1)

  roadMarks: { period: 10, dash: 4, lineWidth: 0.15, edgeInset: 0.35, edgeColor: '#ffffff', centreColor: '#ffffff', asphalt: '#3d3d45' },   // STEP G4 NEW: metres. period = one dash + gap; edgeInset = line distance from the road edge. For yellow centre: centreColor '#f2c200'

  offRoad: { blend: 0.6, rate: 10, slower: 0.25, topLoss: 0.1 },   // STEP G5 CHANGED: slower = share of acceleration lost on grass (time to full speed becomes 1/(1-slower) times longer); topLoss = share of top speed lost on grass

  // The new heading-integrated road
  roadCurve: {
    windiness: 1,         // 0 = dead straight, 1 = full-strength bends
    maxCurv: 0.03,        // sharpest possible bend in 1/metres (0.03 = radius 33 m)
    deadZone: 0.0232,     // noise below this gives straight stretches. Try 0.15 to 0.3.
    pull: 0.00299,        // pulls the heading back toward "forward" (1/metres)
    step: 2,              // metres between samples
    lead: 200,            // metres of straight road behind the start line
    offset: 2625,         // shifts the noise: a different offset gives a different road
    ahead: 800,           // the game keeps this many metres of road generated ahead of the car
    noise: { frequency: 0.003814, octaves: 2, lacunarity: 2, gain: 0.4 },
        // STEP R6 NEW: bends that steer away from steep side slopes
    slope: {
      look: 30,    // metres ahead where we sample the hills
      side: 12,    // metres to the left and right of that point
      gain: 0.3,   // bend added per unit of cross slope (0 = off, road is exactly as before)
    },
        // STEP R8 NEW: bend away from earlier parts of the road
        // STEP R9 NEW (replaces avoid): rewind and retry when the road comes near an earlier part
    noCross: {
      minDist: 60,    // a new sample closer than this to an old part triggers a rewind
      gap: 250,       // parts less than this many metres behind along the road do not count
      back: 300,      // metres of road thrown away and regenerated on a rewind
      margin: 500,    // road is generated this far beyond what is asked (must be > back)
      maxRewinds: 200, // safety stop so a bad seed can never loop forever
    },
  },

    // STEP R5 NEW: road style presets (the menu will pick one of these)
  roadStyles: {
    straight: { windiness: 0,    deadZone: 0.2 },
    gentle:   { windiness: 0.45, deadZone: 0.2 },
    winding:  { windiness: 1,    deadZone: 0.2 },
  },

  vehicle: {
    accel: 12,          // m/s² added by full throttle
    brakePower: 40,     // m/s² removed by full brake
    drag: 0.4,          // fraction of speed lost per second
    reverseAccel: 8,    // m/s² when reversing
    maxReverse: 8,      // top reverse speed (m/s)
    wheelBase: 2.6,     // NEW: metres between front and rear axle
    steerLow: 0.6,      // NEW: max wheel angle (radians) at standstill (~34°)
    steerHigh: 0.12,    // NEW: max wheel angle at high speed (~7°)
    steerFalloffSpeed: 25, // NEW: speed (m/s) at which the angle reaches steerHigh
    steerRate: 6,       // NEW: how fast wheels move to the target angle
    pitchSmooth: 8,     // NEW: replaces turnSmooth, used for body tilt
    handbrakePower: 25,     // m/s² removed by the handbrake (weaker than brakePower)
    handbrakeTurnBoost: 1.6, // yaw-rate multiplier while held (1 = no effect)
  },

  // Lamp glow strengths (emissiveIntensity values), tuned by you with the sliders
  lights: {
    headOn: 1.15,
    tailIdle: 0.1,  // tail lamps, lights off (barely visible)
    tailOn: 1.56,
    brake: 7.3,
    autoDarkness: 0.5,  // AUTO mode switches the beams on above this darkness (0 day .. 1 night)
    beam: {
      intensity: 500,  // candela; light falls off with distance squared
      distance: 70,    // metres where the beam fades to nothing
      angle: 0.55,     // half-width of the cone in radians (about 31 degrees)
      penumbra: 0.5,   // 0 = hard edge, 1 = fully soft edge
      aim: 25,         // metres ahead where the beam points (at ground level)
    },
  },

  garage: {
  color: '#d94f3d',
  wheelScale: 1,       // 1 = normal wheels
  spoiler: 'none',     // 'none' | 'small' | 'large'
  rideHeight: 0.05,    // metres the body sits above the wheel line
  },

  time: { 
    start: 0.35, 
    dayLength: 600,
    duskLight: 0.9,     // STEP G6 NEW: soft fill light at sunrise and sunset (was 0.35)
  },

  // STEP B1 CHANGED: one fixed biome for the whole world (replaces biomeNoise and the old blend)
  biome: {
    current: 'forest',   // 'forest' | 'desert' | 'snow'
  },

  // STEP B1 NEW: one preset per biome. treeDensity + rockDensity must stay at 1 or less.
  biomes: {
    forest: { ground: 0x5f8f4e, patch: 0x7c9a4a, crown: 0x2f6b3a, treeDensity: 0.7,  rockDensity: 0,    grass: 0.95, bush: 1,    flowers: true },
    desert: { ground: 0xd9b26f, patch: 0xbd8a52, streak: 0.08, crown: 0x2f6b3a, treeDensity: 0,    rockDensity: 0.025, grass: 0,    bush: 0.2,  flowers: false },
    snow:   { ground: 0xdde6ee, patch: 0xbccbe2, streak: 0, cap: 0xf4f8fc, shadow: 0xcfdcff, crown: 0x7fa396, treeDensity: 0.45, rockDensity: 0.008, grass: 0,    bush: 0.15, flowers: false },
  },

  // STEP G10 NEW: fine detail on the ground. count = strokes per tile, length/width in pixels,
  // contrast = how strong (0..1). One tile of 256 pixels covers `tile` metres.
  groundTexture: {
    tile: 4,          // keep 64 divided by this a whole number (2, 4, 8)
    styles: {
      forest: { count: 3200, length: 7, width: 1.5, contrast: 0.3, blotches: 70, blotchSize: 20 },
      // STEP G12 CHANGED: kind 'ripples' = wind ripples, 'snow' = soft drifts and glints (all very gentle)
      desert: { kind: 'ripples', ripples: 10, warp: 0.35, contrast: 0.1,  grain: 0.05 },
      // snow: relief = how lumpy (average tilt, 0.15 is about 8 degrees); stretch = lumps longer along the wind; tile in metres
      snow:   { kind: 'snow',    contrast: 0.05, grain: 0.05, sparkle: 70, relief: 0.12, stretch: 1, tile: 8 },
    },
  },

  // STEP G12 NEW: wind streaks (desert and snow). angle = wind direction (radians);
  // along/across = how stretched: smaller number = longer streaks
  groundStreak: { angle: 0.5, along: 0.02, across: 0.15 },

  // STEP G6 NEW: colour patches on the ground
  groundPatch: {
    large: { frequency: 0.012, octaves: 3, lacunarity: 2, gain: 0.5 },   // patches tens of metres wide
    fine:  { frequency: 0.11,  octaves: 1, lacunarity: 2, gain: 0.5 },   // speckle a few metres wide
    fineStrength: 0.14,   // 0 = no speckle
  },

  // STEP G9 CHANGED: thick grass and bushes beside the road. Amounts per biome are in `biomes`
  grass: {
    spacing: 1.4,     // metres between clumps (bigger = less grass, faster)
    height: 0.32,     // metres
    tint: 0.95,       // brightness compared with the ground below
    roadClear: 4.7,   // metres from the road centre (road half-width is 4)
    farEdge: 24,      // grass ends this far from the road centre (keep below 30)
    bushFrom: 5.8,    // bushes grow between these two distances
    bushTo: 10,
    bushChance: 0.07, // share of spots in that strip that get a bush
  },

  scenery: {
    spacing: 8,         // metres between candidate spots (smaller = denser, slower)
    roadClear: 10,      // nothing grows closer than this to the road centre
    scaleMin: 0.7,      // STEP B1 CHANGED: densities moved into `biomes`
    scaleMax: 1.5,
  },

  // STEP S1 NEW: sun, moon, stars
  sky: {
    radius: 400,     // metres from the camera (camera sees up to 1000)
    sunSize: 14,
    moonSize: 13,     // STEP S1c CHANGED: bigger, so the craters can be seen
    stars: 600,
    starSize: 2,     // pixels
    forward: -60,    // more negative = sun and moon appear further ahead of you
    // STEP S1b NEW: natural colours and glow
    sunLow: 0xff9a4d,     // disc colour near the horizon
    sunHigh: 0xfff4d6,    // disc colour high in the sky
    lightLow: 0xffb27a,   // sunlight colour near the horizon
    lightHigh: 0xffffff,  // sunlight colour high in the sky
    glowSize: 5,          // glow width = disc radius times this (moon halo stays about the same size)
    sunGlow: 0,           // glow strength 0..1 (0 = crisp disc, no halo)
    moonGlow: 0.25,
    cloudRadius: 340,     // nearer than the sun and moon, so clouds cover them
    cloudScale: 1.6,      // STEP S4 NEW: bigger number = smaller, busier clouds
    cloudOctaves: 5,      // noise layers; use 3 for weak devices
    cloudWind: 0.012,     // how fast clouds move
    duskTint: 0.4,        // STEP G15 NEW: how much sunset sky colour tints the snow shadows (0 = none)
    topDay: 0x4f86d0,     // STEP S4 NEW: colour straight up, by time of day
    topDusk: 0x5d6aa8,
    topNight: 0x050818,
    cloudNight: 0x252d4a, // STEP S3 NEW: cloud colour at night
    overcast: 0x7d8794,   // grey the daytime sky turns toward
  },

  // STEP S2 NEW: what the sky looks like in each weather
  // cover = share of sky with cloud (0..1), veil = sun/moon visibility, stars = star visibility, overcast = how grey the sky turns
  skyWeather: {
    clear: { cover: 0.38, color: 0xffffff, opacity: 0.9,  veil: 1,    stars: 1,    overcast: 0 },
    fog:   { cover: 0.35, color: 0xeeeaea, opacity: 0.5,  veil: 0.9,  stars: 0.4,  overcast: 0 },
    rain:  { cover: 0.95, color: 0x848d9c, opacity: 0.95, veil: 0.15, stars: 0.05, overcast: 0.65 },
    snow:  { cover: 0.75, color: 0xe3e9f2, opacity: 0.85, veil: 0.35, stars: 0.15, overcast: 0.35 },
  },

  // STEP P3 NEW: what each quality level does. viewRadius = chunks on each side of the car
  quality: {
    low:    { pixelRatio: 0.75, viewRadius: 2, grassSpacing: 2.0, fogFar: 125 },
    medium: { pixelRatio: 1.5,  viewRadius: 3, grassSpacing: 1.4, fogFar: Infinity },
    high:   { pixelRatio: 2,    viewRadius: 3, grassSpacing: 1.4, fogFar: Infinity },
  },

  weather: {
    box: 40,            // metres: particles live in a cube this wide around the camera
    maxParticles: 2000,
    types: {
      clear: { fogNear: 30, fogFar: 200, count: 0,    speed: 0,  sway: 0,   size: 0.1,  color: 0xffffff },
      fog:   { fogNear: 5,  fogFar: 70,  count: 0,    speed: 0,  sway: 0,   size: 0.1,  color: 0xffffff },
      rain:  { fogNear: 20, fogFar: 120, count: 1500, speed: 25, sway: 0,   size: 0.12, color: 0xaec6dd },
      snow:  { fogNear: 15, fogFar: 110, count: 1200, speed: 2.5, sway: 0.8, size: 0.25, color: 0xffffff },
    },
  },

  autopilot: {
    maxSpeed: 18,      // default set speed (m/s); after that, Q/E change cruise.target instead
    minSpeed: 8,       // slowest it will go in a bend
    steerGain: 0.6,      // NEW: steering per radian of error (replaces kp and kd)
    lookBase: 10,      // metres ahead to aim at standstill
    lookTime: 1.5,     // extra look-ahead per m/s of speed
    curveK: 80,        // how strongly bends slow the car
    speedGain: 1,      // how hard throttle chases the wanted speed
    drift: 0.6,        // metres of gentle sway inside the lane
    steerTau: 0.2,     // steering smoothing time constant in seconds (0 = off)
    throttleRate: 1.2, // max throttle change per second
    brakeRate: 3,      // max brake change per second
    preview: 2,        // seconds of travel beyond the aim point that the bend check reaches
    cutMax: 1.5,       // STEP R4 NEW: most metres the car may cut across the inside of a bend
    lookMin: 6,        // STEP R4 NEW: shortest look-ahead distance in a bend (metres)
  },

  // Cruise control. The set speed is shared with the autopilot.
  cruise: {
    step: 1.4,      // m/s per Q/E tap (about 5 km/h)
    min: 5,         // lowest set speed (m/s, about 18 km/h)
    max: 28,        // highest set speed (m/s, about 100 km/h); full-throttle top speed is about 30
    gain: 0.5,      // throttle per m/s of speed error (on top of the drag feedforward)
    overspeed: 2,   // m/s above the set speed before cruise brakes gently
  },

  audio: {
    master: 0.5,        // overall volume, 0 to 1
    engineBase: 45,     // engine pitch at standstill (Hz)
    enginePitch: 2.2,   // extra Hz per m/s of speed
    engineVol: 0.12,
    windVol: 0.05,
    windMaxSpeed: 25,   // speed (m/s) at which wind is loudest
  },
};