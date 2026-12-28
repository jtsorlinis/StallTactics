// Water pushed up around the edge of a trainer. Two fans can be in the
// air at once, one for each foot. The rim flies out before falling back
// under gravity, pulling a thin sheet behind it and shedding drops.
import * as THREE from 'three';
import { clamp } from '../core/tween.js';
import { hookLights } from './lights.js';

const { cos, sin, PI, max } = Math;
export const DROP_LIMIT = 120;
const N = 186, M = 14;
const amber = new THREE.Color(0xffc23a), pale = new THREE.Color(0xffe08a);
// Look through the middle of a droplet. A soft strip of window catches
// its curved side, and the opposite side picks up the floor light. Clear
// ones are mostly rim. Whatever has a colour of its own has more body: it
// glows where the light gathers low down, and is darker round the edge.
export function liquid(shader) {
  hookLights(shader);
  shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', /* glsl */`
    vec3 eye = normalize(vViewPosition);
    float edge = 1.0 - abs(dot(normal, eye));
    vec3 ray = reflect(-eye, normal);
    float sky = smoothstep(0.70, 0.91, ray.y) * (1.0 - smoothstep(0.80, 0.96, abs(ray.x)));
    float rim = smoothstep(0.20, 0.92, edge);
    float catchLight = smoothstep(0.91, 0.99, -ray.y);
    float glint = sky * mix(0.12, 1.0, smoothstep(0.7, 0.95, vColor.a)); // a drop shows the whole window, a thin sheet hardly any of it
    float hue = smoothstep(0.1, 0.5, 1.0 - min(diffuseColor.b, diffuseColor.r) / max(diffuseColor.r, diffuseColor.b));
    vec3 clear = outgoingLight * (0.69 + edge * 0.19) + vec3(1.0, 0.95, 0.86) * (sky + 0.68 * rim + catchLight * 0.9);
    vec3 body = outgoingLight * (0.62 - 0.4 * rim) + diffuseColor.rgb * (0.1 + 0.75 * smoothstep(-0.2, 0.9, -normal.y) * (1.0 - rim)) + vec3(1.0, 0.95, 0.86) * (1.25 * glint + 0.2 * catchLight);
    outgoingLight = mix(clear, body, hue);
    diffuseColor.a *= mix(min(1.0, 0.32 + 0.81 * rim + 0.53 * sky + 0.54 * catchLight), min(1.0, 0.4 + 0.5 * rim + glint + 0.35 * smoothstep(0.2, 0.9, -normal.y)), hue);
    #include <opaque_fragment>
  `);
}
// A shallow heel strike displaces most of the water sideways. Several
// jets ride the curved lip and shed drops in almost the same direction.
// Vary the height, reach and curl independently to avoid a radial crown.
function edge(u, side) {
  const a = u * 3.78 - 1.42;
  const flow = 0.5 + 0.25 * sin(5 * a + side) + 0.25 * sin(11 * a - 2 * side);
  const jet = (0.5 + 0.5 * sin(7 * a + 0.8 * sin(4 * a - side))) ** 2.6;
  const span = max(0, sin(PI * u)) ** 0.36;
  return {
    x: side * cos(a), z: sin(a),
    vy: span * (0.62 + 0.6 * flow + 0.78 * jet),
    speed: 0.64 + 0.05 * sin(4 * a - side) + 0.1 * flow + 0.05 * jet,
    curl: 0.32 + 0.23 * cos(7 * a + side) + 0.44 * jet,
    life: 0.2 + 0.035 * flow + 0.05 * jet,
    fold: sin(21 * a - 1.4 * cos(6 * a)) + 0.44 * sin(32 * a + side),
  };
}

export function spray(scene) {
  const sheets = [1, -1].map((side) => {
    const geo = new THREE.PlaneGeometry(1, 1, N, M);
    const m = new THREE.MeshStandardMaterial({
      color: 0xffffff, roughness: 0.14, metalness: 0.08, vertexColors: true, side: THREE.DoubleSide,
      transparent: true, depthWrite: false, envMapIntensity: 1.55,
    });
    m.onBeforeCompile = liquid;
    const film = new THREE.Mesh(geo, m), tint = [];
    const arc = Array.from({ length: N + 1 }, (_, i) => edge(i / N, side));
    for (let j = 0; j <= M; j++) {
      const k = j / M, lip = k > 0.7;
      const c = amber.clone().lerp(pale, k).multiplyScalar(lip ? 1.18 : 0.64 + 0.24 * k);
      for (let i = 0; i <= N; i++) tint.push(c.r, c.g, c.b, 1);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(tint, 4).setUsage(THREE.DynamicDrawUsage));
    geo.attributes.position.setUsage(THREE.DynamicDrawUsage);
    film.frustumCulled = false; film.visible = false; film.renderOrder = 2;
    scene.add(film);
    return { film, arc, side, t: 0 };
  });

  function kick(at, foot, drops) {
    const q = sheets[foot];
    q.t = 0; q.film.visible = true; q.film.position.set(at.x, 0.006, at.z);
    for (let i = 0; i < 18; i++) {
      const { x, z, vy, speed } = edge((i + Math.random()) / 18, q.side);
      const h = 0.49 + 1.1 * vy, r = speed + 0.34 * Math.random();
      for (let k = 0; k < 3 && drops.length < DROP_LIMIT; k++) {
        const f = k === 0 ? 1 : k === 1 ? 0.46 : 0.82 + 0.42 * Math.random();
        const jitter = () => (Math.random() - 0.5) * 0.22;
        drops.push({
          p: new THREE.Vector3(at.x + 0.06 * x, 0.012, at.z + 0.086 * z),
          v: new THREE.Vector3(x * r * f + jitter(), h * f + jitter(), z * r * f + jitter()),
          life: 0.84, k: (k === 0 ? 0.2 + 0.62 * Math.random() ** 3 : 0.08 + 0.24 * Math.random() ** 2), color: i % 3 ? pale : amber,
        });
      }
    }
  }

  function update(dt) {
    for (const q of sheets) {
      const { film, arc } = q;
      if (!film.visible) continue;
      const t = q.t += dt;
      if (t >= 0.33) { film.visible = false; continue; }
      const { position: a, color } = film.geometry.attributes;
      for (let i = 0; i <= N; i++) {
        const { x, z, vy, speed, curl, life, fold } = arc[i];
        const k = clamp(t / life), wave = k * (1 - k);
        const h = 0.24 * vy * wave, span = t * speed;
        const r = Math.min(0.0022 + 0.00116 * fold, h * 0.15);
        const wet = clamp((h - 0.001) * 56) * clamp(1.9 - 2.3 * k + 1.4 * curl - 0.35 * fold * k); // the thin places between the jets go first
        for (let j = 0; j <= M; j++) {
          const v = Math.min(1, j / (M - 5)), roll = max(0, j - (M - 5)) * PI / 4;
          const ripple = 0.026 * fold * v;
          const lift = h * (v + ripple * v) + r * sin(roll);
          const run = 0.39 + 0.61 * v - 0.22 * sin(v * PI) * (0.8 + curl * 0.35);
          const reach = span * run + r * (1 - cos(roll)) + ripple * h * (1.8 - 0.86 * v);
          const idx = j * (N + 1) + i;
          a.setXYZ(idx, x * (0.06 + reach), lift, z * (0.086 + reach));
          color.setW(idx, wet * (j >= M - 5 ? 0.95 : 0.3 + 0.3 * v + 3 * ripple));
        }
      }
      a.needsUpdate = color.needsUpdate = true;
      film.geometry.computeVertexNormals();
    }
  }
  return { kick, update, clear() { for (const q of sheets) q.film.visible = false; } };
}
