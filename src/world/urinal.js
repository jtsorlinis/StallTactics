// The porcelain. Four sculpted models plus everything that can be wrong with one.
import * as THREE from 'three';
import { meshSDF, finer, cached, paint, box as sBox, ellipsoid, smin, smax } from '../core/sdf.js';
import { turned, swept, bar, welded } from '../core/forge.js';
import { box, ball, plane, plateMaterial, signTexture, drawMan, FONT } from './kit.js';
import { fit, plate } from './fittings.js';
import { hookLights } from './lights.js';

// Each is a solid and the hollow taken out of it, with how softly the one meets the other.
const SOLID = {
  classic: (x, y, z) => smin(smin(sBox(x, y, z, 0, 0.98, 0.05, 0.215, 0.43, 0.06, 0.055), ellipsoid(x, y, z, 0, 0.7, 0.17, 0.235, 0.24, 0.235), 0.14), sBox(x, y, z, 0, 0.98, 0.1, 0.19, 0.36, 0.1, 0.09), 0.08),
  // It narrows downwards, and gradually starts to: glaze shows up the slightest crease.
  modern: (x, y, z) => { const d = 0.95 - y, taper = 0.05 * (d < -0.25 ? 0 : d > 0.25 ? d : (d + 0.25) ** 2); return sBox(x, y, z, 0, 0.95, 0.16, 0.2 - taper * 0.6, 0.43, 0.185 - taper, 0.085); },
  pod: (x, y, z) => ellipsoid(x, y, z, 0, 0.95, 0.14, 0.235, 0.5, 0.255),
};
const MODELS = {
  classic: (x, y, z) => Math.max(smax(SOLID.classic(x, y, z), -ellipsoid(x, y, z, 0, 0.965, 0.26, 0.158, 0.335, 0.19), 0.04), -z),
  modern: (x, y, z) => Math.max(smax(SOLID.modern(x, y, z), -sBox(x, y, z, 0, 1.005, 0.3, 0.148, 0.33, 0.215, 0.11), 0.028), -z),
  pod: (x, y, z) => Math.max(smax(SOLID.pod(x, y, z), -ellipsoid(x, y, z, 0, 1.02, 0.29, 0.165, 0.365, 0.2), 0.035), -z),
};
// The curved classic back is higher and narrower than the stainless one.
// Keep the stem on the flat, with the black seal following the rolled edge.
const inlet = { classic: [1.41, 0.053], modern: [1.38, 0.085] };
const valve = (model, y, z) => cached(`flush-valve-${model}`, () => welded([
  [turned([[0, y + 0.002], [0.031, y + 0.002, 0.002], [0.031, y + 0.011, 0.003],
    [0.019, y + 0.02, 0.004], [0.019, y + 0.026, 0.001], [0.0165, y + 0.026],
    [0.0165, 1.522], [0.026, 1.522, 0.002], [0.026, 1.546, 0.002], [0.022, 1.546],
    [0.0225, 1.552, 0.003], [0.036, 1.56, 0.006], [0.036, 1.616, 0.003],
    [0.039, 1.618, 0.002], [0.039, 1.634, 0.003], [0.033, 1.638, 0.003],
    [0.031, 1.656, 0.012], [0, 1.664, 0.004]], { around: 32 }), 0, 0, z],
  [turned([[0, 0], [0.037, 0], [0.037, 0.005, 0.003], [0.02, 0.011, 0.004], [0.0155, 0.014, 0.003], [0.0155, z - 0.024]], { around: 24 }), 0, 1.588, -0.001, Math.PI / 2],
  [turned([[0, 0], [0.017, 0], [0.017, 0.012, 0.003], [0.013, 0.02, 0.003], [0, 0.02]], { around: 18 }), 0.03, 1.578, z, 0, 0, -Math.PI / 2],
]));
const washer = () => cached('flush-seal', () => turned([[0.0285, -0.01], [0.0285, 0.003, 0.001], [0, 0.003]], { around: 32 }));
const lever = () => cached('flush-lever', () => turned([[0, 0], [0.0075, 0.002, 0.003], [0.0062, 0.035, 0.02], [0.0085, 0.088, 0.02], [0.0095, 0.104, 0.008], [0, 0.112, 0.004]], { around: 14 }));
/** What the classic bowl empties into: a bend of pipe back to the wall. */
const trap = () => cached('waste-trap', () => welded([[swept([[0.17, 0.5], [0.17, 0.352, 0.055], [0.004, 0.352]], bar(0.036, 0.036, 0.0175), { seg: 10 })], [turned([[0, 0], [0.027, 0, 0.003], [0.027, 0.022, 0.003], [0, 0.022]], { around: 24 }), 0, 0.448, 0.17], [turned([[0, 0], [0.042, 0], [0.038, 0.008, 0.004], [0.018, 0.013]], { around: 24 }), 0, 0.352, 0.001, Math.PI / 2]]));
const around = (x, y, z) => [Math.atan2(x, z + 0.05) * 0.3, y]; // its uv goes round it and up it, for steel to be brushed by
// The modern bowl has a flat bottom, the other two fall away under the strainer.
const drainAt = { classic: [0.648, 0.26], modern: [0.678, 0.24], pod: [0.675, 0.285] };
const geometry = (name) => cached(`urinal-${name}`, () => {
  const g = finer(meshSDF(MODELS[name], [-0.27, 0.4, -0.02, 0.27, 1.5, 0.45], 0.0125, around), MODELS[name], around, { only: (x, y, z) => z > 0.02 });
  const [waste, at] = drainAt[name];
  // The distance inside the original solid tells how much of the room the
  // hollow hides. The glaze keeps its highlights even in the recess.
  return paint(g, (x, y, z) => {
    const inset = Math.max(0, -SOLID[name](x, y, z)), inner = 1 - Math.exp(-18 * inset);
    const seal = Math.exp(-150 * Math.max(0, Math.hypot(x, z - at) - 0.055) - 42 * Math.abs(y - waste));
    const tone = (1 - 0.32 * inner) * (1 - 0.52 * seal) * (1 - 0.37 * Math.exp(-20 * z));
    return [tone * (1 - 0.095 * inner), tone, tone * (1 + 0.11 * inner)];
  });
});

const strainer = () => cached('strainer', () => {
  const tau = 2 * Math.PI, face = new THREE.Shape();
  for (let i = 0; i < 36; i++) {
    const a = tau * i / 36;
    if (i === 0) face.moveTo(0.054, 0);
    else face.lineTo(0.054 * Math.cos(a), 0.054 * Math.sin(a));
  }
  face.closePath();
  for (let i = 0; i < 16; i++) {
    const a = i * tau / 16, slot = new THREE.Path();
    for (const [r, start] of [[0.047, a - Math.PI / 2], [0.037, a + Math.PI / 2]]) {
      slot.absarc(r * Math.cos(a), r * Math.sin(a), 0.0034, start, start + Math.PI);
    }
    slot.closePath(); face.holes.push(slot);
  }
  const top = new THREE.ExtrudeGeometry(face, { depth: 0.002, bevelEnabled: false, curveSegments: 2 }).rotateX(-Math.PI / 2);
  const rim = turned([[0.057, -0.014], [0.057, 0.002, 0.003], [0.053, 0.005, 0.002], [0.051, 0.002]], { around: 40, seg: 3 });
  return welded([[top], [rim]]);
});

const tablet = () => cached('cake', () => {
  const g = turned([[0, 0], [0.032, 0, 0.004], [0.031, 0.018, 0.005], [0.024, 0.02, 0.003], [0.022, 0.018, 0.002], [0, 0.018]], { around: 48, seg: 3 });
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const k = 1 - 0.045 * Math.sin(Math.atan2(x, z) * 8) ** 2;
    pos.setXYZ(i, x * k, pos.getY(i), z * k);
  }
  g.computeVertexNormals();
  return g;
});
/** Gilding for the lip of a bowl: a bead that lies on the china all the way round, just outside the edge. The edge is wherever the hollow, going outwards, stops being any deeper than the solid it was taken from. */
const gilding = (name) => cached(`gilding-${name}`, () => {
  const [cy, rx, ry] = { classic: [0.965, 0.158, 0.335], modern: [1.005, 0.148, 0.33], pod: [1.02, 0.165, 0.365] }[name], N = 80, front = (f, x, y) => { let z = 0.5; for (let i = 0; i < 80 && z > 0; i++) { const d = f(x, y, z); if (d < 2e-4) break; z -= d * 0.8; } return z; };
  const far = Array.from({ length: N }, (_, i) => { const a = (i / N) * Math.PI * 2, c = Math.cos(a) * rx, s = Math.sin(a) * ry; let lo = 0.3, hi = 1.5; for (let k = 0; k < 13; k++) { const m = (lo + hi) / 2; if (front(SOLID[name], c * m, cy + s * m) - front(MODELS[name], c * m, cy + s * m) > 0.0035) lo = m; else hi = m; } return hi; });
  const P = far.map((_, i) => { const m = [-2, -1, 0, 1, 2].reduce((t, k) => t + far[(i + k + N) % N], 0) / 5 + 0.055, a = (i / N) * Math.PI * 2, x = Math.cos(a) * rx * m, y = cy + Math.sin(a) * ry * m; return new THREE.Vector3(x, y, front(MODELS[name], x, y) + 0.001); });
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P, true), 170, 0.0068, 8, true);
});

// ---- out of order: a bin bag pulled over the lot, tied off at the neck and taped to the wall
const chance = (i, j, k) => { const v = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };
/** Crumpled plastic: broad facets that roll over into one another, `sharp` saying how tightly. It's the highest of a field of tipped-over pyramids, of which only the nine around it can be. The field repeats every `w` of them, if it has to. */
const fields = {};
const crumple = (x, y, seed, w = 0, sharp = 16) => {
  const i = Math.floor(x), j = Math.floor(y), F = (fields[seed] ??= { near: [] }), low = 5 / sharp; let m = 0, top = -9;
  if (F.i !== i || F.j !== j) { // the same nine as last time, more often than not
    F.i = i; F.j = j; for (let k = 0; k < 9; k++) { const p = i - 1 + (k % 3), q = j - 1 + Math.floor(k / 3), P = w ? (p + w) % w : p, Q = w ? (q + w) % w : q, a = chance(P, Q, seed + 2) * 1.571; F.near[k] = [p + chance(P, Q, seed), q + chance(P, Q, seed + 1), Math.cos(a), Math.sin(a), chance(P, Q, seed + 3) * 0.45, 0.75 + chance(P, Q, seed + 4), 0.75 + chance(P, Q, seed + 5)]; }
  }
  for (let k = 0; k < 9; k++) { const N = F.near[k], dx = x - N[0], dy = y - N[1], p = dx * N[2] + dy * N[3], q = dy * N[2] - dx * N[3], h = N[4] - Math.sqrt(p * p + 0.0025) * N[5] - Math.sqrt(q * q + 0.0025) * N[6]; if (h > top - low) { m += Math.exp(sharp * h); if (h > top) top = h; } }
  return Math.log(m) / sharp;
};
// How it hangs: at each step up it, [height, half its width, how far it stands off the wall, how round it is].
const HANG = [[0.402, 0.15, 0.03, 0.9], [0.415, 0.214, 0.17, 0.8], [0.5, 0.25, 0.3, 0.74], [0.63, 0.268, 0.385, 0.72], [0.84, 0.258, 0.36, 0.72], [1.06, 0.248, 0.325, 0.72], [1.26, 0.232, 0.28, 0.74], [1.39, 0.168, 0.21, 0.84], [1.455, 0.034, 0.119, 1], [1.5, 0.062, 0.15, 1], [1.585, 0.112, 0.178, 1]];
const NECK = 8 / 10;
const hang = (t) => { const n = HANG.length - 1, f = Math.min(n - 1e-6, Math.max(0, t * n)), i = Math.floor(f), u = f - i, P = (k) => HANG[Math.min(n, Math.max(0, k))]; return [0, 1, 2, 3].map((k) => { const a = P(i - 1)[k], b = P(i)[k], c = P(i + 1)[k], d = P(i + 2)[k]; return b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a))); }); };
const pow = (x, e) => Math.sign(x) * Math.abs(x) ** e;
const grid = (nu, nv, at, uvAt) => {
  const pos = [], uv = [], idx = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { pos.push(...at(i / nu, j / nv)); uv.push(...uvAt(i / nu, j / nv)); if (i < nu && j < nv) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1; idx.push(a, b, c, b, c + 1, c); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
};
const knotZ = (name) => inlet[name]?.[1] ?? 0.085;
const bag = (name) => cached(`binbag-${name}`, () => {
  const fold = (q) => 1 - 2 * Math.abs(q - Math.floor(q) - 0.5), ease = (x) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); }, china = SOLID[name];
  // creases pulled tight from the lip of the bowl up to the knot: from [angle, step], to [angle, step], how deep
  const pulls = [[0.86, 0.33, 1.32, 0.76, 1], [1.12, 0.3, 1.44, 0.74, 0.7], [2.3, 0.32, 1.78, 0.77, 1], [2.05, 0.29, 1.66, 0.7, 0.6], [0.5, 0.42, 1.05, 0.75, 0.8], [2.72, 0.44, 2.1, 0.76, 0.8]];
  return grid(150, 128, (u, v) => {
    const A = -0.12 * Math.PI + u * 1.24 * Math.PI, t = v, [y0, a, b, e] = hang(t), over = t > NECK, up = Math.max(0, t - 0.2) / (NECK - 0.2);
    // pleats: many at the knot, fewer the further they get from it, and fanning out again above
    let pleat = 0; for (const [n, reach, k, ph] of [[7, 0.78, 0.5, 0.2], [12, 0.46, 0.36, 0.7], [21, 0.24, 0.26, 0.1]]) pleat += (fold((A / Math.PI) * n + ph + 0.35 * Math.sin(t * 9 + n) + 0.2 * Math.sin(A * 3 + n)) - 0.5) * k * (over ? 1 : ease((up - (1 - reach)) / reach));
    let d = pleat * (over ? 0.028 + 0.06 * ease((t - NECK) / 0.2) : Math.min(0.05, a * 0.28));
    for (const [a0, t0, a1, t1, k] of pulls) { const h = Math.min(1, Math.max(0, (t - t0) / (t1 - t0))), off = (A - (a0 + (a1 - a0) * h)) * 0.25, w = 0.013 + 0.012 * (1 - h); d += 0.019 * k * Math.sin(Math.PI * Math.min(1, h * 0.86 + 0.1)) * (Math.max(0, 1 - Math.abs(off) / w) - 0.55 * Math.max(0, 1 - Math.abs(off - 1.7 * w) / w)); }
    const loose = over ? 0.25 : 1 - 0.72 * ease((up - 0.72) / 0.28), s = A * 0.27; d += (crumple(s / 0.15 + 3, y0 / 0.2, 3) + 0.25) * 0.034 * loose + (crumple(s / 0.07, y0 / 0.1 + 9, 11) + 0.25) * 0.009 * loose;
    const c = Math.cos(A), n = Math.sin(A), neck = ease((t - 0.72) / (NECK - 0.72)), mid = 0.5 * b + (knotZ(name) - 0.5 * b) * neck, deep = 0.5 * b + (a - 0.5 * b) * neck, corner = Math.abs(c) ** 7 * ease(1 - t / 0.17);
    let x = (a + d + corner * 0.03) * pow(c, e) + 0.012 * Math.sin(y0 * 7), z = mid + (deep + d) * pow(n, e); const y = y0 - corner * 0.034 + (over ? (t - NECK) / 0.2 * 0.03 * Math.sin(A * 4 + 1) : 0); // two corners of the seam hang down at the bottom, and the top is ragged
    const past = Math.max(-A, A - Math.PI) / (0.12 * Math.PI); if (past > 0) z += (mid * (1 - past) + 0.004 - z) * (1 - neck); // the sides go back to the wall
    // where it's stretched over the bowl it takes the bowl's shape
    if (!over) { const l = Math.hypot(x, z - 0.06) || 1, dx = x / l, dz = Math.max(0, (z - 0.06) / l), gap = 0.011 + Math.max(0, d) * 0.45; for (let k = 0; k < 14; k++) { const q = gap - china(x, y, Math.max(z, 0.03)); if (q < 5e-4) break; x += dx * q; if (past <= 0) z += dz * q; } }
    return [x, y, Math.max(z, 0.005)];
  }, (u, v) => [u * 3.4, v * 3]);
});
/** How far the bag stands out from the wall over a patch of it, so that things can be stuck on. */
const X0 = -0.4, Y0 = 0.36, CELL = 0.01, NX = 81, NY = 128;
const once = {}, keep = (key, make) => (once[key] ??= make());
const relief = (name) => keep(`relief-${name}`, () => {
  const z = new Float32Array(NX * NY), p = bag(name).attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.round((p.getX(i) - X0) / CELL), b = Math.round((p.getY(i) - Y0) / CELL); if (a >= 0 && a < NX && b >= 0 && b < NY) z[b * NX + a] = Math.max(z[b * NX + a], p.getZ(i)); }
  return (x, y, r = 1) => { const a = Math.round((x - X0) / CELL), b = Math.round((y - Y0) / CELL); let m = 0; for (let j = b - r; j <= b + r; j++) for (let i = a - r; i <= a + r; i++) if (i >= 0 && i < NX && j >= 0 && j < NY) m = Math.max(m, z[j * NX + i]); return m; };
});
/** Pulled taut over a profile: it touches the high points and goes straight across everything between them. */
const taut = (h) => { const hull = []; h.forEach((z, i) => { while (hull.length > 1) { const [a, za] = hull[hull.length - 2], [b, zb] = hull[hull.length - 1]; if ((zb - za) * (i - a) <= (z - za) * (b - a)) hull.pop(); else break; } hull.push([i, z]); }); let k = 0; return h.map((_, i) => { while (k < hull.length - 2 && hull[k + 1][0] < i) k++; const [a, za] = hull[k], [b, zb] = hull[k + 1]; return za + ((zb - za) * (i - a)) / (b - a); }); };
/** Creases too fine to model, for the light to break up on. */
let film; const filmNormals = () => {
  if (film) return film; const n = 192, h = new Float32Array(n * n), px = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[j * n + i] = crumple((i / n) * 5, (j / n) * 5, 31, 5, 18) + 0.4 * crumple((i / n) * 13, (j / n) * 13, 47, 13, 12);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const dx = (h[j * n + ((i + 1) % n)] - h[j * n + ((i + n - 1) % n)]) * 3.3, dy = (h[((j + 1) % n) * n + i] - h[((j + n - 1) % n) * n + i]) * 3.3, l = 127 / Math.hypot(dx, dy, 1), q = (j * n + i) * 4; px[q] = 128 - dx * l; px[q + 1] = 128 - dy * l; px[q + 2] = 128 + l; px[q + 3] = 255; }
  film = new THREE.DataTexture(px, n, n); film.wrapS = film.wrapT = THREE.RepeatWrapping; film.magFilter = THREE.LinearFilter; film.minFilter = THREE.LinearMipmapLinearFilter; film.generateMipmaps = true; film.anisotropy = 4; film.userData.shared = true; film.needsUpdate = true; return film;
};
/** A band of tape from the wall, round the front and back to the wall, where a hand's breadth of each end is pressed down flat. */
const band = (name, key, y0, slope, near, l = -0.455 * near, r = 0.455 * near) => cached(`${key}-${name}-${near.toFixed(3)}`, () => {
  const N = 104, w = 0.048, at = relief(name), P = 13, line = [...Array(P).fill(0.0035), ...taut(Array.from({ length: N + 1 - 2 * P }, (_, k) => { const x = l + ((r - l) * (k + P)) / N; return k === 0 || k === N - 2 * P ? 0.0035 : at(x, y0 + slope * x, 2) + 0.005; })), ...Array(P).fill(0.0035)];
  // The stripes keep their pitch round the sides, where most of the run is away from the wall.
  const length = [0], dx = (r - l) / N;
  for (let i = 1; i <= N; i++) length.push(length[i - 1] + Math.hypot(dx, slope * dx, line[i] - line[i - 1]));
  return grid(N, 2, (u, v) => { const x = l + (r - l) * u, i = Math.round(u * N), end = Math.min(u, 1 - u) * N; return [x + (end < 0.5 ? 0.012 * (v * 2 - 1) * (u < 0.5 ? 1 : -0.6) : 0), y0 + slope * x + (v - 0.5) * w, line[i] + (end > P ? 0.0012 * Math.sin(u * 47 + v * 3) : 0)]; }, (u, v) => [length[Math.round(u * N)] / 0.55, v]);
});
const PAPER = { w: 0.335, h: 0.25, y: 1.045, r: -0.055 };
/** A sheet of paper lying across the front, bent only the one way, as paper does. */
const sheetAt = (name) => keep(`sheet-${name}`, () => {
  const N = 24, { w, h, y } = PAPER, at = relief(name), row = (dy) => taut(Array.from({ length: N + 1 }, (_, i) => { let m = 0; for (let k = -2; k <= 2; k++) m = Math.max(m, at((i / N - 0.5) * w * 1.04, y + dy + k * h * 0.12, 1)); return m; })), top = row(h * 0.25), low = row(-h * 0.25);
  return (x, yy) => { const u = Math.min(1, Math.max(0, x / (w * 1.04) + 0.5)) * N, i = Math.min(N - 1, Math.floor(u)), f = u - i, v = (yy - y) / h + 0.5; return (low[i] + (low[i + 1] - low[i]) * f) * (1 - v) + (top[i] + (top[i + 1] - top[i]) * f) * v + 0.006; };
});
const paper = (name) => cached(`bag-paper-${name}`, () => { const { w, h, y: y0, r } = PAPER, c = Math.cos(r), s = Math.sin(r), on = sheetAt(name); return grid(16, 10, (u, v) => { const p = (u - 0.5) * w, q = (v - 0.5) * h, x = p * c - q * s, y = y0 + p * s + q * c; return [x, y, on(x, y) + Math.max(0, 0.34 - v) ** 2 * (0.08 + 0.3 * Math.max(0, u - 0.5))]; }, (u, v) => [u, v]); });
const patches = (name) => cached(`bag-patches-${name}`, () => {
  const on = sheetAt(name), at = relief(name); return welded([[-0.155, 1.168, 0.62], [0.17, 1.15, -0.55]].map(([x0, y0, r]) => { const N = 10, L = 0.09, c = Math.cos(r), s = Math.sin(r), line = taut(Array.from({ length: N + 1 }, (_, i) => { const p = (i / N - 0.5) * L, x = x0 + p * c, y = y0 + p * s; return Math.max(at(x, y, 1) + 0.002, Math.abs(x) < 0.17 && y < 1.172 - x * 0.055 ? on(x, y) + 0.0016 : 0); })); return [grid(N, 1, (u, v) => { const p = (u - 0.5) * L, q = (v - 0.5) * 0.026; return [x0 + p * c - q * s, y0 + p * s + q * c, line[Math.round(u * N)] + 0.001]; }, (u, v) => [u, v])]; }));
});

const paperSign = () => signTexture('ooo', 384, 288, (c, w, h) => {
  c.fillStyle = '#fbf7e8'; c.fillRect(0, 0, w, h);
  c.strokeStyle = '#d32f23'; c.lineWidth = 12; c.strokeRect(16, 16, w - 32, h - 32);
  c.fillStyle = '#d32f23'; c.textAlign = 'center'; c.font = `900 92px ${FONT}`;
  c.fillText('OUT OF', w / 2, 128); c.fillText('ORDER', w / 2, 222);
});
const juniorSign = () => signTexture('junior', 256, 256, (c, w) => {
  c.fillStyle = '#f25f8b'; c.beginPath(); c.roundRect(6, 6, w - 12, w - 12, 44); c.fill();
  c.strokeStyle = '#fff'; c.lineWidth = 8; c.beginPath(); c.roundRect(20, 20, w - 40, w - 40, 32); c.stroke();
  drawMan(c, 92, 146, 110, '#fff');
  c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = `900 50px ${FONT}`; c.fillText('KIDS', 160, 78);
  c.lineWidth = 8; c.lineCap = 'round'; c.beginPath(); c.moveTo(172, 196); c.lineTo(172, 108); c.moveTo(152, 128); c.lineTo(172, 106); c.lineTo(192, 128); c.stroke();
});
const tape = () => signTexture('tape', 512, 48, (c, w, h) => {
  c.fillStyle = '#ffc400'; c.fillRect(0, 0, w, h); c.fillStyle = '#16181c';
  for (let x = -60; x < w; x += 64) { c.beginPath(); c.moveTo(x, h); c.lineTo(x + 32, h); c.lineTo(x + 64, 0); c.lineTo(x + 32, 0); c.fill(); }
});
let bagMat, paperMat, juniorMat, tapeMat, patchMat;
/**
 * The plastic of a bin bag. It's black, so all there is to see is what each crease reflects: the lamps in thin bright lines wherever it's stretched, and the floor in a dull sheen underneath. Real light only
 * finds a few of the creases, and in a dim room the rest of the bag would be a hole in the wall, so the lamps and the floor are painted in for it to mirror. `lamp` and `floor` are the colours of those.
 */
const film_ = () => {
  const m = new THREE.MeshPhysicalMaterial({ color: 0x121417, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.2, normalMap: filmNormals(), normalScale: new THREE.Vector2(0.4, 0.4), clearcoatNormalMap: filmNormals(), clearcoatNormalScale: new THREE.Vector2(0.38, 0.38), side: THREE.DoubleSide, envMapIntensity: 1.5 });
  const lamp = (m.userData.lamp = { value: new THREE.Color() }), floor = (m.userData.floor = { value: new THREE.Color() });
  m.onBeforeCompile = (s) => {
    hookLights(s); Object.assign(s.uniforms, { uLamp: lamp, uFloor: floor }); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform vec3 uLamp, uFloor;
      float lit_(float v, float at, float half_, float soft_) { return min(1.3, 2.4 * half_ / (half_ + soft_)) * smoothstep(at - half_ - soft_, at - half_ + soft_, v) * (1. - smoothstep(at + half_ - soft_, at + half_ + soft_, v)); } // spread over more creases, there's less of it on each`)
      .replace('#include <opaque_fragment>', `
        vec3 to = inverseTransformDirection(reflect(-geometryViewDir, geometryClearcoatNormal), viewMatrix); float give = .018 + min(.24, 5. * length(fwidth(geometryClearcoatNormal)));
        vec3 room = uFloor * smoothstep(.12, -.35, to.y) * (.55 + .45 * smoothstep(-1., -.3, to.y)) * .42 + uLamp * (.04 + .05 * smoothstep(-.1, .5, to.y));
        room += uLamp * (9.5 * lit_(to.y, .46, .03, give) + 7. * lit_(to.y, .79, .04, give) + 6.5 * lit_(abs(to.x), .7, .026, give) * smoothstep(-.75, .1, to.y)) * smoothstep(-.5, .1, to.z);
        float edge = pow(1. - clamp(dot(geometryClearcoatNormal, geometryViewDir), 0., 1.), 4.);
        outgoingLight += room * (.048 + .1 * edge);
        #include <opaque_fragment>`);
  }; m.customProgramCacheKey = () => 'bin-bag'; return m;
};

// Water running down the back of the bowl, hugging an ellipsoid inside each model's hollow.
const HOLLOW = { classic: [0.965, 0.26, 0.152, 0.325, 0.183], modern: [1.0, 0.3, 0.14, 0.325, 0.206], pod: [1.02, 0.29, 0.158, 0.355, 0.193] };
/** The sheet itself. The hollow of the modern bowl is more of a box, so there it's pushed outwards until it lies on the walls. */
const washShape = (model) => cached(model === 'modern' ? 'wash-modern' : 'wash', () => {
  const g = new THREE.SphereGeometry(1, 30, 26, Math.PI * 1.04, Math.PI * 0.92, 0.12, Math.PI - 0.5); if (model !== 'modern') return g;
  const [y0, z0, rx, ry, rz] = HOLLOW.modern, p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), l = Math.hypot(x * rx, y * ry, z * rz); let t = 0.3; for (let k = 0; k < 60; k++) { const d = MODELS.modern(x * rx * t, y0 + y * ry * t, z0 + z * rz * t) - 0.003; if (d < 3e-4) break; t += d / l; } p.setXYZ(i, x * t, y * t, z * t); }
  return g;
});
export function buildWash(model, steel = false) {
  const [y, z, rx, ry, rz] = HOLLOW[model];
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { k: { value: 1 }, t: { value: 0 }, lit: { value: 1 }, steel: { value: +steel } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vUv; uniform float k, t, lit, steel; float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      // How thick the water is: a sheet that fans out from the top and draws in again at the drain, three heavier runs of it, and waves rolling down them.
      float deep(float s, float d){ float runs = 0.; for (int i = 0; i < 3; i++) { float c = float(i), at = (c - 1.) * .56 + .09 * sin(d * 7. - t * 5. + c * 2.4) + .05 * sin(d * 15. - t * 11. + c * 4.); float u = (s - at) / (.13 + .04 * sin(c * 5. + d * 4.)); runs += exp(-u * u); } return .3 * (1. - smoothstep(.7, 1.05, abs(s))) + .6 * runs + .16 * sin(d * 23. - t * 19. + 3. * n(vec2(s * 2.2, d * 3. - t * 3.))) * (.35 + runs) + .22 * n(vec2(s * 5., d * 6. - t * 9.)); }
      void main(){ float d = 1. - vUv.y, u = vUv.x * 2. - 1., s = u / (mix(.6, 1.04, smoothstep(0., .2, d)) * mix(1., .5, smoothstep(.6, .98, d))), run = k * 2.6, ahead = run - d + .1 * n(vec2(s * 4., 3.)), H = deep(s, d);
        float on = smoothstep(0., .05, ahead) * (1. - smoothstep(0., .45, run - 1.45 - d)) * (1. - smoothstep(.9, 1.12, abs(s))) * smoothstep(0., .06, d), lip = on * (1. - smoothstep(.02, .16, ahead)); vec2 g = vec2(deep(s + .05, d) - H, deep(s, d + .02) - H) * vec2(3.4, 2.2); vec3 N = normalize(vec3(-g.x, g.y, 1.));
        float glint = pow(max(0., dot(N, normalize(vec3(-.35, .5, .8)))), 26.), dark = pow(max(0., dot(N, normalize(vec3(.6, -.45, .66)))), 5.);
        vec2 q = vec2(u * 9., d * 11. - t * 1.6), c = floor(q); float cell = 9.; for (int i = 0; i < 9; i++) { vec2 o = c + vec2(mod(float(i), 3.) - 1., floor(float(i) / 3.) - 1.); cell = min(cell, length(q - o - .5 - .36 * sin(vec2(h(o), h(o + 7.)) * 6.28 + t * 2.))); } // froth, where it gathers
        float froth = clamp(smoothstep(.72, .9, d + .06 * n(vec2(u * 6., t * 3.))) * smoothstep(.2, .6, run - .7) * (1. - smoothstep(1.5, 2.45, run)) + lip * .8, 0., 1.) * (1. - smoothstep(.75, 1., abs(u))) * (.5 + .5 * (1. - smoothstep(.3, .62, cell)));
        // Over white china it looks blue. Over steel there's nothing to see but what it does to the light
        vec3 col = mix(mix(vec3(.3, .62, .78), vec3(.4, .52, .54), steel), mix(vec3(.12, .36, .52), vec3(.06, .1, .11), steel), dark * .7); col = mix(col, vec3(1.35), clamp(glint * 1.1 + froth, 0., 1.)); float a = on * clamp(mix(.14 + .4 * H, .05 + .22 * H + .2 * dark, steel) + .85 * glint, 0., .92); gl_FragColor = vec4(col * lit, max(a, froth * .88)); }`,
  });
  const m = new THREE.Mesh(washShape(model), mat); m.position.set(0, y, z); m.scale.set(rx, ry, rz); m.visible = false; return m;
}

/** Builds one fitted urinal. `m` is the venue's material set. */
export function buildUrinal(m, slot, near = 1) {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const shell = new THREE.Mesh(geometry(m.model), m.porcelain);
  shell.castShadow = shell.receiveShadow = true;
  body.add(shell);

  if (!slot.broken) {
    // Only the classic bowl has a raised lip hiding the drain in the
    // reflection. A bag hides the assembly from both cameras.
    const [y, z] = drainAt[m.model], waste = new THREE.Group();
    if (m.model === 'classic') g.userData.hiddenWaste = waste;
    body.add(waste);
    waste.position.set(0, y, z);
    fit(waste, cached('waste', () => new THREE.CircleGeometry(0.054, 36).rotateX(-Math.PI / 2)), m.black, 0, -0.001, 0, { cast: false });
    fit(waste, strainer(), m.chrome, 0, 0, 0, { cast: false });
    fit(waste, tablet(), m.cake, 0.002, 0.002, 0.001, { cast: false });
  }
  if (m.flush === 'valve') {
    const [y, z] = inlet[m.model];
    fit(body, washer(), m.black, 0, y, z, { cast: false });
    fit(body, valve(m.model, y, z), m.chrome);
    g.userData.lever = fit(body, lever(), m.chrome, 0.044, 1.578, z);
    g.userData.lever.rotation.z = -1.35;
  } else if (m.flush === 'sensor') {
    const y = m.halo ? 1.605 : 1.53; fit(body, plate(0.15, 0.11, 0.012, 0.005), m.doorMetal ?? m.chrome, 0, y, 0.006); // clear of the ring of light, if it has one
    box(body, m.black, 0.07, 0.034, 0.005, 0, y + 0.006, 0.0125, { r: 0.0024, cast: false });
    ball(body, m.led, 0.005, 0.02, y + 0.006, 0.0155, { cast: false });
  }
  if (m.model === 'classic') fit(body, trap(), m.chrome);
  if (m.halo) {
    const ring = new THREE.Mesh(cached('halo', () => new THREE.TorusGeometry(0.3, 0.011, 8, 56)), m.halo);
    ring.scale.y = 1.92; ring.position.set(0, 0.95, 0.02);
    body.add(ring);
    if (m.haloSpill) { const wash = plane(body, m.haloSpill, 1, 1.92, 0, 0.95, 0.007); wash.castShadow = wash.receiveShadow = false; }
  }
  if (m.rim) fit(body, gilding(m.model), m.rim);

  if (!slot.broken) { g.userData.wash = buildWash(m.model, m.porcelain.metalness > 0.5); body.add(g.userData.wash); }
  if (slot.junior) {
    body.scale.setScalar(0.66);
    body.position.y = -0.12;
    juniorMat ??= plateMaterial(juniorSign());
    juniorMat.userData.shared = true;
    plane(g, juniorMat, 0.3, 0.3, 0, 1.36, 0.014);
  }
  if (slot.broken) {
    bagMat ??= film_(); const [lamp, floor] = m.bagLight ?? [0xfff2dc, 0x77736a]; bagMat.userData.lamp.value.setHex(lamp); bagMat.userData.floor.value.setHex(floor); bagMat.color.setHex(m.bag ?? 0x121417); // black, unless the wall behind it is
    paperMat ??= new THREE.MeshStandardMaterial({ map: paperSign(), roughness: 0.92, side: THREE.DoubleSide });
    tapeMat ??= new THREE.MeshPhysicalMaterial({ map: tape(), roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.3, side: THREE.DoubleSide }); tapeMat.map.wrapS = THREE.RepeatWrapping;
    patchMat ??= new THREE.MeshStandardMaterial({ color: 0x3f7fc4, roughness: 0.6, side: THREE.DoubleSide });
    for (const x of [bagMat, paperMat, tapeMat, patchMat]) x.userData.shared = true; const gloss = m.bagShine ?? 1; bagMat.envMapIntensity = 1.5 * gloss; bagMat.clearcoat = gloss; bagMat.specularIntensity = 0.4 + 0.6 * gloss; // neon on it at full strength makes it foil
    fit(g, bag(m.model), bagMat); fit(g, cached('bag-knot', () => turned([[0.03, 1.436], [0.047, 1.438, 0.006], [0.047, 1.466, 0.006], [0.03, 1.468]], { around: 24 })), tapeMat, 0, 0, knotZ(m.model), { cast: false });
    fit(g, band(m.model, 'bag-tape-a', 1.262, 0.26, near), tapeMat); fit(g, band(m.model, 'bag-tape-b', 0.755, -0.17, near), tapeMat);
    fit(g, paper(m.model), paperMat); fit(g, patches(m.model), patchMat, 0, 0, 0, { cast: false });
  }
  return g;
}
