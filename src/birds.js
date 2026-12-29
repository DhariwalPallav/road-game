import * as THREE from 'three';
import { heightAt } from './world/chunks.js';

// Move to config.js at cleanup
const MAX_FLOCK = 12;
const MAX_MURM = 450;   // STEP MURM2 CHANGED: bigger sky-filling murmuration (still 1 draw call)

const rand = (min, max) => min + Math.random() * (max - min);
const randInt = (min, max) => Math.floor(rand(min, max + 1));

// Curved 2-segment wing silhouette
function makeBirdWingGeo(side) {
  const geo = new THREE.BufferGeometry();
  const s = side;
  const verts = new Float32Array([
    0,       0, -0.16,
    0,       0,  0.12,
    s * 0.5, 0.04, -0.06,
    0,       0,  0.12,
    s * 0.5, 0.04,  0.10,
    s * 0.5, 0.04, -0.06,
    s * 0.5, 0.04, -0.06,
    s * 0.5, 0.04,  0.10,
    s * 1.0, -0.02, 0.14,
  ]);
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  return geo;
}

// Scalloped bat wing silhouette
function makeBatWingGeo(side) {
  const geo = new THREE.BufferGeometry();
  const s = side;
  const verts = new Float32Array([
    0,        0, -0.12,
    0,        0,  0.12,
    s * 0.55, 0.03, -0.14,
    0,        0,  0.12,
    s * 0.45, 0,  0.04,
    s * 0.55, 0.03, -0.14,
    s * 0.55, 0.03, -0.14,
    s * 0.45, 0,  0.04,
    s * 1.0,  0,  0.10,
  ]);
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  return geo;
}

// Slim tapered body silhouette
function makeBodyGeo() {
  const geo = new THREE.BufferGeometry();
  const verts = new Float32Array([
    0, 0, -0.32,  -0.06, 0, 0.02,   0.06, 0, 0.02,
    0, 0,  0.28,   0.06, 0, 0.02,  -0.06, 0, 0.02,
  ]);
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  return geo;
}

// Compact starling silhouette for InstancedMesh murmuration
function makeStarlingGeo() {
  const geo = new THREE.BufferGeometry();
  const verts = new Float32Array([
    0, 0, -0.26,  -0.055, 0, 0.04,   0.055, 0, 0.04,
    0, 0,  0.24,   0.055, 0, 0.04,  -0.055, 0, 0.04,
    0, 0, -0.08,  -0.46, 0.05, 0.11,  0, 0, 0.08,
    0, 0, -0.08,   0, 0, 0.08,        0.46, 0.05, 0.11,
  ]);
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  return geo;
}

// STEP MURM2 CHANGED: much wider, grander 3D ribbon wave across the sky
function evalSpine(t, out) {
  out.set(
    Math.sin(t * 0.58) * 44 + Math.sin(t * 1.37) * 16,
    Math.sin(t * 0.82) * 13 + Math.cos(t * 1.69) * 5.5,
    Math.cos(t * 0.47) * 28 + Math.sin(t * 1.19) * 11
  );
  return out;
}

export function createBirds(scene) {
  const root = new THREE.Group();
  scene.add(root);

  const birdWingL = makeBirdWingGeo(-1);
  const birdWingR = makeBirdWingGeo(1);
  const batWingL  = makeBatWingGeo(-1);
  const batWingR  = makeBatWingGeo(1);
  const bodyGeo   = makeBodyGeo();

  const birdMat = new THREE.MeshBasicMaterial({ color: 0x242830, side: THREE.DoubleSide, fog: true });
  const batMat  = new THREE.MeshBasicMaterial({ color: 0x07080d, side: THREE.DoubleSide, fog: true });

  // 1. Pool for daily small bird & bat flocks
  const flyers = [];
  for (let i = 0; i < MAX_FLOCK; i++) {
    const group = new THREE.Group();
    const body  = new THREE.Mesh(bodyGeo, birdMat);
    const left  = new THREE.Mesh(birdWingL, birdMat);
    const right = new THREE.Mesh(birdWingR, birdMat);
    group.add(body, left, right);
    group.visible = false;
    root.add(group);
    flyers.push({ group, body, left, right, phase: rand(0, Math.PI * 2), offset: new THREE.Vector3() });
  }

  // 2. Single InstancedMesh for starling murmuration (1 draw call total)
  const starlingGeo = makeStarlingGeo();
  const murmMat = new THREE.MeshBasicMaterial({ color: 0x161920, side: THREE.DoubleSide, fog: true });
  const murmMesh = new THREE.InstancedMesh(starlingGeo, murmMat, MAX_MURM);
  murmMesh.frustumCulled = false;
  murmMesh.visible = false;
  root.add(murmMesh);

  // STEP MURM2 CHANGED: denser core with wider organic wispy edges
  const starlings = [];
  for (let i = 0; i < MAX_MURM; i++) {
    const u = i / MAX_MURM;
    const radial = Math.pow(Math.random(), 1.55) * (2.2 + Math.sin(u * Math.PI) * 10.5);
    const angle = Math.random() * Math.PI * 2;
    starlings.push({
      u,
      rx: Math.cos(angle) * radial,
      ry: Math.sin(angle) * radial * 0.58,
      rz: rand(-4.5, 4.5),
      phase: rand(0, Math.PI * 2),
      scale: rand(0.85, 1.35),
    });
  }

  let flock = null;
  let flockCooldown = rand(6, 12);

  let murm = null;
  let murmCooldown = rand(8, 16);   // STEP MURM2 CHANGED: appears sooner at golden hour

  const dummy = new THREE.Object3D();
  const pNow = new THREE.Vector3();
  const pNext = new THREE.Vector3();
  const soundState = { kind: null, closeness: 0, count: 0 };

  function hideFlock() {
    for (const f of flyers) f.group.visible = false;
    flock = null;
  }

  function spawnFlock(kind, vehicle) {
    const isBat = kind === 'bat';
    const count = isBat ? randInt(4, 9) : randInt(3, 11);
    const dir = Math.random() < 0.5 ? 1 : -1;
    const speed = isBat ? rand(13, 17) : rand(10, 15);
    const height = isBat ? rand(6, 12) : rand(20, 36);
    const ahead = (isBat ? rand(38, 55) : rand(60, 88)) + Math.abs(vehicle.speed) * 1.3;
    const side = isBat ? rand(34, 46) : rand(58, 76);

    const fx = -Math.sin(vehicle.yaw);
    const fz = -Math.cos(vehicle.yaw);
    const rx = Math.cos(vehicle.yaw);
    const rz = -Math.sin(vehicle.yaw);

    const sx = vehicle.x + fx * ahead - rx * side * dir;
    const sz = vehicle.z + fz * ahead - rz * side * dir;
    const pos = new THREE.Vector3(sx, heightAt(sx, sz) + height, sz);

    const crossBias = rand(0.15, 0.55) * (Math.random() < 0.5 ? 1 : -1);
    const vel = new THREE.Vector3(rx * dir + fx * crossBias, 0, rz * dir + fz * crossBias)
      .normalize()
      .multiplyScalar(speed);

    const wingScale = isBat ? rand(0.34, 0.44) : rand(0.48, 0.64);
    const spread = isBat ? rand(1.6, 2.4) : rand(2.5, 4.2);
    const mat = isBat ? batMat : birdMat;
    const wL = isBat ? batWingL : birdWingL;
    const wR = isBat ? batWingR : birdWingR;
    const isVShape = !isBat && Math.random() < 0.55;

    for (let i = 0; i < MAX_FLOCK; i++) {
      const f = flyers[i];
      if (i >= count) {
        f.group.visible = false;
        continue;
      }
      f.group.visible = true;
      f.body.material = mat;
      f.left.material = mat;
      f.right.material = mat;
      f.left.geometry = wL;
      f.right.geometry = wR;
      const s = wingScale * rand(0.88, 1.12);
      f.body.scale.setScalar(s);
      f.left.scale.setScalar(s);
      f.right.scale.setScalar(s);
      f.phase = rand(0, Math.PI * 2);

      if (isVShape) {
        const rank = Math.ceil(i / 2);
        const sgn = i === 0 ? 0 : (i % 2 === 1 ? 1 : -1);
        f.offset.set(
          sgn * rank * spread + rand(-0.6, 0.6),
          rand(-1.2, 1.2),
          rank * spread * 0.9 + rand(-0.6, 0.6)
        );
      } else {
        f.offset.set(
          rand(-spread * 2.2, spread * 2.2),
          rand(-2.0, 2.0),
          rand(-spread * 2.2, spread * 2.2)
        );
      }
    }

    flock = {
      kind,
      count,
      pos,
      vel,
      height,
      turnRate: rand(-0.14, 0.14),
      flapSpeed: isBat ? rand(13, 16) : rand(5.5, 7.5),
      flapAmp: isBat ? 0.8 : 0.55,
      hideDist: isBat ? 120 : 185,
      clock: 0,
    };
  }

  function spawnMurmuration(vehicle) {
    const count = randInt(320, MAX_MURM);   // STEP MURM2 CHANGED
    const dir = Math.random() < 0.5 ? 1 : -1;
    const fx = -Math.sin(vehicle.yaw);
    const fz = -Math.cos(vehicle.yaw);
    const rx = Math.cos(vehicle.yaw);
    const rz = -Math.sin(vehicle.yaw);

    const sx = vehicle.x + fx * 115 - rx * 85 * dir;
    const sz = vehicle.z + fz * 115 - rz * 85 * dir;

    murmMesh.count = count;
    murmMesh.visible = true;
    murm = {
      count,
      dir,
      age: 0,
      duration: rand(34, 46),              // STEP MURM2 CHANGED: lingers longer overhead
      clock: rand(0, 50),
      center: new THREE.Vector3(sx, heightAt(sx, sz) + 40, sz),
      aheadDist: rand(95, 125),
      height: rand(36, 48),
    };
  }

  return {
    update(dt, env, vehicle, weather) {
      soundState.kind = null;
      soundState.closeness = 0;
      soundState.count = 0;

      const clear = weather === 'clear';
      const t = env.time;
      const isNight = t < 0.23 || t >= 0.77;
      const isGolden = (t >= 0.66 && t < 0.76) || (t >= 0.24 && t < 0.31);

      // --- 1. Daily randomized bird & bat flocks ---
      if (!flock) {
        flockCooldown -= dt;
        if (clear && flockCooldown <= 0) {
          spawnFlock(isNight ? 'bat' : 'bird', vehicle);
          flockCooldown = isNight ? rand(14, 24) : rand(16, 28);
        }
      } else {
        flock.clock += dt;
        const angle = flock.turnRate * dt;
        const cos = Math.cos(angle), sin = Math.sin(angle);
        const vx = flock.vel.x * cos - flock.vel.z * sin;
        const vz = flock.vel.x * sin + flock.vel.z * cos;
        flock.vel.x = vx;
        flock.vel.z = vz;
        flock.pos.addScaledVector(flock.vel, dt);

        const dx = flock.pos.x - vehicle.x;
        const dz = flock.pos.z - vehicle.z;
        const dist = Math.hypot(dx, dz);

        if (dist > flock.hideDist) {
          hideFlock();
        } else {
          const targetY = heightAt(flock.pos.x, flock.pos.z) + flock.height;
          flock.pos.y += (targetY - flock.pos.y) * Math.min(1, 2 * dt);

          const heading = Math.atan2(-flock.vel.x, -flock.vel.z);
          const cH = Math.cos(heading), sH = Math.sin(heading);

          for (let i = 0; i < flock.count; i++) {
            const f = flyers[i];
            const flap = Math.sin(flock.clock * flock.flapSpeed + f.phase) * flock.flapAmp;
            f.left.rotation.z = -flap;
            f.right.rotation.z = flap;
            f.group.rotation.set(0, heading, -flock.turnRate * 0.9);

            const ox = f.offset.x * cH + f.offset.z * sH;
            const oz = -f.offset.x * sH + f.offset.z * cH;
            const bob = Math.sin(flock.clock * 2.2 + f.phase) * (flock.kind === 'bat' ? 0.55 : 0.3);
            f.group.position.set(flock.pos.x + ox, flock.pos.y + f.offset.y + bob, flock.pos.z + oz);
          }

          const maxHear = flock.kind === 'bat' ? 55 : 95;
          const closeness = Math.max(0, 1 - dist / maxHear);
          if (closeness > 0) {
            soundState.kind = flock.kind;
            soundState.closeness = closeness;
            soundState.count = flock.count;
          }
        }
      }

      // --- 2. Big Starling Murmuration (sunset / sunrise) ---
      if (!murm) {
        murmCooldown -= dt;
        if (clear && isGolden && murmCooldown <= 0) {
          spawnMurmuration(vehicle);
          murmCooldown = rand(60, 100);
        }
      } else {
        murm.age += dt;
        murm.clock += dt;

        const fx = -Math.sin(vehicle.yaw);
        const fz = -Math.cos(vehicle.yaw);
        const rx = Math.cos(vehicle.yaw);
        const rz = -Math.sin(vehicle.yaw);

        const progress = murm.age / murm.duration;
        const sideDrift = (-85 + progress * 195) * murm.dir;
        const targetX = vehicle.x + fx * murm.aheadDist + rx * sideDrift;
        const targetZ = vehicle.z + fz * murm.aheadDist + rz * sideDrift;
        const targetY = heightAt(targetX, targetZ) + murm.height;

        const follow = Math.min(1, 0.75 * dt);
        murm.center.x += (targetX - murm.center.x) * follow;
        murm.center.z += (targetZ - murm.center.z) * follow;
        murm.center.y += (targetY - murm.center.y) * Math.min(1, 1.4 * dt);

        if (murm.age > murm.duration) {
          murmMesh.visible = false;
          murm = null;
        } else {
          for (let i = 0; i < murm.count; i++) {
            const s = starlings[i];
            const ti = murm.clock * 0.50 - s.u * 3.4;   // STEP MURM2 CHANGED: longer ribbon tail
            evalSpine(ti, pNow);
            evalSpine(ti + 0.06, pNext);

            const pulse = 0.42 + 0.58 * Math.sin(murm.clock * 1.05 - s.u * 5.2 + s.phase * 0.35);
            const swirlX = Math.sin(murm.clock * 1.5 + s.phase) * 2.4;
            const swirlY = Math.cos(murm.clock * 1.9 + s.phase) * 1.8;

            const px = murm.center.x + pNow.x + s.rx * pulse + swirlX;
            const py = murm.center.y + pNow.y + s.ry * pulse + swirlY;
            const pz = murm.center.z + pNow.z + s.rz * pulse;

            dummy.position.set(px, py, pz);
            dummy.lookAt(
              murm.center.x + pNext.x + s.rx * pulse,
              murm.center.y + pNext.y + s.ry * pulse,
              murm.center.z + pNext.z + s.rz * pulse
            );
            const wingPulse = 0.68 + 0.32 * Math.sin(murm.clock * 11 + s.phase);
            dummy.scale.set(s.scale * wingPulse, s.scale, s.scale);
            dummy.updateMatrix();
            murmMesh.setMatrixAt(i, dummy.matrix);
          }
          murmMesh.instanceMatrix.needsUpdate = true;

          const dist = Math.hypot(murm.center.x - vehicle.x, murm.center.z - vehicle.z);
          const closeness = Math.max(0, 1 - dist / 170);
          if (closeness > soundState.closeness) {
            soundState.kind = 'murmuration';
            soundState.closeness = closeness;
            soundState.count = murm.count;
          }
        }
      }

      return soundState;
    },
  };
}
