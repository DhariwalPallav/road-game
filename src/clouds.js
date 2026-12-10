import * as THREE from 'three';
import { CONFIG } from './config.js';

// STEP S4 CHANGED: the sky is two domes drawn by small shaders (no textures, no download).

// Vertex shader: remember which direction each point of the dome is in
const vertex = `
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

function makeDome(radius, fragment, uniforms, extra) {
  const mat = new THREE.ShaderMaterial({
    uniforms, vertexShader: vertex, fragmentShader: fragment,
    side: THREE.BackSide, depthWrite: false, fog: false, ...extra,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 16), mat);
  mesh.frustumCulled = false;
  return mesh;
}

// 1. Colour blend: horizon colour at the bottom, deeper colour at the top
export function createGradient() {
  const uniforms = { horizon: { value: new THREE.Color() }, top: { value: new THREE.Color() } };
  const mesh = makeDome(450, `
    uniform vec3 horizon;
    uniform vec3 top;
    varying vec3 vDir;
    void main() {
      float h = clamp(normalize(vDir).y / 0.55, 0.0, 1.0);
      gl_FragColor = vec4(mix(horizon, top, pow(h, 0.7)), 1.0);
      #include <colorspace_fragment>
    }
  `, uniforms);
  mesh.renderOrder = -10;                      // painted first, everything else goes on top
  return { mesh, uniforms };
}

// 2. Clouds from layered noise
export function createClouds() {
  const { cloudRadius, cloudScale, cloudOctaves } = CONFIG.sky;
  const uniforms = {
    cover: { value: 0.4 },                     // 0 = empty sky, 1 = fully covered
    opacity: { value: 1 },
    light: { value: new THREE.Color() },
    shade: { value: new THREE.Color() },
    time: { value: 0 },
    scale: { value: cloudScale },
  };
  const mesh = makeDome(cloudRadius, `
    uniform float cover, opacity, time, scale;
    uniform vec3 light, shade;
    varying vec3 vDir;

    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
                 mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
    }
    float fbm(vec2 p) {
      float sum = 0.0, amp = 0.5;
      for (int i = 0; i < ${cloudOctaves}; i++) {
        sum += amp * noise(p);
        p = p * 2.03 + 11.7;
        amp *= 0.5;
      }
      return sum;
    }

    void main() {
      vec3 d = normalize(vDir);
      if (d.y < 0.0) discard;
      vec2 p = d.xz / (d.y + 0.18) * scale;                  // flat cloud ceiling, seen in perspective
      float n = fbm(p + vec2(time, time * 0.4));
      n += (fbm(p * 3.1 - vec2(time * 1.5)) - 0.5) * 0.25;   // wispy edges
      float edge = 0.75 - cover * 0.55;
      float density = smoothstep(edge, edge + 0.28, n);
      float thick = smoothstep(edge + 0.08, edge + 0.4, n);
      vec3 col = mix(light, shade, thick);                   // thick parts are darker
      float alpha = density * opacity * smoothstep(0.0, 0.14, d.y);
      gl_FragColor = vec4(col, alpha);
      #include <colorspace_fragment>
    }
  `, uniforms, { transparent: true });
  mesh.renderOrder = -1;                       // after sun, moon and stars, so clouds cover them

  return {
    mesh,
    set(cover, light, shade, opacity) {
      uniforms.cover.value = cover;
      uniforms.light.value.copy(light);
      uniforms.shade.value.copy(shade);
      uniforms.opacity.value = opacity;
    },
    drift(dt) {
      uniforms.time.value += CONFIG.sky.cloudWind * dt;
    },
  };
}