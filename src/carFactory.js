import * as THREE from 'three';

// A car type is just numbers (metres)
export const CAR_TYPES = {
  hatchback: {
    length: 3.6, width: 1.7, height: 0.7,       // lower body
    cabinLength: 1.7, cabinHeight: 0.45,         // glass box on top
    cabinShift: 0.3,                            // pushes cabin toward the rear (+z)
    wheelRadius: 0.32, wheelWidth: 0.25,
  },
};

export function createCar(type = 'hatchback', color = 0xd94f3d) {
  const p = CAR_TYPES[type];
  const car = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color, flatShading: true });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x223344, flatShading: true });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, flatShading: true });

  const bodyY = p.wheelRadius * 0.7;            // body floats just above the axle line
  const body = new THREE.Mesh(new THREE.BoxGeometry(p.width, p.height, p.length), bodyMat);
  body.position.y = bodyY + p.height / 2;
  car.add(body);

  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(p.width * 0.9, p.cabinHeight, p.cabinLength), glassMat);
  cabin.position.set(0, bodyY + p.height + p.cabinHeight / 2, p.cabinShift);
  car.add(cabin);

  // Wheels: a cylinder rotated onto its side, one per corner
  const wheelGeo = new THREE.CylinderGeometry(p.wheelRadius, p.wheelRadius, p.wheelWidth, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  car.userData.wheels = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const wheel = new THREE.Mesh(wheelGeo, wheelMat);
      wheel.position.set(sx * p.width / 2, p.wheelRadius, sz * (p.length / 2 - 0.7));
      car.add(wheel);
      car.userData.wheels.push(wheel);        // saved so we can spin them later
      car.userData.wheelRadius = p.wheelRadius;   // needed to spin wheels at the right rate
    }
  }
  car.userData.length = p.length;   // used for slope sampling
  return car;
}