// STEP M1 CHANGED (whole file): the car is now a 3D model (see carModel.js)
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { pose } from './world/roll.js';
import { loadCarModel, env } from './carModel.js';

const LENGTH = 4.6, WIDTH = 1.9, WHEEL_R = 0.34;
const PLATE = 'LPH 2027';   // STEP M2 NEW: your own made-up number plate

const LAMPS = {
  low:  { intensity: 34, distance: 60,  angle: 0.55, aim: 15 },
  high: { intensity: 52, distance: 120, angle: 0.48, aim: 34 },
};
const LAMP_HEIGHT = 0.8, LAMP_SIDE = 0.65;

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

// Soft grounded oval contact shadow under the car (shared geometry)
const shadowMap = canvasTexture(128, 256, (g) => {
  g.save();
  g.translate(64, 128);
  g.scale(1, 2);
  const r = g.createRadialGradient(0, 0, 12, 0, 0, 60);
  r.addColorStop(0, 'rgba(8, 8, 10, 0.92)');
  r.addColorStop(0.55, 'rgba(8, 8, 10, 0.65)');
  r.addColorStop(0.82, 'rgba(8, 8, 10, 0.18)');
  r.addColorStop(1, 'rgba(8, 8, 10, 0)');
  g.fillStyle = r;
  g.fillRect(-64, -64, 128, 128);
  g.restore();
});
const shadowGeo = new THREE.PlaneGeometry(WIDTH * 1.42, LENGTH * 1.24);
shadowGeo.rotateX(-Math.PI / 2);

// STEP D16 NEW: soft red taillight glow cast onto the road behind the car (1 draw call, shared geometry)
const tailPoolMap = canvasTexture(128, 128, (g) => {
  const r = g.createRadialGradient(64, 52, 6, 64, 64, 62);
  r.addColorStop(0, 'rgba(255, 28, 16, 0.80)');
  r.addColorStop(0.45, 'rgba(205, 10, 6, 0.34)');
  r.addColorStop(1, 'rgba(160, 0, 0, 0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
});
const tailPoolGeo = new THREE.PlaneGeometry(WIDTH * 1.7, 3.6);
tailPoolGeo.rotateX(-Math.PI / 2);

export let latestCar = null;

export function createCar(type = 'hatchback', opts = {}) {
  const { color = '#d94f3d', wheelScale = 1, spoiler = 'none', rideHeight = 0.05 } = opts;
  const wheelR = WHEEL_R * wheelScale;
  const lift = rideHeight - 0.05 + (wheelR - WHEEL_R);

  const car = new THREE.Group();
  latestCar = car;
  car.rotation.order = 'YXZ';

  const middle = 0.75;
  const pivotGroup = new THREE.Group();
  pivotGroup.position.y = middle;
  const shell = new THREE.Group();
  shell.position.y = -middle;
  pivotGroup.add(shell);
  car.add(pivotGroup);
  car.userData.roll = { group: pivotGroup, middle };

  const std = (o) => new THREE.MeshStandardMaterial({ envMap: env, side: THREE.DoubleSide, ...o });
  const mats = {
    paint: std({ color, metalness: 0.45, roughness: 0.3 }),
    glass: std({ color: 0x0f1a24, metalness: 0.6, roughness: 0.05, transparent: true, opacity: 0.45, depthWrite: false }),
    matte: std({ vertexColors: true, metalness: 0.1, roughness: 0.7 }),
    metal: std({ vertexColors: true, metalness: 0.85, roughness: 0.3 }),
    head: std({ color: 0x9aa4b4, emissive: 0xf2f6ff, emissiveIntensity: 0, metalness: 0.9, roughness: 0.08 }),
    drl: std({ color: 0x55606e, emissive: 0xbfd6ff, emissiveIntensity: 0, roughness: 0.2 }),
    lens: std({ color: 0x8fa3bd, metalness: 0.9, roughness: 0.02, transparent: true, opacity: 0.22, depthWrite: false }),
    tail: std({ color: 0x2a0000, emissive: 0xff0000, emissiveIntensity: 0.25 }),
    tailhouse: std({ color: 0x3a0505, emissive: 0x660000, emissiveIntensity: 0.15, roughness: 0.15, metalness: 0.4 }),
    smoke: std({ color: 0x1a0606, roughness: 0.05, metalness: 0.5, transparent: true, opacity: 0.3, depthWrite: false }),
    plate: new THREE.MeshStandardMaterial({ map: plateMap, roughness: 0.5 }),
    caliper: std({ vertexColors: true, metalness: 0.5, roughness: 0.4 }),
    rim: std({ vertexColors: true, metalness: 0.85, roughness: 0.3 }),
    shadow: new THREE.MeshBasicMaterial({
      map: shadowMap,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
    tailPool: new THREE.MeshBasicMaterial({                         // STEP D16 NEW
      map: tailPoolMap,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
  };

  // Ground contact shadow under the car
  const shadowMesh = new THREE.Mesh(shadowGeo, mats.shadow);
  shadowMesh.userData.shared = true;
  shadowMesh.position.set(0, 0.025, 0.05);
  shadowMesh.onBeforeRender = (renderer, scene) => {
    const garage = document.getElementById('menu')?.dataset.view === 'garage';
    if (garage) {
      mats.shadow.opacity = 0.55;
      return;
    }
    const c = scene.fog?.color;
    if (c) {
      const lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
      mats.shadow.opacity = 0.26 + Math.min(1, lum * 1.4) * 0.54;
    }
  };
  car.add(shadowMesh);

  // STEP D16 NEW: red taillight bounce on the tarmac behind the car (visible at dusk & night)
  car.userData.tailPoolLevel = 0;
  const tailPoolMesh = new THREE.Mesh(tailPoolGeo, mats.tailPool);
  tailPoolMesh.userData.shared = true;
  tailPoolMesh.position.set(0, 0.032, LENGTH / 2 + 1.05);
  tailPoolMesh.onBeforeRender = (renderer, scene) => {
    const garage = document.getElementById('menu')?.dataset.view === 'garage';
    if (garage) {
      mats.tailPool.opacity = 0;
      return;
    }
    const c = scene.fog?.color;
    const lum = c ? (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) : 0.5;
    const nightVis = 1 - THREE.MathUtils.smoothstep(lum, 0.08, 0.45);
    mats.tailPool.opacity = car.userData.tailPoolLevel * nightVis;
  };
  car.add(tailPoolMesh);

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
    if (!mats[name]) {
      mats[name] = name === 'wing' ? carbonLike(part, 'spoiler')
        : name === 'roof' ? carbonLike(part, 'roof')
        : std({ map: part.source.map, color: part.source.color, roughness: 0.5 });
    }
    const mesh = new THREE.Mesh(part.geo, mats[name]);
    mesh.userData.shared = true;
    mesh.onBeforeRender = (renderer, scene) => {
      const c = scene.fog?.color;
      const garage = document.getElementById('menu')?.dataset.view === 'garage';
      showroom.intensity = garage ? 1.6 : 0;
      if (c) mats[name].envMapIntensity = garage ? 1.2 : 0.12 + Math.min(1, (c.r + c.g + c.b) / 1.2) * 0.88;
    };
    return mesh;
  };

  car.userData.beams = [-1, 1].map((side) => {
    const light = new THREE.SpotLight(0xfff1d6, 0, 60, 0.46, 1, 0.5);
    light.position.set(side * LAMP_SIDE, LAMP_HEIGHT, -LENGTH / 2);
    const target = new THREE.Object3D();
    light.target = target;
    car.add(light, target);
    return { light, target, side };
  });

  const glow = (name, colour, x, y, z, size) => {
    mats[name] ??= new THREE.SpriteMaterial({ map: glowMap, color: colour, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false });
    const sprite = new THREE.Sprite(mats[name]);
    sprite.position.set(x, y + lift, z);
    sprite.scale.set(size, size * 0.6, 1);
    shell.add(sprite);
  };
  const showroom = new THREE.HemisphereLight(0xffffff, 0x445066, 0);
  car.add(showroom);
  car.userData.showroom = showroom;

  for (const side of [-1, 1]) {
    glow('headCore', 0xffffff, side * 0.64, 0.65, -2.3, 0.14);
    glow('tailGlow', 0xff1500, side * 0.66, 0.87, 2.46, 0.75);
    glow('headGlow', 0xcfe0ff, side * 0.62, 0.65, -2.2, 0.55);
  }

  car.userData.wheels = [];
  car.userData.frontPivots = [];
  car.userData.wheelRadius = wheelR;
  car.userData.length = LENGTH;
  car.userData.width = WIDTH;

  loadCarModel().then((model) => {
    const body = new THREE.Group();
    body.rotation.y = Math.PI;
    body.position.y = lift;
    for (const part of model.body) {
      if (part.kind === 'wing' && spoiler === 'none') continue;
      const mesh = meshFor(part);
      if (part.kind === 'wing' && spoiler === 'large') mesh.position.y = 0.08;
      body.add(mesh);
    }
    for (const { side, box } of model.plates) {
      const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(size.x, Math.max(size.y, 0.11)), mats.plate);
      plate.position.set(mid.x, mid.y, (side > 0 ? box.max.z : box.min.z) + side * 0.004);
      if (side < 0) plate.rotation.y = Math.PI;
      body.add(plate);
    }
    shell.add(body);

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

export function setCarLights(car, headOn, braking) {
  const { group, middle } = car.userData.roll;
  group.rotation.z = pose.angle;
  group.position.y = middle + pose.lift;

  const lc = CONFIG.lights;
  const m = car.userData.mats;
  car.userData.headMat.emissiveIntensity = headOn ? 3.5 : 0;
  m.drl.emissiveIntensity = headOn ? 1.1 : 0;
  car.userData.tailMat.emissiveIntensity = braking ? 2.6 : (headOn ? 0.9 : 0.25);
  m.tailhouse.emissiveIntensity = braking ? 1.2 : (headOn ? 0.5 : 0.15);
  m.tailGlow.opacity = braking ? 0.85 : (headOn ? 0.3 : 0);
  m.headGlow.opacity = headOn ? 0.1 : 0;
  m.headCore.opacity = 0;
  car.userData.tailPoolLevel = braking ? 0.72 : (headOn ? 0.34 : 0);   // STEP D16 NEW

  const high = lc.beam.distance > 100;
  const lamp = high ? LAMPS.high : LAMPS.low;
  for (const { light, target, side } of car.userData.beams) {
    light.intensity = headOn ? lamp.intensity * (CONFIG.biome?.current === 'snow' ? 0.3 : 0.85) : 0;
    light.distance = lamp.distance;
    light.angle = lamp.angle;
    target.position.set(side * (LAMP_SIDE + lamp.aim * 0.06), 0, -lamp.aim);
  }

  const front = car.userData.frontPivots[0];
  if (car.userData.steering && front) car.userData.steering.rotation.z = -front.rotation.y * 4;
}

export function disposeCar(car) {
  car.traverse((o) => { if (o.isMesh && !o.userData.shared) o.geometry.dispose(); });
  Object.values(car.userData.mats).forEach((m) => m.dispose());
}
