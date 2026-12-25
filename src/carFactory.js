import * as THREE from 'three';
import { CONFIG } from './config.js';
import { pose } from './world/roll.js';   // STEP C2 NEW

export const CAR_TYPES = {
  hatchback: {
    length: 3.6, width: 1.7, height: 0.7,
    cabinLength: 1.7, cabinHeight: 0.45, cabinShift: 0.3,
    wheelRadius: 0.32, wheelWidth: 0.25,
  },
};

const SPOILERS = {
  small: { h: 0.1, d: 0.3 },
  large: { h: 0.22, d: 0.45 },
};

export function createCar(type = 'hatchback', opts = {}) {
  const p = CAR_TYPES[type];
  const { color = '#d94f3d', wheelScale = 1, spoiler = 'none', rideHeight = 0.05 } = opts;
  const wheelR = p.wheelRadius * wheelScale;

  const car = new THREE.Group();
  car.rotation.order = 'YXZ';   // turn first, then tilt
  const bodyMat = new THREE.MeshStandardMaterial({ color, flatShading: true });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x223344, flatShading: true });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, flatShading: true });

  const bodyY = wheelR * 0.7 + rideHeight;

  // STEP C2 NEW: everything you can see goes into "shell", inside "pivot".
  // The pivot is at half the car's height, so the car turns around its own middle.
  const middle = (bodyY + p.height + p.cabinHeight) / 2;
  const pivotGroup = new THREE.Group();
  pivotGroup.position.y = middle;
  const shell = new THREE.Group();
  shell.position.y = -middle;
  pivotGroup.add(shell);
  car.add(pivotGroup);
  car.userData.roll = { group: pivotGroup, middle };

  const body = new THREE.Mesh(new THREE.BoxGeometry(p.width, p.height, p.length), bodyMat);
  body.position.y = bodyY + p.height / 2;
  shell.add(body);   // STEP C2 CHANGED (car -> shell, also below)

  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(p.width * 0.9, p.cabinHeight, p.cabinLength), glassMat);
  cabin.position.set(0, bodyY + p.height + p.cabinHeight / 2, p.cabinShift);
  shell.add(cabin);

  const s = SPOILERS[spoiler];   // undefined when 'none'
  if (s) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(p.width * 0.85, s.h, s.d), bodyMat);
    wing.position.set(0, bodyY + p.height + s.h / 2, p.length / 2 - s.d / 2);
    shell.add(wing);
  }

  // Lamps. Front of the car is -z, rear is +z.
  // Each lamp type has its OWN material, so brightening a lamp never glows the body.
  const lc = CONFIG.lights;
  const lampGeo = new THREE.BoxGeometry(0.34, 0.14, 0.06);
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xdddddd, emissive: 0xfff2cc, emissiveIntensity: 0 });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0x330000, emissive: 0xff1a1a, emissiveIntensity: lc.tailIdle });
  const lampY = bodyY + p.height * 0.6;
  for (const sx of [-1, 1]) {
    const lampX = sx * (p.width / 2 - 0.3);
    const head = new THREE.Mesh(lampGeo, headMat);
    head.position.set(lampX, lampY, -p.length / 2 - 0.02);   // sticks out 0.05 m: no z-fighting
    const tail = new THREE.Mesh(lampGeo, tailMat);
    tail.position.set(lampX, lampY, p.length / 2 + 0.02);
    shell.add(head, tail);
  }
  car.userData.headMat = headMat;
  car.userData.tailMat = tailMat;

  // STEP 4 NEW: ONE spotlight for both headlamps, created switched off (intensity 0).
  // Light and target are children of the car, so they move and turn with it.
  const b = lc.beam;
  const beam = new THREE.SpotLight(0xfff2cc, 0, b.distance, b.angle, b.penumbra, 2);
  beam.position.set(0, lampY, -p.length / 2);
  const beamTarget = new THREE.Object3D();
  beamTarget.position.set(0, 0.2, -b.aim);
  beam.target = beamTarget;
  car.add(beam, beamTarget);
  car.userData.beam = beam;
  car.userData.beamTarget = beamTarget;

  const wheelGeo = new THREE.CylinderGeometry(wheelR, wheelR, p.wheelWidth, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  car.userData.wheels = [];        // the meshes that SPIN
  car.userData.frontPivots = [];   // NEW: the groups that STEER
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      // NEW: the pivot sits where the wheel used to sit
      const pivot = new THREE.Group();
      pivot.position.set(sx * p.width / 2, wheelR, sz * (p.length / 2 - 0.7));
      shell.add(pivot);

      // CHANGED: the wheel mesh now lives inside the pivot, at its centre
      const wheel = new THREE.Mesh(wheelGeo, wheelMat);
      pivot.add(wheel);
      car.userData.wheels.push(wheel);

      // NEW: the front of the car is -z, so sz = -1 means a front wheel
      if (sz === -1) car.userData.frontPivots.push(pivot);
    }
  }
  car.userData.wheelRadius = wheelR;     // scaled radius, so spin speed stays correct
  car.userData.length = p.length;
  return car;
}

// Set lamp brightness and the beam. Cheap: only a few numbers change per frame.
export function setCarLights(car, headOn, braking) {
  // STEP C2 NEW: this runs every frame, so the roll pose is applied here too
  const { group, middle } = car.userData.roll;
  group.rotation.z = pose.angle;
  group.position.y = middle + pose.lift;

  const lc = CONFIG.lights;
  car.userData.headMat.emissiveIntensity = headOn ? lc.headOn : 0;
  car.userData.tailMat.emissiveIntensity = braking ? lc.brake : (headOn ? lc.tailOn : lc.tailIdle);

  // STEP 4 NEW: intensity 0 means "off", but the light stays in the scene
  // (adding or removing a light would force every shader to recompile).
  const b = lc.beam;
  const beam = car.userData.beam;
  beam.intensity = headOn ? b.intensity : 0;
  beam.distance = b.distance;       // re-read every frame so the debug sliders work live
  beam.angle = b.angle;
  beam.penumbra = b.penumbra;
  car.userData.beamTarget.position.z = -b.aim;
}

// Frees GPU memory. Call this on a car you are throwing away.
export function disposeCar(car) {
  car.traverse((o) => {
    if (o.isMesh) {
      o.geometry.dispose();
      o.material.dispose();
    }
  });
}