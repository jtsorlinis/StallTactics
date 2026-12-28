// The pot stands in a corner. Grow the canopy towards the room and over the bin.
// Each stem ends at the notch between the two basal lobes. Younger leaves have
// unbroken edges, the big ones split and develop holes beside the midrib.
import * as THREE from 'three';
import { cached } from '../core/sdf.js';
import { welded } from '../core/forge.js';
import { signTexture } from './kit.js';

const { sin, cos, PI, abs, exp, sqrt, max } = Math;
const noise = (x) => { const r = sin(x * 39.4638 + 7.91) * 18462.91; return r - Math.floor(r); };

// Attachment, direction, droop, twist, length, maturity, colour.
const stems = [
  [ 0.04, 0.82, -0.177, 1.04,  0.18,  0.16, 0.30, 2, 0x56983d],
  [-0.04, 0.74, -0.06, -0.04,  0.52, -0.34, 0.31, 2, 0x32854b],
  [ 0.17, 0.65, -0.06,  1.41,  0.55,  0.36, 0.36, 2, 0x347539],
  [ 0.02, 0.56, -0.24,  2.65,  0.64, -0.03, 0.24, 1, 0x498432],
  [-0.08, 0.49,  0.07,  0.08,  0.84, -0.50, 0.26, 1, 0x32733c],
  [ 0.16, 0.54,  0.16,  0.67,  0.34,  0.40, 0.33, 2, 0x276734],
  [ 0.20, 0.42,  0.02,  1.52,  0.04, -0.05, 0.21, 0, 0x519448],
  [ 0.06, 0.38,  0.18,  0.26,  0.72, -0.31, 0.26, 1, 0x528938],
  [ 0.09, 0.69,  0.145, 0.58, -0.92,  0.18, 0.20, 0, 0x87c14b],
];

const coordinates = (x, y, z) => new THREE.Vector3(x, y, z);
export const petioles = () => cached('petioles', () => welded(stems.map(([x, y, z, a], i) => {
  const curve = new THREE.CubicBezierCurve3(
    coordinates(sin(a) * 0.041, -0.02, cos(a) * 0.041), coordinates(x * 0.38, 0.12, z * 0.36),
    coordinates(x - sin(a) * 0.06, y - 0.03 - noise(i) * 0.125, z - cos(a) * 0.06), coordinates(x, y, z));
  return [new THREE.TubeGeometry(curve, 12, 0.005 + noise(i * 5) * 0.004, 7)];
})));

// One branching vein and fine parallel pleats per lobe. Mipmaps average the finer
// lines away at playing distance without losing the light line down the middle.
export const veins = () => signTexture('leaf-veins', 384, 160, (c, w, h) => {
  c.fillStyle = '#f4f6f6'; c.fillRect(0, 0, w, h);
  c.lineCap = 'round';
  for (const side of [-1, 1]) for (let i = -5; i < 24; i++) {
    const x = w * i / 20, k = 0.035 + noise(i) * 0.07;
    c.strokeStyle = `rgba(29,71,32,${k})`; c.lineWidth = 2 + noise(i + 6) * 4;
    c.beginPath(); c.moveTo(x, 80);
    c.bezierCurveTo(x + 38, 80 + side * 28, x + 58, 80 + side * 64, x + 77, 80 + side * 80); c.stroke();
  }
  c.strokeStyle = '#c8d994'; c.lineWidth = 4; c.beginPath(); c.moveTo(0, 80); c.quadraticCurveTo(152, 86, 365, 80); c.stroke();
  c.fillStyle = '#bed285'; c.fillRect(0, 0, 8, h);
});

export const canopy = () => cached('monstera', () => {
  const pos = [], col = [], uv = [], index = [], v = new THREE.Vector3();
  const along = [0, 0.024, 0.09, 0.14, 0.21, 0.29, 0.36, 0.45, 0.58, 0.72, 0.86, 0.95, 1];
  const across = [0, 0.075, 0.24, 0.442, 0.5, 0.558, 0.76, 0.925, 1];
  stems.forEach(([bx, by, bz, yaw, droop, twist, scale, age, color], id) => {
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(droop, yaw, twist, 'YXZ'));
    const tint = new THREE.Color(color);
    for (const side of [-1, 1]) {
      const seed = id * 61 + side * 14, lobes = age === 2 ? 7 : 5;
      // Adjacent lobes share a position along the rib. Separate their edges
      // further out, leaving a bridge of tissue between a hole and a split.
      const seam = (j) => {
        const mid = j > 0 && j < lobes;
        return {
          root: (j + (mid ? (noise(seed + j) - 0.5) * 0.27 : 0)) / lobes,
          hole: mid && age === 2 && noise(seed + j * 6) > 0.28,
          cut: mid && age && noise(seed + j * 4) < (age === 2 ? 0.98 : 0.5),
          reach: 0.36 + 0.25 * noise(seed + j * 12),
        };
      };
      const seams = Array.from({ length: lobes + 1 }, (_, i) => seam(i));
      const gap = (a, t) => {
        const eye = a.hole ? 0.018 * sqrt(max(0, 1 - ((t - 0.23) / 0.126) ** 2)) : 0;
        const slit = a.cut ? (0.089 - a.reach * 0.103) * max(0, (t - a.reach) / (1 - a.reach)) ** 1.12 : 0;
        return eye + slit;
      };
      for (let l = 0; l < lobes; l++) {
        const a = seams[l], b = seams[l + 1], start = pos.length / 3;
        for (const f of across) for (const t of along) {
          const s = (a.root + gap(a, t)) * (1 - f) + (b.root - gap(b, t)) * f;
          const rib = sin(f * PI), arc = sin(PI * s);
          const edge = 0.5 * sin(PI * (0.106 + 0.894 * s ** 0.74)) ** 0.76 * (1 - 0.22 * s);
          const u = edge * t * (1 - (0.033 * age + 0.006) * (1 - rib) ** 3 * t ** 4);
          const x = side * u + 0.042 * sin(s * 3.7) * sin(id * 3.4);
          const z = s + t * ((0.218 - s * 0.11) * arc - 0.2 * exp(-9 * s)) - 0.136 * t * (1 - t) * exp(-10 * s);
          const y = 0.092 * s - (0.26 + 0.09 * sin(id)) * s * s + 0.18 * u - 0.89 * u * u
            + u * (0.054 * rib + 0.076 * sin(17 * s + seed) + 0.14 * s * side) - 0.009 * exp(-55 * t);
          v.set(x, y, z).multiplyScalar(scale).applyQuaternion(turn);
          pos.push(v.x + bx, v.y + by, v.z + bz);
          uv.push(t, f);
          const light = (0.82 + 0.19 * rib + 0.19 * t) * (0.87 + 0.21 * noise(l + seed));
          const vein = 1.25 * exp(-60 * t) + 0.3 * exp(-abs(f - 0.5) * 36) * (1 - t);
          col.push(tint.r * (light + vein * 2.3), tint.g * (light + vein), tint.b * (light + vein * 0.55));
        }
        for (let j = 0; j < across.length - 1; j++) for (let i = 0; i < along.length - 1; i++) {
          const k = start + j * along.length + i, q = k + along.length;
          if (side > 0) index.push(k, q, k + 1, q, q + 1, k + 1);
          else index.push(k, k + 1, q, q, k + 1, q + 1);
        }
      }
    }
  });
  const g = new THREE.BufferGeometry();
  for (const [name, data, count] of [['position', pos, 3], ['color', col, 3], ['uv', uv, 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(data, count));
  g.setIndex(index); g.computeVertexNormals(); return g;
});
