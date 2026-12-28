// STEP M1 NEW: loads the car model once and merges its many parts, to save draw calls.
// Model: "Super Saloon" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0, modified.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const FILE = `${import.meta.env?.BASE_URL ?? './'}models/super-saloon.glb`;
const HEAD = ['Projector'];   // STEP M5 CHANGED: only the small projectors are the bulbs
const TAIL = ['LED_Red'];   // STEP M2 CHANGED: only the LED strips light up fully

// A simple sky-and-ground picture, so paint and metal have something to reflect
function skyMap() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 128);
  for (const [at, col] of [[0, '#7fa9e0'], [0.48, '#f2f6ff'], [0.52, '#7d8a66'], [1, '#33382c']]) grad.addColorStop(at, col);
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 128);
  const t = new THREE.CanvasTexture(c);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export const env = skyMap();

// Copy only what we need from one part, so different parts can be joined
function cut(mesh, matrix, kind, color) {
  const src = mesh.geometry, out = new THREE.BufferGeometry();
  const copy = (name, size) => {
    const a = src.getAttribute(name), arr = new Float32Array(a.count * size);
    for (let i = 0; i < a.count; i++) {
      arr[i * size] = a.getX(i);
      arr[i * size + 1] = a.getY(i);
      if (size === 3) arr[i * size + 2] = a.getZ(i);
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  };
  copy('position', 3);
  copy('normal', 3);
  if (kind.startsWith('map:')) copy('uv', 2);
  if (['matte', 'metal', 'caliper', 'rim'].includes(kind)) {   // STEP G1 CHANGED
    const arr = new Float32Array(out.attributes.position.count * 3);
    for (let i = 0; i < arr.length; i += 3) color.toArray(arr, i);
    out.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  }
  out.setIndex(Array.from(src.index.array));
  out.applyMatrix4(matrix);
  return out;
}

// STEP G2 NEW: moves the triangles that pass the test into a new shape
function split(geo, test) {
  const p = geo.attributes.position, idx = geo.index.array, keep = [], taken = [];
  for (let i = 0; i < idx.length; i += 3) {
    const t = [idx[i], idx[i + 1], idx[i + 2]];
    const y = (p.getY(t[0]) + p.getY(t[1]) + p.getY(t[2])) / 3;
    const z = (p.getZ(t[0]) + p.getZ(t[1]) + p.getZ(t[2])) / 3;
    (test(y, z) ? taken : keep).push(...t);
  }
  const part = geo.clone();
  geo.setIndex(keep);
  part.setIndex(taken);
  return part;
}

function collect(root, matrixOf, buckets) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material, name = m.name;
    const kind = name.startsWith('Paint') ? 'paint' : name === 'Glass' ? 'glass'
      : HEAD.includes(name) ? 'head' : TAIL.includes(name) ? 'tail'
      : name === 'LED' ? 'drl' : name === 'Lens' ? 'lens'   // STEP M5 NEW
      : name === 'Lamp_RedDark' ? 'tailhouse' : name === 'Lens_Smoke' ? 'smoke'   // STEP M2 NEW
      : name.startsWith('Plate') ? 'plate'
      : name.startsWith('Caliper') ? 'caliper' : /^(Alloy|Alloy_Dark|Alloy_Gun|Cap)$/.test(name) ? 'rim'   // STEP G1 NEW
      : m.map ? `map:${name}` : m.metalness > 0.5 ? 'metal' : 'matte';
    if (!buckets.has(kind)) buckets.set(kind, { list: [], source: m });
    buckets.get(kind).list.push(cut(o, matrixOf(o), kind, m.color));
  });
}
const join = (buckets) => [...buckets].map(([kind, b]) => ({ kind, source: b.source, geo: mergeGeometries(b.list) }));

let promise = null;
export function loadCarModel() {
  promise ??= new GLTFLoader().loadAsync(FILE).then(({ scene }) => {
    scene.updateMatrixWorld(true);
    const body = new Map(), wheels = [];
    // the four wheels stay separate; everything else is the body
    const found = [];
    scene.traverse((o) => { if (/^Wheel_(FL|FR|RL|RR)$/.test(o.name)) found.push(o); });
    for (const node of found) {
      const inverse = node.matrixWorld.clone().invert(), buckets = new Map();
      collect(node, (o) => inverse.clone().multiply(o.matrixWorld), buckets);
      const position = new THREE.Vector3(), turn = new THREE.Quaternion();
      node.matrixWorld.decompose(position, turn, new THREE.Vector3());
      wheels.push({ name: node.name, position, turn, parts: join(buckets) });
      node.removeFromParent();
    }
    // STEP M2 NEW: the steering wheel stays separate, so it can turn
    let steering = null;
    const column = scene.getObjectByName('Steering_Wheel');
    if (column) {
      const inverse = column.matrixWorld.clone().invert(), buckets = new Map();
      collect(column, (o) => inverse.clone().multiply(o.matrixWorld), buckets);
      const position = new THREE.Vector3(), turn = new THREE.Quaternion();
      column.matrixWorld.decompose(position, turn, new THREE.Vector3());
      steering = { position, turn, parts: join(buckets) };
      column.removeFromParent();
    }
    collect(scene, (o) => o.matrixWorld, body);
    const parts = join(body);
    const carbon = parts.find((p) => p.kind === 'map:Carbon');
    // STEP G2 NEW: separate wing, roof and bumpers, so each can have its own colour
    if (carbon) {
      const from = (kind, test) => parts.push({ kind, source: carbon.source, geo: split(carbon.geo, test) });
      from('wing', (y, z) => y > 1.1 && z < -1.8);
      from('roof', (y) => y > 1.15);
    }
    // STEP M2 NEW: remember where the two number plates are, then drop the old ones
    const plates = [];
    const old = parts.findIndex((p) => p.kind === 'plate');
    if (old >= 0) {
      const a = parts[old].geo.attributes.position;
      for (const side of [1, -1]) {
        const box = new THREE.Box3(), v = new THREE.Vector3();
        for (let i = 0; i < a.count; i++) if (a.getZ(i) * side > 0) box.expandByPoint(v.fromBufferAttribute(a, i));
        plates.push({ side, box });
      }
      parts.splice(old, 1);
    }
    return { body: parts, wheels, steering, plates };
  });
  return promise;
}