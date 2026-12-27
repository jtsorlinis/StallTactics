// What makes one man's face his own. There is a small company of heads, each with its own nose, jaw and ears, and on top of that everybody has his
// own eyes, brows, mouth, years, freckles and chin that could do with a shave. The skull never changes, so any hat, hair or glasses fit anybody.
import { cached, paint, meshSDF, ellipsoid, capsule, smin, smax } from '../core/sdf.js';
import { headD } from './hair.js';
import { patch } from './faces.js';

const { sin, max, min, abs, exp, sqrt, floor, atan2 } = Math;
const sm = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const puff = (x, y, z, cx, cy, cz, r) => exp(-((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) / (r * r));
// Warmth where the blood is near the skin: the cheeks, the end of the nose, the ears.
const BLUSH = (x, y, z) => { const ax = abs(x), k = min(1, 0.9 * puff(ax, y, z, 0.092, 0.12, 0.13, 0.048) + 0.5 * puff(ax, y, z, 0, 0.134, 0.19, 0.034) + 0.6 * puff(ax, y, z, 0.18, 0.155, 0, 0.045)); return [1 + 0.18 * k, 1 - 0.34 * k, 1 - 0.25 * k]; };

// ------------------------------------------------------------------- noses
const wings = (x, y, z, w, h, d, r) => ellipsoid(abs(x), y, z, w, h, d, r, r * 0.86, r * 1.15);
/** How far a point is from each kind of nose, and how softly it grows out of the face. */
const NOSE = {
  round: [(x, y, z) => ellipsoid(x, y, z, 0, 0.144, 0.168, 0.039, 0.032, 0.038), 0.032],
  long: [(x, y, z) => smin(capsule(x, y, z, 0, 0.208, 0.146, 0, 0.128, 0.189, 0.0155, 0.0245), wings(x, y, z, 0.02, 0.127, 0.171, 0.0145), 0.012), 0.02],
  broad: [(x, y, z) => smin(smin(ellipsoid(x, y, z, 0, 0.14, 0.17, 0.034, 0.027, 0.033), wings(x, y, z, 0.032, 0.133, 0.161, 0.0185), 0.012), capsule(x, y, z, 0, 0.2, 0.146, 0, 0.15, 0.163, 0.013, 0.019), 0.02), 0.02],
  hook: [(x, y, z) => smin(smin(capsule(x, y, z, 0, 0.214, 0.144, 0, 0.176, 0.182, 0.0135, 0.0175), capsule(x, y, z, 0, 0.176, 0.182, 0, 0.123, 0.187, 0.0175, 0.02), 0.01), wings(x, y, z, 0.0185, 0.129, 0.17, 0.0135), 0.012), 0.017],
  bulb: [(x, y, z) => smin(smin(capsule(x, y, z, 0, 0.2, 0.147, 0, 0.152, 0.17, 0.0125, 0.017), ellipsoid(x, y, z, 0, 0.137, 0.186, 0.0345, 0.032, 0.034), 0.018), wings(x, y, z, 0.031, 0.132, 0.168, 0.0155), 0.012), 0.02],
  snub: [(x, y, z) => smin(ellipsoid(x, y, z, 0, 0.151, 0.169, 0.0245, 0.021, 0.034), wings(x, y, z, 0.0195, 0.144, 0.162, 0.0125), 0.01), 0.022],
};
const sculpted = (nose) => cached(`c-head-${nose}`, () => { const [f, soft] = NOSE[nose]; return meshSDF((x, y, z) => {
  let d = smin(headD(x, y, z), capsule(x, y, z, 0, -0.015, -0.01, 0, 0.06, -0.01, 0.056, 0.06), 0.05); const ax = abs(x);
  if (ax > 0.09) d = smin(d, smax(ellipsoid(ax, y, z, 0.17, 0.151, -0.002, 0.029, 0.045, 0.034), -ellipsoid(ax, y, z, 0.193, 0.158, 0.009, 0.014, 0.026, 0.018), 0.008), 0.014);
  if (z < 0.06) return d; // there's no face to ask about
  d = smax(d, -ellipsoid(ax, y, z, 0.066, 0.196, 0.178, 0.045, 0.04, 0.03), 0.03); // shallow sockets
  return smin(d, f(x, y, z), soft);
}, [-0.22, -0.17, -0.21, 0.22, 0.4, 0.24], 0.0125); });

// -------------------------------------------------------------- jaws and ears
/** A push outwards round one place on the jaw: the bearing from the front, the height, and how far it spreads each way. */
const bulge = (a, y, a0, y0, wa, wy) => exp(-(((a - a0) / wa) ** 2) - ((y - y0) / wy) ** 2);
/** [out, up, forward, how much narrower] at a bearing and a height. All of it has died away by the hairline and round the back. */
const JAW = {
  round: null,
  square: (a, y) => [0.0185 * bulge(a, y, 0.9, 0.05, 0.36, 0.04), -0.004 * bulge(a, y, 0, 0, 0.7, 0.03), 0, 0],
  jowl: (a, y) => [0.021 * bulge(a, y, 1.02, 0.062, 0.5, 0.045), -0.006 * bulge(a, y, 0.8, 0.03, 0.6, 0.035), 0.004 * bulge(a, y, 0, 0.005, 0.5, 0.03), 0],
  long: (a, y, low) => [0, -0.0125 * low * sm(1.9, 1, a), 0.003 * low, 0.085 * low],
  point: (a, y, low) => [0, -0.005 * low * sm(1.5, 0.5, a), 0.007 * bulge(a, y, 0, 0.03, 0.4, 0.03), 0.17 * low * sm(2, 1, a)],
  chin: (a, y, low) => [0.004 * bulge(a, y, 0.95, 0.05, 0.35, 0.035), -0.005 * bulge(a, y, 0, 0.01, 0.4, 0.03), 0.0165 * bulge(a, y, 0, 0.032, 0.34, 0.027), 0.045 * low],
};
/** How far ears stick out, and how big they are. */
const EARS = { small: [0.8, 0.82], mid: [1, 1], big: [1.42, 1.17] };
const shaped = (jaw, ear) => {
  const J = JAW[jaw], [jut, big] = EARS[ear]; return (x, y, z) => {
    if (J && y < 0.15) { const ax = abs(x), r = sqrt(x * x + z * z), a = atan2(ax, z), free = sm(0.058, 0.088, r) * sm(0.15, 0.125, y), [out, up, on, thin] = J(a, y, sm(0.15, 0.07, y)), k = 1 + (out * free) / (r || 1); x *= k * (1 - thin * free); z = z * k + on * free; y += up * free; }
    if (ear !== 'mid' && abs(x) > 0.156 && abs(y - 0.151) < 0.09) { const ax = abs(x), w = sm(0.156, 0.172, ax) * sm(0.09, 0.06, abs(y - 0.151)); x = Math.sign(x) * (0.156 + (ax - 0.156) * (1 + (jut - 1) * w)); y = 0.151 + (y - 0.151) * (1 + (big - 1) * w); z *= 1 + (big - 1) * w; }
    return [x, y, z];
  };
};
/** The same shape on another man's jaw. */
const reshape = (geo, f) => {
  const g = geo.clone(), P = g.attributes.position, N = g.attributes.normal, e = 0.003; for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i), k = abs(ny) < 0.9 ? [nz, 0, -nx] : [0, -nz, ny], l = sqrt(k[0] ** 2 + k[1] ** 2 + k[2] ** 2) || 1, [a, b, c] = k.map((v) => v / l), u = ny * c - nz * b, v = nz * a - nx * c, w = nx * b - ny * a; // two ways along the surface
    const o = f(x, y, z), p = f(x + a * e, y + b * e, z + c * e), q = f(x + u * e, y + v * e, z + w * e), A = p.map((s, j) => s - o[j]), B = q.map((s, j) => s - o[j]), n = [A[1] * B[2] - A[2] * B[1], A[2] * B[0] - A[0] * B[2], A[0] * B[1] - A[1] * B[0]], s = (n[0] * nx + n[1] * ny + n[2] * nz < 0 ? -1 : 1) / (sqrt(n[0] ** 2 + n[1] ** 2 + n[2] ** 2) || 1);
    P.setXYZ(i, ...o); N.setXYZ(i, n[0] * s, n[1] * s, n[2] * s);
  }
  g.computeBoundingSphere(); return g;
};
export const headGeo = ({ nose, jaw, ear }) => cached(`c-head-${nose}-${jaw}-${ear}`, () => reshape(paint(sculpted(nose), BLUSH), shaped(jaw, ear)));
export const mouthGeo = ({ jaw }) => cached(`npc-mouth-${jaw}`, () => reshape(patch('npc-mouth', headD, 0.061, 0.05, 0.078, 18, 14), shaped(jaw, 'mid')));
/** Whatever else grows on the jaw. */
export const onJaw = (key, geo, { jaw }) => (JAW[jaw] ? cached(`${key}-${jaw}`, () => reshape(geo, shaped(jaw, 'mid'))) : geo);

// ----------------------------------------------------------------- the cast
const CAST = [['round', 'round', 'mid'], ['long', 'long', 'big'], ['broad', 'square', 'mid'], ['hook', 'chin', 'big'], ['bulb', 'jowl', 'big'], ['snub', 'round', 'small'], ['broad', 'round', 'small'], ['hook', 'square', 'mid'], ['bulb', 'round', 'mid'], ['long', 'point', 'mid'], ['snub', 'point', 'big'], ['round', 'jowl', 'mid'], ['broad', 'jowl', 'big'], ['long', 'chin', 'small'], ['snub', 'square', 'mid'], ['round', 'long', 'small']];
const LEAN = new Set([1, 3, 7, 9, 10, 13, 15, 5]), STOUT = new Set([2, 4, 6, 8, 11, 12, 14, 0]);
const BROWN = [0.088, 0.047, 0.022], HAZEL = [0.17, 0.105, 0.03], GREEN = [0.06, 0.15, 0.07], BLUE = [0.05, 0.16, 0.33], GREY = [0.14, 0.19, 0.24];
/** Everything about a man's face that isn't his skull, from the number he was dealt. Some of it goes with his build, his colouring and his age. */
export function faceOf(k) {
  const r = (i) => { const q = sin(((k.seed ?? 0) + i * 17.17) * 12.9898) * 43758.5453; return q - floor(q); }, pick = (list, i) => list[floor(r(i) * list.length)], way = (i, d) => (r(i) * 2 - 1) * d, l = ((k.skin >> 16) & 255) / 255, grey = k.hairColor === 0x8d8f92;
  const kin = [...(k.build === 'slim' ? LEAN : k.build === 'big' ? STOUT : CAST.keys())], [nose, jaw, ear] = CAST[k.alien ? pick([9, 10, 15], 1) : pick(kin, 1)], old = k.wild ? 1 : grey ? 0.75 + 0.25 * r(2) : k.hair === 'ring' ? 0.45 + 0.4 * r(2) : max(0, r(2) * 1.6 - 1);
  const big = k.build === 'big', lean = k.build === 'slim'; return {
    nose, jaw: k.beard === 'full' ? 'round' : jaw, ear: k.headphones || k.hair === 'long' ? 'small' : ear, old,
    eye: { size: k.alien ? 1.12 : 1 + way(3, 0.09), tall: 1 + way(4, 0.09), gap: way(5, 0.0045), up: way(6, 0.0035), tilt: k.alien ? 0.2 : way(7, 0.13) - 0.05 * old, rest: pick([1, 1.06, 0.93, 0.8, 1.02, 0.88], 8) - 0.07 * old, pupil: 1 + way(9, 0.07), iris: k.alien ? pick([GREEN, BLUE, HAZEL], 10) : l > 0.86 ? pick([BROWN, BLUE, BLUE, GREEN, HAZEL, GREY], 10) : l > 0.75 ? pick([BROWN, BROWN, HAZEL, GREEN, BLUE], 10) : pick([BROWN, BROWN, BROWN, HAZEL], 10) },
    brow: { long: 1 + way(11, 0.13), thick: 0.82 + 0.5 * r(12) ** 1.4 + 0.18 * old, tilt: way(13, 0.12), up: way(14, 0.0045) }, mouth: { wide: 1 + way(15, 0.17), curl: pick([0.35, 0.5, 0.15, 0, 0.3, -0.12], 16) },
    size: [1 + way(17, 0.03), 1 + way(18, 0.035)], girth: 1 + way(19, 0.06), freckles: l > 0.8 && !k.alien && r(20) < (k.hairColor === 0xb5482a ? 0.9 : 0.16) ? 1 : 0,
    // How he walks: a heavy man rolls and carries his arms wide, a lanky one bounces, and the years put a stoop in it.
    gait: { bounce: (lean ? 1.75 : big ? 1.15 : 1.4) * (0.8 + 0.45 * r(22)) * (1 - 0.45 * old), roll: (big ? 1.75 : lean ? 0.85 : 1.15) * (0.85 + 0.4 * r(23)), swing: (big ? 0.9 : 1.1) * (0.8 + 0.5 * r(24)) * (1 - 0.4 * old), loose: 0.1 + 0.14 * r(25), wide: big ? 0.1 : 0.02, stoop: 0.11 * old + (r(26) < 0.2 ? 0.05 : 0) },
    stand: { wide: (big ? 0.142 : 0.128) + 0.045 * r(27), out: 0.14 + 0.3 * r(28), hip: r(29) < 0.6 ? (r(30) < 0.5 ? -1 : 1) * (0.55 + 0.45 * r(31)) : 0, slouch: (r(32) - 0.45) * 0.16 + 0.07 * old, chin: (r(33) - 0.55) * 0.3 },
    shave: k.alien || k.beard === 'full' ? 0 : [0, 0, 0.55, 0, 1, 0, 0.75][floor(r(21) * 7)],
  };
}

/** What the years and the morning leave on a face, drawn where it lies: lines, bags, freckles, and a chin that hasn't been shaved. `uYears` holds how much there is of each, and `vAt` is the place on the head. */
export const YEARS = `if (vAt.z > 0.0) {
          float ax = abs(vAt.x), y = vAt.y; vec2 e = vec2(ax - 0.067, (y - 0.193) * 0.9); float r = length(e), px = max(0.0011, length(fwidth(vAt)) * 0.6), dent = 0.0, lift = 0.0;
          #define CREASE(d, w) exp(-pow2((d) / max(w, px))) * min(1.0, (w) / px)
          float s = (0.137 - y) / 0.057, f = (ax - 0.036 - 0.03 * pow(max(s, 0.0), 0.75)) * 0.88, on = smoothstep(-0.05, 0.25, s) * (1.0 - smoothstep(0.7, 1.05, s)); dent += on * CREASE(f, 0.0026); lift += on * CREASE(f - 0.0065, 0.0045); // from the nose round the mouth
          float under = smoothstep(0.35, 0.9, -e.y / max(r, 1e-4)); dent += 0.75 * under * CREASE(r - 0.0585, 0.0022) + 0.35 * under * smoothstep(0.046, 0.054, r) * (1.0 - smoothstep(0.055, 0.06, r)); // bags
          float a = atan(e.y, e.x); for (int i = -1; i < 2; i++) { float b = a - 0.32 * float(i) + 0.08; dent += 0.6 * step(abs(b), 0.5) * CREASE(r * sin(b), 0.0015) * smoothstep(0.059, 0.064, r) * (1.0 - smoothstep(0.072, 0.084, r)); } // laughing, or squinting at the wall
          float g = (y - 0.2885 + 0.7 * ax * ax + 0.0016 * sin(vAt.x * 88.0 + y * 60.0)) / 0.0125, row = floor(g + 0.5); dent += 0.75 * step(-0.5, row) * step(row, 3.5) * CREASE((g - row) * 0.0125, 0.0017) * (1.0 - smoothstep(0.05, 0.085, ax + 0.006 * row)); // a forehead's worth of worry
          diffuseColor.rgb *= 1.0 + uYears.x * (0.09 * lift - 0.34 * min(dent, 1.0) * vec3(0.8, 1.0, 1.05));
          float spot = 1.0, soft = 0.1; for (int i = 0; i < 2; i++) { vec2 c = mat2(0.8, 0.6, -0.6, 0.8) * vec2(vAt.x + 0.0061 * float(i), y) / (0.0118 - 0.0027 * float(i)), id = floor(c) + 31.0 * float(i), h = fract(sin(vec2(dot(id, vec2(127.1, 311.7)), dot(id, vec2(269.5, 183.3)))) * 43758.5453); soft = max(0.05, fwidth(c.x)); spot = min(spot, length(fract(c) - 0.2 - 0.6 * h) - 0.07 - 0.12 * fract(h.x * 7.0 + h.y * 3.0) + 9.0 * step(h.y, 0.45)); }
          diffuseColor.rgb *= 1.0 - uYears.y * vec3(0.17, 0.34, 0.42) * (1.0 - smoothstep(-soft, soft, spot)) * exp(-pow2((y - 0.146) / 0.026)) * (1.0 - smoothstep(0.085, 0.125, ax));
          float w = atan(ax, vAt.z + 0.005), top = 0.04 + 0.108 * smoothstep(0.062, 0.16, ax) + 0.04 * smoothstep(0.1, 0.138, ax), chin = smoothstep(-0.012, 0.028, top - y + 0.004 * sin(ax * 90.0)) * (1.0 - smoothstep(1.35, 1.6, w)) * smoothstep(-0.03, 0.0, y), lip = (1.0 - smoothstep(0.7, 1.15, length(vec2(ax / 0.056, (y - 0.108 + ax * 0.16) / 0.0135)))), side = smoothstep(0.044, 0.062, ax) * (1.0 - smoothstep(0.075, 0.09, ax)) * smoothstep(0.03, 0.05, y) * (1.0 - smoothstep(0.095, 0.112, y));
          vec2 q = vec2(w * 0.155, y) / 0.0024; vec2 iq = floor(q); float grain = fract(sin(dot(iq, vec2(12.99, 78.23))) * 43758.5453), near = 1.0 - smoothstep(0.35, 0.9, max(fwidth(q.x), fwidth(q.y))); diffuseColor.rgb = mix(diffuseColor.rgb, uStubble, uYears.z * max(max(chin, lip), side * 0.8) * (0.36 + 0.34 * (grain - 0.5) * near));
        }`;
