// What stands on the skyline: trees, cottages and towers, drawn once into a long strip that repeats. They aren't in colour. Red is how
// much light each bit catches, green is what else it is (snow, turning leaves, the hue of a lamp), blue is lamplight of its own, and
// alpha is whether it's there at all. The scenery's shader lights and colours them to suit the place and the hour.
import * as THREE from 'three';
import { field } from '../core/textures.js';
import { FONT } from './kit.js';

const { sin, cos, abs, max, min, floor, sqrt, PI, sign } = Math;
const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), step = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const dice = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };


/** Somewhere to dab paint on a tree, at any depth, with the nearest dab showing. Places are in heights of the tree: x across from its trunk, y up from the ground and z towards you. */
function easel(H, wide, lean = () => 0) {
  const W = Math.round(H * wide), N = W * H, Z = new Float32Array(N).fill(-9), L = new Float32Array(N), T = new Float32Array(N);
  return {
    H, dab(x, y, z, a, b, turn, l, t) { const X = W / 2 + (x + lean(y)) * H, Y = H - y * H, c = cos(turn), s = sin(turn); for (let j = max(0, floor(Y - a)); j <= min(H - 1, Y + a); j++) for (let i = max(0, floor(X - a)); i <= min(W - 1, X + a); i++) { const p = i + 0.5 - X, q = j + 0.5 - Y, u = (p * c + q * s) / a, v = (q * c - p * s) / b, k = j * W + i; if (u * u + v * v < 1 && z > Z[k]) { Z[k] = z; L[k] = l; T[k] = t; } } },
    /** The picture. `shade` works out the light on a dab from how much of its surroundings is sky, and whether that's true of what's over it. */
    done(shade) {
      // how much tree there is round about, by running sums, first along and then down
      const R = 9, along = new Float32Array(N), near = new Float32Array(N); for (let j = 0; j < H; j++) for (let i = -R, n = 0; i < W; i++) { if (i + R < W && Z[j * W + i + R] > -9) n++; if (i - R - 1 >= 0 && Z[j * W + i - R - 1] > -9) n--; if (i >= 0) along[j * W + i] = n / (2 * R + 1); }
      for (let i = 0; i < W; i++) for (let j = -R, n = 0; j < H; j++) { if (j + R < H) n += along[(j + R) * W + i]; if (j - R - 1 >= 0) n -= along[(j - R - 1) * W + i]; if (j >= 0) near[j * W + i] = n / (2 * R + 1); }
      const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), im = g.createImageData(W, H), d = im.data;
      for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k++) { if (Z[k] === -9) continue; d[k * 4] = clamp(shade(L[k], 1 - near[k], 1 - near[max(0, j - 12) * W + min(W - 1, i + 6)])) * 255; d[k * 4 + 1] = clamp(T[k]) * 255; d[k * 4 + 3] = 255; }
      g.putImageData(im, 0, 0); return c;
    },
  };
}

/**
 * A broad tree, put together the way one grows: a trunk that forks, a limb out to each bough, and round every bough a couple of hundred tufts of leaf. Between the
 * boughs the sky shows through. Afterwards the thin parts are lightened, since that is where the sun gets in from behind, and so is whatever has nothing above it.
 */
function broadleaf(seed, { wide = 1.16, spread = 0.46, base = 0.2, boughs = 28, lean = 0, big = 1, leaf = 1, plump = 1.16, tall = 0.98, point = 0.5 } = {}) {
  const r = dice(seed), { H, dab, done } = easel(288, wide, (y) => lean * max(0, y - base)), hue = 0.1 + 0.7 * r(), heavy = (r() - 0.5) * 0.36, rise = 0.95 - base, mid = base + rise * 0.45;
  for (let i = 0; i < boughs; i++) {
    const t = ((i + r() * 0.9) / boughs) ** 0.82, a = i * 2.399963 + seed, out = (i % 5 ? 0.74 + 0.3 * r() : 0.2 + 0.3 * r()) * sqrt(max(0, 1 - ((t - 0.34) / 0.7) ** 2)) * (1 + heavy * sign(cos(a))), x = cos(a) * spread * out, z = sin(a) * spread * out, s = (0.064 + 0.078 * r()) * (1.22 - point * t) * big, y = min(base + s * 0.4 + t * rise * (0.93 + 0.1 * r()), 0.985 - s * 0.72);
    const from = max(0.05, base * 0.7 + t * rise * 0.42), tint = hue + (r() - 0.5) * 0.36, own = 0.8 + 0.4 * r(), thick = H * (0.004 + 0.026 * s);
    for (let k = 0; k <= 60; k++) { const q = k / 60, p = 1 - q, w = thick * (1.5 - q); dab(2 * p * q * x * 0.42 + q * q * x, p * p * from + 2 * p * q * (from + (y - from) * 0.3) + q * q * y, z * q - 0.03, w, w, 0, 0.1, 0.1); }
    for (let k = 0, n = 230 * leaf * (s / 0.1) ** 1.6 / big; k < n; k++) {
      const b = r() * PI * 2, up = r() * 1.62 - 0.62, flat = sqrt(max(0, 1 - up * up)), q = s * (0.3 + 0.74 * r() ** 0.7) * (r() < 0.06 ? 1.22 : 1), dx = cos(b) * flat, dz = sin(b) * flat, px = x + dx * q * plump, py = y + up * q * tall - abs(dx) * s * 0.16; if (py < 0) continue;
      const lit = 0.5 + 0.5 * (0.78 * up + 0.4 * dx), all = 0.5 + 0.5 * (0.9 * (py - mid) / rise + 0.34 * px / spread + 0.3 * z / spread), w = (0.0062 + 0.0072 * r()) * H * (0.6 + 0.4 * big); dab(px, py, z + dz * q + q * 0.3, w, w * (0.5 + 0.3 * r()), r() * 3, 0.03 + 0.78 * own * lit * lit * (0.24 + 0.76 * all) + (r() - 0.5) * 0.12, tint + (r() - 0.5) * 0.2);
    }
  }
  if (base > 0.05) for (let k = 0, y; (y = k / 160) < base + rise * 0.5; k++) { const w = H * (0.027 * (1 - 0.72 * y / (base + rise * 0.5)) + 0.018 * max(0, 1 - y / 0.05) ** 2); for (let i = -2; i <= 2; i++) dab((i * w * 0.36) / H, y, -0.01, w * 0.5, w * 0.5, 0, 0.17 + 0.07 * i, 0.1); }
  return done((l, thin, over) => l * (0.72 + 0.6 * over) + 0.34 * thin * thin + 0.13 * over);
}
/**
 * A fir, grown the same way: rings of boughs up a straight trunk, each one drooping under its own weight and curling up at the tip, with needles hanging from it. Snow lies in
 * a pad along the top of most of them. The rest have shaken it off.
 */
function conifer(seed, { slim = 1, bent = 0, snow = 1 } = {}) {
  const r = dice(seed * 101 + 7), { H, dab, done } = easel(224, 0.6, (y) => bent * y * y), rings = 15 + (seed % 3), heavy = (r() - 0.5) * 0.3;
  for (let k = 0; k < 90; k++) dab(0, k / 90, 0, H * (0.0028 + 0.011 * (1 - k / 90)), H * 0.009, 0, 0.16, k > 78 && snow ? 0.7 : 0);
  for (let i = 0; i < rings; i++) {
    const low = 0.085 + 0.885 * ((i + 0.3 * r()) / (rings - 0.7)) ** 0.9, n = i > rings - 4 ? 5 : 8, fine = 1 - 0.5 * low, from = r() * 7;
    for (let k = 0; k < n; k++) {
      const a = from + ((k + 0.7 * r()) / n) * PI * 2, ca = cos(a), sa = sin(a), long = (0.222 * slim * (1 - low) ** 0.98 + 0.006) * (0.66 + 0.56 * r()) * (1 + heavy * ca), h = low + (r() - 0.5) * 0.028, droop = long * (0.5 + 0.5 * r()) * (1.1 - 0.5 * low), path = (s) => h + long * 0.12 * sin(s * PI * 0.8) - droop * s ** 1.5 + long * 0.13 * s ** 7;
      const own = 0.8 + 0.4 * r(), side = 0.5 + 0.5 * ca, laden = snow && r() < 0.86 ? 0.55 + 0.45 * r() : 0, wide = long * 0.42;
      for (let j = 0, m = 26 + 560 * long; j < m; j++) { // needles, thickest near the trunk, hanging from the bough and the twigs either side of it
        const s = 0.08 + 0.92 * r() ** 0.8, off = (r() - 0.5) * 2 * wide * (1.05 - 0.85 * s), hang = r() * r() * (0.01 + 0.17 * long), y = path(s) - abs(off) * 0.42 - hang; if (y < 0.03) continue;
        dab(ca * s * long - sa * off, y, sa * s * long + ca * off * 0.7, H * (0.008 + 0.006 * r()) * fine, H * 0.0042 * fine, PI / 2 + ca * (0.5 - 0.3 * r()), own * (0.1 + 0.16 * side + 0.16 * s + 0.1 * r()) * (1 - 2.2 * hang), 0);
      }
      if (laden) for (let j = 0, m = 7 + 120 * long; j < m; j++) {
        const s = 0.16 + 0.84 * (j + r()) / m, off = (r() - 0.5) * 1.5 * wide * (1 - 0.82 * s), lump = 0.5 + 0.5 * sin(s * 17 + i * 5 + k * 9); if (lump * 0.5 + 0.55 * laden < 0.38) continue;
        const b = H * (0.0046 + 0.0066 * laden * (1.15 - 0.6 * s) * (0.55 + 0.45 * lump)) * fine; dab(ca * s * long - sa * off, path(s) - abs(off) * 0.36 + 0.0065, sa * s * long + ca * off * 0.7 + 0.004, b * 1.65, b, ca * droop / long * 0.75, 0.46 + 0.34 * side + 0.14 * lump + 0.1 * r() - 0.1 * abs(off) / wide, 1);
      }
    }
  }
  return done((l, thin, over) => l * (0.66 + 0.5 * over) + 0.05 * over);
}
/** A Lombardy poplar: one tall flame of small upright boughs. */
const poplar = (seed) => broadleaf(seed, { wide: 0.34, spread: 0.074, base: 0.07, boughs: 46, big: 0.56, leaf: 0.8, plump: 0.72, tall: 2.1, point: 0.92 });
/** Canvas ink for one of these pictures. */
const ink = (light, other = 0, lamp = 0, a = 1) => `rgba(${light * 255 | 0},${other * 255 | 0},${lamp * 255 | 0},${a})`;
const poly = (g, fill, ...p) => { g.fillStyle = fill; g.beginPath(); p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); g.fill(); };

/** A cottage in three-quarter view, `s` pixels to the metre, standing on (x, y), with somebody at home. */
function cottage(g, x, y, s, r) {
  const w = (5 + r() * 3) * s, d = (3.4 + r()) * s, h = (2.6 + r() * 1.4) * s, k = (2.4 + r()) * s, L = r() < 0.5 ? -1 : 1, X = (q) => x + L * q, snow = 1;
  poly(g, ink(0.6), [X(0), y], [X(w), y], [X(w), y - h], [X(0), y - h]); poly(g, ink(0.36), [X(0), y], [X(-d), y], [X(-d), y - h], [X(-d / 2), y - h - k], [X(0), y - h]);
  // the light is behind the house, so the near side of the roof is in shade and the ridge and the lip of the eaves catch it
  const slope = g.createLinearGradient(0, y - h - k, 0, y - h + 0.3 * s); slope.addColorStop(0, ink(0.4, snow)); slope.addColorStop(1, ink(0.17, snow)); poly(g, ink(0.08), [X(0), y - h + 0.3 * s], [X(w), y - h + 0.3 * s], [X(w), y - h + 0.62 * s], [X(0), y - h + 0.62 * s]);
  g.fillStyle = ink(0.3); g.fillRect(X(w * 0.62) - 0.4 * s, y - h - k - 1.1 * s, 0.8 * s, 1.7 * s); g.fillStyle = ink(0.95, snow); g.fillRect(X(w * 0.62) - 0.5 * s, y - h - k - 1.3 * s, s, 0.3 * s);
  poly(g, slope, [X(0.3 * s), y - h + 0.3 * s], [X(w + 0.35 * s), y - h + 0.3 * s], [X(w - d / 2 + 0.35 * s), y - h - k], [X(-d / 2), y - h - k]); poly(g, ink(0.16, snow), [X(0.3 * s), y - h + 0.3 * s], [X(-d / 2), y - h - k], [X(-d / 2 - 0.25 * s), y - h - k + 0.1 * s], [X(-0.15 * s), y - h + 0.45 * s]);
  g.strokeStyle = ink(1, snow); g.lineWidth = max(1, 0.24 * s); g.beginPath(); g.moveTo(X(-d / 2 - 0.2 * s), y - h - k); g.lineTo(X(w - d / 2 + 0.35 * s), y - h - k); g.stroke(); g.strokeStyle = ink(0.62, snow); g.lineWidth = max(1, 0.18 * s); g.beginPath(); g.moveTo(X(0.3 * s), y - h + 0.26 * s); g.lineTo(X(w + 0.35 * s), y - h + 0.26 * s); g.stroke();
  const n = 2 + (r() * 2 | 0); for (let i = 0; i < n; i++) { const wx = X(w * (i + 0.5) / n) - 0.42 * s; g.fillStyle = ink(0.4, 0, r() < 0.75 ? 0.95 : 0.1); g.fillRect(wx, y - h * 0.72, 0.85 * s, 1 * s); g.fillStyle = ink(0.2, 0, 0.1); g.fillRect(wx + 0.36 * s, y - h * 0.72, 0.14 * s, s); g.fillRect(wx, y - h * 0.72 + 0.42 * s, 0.85 * s, 0.13 * s); g.fillStyle = ink(0.8); g.fillRect(wx - 0.1 * s, y - h * 0.72 + s, 1.05 * s, 0.16 * s); } if (r() < 0.7) { g.fillStyle = ink(0.4, 0, 0.9); g.fillRect(X(-d / 2) - 0.35 * s, y - h * 0.7, 0.7 * s, 0.95 * s); }
}
/** The parish church: a tower with a clock on it, a spire with a weathercock, a nave between buttresses, a chancel, a porch, and some of the parish outside. */
function church(g, x, y, s, r) {
  const P = (u, v) => [x + u * s, y - v * s], face = (k, o, ...p) => poly(g, ink(k, o), ...p.map((q) => P(...q))), box = (u, v, w, h, k, o = 0, l = 0, a = 1) => { g.fillStyle = ink(k, o, l, a); g.fillRect(x + u * s, y - (v + h) * s, w * s, h * s); };
  const arch = (u, v, w, h, fill) => { g.fillStyle = fill; g.beginPath(); g.moveTo(...P(u - w / 2, v)); g.lineTo(...P(u - w / 2, v + h * 0.56)); g.quadraticCurveTo(...P(u - w / 2, v + h * 0.86), ...P(u, v + h)); g.quadraticCurveTo(...P(u + w / 2, v + h * 0.86), ...P(u + w / 2, v + h * 0.56)); g.lineTo(...P(u + w / 2, v)); g.fill(); };
  const stone = (u, v, w, h, k) => { box(u, v, w, h, k); for (let i = 0; i < w * h * 1.5; i++) box(u + r() * (w - 0.6), v + r() * (h - 0.3), 0.35 + 0.4 * r(), 0.24, r() < 0.5 ? k * 0.55 : k * 1.45, 0, 0, 0.4); }, glass = (u, v, w, h, k) => { arch(u, v - 0.12, w + 0.4, h + 0.32, ink(0.86)); arch(u, v, w, h, ink(0.3, 0, k)); box(u - 0.07, v, 0.14, h * 0.86, 0.16); };
  // roofs: courses of slate, with light along the ridge and the lip of the eaves
  const roof = (a, b, eave, ridge, hip) => { face(0.26, 0.4, [a, eave], [b, eave], [b - hip, ridge], [a + 0.2, ridge]); for (let v = eave + 0.35, k = 0; v < ridge; v += 0.42, k++) box(a, v, b - a - hip * (v - eave) / (ridge - eave), 0.12, k % 2 ? 0.4 : 0.12, 0.3, 0, 0.42); box(a, ridge - 0.08, b - a - hip, 0.22, 0.95, 0.5); box(a, eave - 0.12, b - a, 0.18, 0.7, 0.3); };
  // the chancel, and the end of it that faces the light
  stone(14, 0, 5.4, 3.9, 0.42); face(0.78, 0, [19.4, 0], [20.9, 0], [20.9, 3.9], [20.1, 7.3], [19.4, 3.9]); roof(13.8, 19.7, 3.9, 7.2, -0.4); for (const u of [15.6, 18]) glass(u, 1.2, 0.8, 2, 0.62);
  stone(0, 0, 14, 5.3, 0.46); roof(-0.2, 14.4, 5.3, 9.8, 0.5); face(0.8, 0, [14, 5.2], [14.9, 5.2], [14.2, 9.7]);
  for (let i = 0; i < 5; i++) { const u = 2.5 + i * 2.8; if (i !== 1) glass(u - 1.15, 1.5, 1.1, 3, 0.9); face(0.3, 0, [u, 0], [u + 0.75, 0], [u + 0.7, 2.6], [u + 0.5, 4.4], [u, 4.7]); face(0.88, 0, [u + 0.56, 0], [u + 0.8, 0], [u + 0.74, 2.6], [u + 0.54, 4.4]); }
  face(0.56, 0, [2.6, 0], [5.4, 0], [5.4, 2.4], [4, 4.1], [2.6, 2.4]); arch(4, 0, 1.3, 2.3, ink(0.1, 0, 0.35)); g.lineWidth = 0.3 * s; g.strokeStyle = ink(0.9, 0.4); g.beginPath(); g.moveTo(...P(2.3, 2.2)); g.lineTo(...P(4, 4.25)); g.lineTo(...P(5.7, 2.2)); g.stroke();
  // the tower, in stages, each a little further in than the last
  for (const [v, h, w] of [[0, 5.4, 4.8], [5.4, 4.1, 4.5], [9.5, 4, 4.3]]) { stone(-4.6, v, w, h, 0.44); face(0.8, 0, [-4.6, v], [-4.6, v + h], [-5.9 + (4.8 - w) * 0.6, v + h], [-5.9 + (4.8 - w) * 0.6, v]); box(-6, v + h - 0.14, w + 1.55, 0.26, 0.92); } box(-6.1, 0, 6.4, 0.6, 0.6);
  face(0.32, 0, [-0.4, 0], [0.5, 0], [0.36, 5], [0.1, 9.2], [-0.4, 9.4]); face(0.3, 0, [-4.9, 0], [-4, 0], [-4.05, 5], [-4.25, 9.2], [-4.6, 9.4]);
  glass(-2.3, 1.4, 1.2, 3.1, 0.8); for (const u of [-3.1, -1.5]) { arch(u, 10, 1.15, 2.9, ink(0.84)); arch(u, 10.1, 0.85, 2.6, ink(0.05)); for (let v = 10.3; v < 12; v += 0.4) box(u - 0.42, v, 0.84, 0.14, 0.5); }
  g.fillStyle = ink(0.9); g.beginPath(); g.arc(...P(-2.3, 7.6), 1.02 * s, 0, 7); g.fill(); g.fillStyle = ink(0.4, 0, 0.72); g.beginPath(); g.arc(...P(-2.3, 7.6), 0.8 * s, 0, 7); g.fill(); g.strokeStyle = ink(0.03); g.lineWidth = 0.17 * s; g.beginPath(); g.moveTo(...P(-2.86, 7.93)); g.lineTo(...P(-2.3, 7.6)); g.lineTo(...P(-2.66, 7.35)); g.stroke(); // ten to eight, which is about right for the light
  // the spire comes up from inside the battlements
  face(0.86, 0.3, [-5.3, 13.6], [-4, 13.6], [-2.75, 26.4]); face(0.34, 0.3, [-4, 13.6], [-1.3, 13.6], [-2.75, 26.4]); face(0.2, 0.3, [-1.3, 13.6], [-0.4, 13.6], [-2.75, 26.4]); for (const v of [17.2, 20.6, 23.4]) { const k = (26.4 - v) / 12.8; box(-2.75 - 2.55 * k, v, 4.9 * k, 0.2, 0.7, 0, 0, 0.75); }
  for (const [u, v, w] of [[-2.65, 14.3, 1.15], [-2.72, 19, 0.7]]) { face(0.7, 0, [u - w * 0.7, v], [u + w * 0.7, v], [u + w * 0.62, v + w * 1.5], [u, v + w * 2.5], [u - w * 0.62, v + w * 1.5]); arch(u, v + 0.1, w * 0.7, w * 1.6, ink(0.05)); }
  for (let i = 0; i < 7; i++) box(-5.9 + i * 0.93, 13.5, 0.56, 0.85, i < 2 ? 0.86 : 0.52); box(-6, 13.2, 6, 0.42, 0.62);
  box(-2.84, 26, 0.17, 2, 0.9); box(-3.3, 27, 1.1, 0.16, 0.9); face(0.95, 0, [-3.35, 28.1], [-2.5, 27.95], [-2.05, 28.75], [-2.62, 28.35], [-3.1, 28.75]);
  // the wall, and everybody who used to come
  box(-13, 0, 37, 0.9, 0.3); box(-13, 0.86, 37, 0.18, 0.75); for (let i = 0; i < 9; i++) { const u = -12 + i * 4.1 + r(), h = 1.5 + r() * 0.8; if (u > -7 && u < 1) continue; arch(u, 0.2, 0.75, h, ink(0.62)); box(u - 0.37, 0.2, 0.16, h * 0.6, 0.95); }
}

const LONG = 4096, TALL = 256;

/**
 * Downtown after dark, in two rows on one strip: the top two thirds are the towers, the bottom third is the waterfront in front of them. Measures are in metres, up from
 * whichever ground is being built on. Green is a lamp's hue times how bright it is, so that it can be divided out again and the edges of a lamp keep its colour.
 */
function downtown(g, s) {
  const r = dice(33), any = (a, b) => a + (b - a) * r(), one = (...a) => a[(r() * a.length) | 0], AMBER = 0.02, WARM = 0.1, COOL = 0.24, CYAN = 0.4, PINK = 0.62, RED = 0.82; let G = 256;
  const bar = (x, y, w, h, fill) => { g.fillStyle = fill; g.fillRect(x * s, G - (y + h) * s, w * s, h * s); }, lamp = (x, y, w, h, hue, k) => bar(x, y, w, h, ink(0.4, hue * k, k)), line = (fill, wide, ...p) => { g.strokeStyle = fill; g.lineWidth = wide * s; g.beginPath(); p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x * s, G - y * s)); g.stroke(); };
  // A wall is lit from the street, so it's palest at the foot. The side that faces away from us is darker.
  const wall = (x, y, w, h, k) => { const q = g.createLinearGradient(0, G - (y + h) * s, 0, G); q.addColorStop(0, ink(k * 0.62)); q.addColorStop(0.7, ink(k * 0.86)); q.addColorStop(1, ink(min(1, k * 1.5 + 0.12))); bar(x, y, w, h, q); };
  /** Who's in: offices keep whole runs of a floor on for the cleaners, flats have a room here and a room there, and the old towers are lit up and down between their piers. */
  const lit = (x, y, w, h, { kind = 'homes', floor = 3.3, bay = 2.8, on = 0.3, hue = WARM, tall = 0.52, wide = 0.6, k = 1 } = {}) => {
    const n = max(1, Math.round(w / bay)), b = w / n, m = floor_((h - 1.6) / floor), cols = Array.from({ length: n }, () => [r() < on * 1.5, r() * 0.7, 0.2 + r() * 0.8]);
    for (let j = 0; j < m; j++) {
      const run = r() < on, a = r() * 0.75 - 0.1, len = 0.2 + 0.9 * r() * r() + (r() < 0.3 ? 1 : 0), lum = 0.34 + 0.5 * r(); let room = false, rh = hue, rk = 0;
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n, v = (j + 0.5) / m; if (kind === 'homes' && (i === 0 || r() < 0.55)) { room = r() < on; rh = r() < 0.12 ? COOL : hue * r() * 1.2; rk = 0.28 + 0.62 * r() ** 1.6; }
        const yes = kind === 'homes' ? room : kind === 'piers' ? cols[i][0] && v > cols[i][1] && v < cols[i][1] + cols[i][2] && r() < 0.86 : run && u > a && u < a + len; if (!yes && !(kind === 'office' && r() < 0.025)) continue;
        const q = (kind === 'homes' ? rk : kind === 'piers' ? 0.4 + 0.4 * r() : yes ? lum * (0.9 + 0.2 * r()) : 0.3) * k; lamp(x + (i + (1 - wide) / 2) * b, y + 1.2 + (j + 0.2) * floor, b * wide, floor * tall, kind === 'homes' ? rh : hue, min(1, q));
      }
    }
  }, floor_ = floor;
  /** A block with two of its sides showing. */
  const block = (x, w, h, k, how, { y = 0, side = 0.26, cap = true } = {}) => { const d = w * side; wall(x, y, d, h, k * 0.5); wall(x + d, y, w - d, h, k); lit(x, y, d, h, { ...how, bay: (how.bay ?? 2.8) * 0.5, k: 0.55 }); lit(x + d + 0.6, y, w - d - 1.2, h, how); if (cap) { bar(x, y + h - 0.7, d, 0.7, ink(k * 0.6)); bar(x + d, y + h - 0.7, w - d, 0.7, ink(min(1, k * 1.25))); } };
  const mast = (x, y, h) => { line(ink(0.34), 0.5, [x, y], [x, y + h]); lamp(x - 0.55, y + h - 0.4, 1.1, 1.1, RED, 1); }, gear = (x, y, w) => { bar(x + w * 0.2, y, w * 0.3, 2.6, ink(0.26)); bar(x + w * 0.58, y, w * 0.2, 1.7, ink(0.34)); }, glowUp = (x, y, w, h, hue, k) => { for (let i = 0, n = 9; i < n; i++) lamp(x, y + (h * i) / n, w, h / n + 0.2, hue, k * (1 - i / n) ** 1.5); };
  const sign = (text, x, y, size, hue, k = 1) => { g.font = `900 ${size * s * 1.36}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = ink(0.4, hue * k, k); g.fillText(text, x * s, G - y * s); }, blade = (text, x, y, size, hue) => { [...text].forEach((c, i) => sign(c, x, y - i * size * 1.22, size, hue)); };

  const TOWERS = {
    slab: (x, p) => { const w = any(22, 34), h = any(66, 88) * p, hue = one(COOL, COOL, WARM); block(x, w, h, any(0.34, 0.5), { kind: 'office', on: any(0.26, 0.5), hue, bay: 1.9, wide: 0.86, tall: 0.42 }); gear(x, h, w); if (r() < 0.6) lamp(x + w * 0.62, h - 4.6, w * 0.3, 2.6, one(CYAN, PINK, RED), 0.95); return w; },
    deco: (x, p) => { const w = any(26, 34), H = any(74, 84) * p, k = any(0.46, 0.6), how = { kind: 'piers', on: any(0.3, 0.5), bay: 2.3, wide: 0.42, tall: 0.62, hue: WARM }; let y = 0; for (const [a, t] of [[1, 0.42], [0.76, 0.27], [0.52, 0.17], [0.3, 0.09]]) { block(x + (w * (1 - a)) / 2, w * a, H * t, k, how, { y, side: 0.24 }); y += H * t; if (a < 1) glowUp(x + (w * (1 - a)) / 2 + 0.6, y - H * t, w * a - 1.2, H * t * 0.34, a < 0.4 ? AMBER : WARM, 0.5); } poly(g, ink(0.7), [(x + w * 0.36) * s, G - y * s], [(x + w * 0.64) * s, G - y * s], [(x + w * 0.5) * s, G - (y + 7 * p) * s]); mast(x + w / 2, y + 5 * p, 6 * p); return w; },
    flats: (x, p) => { const w = any(15, 22), h = any(40, 68) * p, k = any(0.3, 0.44); block(x, w, h, k, { on: any(0.26, 0.44), bay: 2.5, floor: 3.1 }); for (let y = 3.1; y < h - 2; y += 3.1) bar(x + w * 0.26, y, w * 0.74, 0.36, ink(k * 0.55)); gear(x, h, w); return w; },
    drum: (x, p) => { const w = any(22, 27), h = any(62, 80) * p, n = 14, ease = (u) => 0.5 - 0.5 * cos(u * PI); for (let i = 0; i < n; i++) { const a = ease(i / n), b = ease((i + 1) / n), u = (i + 0.5) / n; wall(x + w * a, 0, w * (b - a) + 0.3, h - 7 * abs(u - 0.8) * p, 0.14 + 0.46 * sin(u * PI) ** 1.4 * (0.4 + 0.6 * u)); } for (let y = 4; y < h - 9; y += 3.4) if (r() < 0.5) { const a = r() * 0.6, b = a + 0.2 + 0.5 * r(), k = 0.24 + 0.4 * r(); for (let i = 0; i < n; i++) { const u = (i + 0.5) / n; if (u > a && u < b) lamp(x + w * ease(i / n) + 0.2, y, w * (ease((i + 1) / n) - ease(i / n)) - 0.2, 1.3, COOL, k * (0.4 + 0.6 * sin(u * PI))); } } lamp(x + 0.8, h - 8.2 * p, w - 1.6, 1, CYAN, 0.9); return w; },
    needle: (x) => { poly(g, ink(0.44), [(x + 5) * s, G], [(x + 13) * s, G], [(x + 10) * s, G - 66 * s], [(x + 8) * s, G - 66 * s]); for (const [y, a, b, k] of [[56, 3, 6.4, 0.4], [58.4, 6.4, 8, 0.6], [61, 8, 5, 0.34], [63.6, 5, 2.4, 0.5]]) poly(g, ink(k), [(x + 9 - a) * s, G - y * s], [(x + 9 + a) * s, G - y * s], [(x + 9 + b) * s, G - (y + 2.6) * s], [(x + 9 - b) * s, G - (y + 2.6) * s]); lamp(x + 1.6, 59.2, 14.8, 1.1, WARM, 1); lamp(x + 3.6, 62.2, 10.8, 0.8, CYAN, 0.8); line(ink(0.4), 1.2, [x + 9, 66], [x + 9, 80]); line(ink(0.4), 0.6, [x + 9, 80], [x + 9, 91]); for (const y of [32, 48, 74, 90]) lamp(x + 8.4, y, 1.2, 1.2, RED, 1); return 18; },
    twins: (x, p) => { const h = any(70, 80) * p, k = any(0.36, 0.46), how = { kind: 'office', on: 0.42, hue: WARM, bay: 1.7, wide: 0.84, tall: 0.42 }; block(x, 15, h, k, how); block(x + 23, 15, h, k, how); bar(x + 14, h * 0.6, 10, 3.4, ink(0.34)); lamp(x + 15, h * 0.6 + 1, 8, 1.2, WARM, 0.8); for (const o of [0, 23]) { poly(g, ink(0.5), [(x + o) * s, G - h * s], [(x + o + 15) * s, G - h * s], [(x + o + 9.4) * s, G - (h + 9) * s], [(x + o + 7) * s, G - (h + 9) * s]); mast(x + o + 8.2, h + 9, 4); } return 38; },
    site: (x, p) => { const w = 24, h = 46 * p; for (let y = 0; y <= h; y += 4.2) bar(x, y, w, 0.8, ink(0.3)); for (let i = 0; i <= 5; i++) bar(x + (i * (w - 1)) / 5, 0, 0.9, h, ink(0.26)); for (let i = 0; i < 9; i++) lamp(x + any(1, w - 2), 4.2 * ((r() * h) / 4.2 | 0) + 2.8, 0.9, 0.9, WARM, 1); const X = x + w * 0.7, top = h + 26; line(ink(0.42), 1, [X, 0], [X, top + 5]); line(ink(0.42), 0.8, [X - 34, top], [X + 13, top]); line(ink(0.34), 0.3, [X - 32, top], [X, top + 5], [X + 12, top]); bar(X + 9, top - 3, 4, 3, ink(0.3)); line(ink(0.3), 0.25, [X - 22, top], [X - 22, top - 17]); for (const q of [X - 34, X + 12.6]) lamp(q, top, 1.2, 1.2, RED, 1); lamp(X - 0.6, top + 5, 1.2, 1.2, RED, 1); return w + 4; },
  };
  const tall = (x) => 0.62 + 0.38 * max(cos(((x - 380) / 1500) * PI * 2 * 2) * 0.5 + 0.5, cos(((x - 1030) / 1500) * PI * 2) ** 3); // there are two middles to this town
  for (let x = 0; x < 1494;) { const w = min(any(13, 26), 1500 - x), h = any(12, 34) * tall(x); block(x, w, h, any(0.24, 0.36), { kind: one('homes', 'homes', 'office'), on: any(0.16, 0.32) }); gear(x, h, w); x += w; }
  const order = ['flats', 'slab', 'deco', 'flats', 'drum', 'slab', 'needle', 'flats', 'twins', 'slab', 'flats', 'deco', 'site', 'flats', 'slab', 'drum', 'flats', 'slab', 'deco', 'slab', 'flats', 'twins', 'drum', 'flats']; let turn = 0; for (let x = 6; x < 1452;) { const p = tall(x); x += TOWERS[order[turn++ % order.length]](x, p) + any(2, 34) * (1.5 - p); }

  // ---- and down by the water
  G = 384; g.clearRect(0, 256, LONG, 128);
  const tank = (x, y) => { for (const o of [0, 3]) line(ink(0.3), 0.3, [x + o, y], [x + o, y + 2]); bar(x - 0.4, y + 2, 3.8, 3, ink(0.42)); poly(g, ink(0.5), [(x - 0.7) * s, G - (y + 5) * s], [(x + 3.7) * s, G - (y + 5) * s], [(x + 1.5) * s, G - (y + 6.6) * s]); }, shop = (x, w) => { const hue = one(WARM, WARM, WARM, AMBER, CYAN, PINK, COOL); bar(x, 0, w, 4.2, ink(0.3)); lamp(x + 0.6, 0.9, w - 1.2, 2.2, hue, any(0.6, 0.95)); for (let u = x + 2.6; u < x + w - 1; u += 2.6) bar(u, 0.9, 0.4, 2.2, ink(0.2)); if (r() < 0.6) bar(x + 0.2, 3.1, w - 0.4, 1, ink(0.7)); else lamp(x + 1, 3.5, w * 0.6, 0.8, one(PINK, CYAN, RED), 1); };
  const QUAY = {
    walkup: (x) => { const w = any(10, 17), h = 5 + 3.4 * ((3 + r() * 5) | 0), k = any(0.3, 0.56); block(x, w, h, k, { on: any(0.26, 0.5), bay: 2.7, floor: 3.4, tall: 0.5, wide: 0.46 }, { side: 0.14 }); shop(x, w); if (r() < 0.45) tank(x + any(2, w - 6), h); if (r() < 0.4) for (let y = 5.4, q = 0; y < h - 3; y += 3.4, q++) { bar(x + w * 0.5, y, w * 0.34, 0.32, ink(0.12)); line(ink(0.12), 0.26, [x + w * (q % 2 ? 0.5 : 0.84), y], [x + w * (q % 2 ? 0.84 : 0.5), y + 3.4]); } return w; },
    shed: (x) => { const n = 3 + (r() * 2 | 0), b = 9; for (let i = 0; i < n; i++) { poly(g, ink(0.3 + 0.1 * (i % 2)), [(x + i * b) * s, G], [(x + (i + 1) * b) * s, G], [(x + (i + 1) * b) * s, G - 8 * s], [(x + i * b) * s, G - 12.4 * s]); bar(x + i * b, 8, 0.4, 4.4, ink(0.75)); lamp(x + i * b + 2, 4.6, 5, 2.4, AMBER, r() < 0.6 ? 0.42 : 0.12); } lamp(x + 1, 0, 3.4, 3.6, WARM, 0.8); return n * b; },
    hotel: (x) => { block(x, 22, 27, 0.44, { on: 0.52, bay: 2.8, floor: 3.3, tall: 0.5, wide: 0.5 }, { side: 0.16 }); shop(x, 22); for (let i = 0; i < 6; i++) line(ink(0.3), 0.3, [x + 2 + i * 3.6, 27], [x + 2 + i * 3.6, 33]); sign('HOTEL', x + 11, 28.6, 4.6, RED); return 22; },
    show: (x) => { block(x, 25, 15, 0.42, { on: 0.1 }, { side: 0.1 }); lamp(x + 1, 4.6, 23, 3, WARM, 1); for (let i = 0; i < 14; i++) lamp(x + 1.2 + i * 1.65, 4, 0.6, 0.6, AMBER, 1); shop(x, 25); bar(x + 10.6, 8, 4.4, 22, ink(0.2)); blade('FLUSH', x + 12.8, 26, 3, PINK); for (let y = 9; y < 30; y += 1.4) for (const o of [10.4, 14.6]) lamp(x + o, y, 0.6, 0.6, WARM, 1); return 25; },
    gents: (x) => { const w = 26, h = 14; block(x, w, h, 0.36, { on: 0.3, floor: 3.4 }, { side: 0.12 }); shop(x, w); for (const o of [4, 13, 22]) line(ink(0.3), 0.4, [x + o, h], [x + o, h + 4]); lamp(x + 2, h + 3, 22, 13, CYAN, 0.34); for (const [o, skirt] of [[8, 0], [18, 1]]) { const X = x + o, y = h + 4; g.fillStyle = ink(0.4, COOL, 1); g.beginPath(); g.arc(X * s, G - (y + 9.6) * s, 1.15 * s, 0, 7); g.fill(); if (skirt) poly(g, ink(0.4, COOL, 1), [(X - 1) * s, G - (y + 8) * s], [(X + 1) * s, G - (y + 8) * s], [(X + 2.5) * s, G - (y + 3) * s], [(X - 2.5) * s, G - (y + 3) * s]); else lamp(X - 1.7, y + 4, 3.4, 4, COOL, 1); lamp(X - 1.1, y + 0.6, 0.9, 3.6, COOL, 1); lamp(X + 0.2, y + 0.6, 0.9, 3.6, COOL, 1); } bar(x + 12.8, h + 4, 0.3, 11, ink(0.4, COOL, 1)); return w; },
    noodles: (x) => { block(x, 15, 11, 0.4, { on: 0.6, floor: 3.4 }, { side: 0.1 }); shop(x, 15); bar(x + 1, 10.4, 13, 4.6, ink(0.16)); sign('NOODLES', x + 7.5, 11.4, 2.4, AMBER); return 15; },
    wheel: (x) => { const X = x + 22, Y = 22.5, R = 18.5; for (const o of [-9, 9]) line(ink(0.4), 0.8, [X + o, 0], [X, Y]); for (let i = 0; i < 20; i++) { const a = (i / 20) * PI * 2; line(ink(0.4, PINK * 0.34, 0.34), 0.3, [X, Y], [X + cos(a) * R, Y + sin(a) * R]); } for (const [q, hue, k] of [[R, PINK, 0.95], [R * 0.93, CYAN, 0.6], [2, WARM, 1]]) { g.strokeStyle = ink(0.4, hue * k, k); g.lineWidth = 0.75 * s; g.beginPath(); g.arc(X * s, G - Y * s, q * s, 0, 7); g.stroke(); } for (let i = 0; i < 20; i++) { const a = ((i + 0.5) / 20) * PI * 2; lamp(X + cos(a) * (R + 1.3) - 0.8, Y + sin(a) * (R + 1.3) - 1.1, 1.7, 1.9, i % 2 ? WARM : COOL, 0.9); } bar(x + 6, 0, 32, 3, ink(0.3)); for (let i = 0; i < 6; i++) lamp(x + 7 + i * 5.2, 0.6, 3.6, 1.8, one(AMBER, PINK, CYAN), 0.8); return 45; },
    bridge: (x) => { const L = 236, a = x + 46, b = x + L - 46, deck = 8.6, top = 41, cable = (X) => { const u = X < a ? (X - a) / 60 : X > b ? (X - b) / 60 : 0; return X < a || X > b ? max(deck, top - abs(u) * 44) : deck + 3 + (top - deck - 3) * ((X - (a + b) / 2) / ((b - a) / 2)) ** 2; }; for (let X = x + 6; X < x + L - 4; X += 4.4) line(ink(0.3), 0.18, [X, deck], [X, cable(X)]); bar(x, deck - 1.8, L, 1.8, ink(0.42)); lamp(x, deck - 0.7, L, 0.4, AMBER, 0.6); for (const X of [a, b]) { for (const o of [-2.2, 1.2]) bar(X + o, 0, 1.6, top + 2, ink(0.5)); for (const y of [14, 25, 38]) bar(X - 2.2, y, 5, 1.4, ink(0.5)); glowUp(X - 2.2, 9, 1.6, 20, WARM, 0.8); glowUp(X + 1.2, 9, 1.6, 20, WARM, 0.8); lamp(X - 0.6, top + 2, 1.2, 1.2, RED, 1); } for (let X = x + 2; X < x + L; X += 2.2) lamp(X, cable(X) - 0.3, 0.8, 0.8, COOL, 0.95); for (let X = x + 8; X < x + L; X += 14) lamp(X, deck + 3, 0.9, 0.9, WARM, 1); return L; },
  };
  const street = ['walkup', 'walkup', 'hotel', 'walkup', 'shed', 'noodles', 'walkup', 'walkup', 'wheel', 'walkup', 'gents', 'walkup', 'walkup', 'show', 'walkup', 'bridge', 'walkup', 'noodles', 'walkup', 'shed', 'walkup', 'walkup']; turn = 0;
  for (let x = 3; x < 1484;) { const kind = street[turn++ % street.length]; if (x + { bridge: 240, wheel: 48 }[kind] > 1492) continue; const w = QUAY[kind](x); x += w + (r() < 0.3 ? any(6, 20) : any(0, 1.5)); }
  // trees along the embankment, a lamp to every other one, and the wall itself
  for (let x = 2; x < 1496; x += any(6, 15)) { const R = any(1.5, 2.6), X = x * s, Y = G - (R + 2) * s; for (let i = 0; i < 16; i++) { const a = r() * 7, q = R * s * r() ** 0.5; g.fillStyle = ink(0.1 + 0.3 * r() * (0.6 - 0.4 * sin(a))); g.beginPath(); g.arc(X + cos(a) * q, Y + sin(a) * q * 0.8, R * s * 0.36, 0, 7); g.fill(); } bar(x - 0.15, 0, 0.3, 2.2, ink(0.12)); } for (let x = 5; x < 1498; x += 18.75) { bar(x, 0, 0.24, 5, ink(0.3)); lamp(x - 0.55, 4.9, 1.3, 1.1, WARM, 1); } bar(0, 0, 1500, 1.1, ink(0.36));
}
const strip = (metres, draw, high = TALL) => {
  const c = document.createElement('canvas'); c.width = LONG; c.height = high; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; draw(g, LONG / metres);
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.premultiplyAlpha = true; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 16; t.userData = { metres, tall: high / (LONG / metres), shared: true }; return t;
};
/** Stamps a picture on the strip, `tall` metres high with its foot at `x`, going round the join. */
const stamp = (g, s, pic, x, tall, { flip = false, sink = 0 } = {}) => { const h = tall * s, w = (h * pic.width) / pic.height; for (const o of [0, LONG, -LONG]) { const X = x * s + o; if (X + w < 0 || X - w > LONG) continue; g.save(); g.translate(X, TALL + sink * s); if (flip) g.scale(-1, 1); g.drawImage(pic, -w / 2, -h, w, h); g.restore(); } };

const STRIPS = {
  // Farmland: woods, hedgerow oaks, a line of poplars, and a village round its church.
  country: () => strip(560, (g, s) => {
    const r = dice(5), oaks = [1, 2, 3, 4].map((i) => broadleaf(i * 7, { base: 0.16 + 0.03 * i, spread: 0.52 - 0.04 * i, boughs: 26 + i * 2 })), round = [5, 6].map((i) => broadleaf(i * 11, { wide: 1.36, spread: 0.56, base: 0.14, boughs: 34 })), poplars = [7, 8, 9].map(poplar), firs = [2, 5].map((i) => conifer(i)), bush = [9, 10].map((i) => broadleaf(i * 5, { wide: 2.3, spread: 0.84, base: 0.02, boughs: 20, big: 1.9 }));
    const wood = (a, b, n, lo, hi) => { for (let i = 0; i < n; i++) { const x = a + (b - a) * ((i + r()) / n), k = r(); stamp(g, s, k < 0.2 ? firs[r() * 2 | 0] : k < 0.5 ? round[r() * 2 | 0] : oaks[r() * 4 | 0], x, lo + (hi - lo) * r(), { sink: 0.4 }); } }, scrub = (a, b, n) => { for (let i = 0; i < n; i++) stamp(g, s, bush[r() * 2 | 0], a + (b - a) * ((i + r()) / n), 2 + r() * 2.4, { sink: 0.3 }); };
    scrub(0, 560, 60); wood(4, 78, 34, 8, 15); for (const x of [96, 118, 131, 163]) stamp(g, s, oaks[r() * 4 | 0], x, 9 + r() * 5, { sink: 0.3 });
    for (let i = 0, x = 188; i < 9; i++, x += 4.6 + r() * 4.2) stamp(g, s, poplars[r() * 3 | 0], x, i === 6 ? 9.5 : 13.5 + r() * 9.5, { sink: 0.3 });
    church(g, 330 * s, TALL, s, r); for (const x of [272, 286, 297, 309, 358, 370, 382]) cottage(g, x * s, TALL + 0.2 * s, s, r); wood(262, 392, 13, 6, 10); scrub(262, 392, 16); wood(424, 470, 20, 8, 14); for (const x of [489, 512, 536, 548]) stamp(g, s, round[r() * 2 | 0], x, 8 + r() * 5, { sink: 0.3 });
  }),
  // High country: firs under snow, thick and thin, and a few chalets with their lamps lit.
  alpine: () => strip(560, (g, s) => {
    const r = dice(9), drift = (x, w, h) => { const q = g.createLinearGradient((x - w / 2) * s, 0, (x + w / 2) * s, 0); q.addColorStop(0, ink(0.34, 1)); q.addColorStop(0.55, ink(0.52, 1)); q.addColorStop(1, ink(0.66, 1)); g.fillStyle = q; g.beginPath(); g.moveTo((x - w / 2) * s, TALL); g.bezierCurveTo((x - w * 0.22) * s, TALL, (x - w * 0.2) * s, TALL - h * s, x * s, TALL - h * s); g.bezierCurveTo((x + w * 0.2) * s, TALL - h * s, (x + w * 0.22) * s, TALL, (x + w / 2) * s, TALL); g.fill(); }, firs = [1, 2, 3, 4, 5, 6].map((i) => conifer(i, { slim: 0.8 + 0.09 * i })), wood = (a, b, n, lo, hi) => { for (let i = 0; i < n; i++) { const h = lo + (hi - lo) * r() ** 1.4; const x = a + (b - a) * ((i + r()) / n); stamp(g, s, firs[r() * 6 | 0], x, h, { sink: h * 0.085 + r() * 0.5 }); drift(x + (r() - 0.5) * 0.6, h * (0.3 + 0.14 * r()), h * 0.035 + 0.3 * r()); } };
    wood(0, 560, 60, 6, 13); wood(10, 120, 52, 9, 24); for (const x of [168, 188, 205, 238]) cottage(g, x * s, TALL + 0.2 * s, s * 1.15, r); wood(150, 250, 11, 9, 19); wood(290, 430, 64, 9, 25); for (const x of [462, 484]) cottage(g, x * s, TALL + 0.2 * s, s * 1.15, r); wood(446, 556, 26, 8, 20);
  }),
  // The coast: pines that the wind has been at for a hundred years, and gorse.
  coast: () => strip(560, (g, s) => {
    const r = dice(14), pines = [1, 2, 3].map((i) => broadleaf(i * 17, { wide: 1.7, spread: 0.44, base: 0.52, boughs: 16, lean: 0.62 })), firs = [3, 6].map((i) => conifer(i, { slim: 0.9, bent: 0.13, snow: 0 })), bush = [4, 5].map((i) => broadleaf(i * 19, { wide: 2.5, spread: 0.84, base: 0, boughs: 20, lean: 0.25, big: 1.9 }));
    for (let i = 0; i < 100; i++) stamp(g, s, bush[r() * 2 | 0], r() * 560, 1.4 + r() * 2.6, { sink: 0.4 }); for (const [a, b, n] of [[20, 110, 13], [170, 200, 4], [300, 390, 14], [470, 500, 4]]) for (let i = 0; i < n; i++) stamp(g, s, r() < 0.7 ? pines[r() * 3 | 0] : firs[r() * 2 | 0], a + (b - a) * ((i + r()) / n), 6 + r() * 7, { sink: 0.3 });
    cottage(g, 236 * s, TALL + 0.2 * s, s, r); cottage(g, 432 * s, TALL + 0.2 * s, s, r);
  }),
  // Rock, cracked and leaning, and trees that caught fire some time ago.
  badlands: () => strip(560, (g, s) => {
    // each a clump of columns, the way lava cracks as it cools: broken off at a slant, with one side of every column to the light and the foot of it all lit from below
    const r = dice(21), crag = (x, tall) => {
      const n = 3 + (r() * 3 | 0) + (tall > 9 ? 2 : 0), lean = (r() - 0.5) * 0.34, cols = Array.from({ length: n }, (_, i) => { const u = (i + 0.5) / n - 0.5; return [u * tall * 0.62 + (r() - 0.5) * tall * 0.05, tall * (0.1 + 0.09 * r()) * 1.5, tall * (1 - 1.5 * u * u * 2 - 0.42 * r()), r()]; }).sort((a, b) => b[2] - a[2]);
      for (const [o, w, h, k] of cols) {
        const at = (u, y) => [(x + o + u * w * (1 - 0.3 * y / tall) + lean * y) * s, TALL - (y - 0.4) * s], cut = (k - 0.5) * w * 0.9, mid = 0.08 + 0.2 * k, lit = 0.2 + 0.24 * k; poly(g, ink(lit * 0.42), at(-0.5, 0), at(-mid, 0), at(-mid, h + cut * 0.1), at(-0.5, h - cut * 0.5)); poly(g, ink(lit), at(-mid, 0), at(0.5, 0), at(0.5, h + cut * 0.5), at(-mid, h + cut * 0.1)); poly(g, ink(0.74), at(-0.5, h - cut * 0.5), at(-mid, h + cut * 0.1), at(0.5, h + cut * 0.5), at(0.12, h + cut * 0.2 + w * 0.16));
        for (let y = 0.7 + r(); y < h - 0.5; y += 0.8 + 1.7 * r()) { const a = at(-0.5, y), b = at(0.5, y + (r() - 0.5) * 0.4); g.strokeStyle = ink(0.05); g.lineWidth = 0.13 * s; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); if (r() < 0.4) poly(g, ink(lit * 1.5), at(0.1 + 0.2 * r(), y), at(0.5, y + 0.1), at(0.5, y + 0.5)); }
      }
      const q = g.createLinearGradient(0, TALL, 0, TALL - tall * 0.5 * s); q.addColorStop(0, ink(0.5, 0, 1, 0.42)); q.addColorStop(0.5, ink(0.4, 0, 0.8, 0.12)); q.addColorStop(1, ink(0.4, 0, 0.6, 0)); g.save(); g.globalCompositeOperation = 'source-atop'; g.fillStyle = q; g.fillRect((x - tall) * s, TALL - tall * 0.5 * s, tall * 2 * s, tall * 0.5 * s); g.restore();
    };
    for (let i = 0; i < 40; i++) crag(9 + ((i + 0.7 * r()) / 40) * 542, 2.4 + 14 * r() ** 2.4);
    g.lineCap = 'round'; const limb = (x, y, a, l, w) => { if (l < 0.5) return; const X = x + cos(a) * l, Y = y - sin(a) * l; g.strokeStyle = ink(0.16); g.lineWidth = max(0.7, w * s); g.beginPath(); g.moveTo(x * s, TALL + y * s); g.lineTo(X * s, TALL + Y * s); g.stroke(); for (let i = 0; i < 2 + (r() < 0.4 ? 1 : 0); i++) limb(X, Y, a + (r() - 0.5) * 1.7, l * (0.5 + r() * 0.28), w * 0.6); };
    for (let i = 0; i < 9; i++) limb(20 + i * 62 + r() * 24, 0.3, 1.57 + (r() - 0.5) * 0.4, 2.6 + r() * 1.8, 0.42);
  }),
  city: () => strip(1500, downtown, 384),
};
/**
 * A mountain range. It is a real height field, ridge upon ridge, looked at from low down with the light coming from the right, so the
 * spurs hide what's behind them and throw shadows on each other. Red is light, green is bare rock, blue is how far off it is.
 */
const RANGE = { wide: 2048, tall: 128 };
let range; export const massif = () => {
  if (range) return range; const { wide: W, tall: T } = RANGE, D = 116, OCT = 6, PER = 5, H = new Float32Array(W * D), grad = [];
  for (let o = 0; o < OCT; o++) { const n = PER << o, r = dice(71 + o), g = new Float32Array(n * 64 * 2); for (let i = 0; i < n * 64; i++) { const a = r() * PI * 2; g[i * 2] = cos(a); g[i * 2 + 1] = sin(a); } grad.push([n, g]); }
  const perlin = (o, x, z) => {
    const [n, g] = grad[o], ix = floor(x), iz = floor(z), fx = x - ix, fz = z - iz, u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fz * fz * fz * (fz * (fz * 6 - 15) + 10), X = ((ix % n) + n) % n, X1 = X + 1 === n ? 0 : X + 1, Z = (iz & 63) * n, Z1 = ((iz + 1) & 63) * n;
    const a = (Z + X) * 2, b = (Z + X1) * 2, c = (Z1 + X) * 2, d = (Z1 + X1) * 2, A = g[a] * fx + g[a + 1] * fz, B = g[b] * (fx - 1) + g[b + 1] * fz, C = g[c] * fx + g[c + 1] * (fz - 1), E = g[d] * (fx - 1) + g[d + 1] * (fz - 1); return A + (B - A) * u + (C - A) * v + (A - B - C + E) * u * v;
  };
  const deep = 1.55; // how many of the biggest cells the range is through, against PER along it
  for (let k = 0, j = 0; j < D; j++) { const z = (j / D) * deep, rise = 0.16 + 0.84 * step(0.0, 0.95, j / D); for (let i = 0; i < W; i++, k++) {
    let x = (i / W) * PER, zz = z + 9, h = 0, a = 0.54, w = 1; const bx = perlin(1, x * 2, zz * 2 + 20) * 0.16; for (let o = 0; o < OCT; o++) { const f = 1 << o, n = 1 - abs(perlin(o, (x + bx) * f, zz * f)) * 1.55, q = n * n * w; h += q * a; w = clamp(q * 1.9); a *= 0.47; } H[k] = h * rise; } }
  const out = new Uint8Array(W * T * 4), light = new Float32Array(W * D), rock = new Float32Array(W * D), dx = PER / W, dz = deep / D, bump = field(PER * 32, 2);
  for (let j = 0; j < D; j++) { const J = j * W, up = min(j + 1, D - 1) * W, down = max(j - 1, 0) * W; let sh = 0; for (let i = W * 2 - 1; i >= 0; i--) { // twice round, so that the shadows go over the join
    const q = i % W, h = H[J + q]; sh = max(sh - dx * 0.62, h); if (i >= W) continue; const gx = ((H[J + ((q + 1) % W)] - H[J + ((q + W - 1) % W)]) / (2 * dx)) * 0.5, gz = ((H[up + q] - H[down + q]) / (2 * dz)) * 0.5, l = 1 / sqrt(1 + gx * gx + gz * gz), lit = clamp((-gx * 0.74 + 0.5 - gz * -0.34 * -1) * l * 1.05 + 0.08);
    light[J + q] = lit * (1 - 0.86 * step(0.0, 0.02, sh - h)); rock[J + q] = step(0.86, 1.32, sqrt(gx * gx + gz * gz) + (bump((q / W) * PER * 32, j * 0.55, 3) - 0.5) * 0.9 - h * 0.12); } }
  for (let i = 0; i < W; i++) { let top = 0; for (let j = 0; j < D; j++) { const k = j * W + i, far = j / D, y = (H[k] * 0.9 + far * 0.1) * T; if (y <= top) continue; const b = max(0, j - 1) * W + i, from = top; for (let v = floor(from); v < min(T, y); v++) { const f = clamp((v + 0.5 - from) / max(0.001, y - from)), p = (v * W + i) * 4, cover = clamp(y - v); if (v < from && v !== floor(from)) continue; const L = light[b] + (light[k] - light[b]) * f, R = rock[b] + (rock[k] - rock[b]) * f;
      out[p] = L * 255; out[p + 1] = R * 255; out[p + 2] = far * 255; out[p + 3] = max(out[p + 3], cover * 255); } top = y; }
    for (let v = max(1, min(T - 1, floor(top))), q = ((v - 1) * W + i) * 4; v < T; v++) { const p = (v * W + i) * 4; if (out[p + 3]) continue; out[p] = out[q]; out[p + 1] = out[q + 1]; out[p + 2] = out[q + 2]; } }
  range = new THREE.DataTexture(out, W, T); range.wrapS = THREE.RepeatWrapping; range.wrapT = THREE.ClampToEdgeWrapping; range.magFilter = THREE.LinearFilter; range.minFilter = THREE.LinearMipmapLinearFilter; range.generateMipmaps = true; range.anisotropy = 8; range.userData = { shared: true }; range.needsUpdate = true; return range;
};
const made = new Map();
/** A strip by name. Only the last two are kept: they are four megabytes each. */
export function silhouettes(name) { let t = made.get(name); if (!t) { t = STRIPS[name](); for (const [k, old] of made) { if (made.size < 2) break; old.dispose(); made.delete(k); } } else made.delete(name); made.set(name, t); return t; }

/** Clouds, ridges and ripples, all off one small picture of noise that repeats: soft noise twice over, a ridged one, and a fine one. */
let noise; export const noiseMap = () => {
  if (noise) return noise; const n = 256, d = new Uint8Array(n * n * 4), a = field(4, 6), b = field(4, 6), c = field(4, 5), e = field(16, 4);
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k += 4) { const x = i / n, y = j / n; d[k] = a(x * 4, y * 4, 1) * 255; d[k + 1] = b(x * 4, y * 4, 41) * 255; d[k + 2] = max(0, 1 - abs(2 * c(x * 4, y * 4, 81) - 1) * 1.6) * 255; d[k + 3] = e(x * 16, y * 16, 121) * 255; }
  noise = new THREE.DataTexture(d, n, n); noise.wrapS = noise.wrapT = THREE.RepeatWrapping; noise.magFilter = THREE.LinearFilter; noise.minFilter = THREE.LinearMipmapLinearFilter; noise.generateMipmaps = true; noise.anisotropy = 16; noise.userData = { shared: true }; noise.needsUpdate = true; return noise;
};
