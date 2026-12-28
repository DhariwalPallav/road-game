// STEP M1 CHANGED (whole file): the car is now a 3D model (see carModel.js)
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { pose } from './world/roll.js';
import { loadCarModel, env } from './carModel.js';

const LENGTH = 4.6, WIDTH = 1.9, WHEEL_R = 0.34;
const PLATE = 'LPH 2027';   // STEP M2 NEW: your own made-up number plate

// STEP M2 NEW: each headlamp. Low or high is read from CONFIG.lights.beam.distance (set by the beam button)
const LAMPS = {
  low:  { intensity: 34, distance: 60,  angle: 0.55, aim: 15 },   // STEP M3 CHANGED
  high: { intensity: 52, distance: 120, angle: 0.48, aim: 34 },
};
const LAMP_HEIGHT = 0.8, LAMP_SIDE = 0.65;   // STEP M3: lower, so the light starts near the bumper

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const plateMap = canvasTexture(256, 64, (g) => {
  g.fillStyle = '#f4f4ee'; g.fillRect(0, 0, 256, 64);
  g.strokeStyle = '#222'; g.lineWidth = 5; g.strokeRect(4, 4, 248, 56);
  g.fillStyle = '#151515'; g.font = 'bold 40px system-ui, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(PLATE, 128, 34);
});
const glowMap = canvasTexture(64, 64, (g) => {
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,0.35)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
});

export let latestCar = null;   // STEP G4 NEW: the garage camera looks at this one

export function createCar(type = 'hatchback', opts = {}) {
  const { color = '#d94f3d', wheelScale = 1, spoiler = 'none', rideHeight = 0.05 } = opts;
  const wheelR = WHEEL_R * wheelScale;
  const lift = rideHeight - 0.05 + (wheelR - WHEEL_R);   // how far the body sits above normal

  const car = new THREE.Group();
  latestCar = car;
  car.rotation.order = 'YXZ';   // turn first, then tilt

  // everything you can see goes into "shell", inside "pivot", so a roll turns around the middle
  const middle = 0.75;
  const pivotGroup = new THREE.Group();
  pivotGroup.position.y = middle;
  const shell = new THREE.Group();
  shell.position.y = -middle;
  pivotGroup.add(shell);
  car.add(pivotGroup);
  car.userData.roll = { group: pivotGroup, middle };

  const std = (o) => new THREE.MeshStandardMaterial({ envMap: env, side: THREE.DoubleSide, ...o });
  const lc = CONFIG.lights;
  const mats = {
    paint: std({ color, metalness: 0.45, roughness: 0.3 }),
    glass: std({ color: 0x0f1a24, metalness: 0.6, roughness: 0.05, transparent: true, opacity: 0.45, depthWrite: false }),
    matte: std({ vertexColors: true, metalness: 0.1, roughness: 0.7 }),
    metal: std({ vertexColors: true, metalness: 0.85, roughness: 0.3 }),
    head: std({ color: 0x9aa4b4, emissive: 0xf2f6ff, emissiveIntensity: 0, metalness: 0.9, roughness: 0.08 }),
    drl: std({ color: 0x55606e, emissive: 0xbfd6ff, emissiveIntensity: 0, roughness: 0.2 }),   // STEP M5: thin light strip
    lens: std({ color: 0x8fa3bd, metalness: 0.9, roughness: 0.02, transparent: true, opacity: 0.22, depthWrite: false }),
    tail: std({ color: 0x2a0000, emissive: 0xff0000, emissiveIntensity: 0.25 }),   // STEP M2 CHANGED
    tailhouse: std({ color: 0x3a0505, emissive: 0x660000, emissiveIntensity: 0.15, roughness: 0.15, metalness: 0.4 }),
    smoke: std({ color: 0x1a0606, roughness: 0.05, metalness: 0.5, transparent: true, opacity: 0.3, depthWrite: false }),
    plate: new THREE.MeshStandardMaterial({ map: plateMap, roughness: 0.5 }),
    caliper: std({ vertexColors: true, metalness: 0.5, roughness: 0.4 }),
    rim: std({ vertexColors: true, metalness: 0.85, roughness: 0.3 }),
  };
  // STEP G2 CHANGED: the garage choices. An empty value means "as the model came"
  const pick = (value, normal) => (value === '' || value === undefined ? normal : value);
  mats.paint.metalness = pick(opts.paintMetal, 0.45);
  mats.paint.roughness = pick(opts.paintRough, 0.3);
  mats.glass.color.set(pick(opts.glassColor, '#0f1a24'));
  mats.glass.opacity = pick(opts.glassOpacity, 0.45);
  mats.glass.metalness = pick(opts.glassMetal, 0.6);
  mats.glass.roughness = pick(opts.glassRough, 0.05);
  mats.rim.metalness = pick(opts.rimMetal, 0.85);
  mats.rim.roughness = pick(opts.rimRough, 0.3);
  for (const [mat, choice] of [[mats.rim, opts.rimColor], [mats.caliper, opts.caliperColor]]) {
    if (choice) { mat.vertexColors = false; mat.color.set(choice); }
  }
  // roof and spoiler: the carbon picture stays until a colour is chosen
  const carbonLike = (part, key) => std({
    map: opts[`${key}Color`] ? null : part.source.map,
    color: pick(opts[`${key}Color`], part.source.color),
    metalness: pick(opts[`${key}Metal`], 0.4),
    roughness: pick(opts[`${key}Rough`], 0.5),
  });
  car.userData.headMat = mats.head;
  car.userData.tailMat = mats.tail;
  car.userData.mats = mats;

  const meshFor = (part) => {
    const name = part.kind;
    if (!mats[name]) {   // STEP G2 CHANGED
      mats[name] = name === 'wing' ? carbonLike(part, 'spoiler')
        : name === 'roof' ? carbonLike(part, 'roof')
        : std({ map: part.source.map, color: part.source.color, roughness: 0.5 });
    }
    const mesh = new THREE.Mesh(part.geo, mats[name]);
    mesh.userData.shared = true;   // the shape is shared by every car: never dispose it
    mesh.onBeforeRender = (renderer, scene) => {   // dimmer reflections at night
      const c = scene.fog?.color;
      const garage = document.getElementById('menu')?.dataset.view === 'garage';
      showroom.intensity = garage ? 1.6 : 0;
      if (c) mats[name].envMapIntensity = garage ? 1.2 : 0.12 + Math.min(1, (c.r + c.g + c.b) / 1.2) * 0.88;
    };
    return mesh;
  };

  // STEP M2 CHANGED: two headlights, each pointing a little outward
  car.userData.beams = [-1, 1].map((side) => {
    const light = new THREE.SpotLight(0xfff1d6, 0, 60, 0.46, 1, 0.5);   // last number: how fast light fades
    light.position.set(side * LAMP_SIDE, LAMP_HEIGHT, -LENGTH / 2);
    const target = new THREE.Object3D();
    light.target = target;
    car.add(light, target);
    return { light, target, side };
  });

  // STEP M2 NEW: soft glow around the lamps
  const glow = (name, colour, x, y, z, size) => {
    mats[name] ??= new THREE.SpriteMaterial({ map: glowMap, color: colour, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false });
    const sprite = new THREE.Sprite(mats[name]);
    sprite.position.set(x, y + lift, z);
    sprite.scale.set(size, size * 0.6, 1);
    shell.add(sprite);
  };
  // STEP G4 NEW: a soft showroom light, only used in the garage (kept in the scene, so nothing recompiles)
  const showroom = new THREE.HemisphereLight(0xffffff, 0x445066, 0);
  car.add(showroom);
  car.userData.showroom = showroom;

  for (const side of [-1, 1]) {
    glow('headCore', 0xffffff, side * 0.64, 0.65, -2.3, 0.14);
    glow('tailGlow', 0xff1500, side * 0.66, 0.87, 2.46, 0.75);
    glow('headGlow', 0xcfe0ff, side * 0.62, 0.65, -2.2, 0.55);
  }

  car.userData.wheels = [];        // the groups that SPIN
  car.userData.frontPivots = [];   // the groups that STEER
  car.userData.wheelRadius = wheelR;
  car.userData.length = LENGTH;
  car.userData.width = WIDTH;

  // The model arrives a moment later; the car object works before that
  loadCarModel().then((model) => {
    const body = new THREE.Group();
    body.rotation.y = Math.PI;     // the model faces +z, our cars face -z
    body.position.y = lift;
    for (const part of model.body) {
      if (part.kind === 'wing' && spoiler === 'none') continue;
      const mesh = meshFor(part);
      if (part.kind === 'wing' && spoiler === 'large') mesh.position.y = 0.08;
      body.add(mesh);
    }
    // STEP M2 NEW: our own number plates, front and back
    for (const { side, box } of model.plates) {
      const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(size.x, Math.max(size.y, 0.11)), mats.plate);
      plate.position.set(mid.x, mid.y, (side > 0 ? box.max.z : box.min.z) + side * 0.004);
      if (side < 0) plate.rotation.y = Math.PI;
      body.add(plate);
    }
    shell.add(body);

    // STEP M2 NEW: steering wheel. car position -> flip -> column tilt -> spin
    if (model.steering) {
      const s = model.steering;
      const holder = new THREE.Group();
      holder.position.set(-s.position.x, s.position.y + lift, -s.position.z);
      holder.rotation.y = Math.PI;
      const tilt = new THREE.Group();
      tilt.quaternion.copy(s.turn);
      const spin = new THREE.Group();
      for (const part of s.parts) spin.add(meshFor(part));
      tilt.add(spin);
      holder.add(tilt);
      shell.add(holder);
      car.userData.steering = spin;
    }

    for (const w of model.wheels) {
      const pivot = new THREE.Group();
      pivot.position.set(-w.position.x, wheelR, -w.position.z);
      const spin = new THREE.Group();
      const holder = new THREE.Group();
      holder.rotation.y = Math.PI;
      const tyre = new THREE.Group();
      tyre.quaternion.copy(w.turn);
      tyre.scale.setScalar(wheelScale);
      for (const part of w.parts) tyre.add(meshFor(part));
      holder.add(tyre);
      spin.add(holder);
      pivot.add(spin);
      shell.add(pivot);
      car.userData.wheels.push(spin);
      if (w.name.startsWith('Wheel_F')) car.userData.frontPivots.push(pivot);
    }
  }).catch((error) => console.error('Car model did not load:', error));
  return car;
}

// Set lamp brightness and the beam. Cheap: only a few numbers change per frame.
export function setCarLights(car, headOn, braking) {
  const { group, middle } = car.userData.roll;   // the roll pose is applied here too
  group.rotation.z = pose.angle;
  group.position.y = middle + pose.lift;

  const lc = CONFIG.lights;
  const m = car.userData.mats;
  car.userData.headMat.emissiveIntensity = headOn ? 3.5 : 0;   // STEP M5 CHANGED
  m.drl.emissiveIntensity = headOn ? 1.1 : 0;
  // STEP M2 CHANGED: softer values keep the tail lamps deep red
  car.userData.tailMat.emissiveIntensity = braking ? 2.6 : (headOn ? 0.9 : 0.25);
  m.tailhouse.emissiveIntensity = braking ? 1.2 : (headOn ? 0.5 : 0.15);
  m.tailGlow.opacity = braking ? 0.85 : (headOn ? 0.3 : 0);
  m.headGlow.opacity = headOn ? 0.1 : 0;
  m.headCore.opacity = 0;   // the real bulbs are enough

  const high = lc.beam.distance > 100;
  const lamp = high ? LAMPS.high : LAMPS.low;
  for (const { light, target, side } of car.userData.beams) {
    // STEP M4 CHANGED: snow reflects far more, so it gets less light
    light.intensity = headOn ? lamp.intensity * (CONFIG.biome?.current === 'snow' ? 0.3 : 0.85) : 0;
    light.distance = lamp.distance;
    light.angle = lamp.angle;
    target.position.set(side * (LAMP_SIDE + lamp.aim * 0.06), 0, -lamp.aim);
  }

  // STEP M2 NEW: the steering wheel follows the front wheels
  const front = car.userData.frontPivots[0];
  if (car.userData.steering && front) car.userData.steering.rotation.z = -front.rotation.y * 4;
}

// Frees this car's materials. The shapes stay, because the next car uses them again.
export function disposeCar(car) {
  car.traverse((o) => { if (o.isMesh && !o.userData.shared) o.geometry.dispose(); });   // STEP G1 NEW: number plates
  Object.values(car.userData.mats).forEach((m) => m.dispose());
}