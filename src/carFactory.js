import * as THREE from 'three';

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
  const body = new THREE.Mesh(new THREE.BoxGeometry(p.width, p.height, p.length), bodyMat);
  body.position.y = bodyY + p.height / 2;
  car.add(body);

  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(p.width * 0.9, p.cabinHeight, p.cabinLength), glassMat);
  cabin.position.set(0, bodyY + p.height + p.cabinHeight / 2, p.cabinShift);
  car.add(cabin);

  const s = SPOILERS[spoiler];   // undefined when 'none'
  if (s) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(p.width * 0.85, s.h, s.d), bodyMat);
    wing.position.set(0, bodyY + p.height + s.h / 2, p.length / 2 - s.d / 2);
    car.add(wing);
  }

  const wheelGeo = new THREE.CylinderGeometry(wheelR, wheelR, p.wheelWidth, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  car.userData.wheels = [];        // the meshes that SPIN
  car.userData.frontPivots = [];   // NEW: the groups that STEER
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      // NEW: the pivot sits where the wheel used to sit
      const pivot = new THREE.Group();
      pivot.position.set(sx * p.width / 2, wheelR, sz * (p.length / 2 - 0.7));
      car.add(pivot);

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

// Frees GPU memory. Call this on a car you are throwing away.
export function disposeCar(car) {
  car.traverse((o) => {
    if (o.isMesh) {
      o.geometry.dispose();
      o.material.dispose();
    }
  });
}