// What makes a lump of cloth into clothes: collars, lapels, cuffs, hems, plackets, pockets, and the folds. Everything here is measured off the garment it goes on
// (a distance function from body.js) and lies on it exactly, whatever the build. Heights are up from the bottom of the spine, metres throughout.
import { hypot } from '../core/sdf.js';
import { DataTexture, RGBAFormat, LinearFilter, LinearMipmapLinearFilter, ClampToEdgeWrapping } from 'three';
import { sheet, lace, button, stud, sm, mix, bump, upto, rnd } from '../core/cloth.js';

const { sin, cos, max, min, abs, floor, PI } = Math;
/** The other cloths a garment has a scrap of, along the bottom edge of its fabric: see `scraps` in character.js. */
export const SWATCH = { shirt: 0, tie: 1, button: 2, metal: 3, cord: 4, cloth: 5, lapel: 6, askew: 99 }; // the last is its own cloth, cut across the pattern
export const swatchAt = (k) => -0.24 + 0.08 * k;

// -------------------------------------------------------------- measuring
/** How far out from `c`, going the way `n` points, the cloth `f` is; found by walking in from `k`. */
export const out = (f, c, n, k = 0.34) => { for (let i = 0; i < 18; i++) { const d = f(c[0] + n[0] * k, c[1] + n[1] * k, c[2] + n[2] * k); k -= d * 0.85; if (abs(d) < 2e-4) break; } return k; };
const grad = (f, [x, y, z], e = 2e-3) => { const o = f(x, y, z), a = f(x + e, y, z) - o, b = f(x, y + e, z) - o, c = f(x, y, z + e) - o, l = hypot(a, b, c) || 1; return [a / l, b / l, c / l]; };
/** Reads a ring of evenly spaced measurements at any angle, smoothly. */
const round = (R, a) => { const n = R.length, q = (((a / (2 * PI)) % 1) + 1) % 1 * n, i = floor(q), f = q - i, p = R[(i + n - 1) % n], b = R[i % n], c = R[(i + 1) % n], d = R[(i + 2) % n]; return b + 0.5 * f * (c - p + f * (2 * p - 5 * b + 4 * c - d + f * (3 * (b - c) + d - p))); };
/** The outline of `f` round an axis (`mid` and `way`), taken at each of `ts` along it. */
export const girth = (f, { mid, way }, ts, far = 0.34, n = 60) => {
  const T = ts.map((t) => Array.from({ length: n }, (_, i) => out(f, mid(t), way((i / n) * 2 * PI), far)));
  return (a, t) => { let i = 1; while (i < ts.length - 1 && (ts[i] - t) * (ts[1] - ts[0]) < 0) i++; const k = (t - ts[i - 1]) / (ts[i] - ts[i - 1]); return mix(round(T[i - 1], a), round(T[i], a), k); };
};
export const TRUNK = { mid: (y) => [0, y, 0], way: (a) => [sin(a), 0, cos(a)], core: (p) => [0, p[1], 0] };
/** Finds the point of the cloth `x` metres round from the middle of the chest (or of the back) at height y, then `lift` off it. Starts from where it last found it. */
export const onto = (f, back = false) => { let k = 0.2; return (x, y, lift = 0) => {
  const q = x / 0.172, dx = 0.19 * sin(q), dz = (back ? -1 : 1) * 0.125 * cos(q), l = hypot(dx, dz), n = [dx / l, 0, dz / l]; for (let i = 0; i < 18; i++) { const d = f(n[0] * k, y, n[2] * k); k = max(0.03, k - d * 0.9); if (abs(d) < 1.5e-4) break; }
  const p = [n[0] * k, y, n[2] * k], g = grad(f, p); return [p[0] + g[0] * lift, p[1] + g[1] * lift, p[2] + g[2] * lift];
}; };
/** Once round the body, in the same measure. */
const ROUND = 0.172 * 2 * PI;
/** Lets a point down no nearer the cloth than `k`. */
const drape = (f, p, k) => { for (let i = 0; i < 3; i++) { const d = f(...p); if (d >= k - 1e-4) break; const g = grad(f, p); p = [p[0] + g[0] * (k - d), p[1] + g[1] * (k - d), p[2] + g[2] * (k - d)]; } return p; };

// ------------------------------------------------------------------ bands
const read = (S, v, c) => { const q = max(0, min(S.length - 1.0001, v)), i = floor(q); return mix(S[i][c] ?? 0, S[i + 1][c] ?? 0, q - i); };
/**
 * A band round something. `S` is its section, each point [how far along from the edge, how far out from the cloth, how light], from where it's sewn on, over
 * the edge and back up inside. `edge(a)` is where the garment ends. With `ribs` it is knitted.
 */
export const band = (axis, size, edge, S, { ribs = 0, deep = 0.0024, around = 60, swatch, tone = 1 } = {}) => {
  const rib = (a) => 1 - abs(cos((a * ribs) / 2)) ** 1.6;
  return { us: upto(ribs ? ribs * 4 : around, 0, 2 * PI), vs: S.map((_, i) => i), swatch, row: 2, core: axis.core, tone: (a, v) => tone * (read(S, v, 2) || 1) * (ribs ? 1 - 0.3 * rib(a) : 1),
    at: (a, v) => { const t = edge(a) + read(S, v, 0), r = size(a, t) + read(S, v, 1) - (ribs ? deep * rib(a) : 0), c = axis.mid(t), n = axis.way(a); return [c[0] + n[0] * r, c[1] + n[1] * r, c[2] + n[2] * r]; } };
};
// Sections, for a garment whose edge is at 0 and whose cloth comes from below it (+) or above it (-): `d` is which.
const TURNED = (d, w = 0.026) => [[-d * (w + 0.0006), -0.0045, 0.7], [-d * w, 0.0012, 0.76], [-d * (w - 0.004), 0.0022, 1], [-d * 0.008, 0.0032, 1], [-d * 0.0015, 0.0026, 1], [0, 0.0002, 0.9], [-d * 0.002, -0.0032, 0.62], [-d * 0.022, -0.007, 0.4]]; // turned up and stitched
const CUFF = (d, w = 0.056) => [[-d * (w + 0.001), -0.005, 0.7], [-d * w, 0.0028, 0.84], [-d * (w - 0.004), 0.0056, 1], [-d * 0.006, 0.006, 1], [-d * 0.001, 0.0046, 1], [0, 0.001, 0.9], [-d * 0.002, -0.0025, 0.6], [-d * 0.03, -0.006, 0.4]];
const KNIT = (d, w = 0.05, o = 0) => [[-d * (w + 0.001), -0.0055 + o, 0.7], [-d * w, 0.0012 + o, 0.86], [-d * w * 0.9, 0.0034 + o, 0.97], [-d * w * 0.6, 0.0046 + o, 1], [-d * w * 0.25, 0.005 + o, 1], [-d * 0.003, 0.0036 + o, 1], [0, 0.0002 + o, 0.9], [-d * 0.003, -0.004 + o, 0.62], [-d * 0.028, -0.008 + o, 0.4]];

const CINCH = (d, w = 0.032) => [[-d * (w + 0.001), -0.006, 0.6], [-d * w, 0.0006, 0.78], [-d * w * 0.84, 0.0024, 1], [-d * w * 0.5, 0, 1], [-d * w * 0.2, -0.0052, 1], [-d * 0.001, -0.0078, 0.95], [0, -0.011, 0.85], [-d * 0.006, -0.015, 0.55], [-d * 0.026, -0.018, 0.4]]; // gathered in with elastic

/** A band round the neck, lying on the shoulders `r` from the middle: [towards the neck, up off the cloth, how light]. With `top(a)` it stands up to that height instead (and clear of the shoulders), and the second number is how much of the way up. */
const neckband = (G, r, S, { ribs = 0, swatch, tone = 1, top = null } = {}) => {
  const zc = 0.003, H = [-0.016, 0, 0.016].map((o) => Array.from({ length: 52 }, (_, i) => { const a = (i / 52) * 2 * PI; return 0.2 + out(G.f, [(r + o) * sin(a), 0.2, (r + o) * cos(a) + zc], [0, 1, 0], 0.4); })), rib = (a) => 1 - abs(cos((a * ribs) / 2)) ** 1.6;
  const y = (a, o) => { const [p, q, s] = H.map((R) => round(R, a)), t = o / 0.016; return q + (t * (s - p)) / 2 + t * t * ((p + s) / 2 - q); };
  return { us: upto(ribs ? ribs * 4 : 56, 0, 2 * PI), vs: S.map((_, i) => i), row: 2, swatch, core: (p) => { const l = hypot(p[0], p[2] - zc) || 1; return [(p[0] / l) * r, p[1] - 0.03, zc + ((p[2] - zc) / l) * r]; }, tone: (a, v) => tone * (read(S, v, 2) || 1) * (ribs ? 1 - 0.28 * rib(a) : 1),
    at: (a, v) => { const o = read(S, v, 0), h = read(S, v, 1) - (ribs ? 0.002 * rib(a) : 0); if (top) { const c = y(a, o), t = c + 0.03, q = top(a), T = (t + q + Math.sqrt((t - q) ** 2 + 4e-4)) / 2, R = r + o; return [R * sin(a), c + (T - c) * h, R * cos(a) + zc]; } const m = (y(a, o + 0.004) - y(a, o - 0.004)) / 0.008, l = hypot(1, m), R = r + o - (m / l) * h; return [R * sin(a), y(a, o) + h / l, R * cos(a) + zc]; } };
};
const ROLL = (w, h) => [[w + 0.005, -0.004, 0.8], [w + 0.003, 0.0022, 0.84], [w * 0.55, h * 0.92, 1], [-w * 0.2, h, 1], [-w * 0.8, h * 0.62, 0.95], [-w, -0.001, 0.7], [-w * 0.9, -0.016, 0.45]];

/**
 * A collar that stands up round the neck and folds over. Its fold runs from `gap` radians round from the front, at radius r and height y, [front, back] each;
 * the leaf comes down to R and Y, and its points swing round to `tip`.
 */
export const collar = (G, { gap = 0.1, tip = 0.47, r = [0.083, 0.082], y = [0.466, 0.496], R = [0.112, 0.107], Y = [0.4, 0.462], clear = 0.005, puff = 0.007, thick = 0.0044, stand = true, deep = 0.05, inset = 0, swatch, tone = 1 }) => {
  const zc = -0.004, us = [...upto(7, gap, 0.75), ...upto(22, 0.86, 2 * PI - 0.86), ...upto(7, 2 * PI - 0.75, 2 * PI - gap)], k = (b) => (1 - cos(b)) / 2, half = (a) => [min(a, 2 * PI - a), a < PI ? 1 : -1];
  const F = (a) => { const [b] = half(a), q = mix(...r, k(b)); return [q * sin(a), mix(...y, k(b) ** 0.8), q * cos(a) + zc]; }, E = (a) => { const [b, s] = half(a), q = s * (b < 1.4 ? mix(tip, 1.4, (b - gap) / (1.4 - gap)) : b), l = mix(...R, k(b)); return [l * sin(q), mix(...Y, sm(gap, 1.55, b)), l * cos(q) + zc]; };
  const leaf = sheet(us, [0, 0.05, 0.2, 0.42, 0.66, 0.88, 1], (a, v) => { const f = F(a), e = E(a), o = puff * sin(PI * v ** 0.65), n = [sin(a), cos(a)]; return drape(G.f, [mix(f[0], e[0], v) + n[0] * o, mix(f[1], e[1], v) + 0.002 * sin(PI * v), mix(f[2], e[2], v) + n[1] * o], clear); }, { thick, tone: (a, v) => tone * (1 - 0.16 * bump(v - 0.9, 0.03)), core: (p) => [0, p[1] - 0.03, zc], swatch });
  return stand ? [leaf, sheet(us.filter((a) => half(a)[0] > gap + inset - 1e-6), [0, 0.4, 0.92, 1], (a, v) => { const f = F(a), q = 1 - (0.0035 + 0.002 * (1 - v)) / mix(...r, 0.5); return [f[0] * q, f[1] - deep * (1 - v) + 0.0016, (f[2] - zc) * q + zc]; }, { thick: 0.004, tone: (a, v) => tone * mix(0.6, 0.95, v), core: (p) => [0, p[1], zc], swatch })] : leaf;
};

// ------------------------------------------------------- down the front
/** An edge that lies over what's beside it: a step at x0 which runs out to nothing `wide` away. */
const overlap = (on, x0, wide, y0, y1, { h = 0.0052, n = 14, swatch, tone = 1, bend = () => 0 } = {}) => {
  const U = [[0, -0.002], [0.02, h * 0.75], [0.1, h], [0.45, h * 0.72], [0.8, h * 0.25], [1, -0.0012]]; return { quick: true, us: U.map((_, i) => i), vs: upto(n), swatch, core: (p) => [0, p[1], 0], tone: (u, v) => tone * (u < 0.5 ? 0.62 : 1), at: (u, v) => { const y = mix(y0, y1, v ** 1.3); return on(x0 + wide * read(U, u, 0) + bend(v), y, read(U, u, 1)); } };
};
const strip = (on, x, half, y0, y1, lift, o = {}) => sheet([-1, -0.86, 0, 0.86, 1], upto(o.n ?? 14), (u, v) => on((typeof x === 'function' ? x(v) : x) + u * half, mix(y0, y1, v ** 1.3), lift), { lies: true, thick: 0.0036, core: (p) => [0, p[1], 0], ...o });
/** An edge turned in along a line drawn on the cloth. `path(u)` is where it runs, [round, up], with the cloth on its left; S is [how far in from the edge, how far out from the cloth, how light]. */
const edging = (on, path, us, S, o = {}) => ({ quick: true, us, vs: S.map((_, i) => i), row: 2, core: (p) => [0, p[1], 0], tone: (u, v) => read(S, v, 2) || 1, at: (u, v) => { const a = path(u - 1e-3), b = path(u + 1e-3), l = hypot(b[0] - a[0], b[1] - a[1]) || 1, [x, y] = path(u), k = read(S, v, 0); return on(x - ((b[1] - a[1]) / l) * k, y + ((b[0] - a[0]) / l) * k, read(S, v, 1)); }, ...o });
const buttons = (on, x, ys, r, lift, swatch = SWATCH.button) => ys.map((y) => { const p = on(x, y, lift), q = on(x, y, lift + 0.01); return button(p, [q[0] - p[0], q[1] - p[1], q[2] - p[2]], r, swatch); });
/** A patch, flap or welt: corners at x0 and x1, from `top(u)` down to `foot(u)`. */
const patch = (on, x0, x1, top, foot, { lift = 0.0032, swell = 0, rows = 6, cols = 8, thick = 0.0042, side = () => 1, ...o } = {}) => sheet(upto(cols), [0, 0.05, ...upto(rows - 2, 0.16, 0.84), 0.95, 1], (u, v) => { const y = mix(top(u), foot(u), v), m = (x0 + x1) / 2; return on(m + (u - 0.5) * (x1 - x0) * side(v), y, lift + swell * sin(PI * u) * sin(PI * min(1, v * 1.02))); }, { lies: true, thick, core: (p) => [0, p[1], 0], tone: (u, v) => 1 - 0.18 * max(bump(u - 0.05, 0.02), bump(u - 0.95, 0.02), bump(v - 0.93, 0.03)), ...o });

/** A tie: the knot, and a blade that lies on the chest down to `end`, and comes to a point there if that is low enough to see. */
export const tieParts = (f, end = 0.03, swatch, within = () => 1) => {
  const on = onto(f), w = (y) => min(0.0145 + 0.0205 * sm(0.42, 0.1, y), within(y)), core = (p) => [0, p[1], 0], point = end < 0.06 ? 0.032 : 0, turn = 1 - point / (0.432 - end); // the row where it starts to come in has to be there, or the point gets shoulders
  return [sheet([-1, -0.84, -0.3, 0.3, 0.84, 1], point ? [...upto(12, 0, turn - 0.004), turn, mix(turn, 1, 0.35), mix(turn, 1, 0.7), 1] : [...upto(12, 0, 0.9), 0.95, 1], (u, v) => { const y = mix(0.432, end, v), tip = point ? max(0, end + point - y) / point : 0; const q = u * max(0.03, 1 - tip); return on(q * w(y), y, 0.0065 + 0.003 * (1 - q * q) + 0.002 * sm(0.25, 0, v)); }, { lies: true, thick: 0.0052, core, swatch, tone: (u, v) => 1 - 0.14 * sm(0.09, 0, v) }),
    sheet(upto(6, -1, 1), upto(5), (u, v) => { const y = mix(0.4565, 0.4235, v), p = on(u * mix(0.0195, 0.0125, v), y, 0.0075 + 0.0095 * (1 - u ** 4) * sin(PI * mix(0.18, 0.86, v))); return p; }, { lies: true, thick: 0.006, core, swatch, tone: (u, v) => 0.98 - 0.12 * sm(0.75, 1, v) })];
};
const bowTie = (G, swatch) => {
  const C = G.on(0, 0.433, 0.012), core = (p) => [p[0], p[1], p[2] - 0.05], wing = (s) => sheet([0, 0.04, 0.2, 0.42, 0.66, 0.88, 0.97, 1], upto(7), (u, v) => { const t = v * 2 - 1, high = mix(0.0088, 0.0205, sm(0, 0.75, u)); return [C[0] + s * (0.005 + u * 0.054), C[1] + t * high + 0.0012 * s * u, C[2] + 0.002 + 0.0115 * sin(PI * min(1, u * 0.86 + 0.1)) * (1 - 0.72 * t * t) - 0.02 * u * u + 0.0035 * cos(t * 7) * sm(0.6, 0, u)]; }, { thick: 0.004, core, swatch, tone: (u, v) => mix(0.6, 1.05, sm(0, 0.45, u)) });
  return [wing(-1), wing(1), sheet(upto(5, -1, 1), upto(5, -1, 1), (u, v) => [C[0] + u * 0.0098, C[1] + v * 0.0125, C[2] + 0.004 + 0.0125 * (1 - u ** 4) * (1 - v ** 4) ** 0.5], { thick: 0.004, core, swatch, tone: () => 0.92 })];
};

/** A strap over the shoulder, from low on the front round to the back. `x(v)` is how far to the side it is on the way. */
const strap = (G, x, half, a0, a1, lift, o = {}) => sheet([-1, -0.84, 0, 0.84, 1], upto(o.n ?? 30), (u, v) => { const a = mix(a0, a1, v), c = [x(v) + u * half, 0.19, 0], n = [0, sin(a), cos(a)], k = out(G.f, c, n, 0.4), p = [c[0], c[1] + n[1] * k, c[2] + n[2] * k], g = grad(G.f, p), low = max(0, 0.016 - p[1]), s = Math.sign(cos(a)); if (low) { const z = s * out(G.f, [c[0], 0.016, 0], [0, 0, s], 0.3); return [c[0], p[1], z + s * (lift - low * 0.34)]; } return [p[0] + g[0] * lift, p[1] + g[1] * lift, p[2] + g[2] * lift]; }, { lies: true, thick: 0.0032, core: (p) => [p[0], 0.19, 0], tone: (u) => (abs(u) > 0.5 && abs(u) < 0.9 ? 0.86 : 1), ...o });
const braces = (G) => [[-1, 1].map((s) => [strap(G, (v) => s * mix(0.083 + 0.016 * sm(0.1, 0.45, v), 0.002, sm(0.5, 1, v)), 0.0105, -1.06, PI + 0.42, 0.0034, { swatch: SWATCH.tie }), strap(G, () => s * 0.0835, 0.0135, -0.66, -0.5, 0.0066, { swatch: SWATCH.metal, n: 3, thick: 0.0036, tone: () => 1 })]), strap(G, () => 0, 0.0105, PI + 0.34, PI + 1.08, 0.0044, { swatch: SWATCH.tie, n: 12 }), strap(G, () => 0, 0.0175, PI + 0.32, PI + 0.58, 0.0072, { swatch: SWATCH.cord, n: 4, thick: 0.004, tone: () => 1 })];

// ----------------------------------------------------------------- suits
/** Where a lapel rolls, from the side of the neck to the button, and its outer edge from the notch: [round from the middle, height]. */
export const LAPEL = { roll: (u) => [mix(0.069, 0.0005, u) + 0.006 * sin(PI * u), mix(0.452, 0.07, u)], edge: (u) => { const v = 1 - u; return [v * v * 0.125 + 2 * u * v * 0.116 + u * u * 0.012, v * v * 0.374 + 2 * u * v * 0.2 + u * u * 0.056]; } };
/** How far up the edge of a suit is, x round from the front: below the button the two sides curve away from each other to the hem. */
export const cutaway = (x) => { const t = min(1, abs(x) / 0.098); return -0.2 + 0.172 * (1 - t) ** 1.9; };
const skirt = (u) => { const s = max(0, u < 0.5 ? u * 2 : 2 - u * 2), t = min(1, s / 0.5), x = s < 0.5 ? 0.098 * t ** 1.35 : mix(0.098, ROUND / 2, (s - 0.5) / 0.5); return [u < 0.5 ? x : ROUND - x, cutaway(x)]; };
const lapels = (G) => [-1, 1].map((s) => sheet(upto(18), [0, 0.05, 0.14, 0.3, 0.5, 0.72, 0.9, 0.97, 1], (u, v) => { const [x0, y0] = LAPEL.roll(u), [x1, y1] = LAPEL.edge(u), k = 1 - 0.55 * sm(0.55, 1, u); return G.on(s * mix(x0, x1, v), mix(y0, y1, v), 0.0036 + (s > 0 ? 0.0012 : 0) + 0.0125 * k * sm(-0.02, 0.1, v) * sm(0.62, 0.12, v)); }, { thick: 0.0056, swatch: SWATCH.lapel, core: (p) => [0, p[1], 0], tone: (u, v) => 1 - 0.13 * bump(v - 0.93, 0.025) - 0.1 * sm(0.12, 0, v) }));

const sleeves = (G, make) => [-1, 1].map((s) => make(G.arm(s), s));
const cuffs = (G, S, o) => sleeves(G, (A) => band(A, girth(A.f, A, [0.06, 0.045, 0.03, 0.015, 0].map((d) => G.cuff - d), 0.13, 32), () => G.cuff, S, { around: 30, ...o })); // measured often enough to follow the flare of a short sleeve, or the cloth comes up through the edge of the cuff
const hem = (G, S, o) => band(TRUNK, girth(G.f, TRUNK, [G.foot + 0.06, G.foot + 0.03, G.foot], 0.34, 72), G.edge, S, { around: 72, ...o });
const stitched = (G, w) => [hem(G, TURNED(-1, w))];
const onSleeve = (A, size, a, t, lift) => { const r = size(a, t) + lift, c = A.mid(t), n = A.way(a); return [[c[0] + n[0] * r, c[1] + n[1] * r, c[2] + n[2] * r], n]; };

/** Everything sewn to each kind of top. */
const SEWN = {
  tee: (G) => [neckband(G, 0.094, ROLL(0.0115, 0.0066), { swatch: G.trim ? SWATCH.cord : undefined }), stitched(G), cuffs(G, TURNED(1, 0.029), G.trim ? { swatch: SWATCH.cord } : {})],
  jumper: (G) => [neckband(G, 0.095, ROLL(0.014, 0.0088), { ribs: 46 }), hem(G, KNIT(-1, 0.045), { ribs: 78 }), cuffs(G, KNIT(1, 0.05, 0.004), { ribs: 26 })],
  shirt: (G) => [collar(G, {}), strip(G.on, 0, 0.0145, G.rim - 0.006, G.foot + 0.012, 0.0022, { thick: 0.003, tone: (u) => 1 - 0.13 * bump(abs(u) - 0.7, 0.09) }), buttons(G.on, 0, [0.405, 0.335, 0.265, 0.195, 0.125, 0.055], 0.0072, 0.0036), cuffs(G, CUFF(1, 0.05)), cuffButtons(G, [[2.25, 0.026]]), G.braces ? braces(G) : []],
  overshirt: (G) => [collar(G, { gap: 0.2, tip: 0.62, y: [0.458, 0.496], Y: [0.386, 0.46], inset: 0.2, swatch: SWATCH.askew }), strip(G.on, 0, 0.0155, G.rim - 0.006, G.edge(0) + 0.004, 0.0024, { thick: 0.0032, tone: (u) => 1 - 0.13 * bump(abs(u) - 0.7, 0.09) }), buttons(G.on, 0, [0.37, 0.3, 0.23, 0.16, 0.09, 0.02, -0.05], 0.0075, 0.004), stitched(G, 0.014), cuffs(G, CUFF(1, 0.05)), cuffButtons(G, [[2.25, 0.026]]),
    [-1, 1].map((s) => patch(G.on, s * 0.082, s * 0.152, () => 0.262, (u) => 0.172 - 0.014 * (1 - abs(2 * u - 1)), { lift: 0.0026, swell: 0.002 })), [-1, 1].map((s) => [patch(G.on, s * 0.079, s * 0.155, () => 0.274, (u) => 0.236 - 0.013 * (1 - abs(2 * u - 1)), { lift: 0.0062, rows: 5, swatch: SWATCH.askew }), buttons(G.on, s * 0.117, [0.236], 0.0065, 0.0082)])],
  hawaii: (G) => [collar(G, { gap: 0.34, tip: 0.86, r: [0.094, 0.084], y: [0.437, 0.492], R: [0.142, 0.112], Y: [0.36, 0.455], puff: 0.005, inset: 0.3, swatch: SWATCH.askew }), strip(G.on, 0, 0.0145, 0.372, G.edge(0) + 0.004, 0.0022, { thick: 0.003, tone: (u) => 1 - 0.13 * bump(abs(u) - 0.7, 0.09) }), buttons(G.on, 0, [0.355, 0.265, 0.175, 0.085, -0.005, -0.08], 0.0085, 0.0036), stitched(G), cuffs(G, TURNED(1, 0.029)), patch(G.on, 0.085, 0.152, () => 0.262, () => 0.17, { lift: 0.0024 })],
  suit: (G) => [
    collar(G, { swatch: SWATCH.shirt, r: [0.08, 0.079], y: [0.47, 0.506], R: [0.107, 0.082], Y: [0.414, 0.486], clear: 0.0062 }), G.bow ? bowTie(G, SWATCH.tie) : tieParts(G.f, 0.074, SWATCH.tie, (y) => 0.004 + 0.069 * max(0, (y - 0.07) / 0.382) + 0.004), G.bow ? [0.355, 0.285, 0.215].map((y) => { const p = G.on(0, y, 0), q = G.on(0, y, 1); return stud(p, [q[0] - p[0], q[1] - p[1], q[2] - p[2]], 0.0062, 0.004, 1, SWATCH.button); }) : [],
    lapels(G), collar(G, { gap: 0.62, tip: 0.86, r: [0.111, 0.093], y: [0.458, 0.4935], R: [0.152, 0.13], Y: [0.416, 0.44], clear: 0.0085, puff: 0.009, thick: 0.0056, stand: false, swatch: SWATCH.cloth }),
    overlap(G.on, -0.013, 0.07, 0.066, -0.026, { bend: (v) => 0.013 * sm(0.55, 1, v) }), edging(G.on, skirt, [...upto(20, 0, 0.24), ...upto(26, 0.26, 0.74), ...upto(20, 0.76, 1)], [[0.0264, -0.006, 0.8], [0.0256, 0.0026, 0.9], [0.0215, 0.0036, 1], [0.008, 0.0044, 1], [0.0018, 0.0044, 1], [0, 0.002, 0.9], [0.0014, -0.002, 0.6], [0.014, -0.006, 0.34], [0.03, -0.007, 0.3]]),
    overlap(G.behind, -0.006, 0.05, -0.05, G.foot + 0.004, { h: 0.004 }), buttons(G.on, 0.006, [0.052, -0.014], 0.0112, 0.0062),
    [-1, 1].map((s) => patch(G.on, s * 0.088, s * 0.166, (u) => -0.058 - 0.004 * u, (u) => -0.1 - 0.004 * u + 0.006 * (bump(u, 0.12) + bump(u - 1, 0.12)), { lift: 0.0036, rows: 5 })), patch(G.on, 0.106, 0.156, (u) => 0.252 + 0.007 * u, (u) => 0.236 + 0.007 * u, { lift: 0.0046, rows: 3, thick: 0.0038 }),
    G.square ? patch(G.on, 0.111, 0.151, (u) => 0.262 + 0.007 * u + 0.026 * (1 - abs(((u * 2.4 + 0.15) % 1) * 2 - 1)) * (1 - 0.3 * u), (u) => 0.243 + 0.007 * u, { lift: 0.0028, rows: 4, cols: 18, thick: 0.0032, swatch: SWATCH.cord }) : [],
    cuffs(G, TURNED(1, 0.02)), sleeves(G, (A) => band(A, girth(A.f, A, [G.cuff - 0.06, G.cuff], 0.13, 32), () => G.cuff + 0.0135, [[-0.03, -0.012, 0.6], [-0.028, -0.0085, 0.8], [-0.01, -0.0062, 1], [-0.0012, -0.0068, 1], [0, -0.009, 0.9], [-0.01, -0.013, 0.5]], { around: 30, swatch: SWATCH.shirt })), cuffButtons(G, [[2.3, 0.012], [2.3, 0.026], [2.3, 0.04]], 0.0062, 0.0028)],
  hoodie: (G) => [hem(G, KNIT(-1, 0.05), { ribs: 72 }), cuffs(G, KNIT(1, 0.055, 0.004), { ribs: 26 }), patch(G.on, -0.138, 0.138, () => 0.118, () => -0.052, { lift: 0.0042, swell: 0.007, rows: 12, cols: 16, thick: 0.0058, side: (v) => mix(0.56, 1, sm(0.02, 0.62, v) * 0.35 + 0.65 * min(1, v / 0.62)) }),
    [-1, 1].map((s) => { const long = s < 0 ? 0.15 : 0.128, [c, r] = G.hood(s * 0.36), n = [sin(s * 0.36) * 0.9, 0.12, 0.93], p = [c[0] + n[0] * r, c[1] + n[1] * r, c[2] + n[2] * r], hang = [...upto(9, 0.12, 1), 1.012].map((v) => G.on(s * (0.037 + 0.006 * v + 0.0025 * sin(v * 5 + s)), p[1] - long * v, 0.0062 + 0.008 * sm(0.3, 0.1, v))); return [lace([[p[0] - n[0] * 0.004, p[1], p[2] - n[2] * 0.004], [p[0] + n[0] * 0.006, p[1] - 0.003, p[2] + n[2] * 0.006], ...hang], (v) => (v > 0.99 ? 0.0004 : v > 0.9 ? 0.0064 : v > 0.86 ? 0.0054 : 0.0044), { swatch: SWATCH.cord, tone: (v) => (v > 0.88 ? 0.8 : 1) }), stud(p, n, 0.0092, 0.0035, 1, SWATCH.metal)]; })],
  bomber: (G) => [collar(G, { gap: 0.2, tip: 0.6, r: [0.092, 0.088], y: [0.46, 0.497], R: [0.13, 0.12], Y: [0.392, 0.452], clear: 0.006, puff: 0.009, thick: 0.007, inset: 0.5 }), zip(G, G.rim, G.foot + 0.008), hem(G, KNIT(-1, 0.05), { ribs: 72, tone: 0.86 }), cuffs(G, KNIT(1, 0.05, 0.004), { ribs: 26, tone: 0.86 }), [-1, 1].map((s) => [strip(G.on, (v) => s * mix(0.088, 0.128, v), 0.0032, 0.078, -0.012, 0.0022, { swatch: SWATCH.metal, thick: 0.003, n: 24, tone: (u, v) => (floor(v * 24 + 0.5) % 2 ? 0.3 : 0.8) }), overlap(G.on, s * 0.094, s * 0.03, 0.082, -0.016, { h: 0.0036, n: 8, bend: (v) => s * 0.04 * v })])],
  puffer: (G) => [neckband(G, 0.106, [[0.021, -0.2, 0.6], [0.022, 0.08, 0.8], [0.0245, 0.3, 1], [0.0195, 0.5, 0.92], [0.014, 0.56, 0.62], [0.0185, 0.62, 0.92], [0.019, 0.8, 1], [0.0125, 0.96, 1], [0.003, 1, 1], [-0.007, 0.95, 0.95], [-0.012, 0.7, 0.7], [-0.012, 0.1, 0.5]], { top: (a) => 0.5 + 0.026 * ((1 - cos(a)) / 2) }), zip(G, G.rim, G.foot + 0.004, false), hem(G, CINCH(-1, 0.034), { tone: 0.94 }), cuffs(G, CINCH(1), { tone: 0.94 })],
  crew: (G) => [neckband(G, 0.103, [[0.0235, -0.3, 0.6], [0.0235, 0.3, 0.8], [0.0215, 0.42, 1], [0.014, 0.47, 0.8], [0.0125, 0.62, 0.8], [0.0145, 0.7, 1], [0.0145, 0.9, 1], [0.0095, 1, 1.05], [0, 1, 1], [-0.006, 0.93, 0.9], [-0.009, 0.2, 0.5]], { swatch: SWATCH.metal, top: (a) => 0.482 + 0.028 * ((1 - cos(a)) / 2) }), zip(G, min(G.rim - 0.004, 0.199 + out(G.f, [0, 0.2, 0.1295], [0, 1, 0], 0.4)), 0.07) /* from just below the ring */, hem(G, TURNED(-1, 0.03), {}), cuffs(G, [[-0.034, -0.004, 0.7], [-0.0335, 0.0055, 0.9], [-0.03, 0.0082, 1], [-0.006, 0.0082, 1], [-0.001, 0.006, 1], [0, 0.001, 0.8], [-0.02, -0.006, 0.5]], { swatch: SWATCH.metal })],
};
function cuffButtons(G, list, r = 0.007, lift = 0.0066) { return sleeves(G, (A) => { const size = girth(A.f, A, [G.cuff - 0.06, G.cuff], 0.13, 32); return list.map(([a, up]) => { const [p, n] = onSleeve(A, size, a, G.cuff - up, lift - 0.0015); return button(p, n, r, SWATCH.button); }); }); }
/** A zip: two edges of cloth with the teeth between them, and the tab. */
function zip(G, y0, y1, flaps = true) {
  const p = G.on(0, y0 - 0.012, 0.004), q = G.on(0, y0 - 0.052, 0.0052), N = 70; return [strip(G.on, 0, 0.0085, y0, y1, 0.0008, { swatch: SWATCH.cloth, thick: 0.003, tone: () => 0.34 }), strip(G.on, 0, 0.0031, y0, y1, 0.0028, { swatch: SWATCH.metal, thick: 0.0028, n: N, tone: (u, v) => (floor(v * N + 0.5) % 2 ? 0.3 : 0.8) }), flaps ? [-1, 1].map((s) => overlap(G.on, s * 0.0076, s * 0.03, y0, y1, { h: 0.0042 })) : [], sheet([-1, 0, 1], upto(5), (u, v) => [mix(p[0], q[0], v) + u * mix(0.0058, 0.0036, v), mix(p[1], q[1], v), mix(p[2], q[2], v) + 0.004], { thick: 0.0036, core: (e) => [e[0], e[1], e[2] - 0.1], swatch: SWATCH.metal })];
}
export const sewn = (cut, G) => SEWN[cut](G);

// ----------------------------------------------------------------- folds
/**
 * How cloth creases, drawn as you would draw it: each fold a stroke from one point through another to a third, [x0, y0, x1, y1, x2, y2, half its width, its height],
 * and baked into a map of slopes, with how deep in a fold each place is. The front is on the left and the back on the right, as in the fabrics.
 */
const W = 256, H = 256;
function bakeFolds({ x: [x0, x1], y: [y0, y1] }, front, back, more = null) {
  const data = new Uint8Array(W * 2 * H * 4), sx = (x1 - x0) / W, sy = (y1 - y0) / H;
  [front, back].forEach((list, side) => {
    const Z = new Float32Array(W * H), n = 18, X = new Float64Array(n + 1), Y = new Float64Array(n + 1), DX = new Float64Array(n), DY = new Float64Array(n), L = new Float64Array(n); for (const [ax, ay, bx, by, cx, cy, w, h] of list.flatMap((s) => (s[8] ? [s.slice(0, 8), s.slice(0, 8).map((q, i) => (i < 6 && i % 2 === 0 ? -q : q))] : [s]))) {
      const r = w * 2.6; let ly = 9, hy = -9; for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; X[i] = u * u * ax + 2 * u * t * bx + t * t * cx; Y[i] = u * u * ay + 2 * u * t * by + t * t * cy; ly = min(ly, Y[i]); hy = max(hy, Y[i]); if (i) { const k = i - 1, qx = (DX[k] = X[i] - X[k]), qy = (DY[k] = Y[i] - Y[k]); L[k] = qx * qx + qy * qy; } }
      for (let j = max(0, floor((ly - r - y0) / sy)); j < min(H, (hy + r - y0) / sy); j++) {
        const y = y0 + (j + 0.5) * sy; let lx = 9, hx = -9; for (let k = 0; k < n; k++) if (y > min(Y[k], Y[k + 1]) - r && y < max(Y[k], Y[k + 1]) + r) { lx = min(lx, X[k], X[k + 1]); hx = max(hx, X[k], X[k + 1]); } // how far the parts of it that come near this row reach
        for (let i = max(0, floor((lx - r - x0) / sx)); i < min(W, (hx + r - x0) / sx); i++) {
          const x = x0 + (i + 0.5) * sx; let best = 1e9, at = 0, turn = 0; for (let k = 0; k < n; k++) { const px = x - X[k], py = y - Y[k], qx = DX[k], qy = DY[k], t = max(0, min(1, (px * qx + py * qy) / L[k])), ex = px - qx * t, ey = py - qy * t, d = ex * ex + ey * ey; if (d < best) { best = d; at = (k + t) / n; turn = qx * ey - qy * ex; } }
          const taper = sm(0, 0.22, at) * sm(1, 0.6, at), d = (Math.sqrt(best) * (turn < 0 ? -1 : 1)) / (w * (0.45 + 0.55 * taper)); if (abs(d) < 2.6) Z[j * W + i] += h * taper * (Math.exp(-d * d * (d > 0 ? 0.8 : 1.9)) - 0.32 * Math.exp(-(((d + 1.45) / 0.8) ** 2))); // steeper on one side, with a dip where it turns under
        }
      }
    }
    if (more) for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) Z[j * W + i] += more(x0 + (i + 0.5) * sx, y0 + (j + 0.5) * sy, side);
    const at = (i, j) => Z[max(0, min(H - 1, j)) * W + max(0, min(W - 1, i))]; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const o = (j * W * 2 + (side ? W * 2 - 1 - i : i)) * 4, dx = (at(i + 1, j) - at(i - 1, j)) / (2 * sx), dy = (at(i, j + 1) - at(i, j - 1)) / (2 * sy), deep = max(0, (at(i - 3, j) + at(i + 3, j) + at(i, j - 3) + at(i, j + 3)) / 4 - at(i, j)); // the back is drawn mirrored
      data[o] = max(0, min(255, 127.5 + dx * 127)); data[o + 1] = max(0, min(255, 127.5 + dy * 127)); data[o + 2] = min(255, deep * 9e4); data[o + 3] = 255;
    }
  });
  const t = new DataTexture(data, W * 2, H, RGBAFormat); t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.wrapS = t.wrapT = ClampToEdgeWrapping; t.needsUpdate = true; t.userData.shared = true; return t;
}
const made = new Map(), once = (k, make) => made.get(k) ?? made.set(k, make()).get(k);
const B = 1; // on both sides
// Sleeves hang down either side of the same cloth, from x .137 to .263, with the elbow at y .125 and the cuff at -.08.
const SLEEVE = [[0.14, 0.142, 0.19, 0.118, 0.258, 0.128, 0.0105, 0.0046, B], [0.14, 0.122, 0.185, 0.092, 0.25, 0.088, 0.0105, 0.0044, B], [0.142, 0.158, 0.2, 0.156, 0.262, 0.176, 0.011, 0.0036, B], [0.142, 0.1, 0.176, 0.062, 0.226, 0.048, 0.011, 0.0034, B], [0.14, 0.18, 0.18, 0.196, 0.234, 0.226, 0.0125, 0.0028, B], [0.15, 0.03, 0.2, 0.012, 0.256, 0.03, 0.0115, 0.0028, B], [0.144, -0.012, 0.2, -0.026, 0.262, -0.008, 0.0085, 0.0026, B], [0.146, -0.03, 0.19, -0.034, 0.24, -0.03, 0.0075, 0.0022, B], [0.262, 0.31, 0.214, 0.29, 0.15, 0.246, 0.016, 0.0036, B]];
const SLACK = [[0.142, 0.14, 0.18, 0.13, 0.236, 0.144, 0.0115, 0.0032, B], [0.142, 0.112, 0.17, 0.098, 0.222, 0.104, 0.0115, 0.0028, B], [0.15, 0.036, 0.2, 0.02, 0.256, 0.04, 0.013, 0.0026, B], [0.144, -0.014, 0.2, -0.026, 0.262, -0.01, 0.0085, 0.0026, B], [0.146, -0.032, 0.2, -0.036, 0.25, -0.03, 0.0075, 0.002, B], [0.26, 0.316, 0.21, 0.282, 0.152, 0.216, 0.017, 0.0038, B], [0.25, 0.25, 0.21, 0.212, 0.17, 0.17, 0.014, 0.0026, B]];
/** Where a padded coat is stitched through, at every multiple of this up from here. */
const QUILT = { from: -0.02, step: 0.1013 };
export const quilt = (y) => 1 - Math.sqrt(sin(((y - QUILT.from) / QUILT.step) * PI) ** 2 + 0.035); // how far in from the top of the padding
export const topFolds = (kind) => once(`top-${kind}`, () => {
  const tucked = kind === 'shirt', SPAN = { x: [-0.28, 0.28], y: [-0.25, 0.53] };
  if (kind === 'puffer') { // pulled in along each row of stitches, which puckers it
    const wave = (q) => { const i = floor(q), f = q - i, a = rnd(i) - 0.5, b = rnd(i + 1) - 0.5; return mix(a, b, f * f * (3 - 2 * f)); };
    return bakeFolds(SPAN, SLACK.slice(0, 2), SLACK.slice(0, 2), (x, y, side) => { const k = Math.round((y - QUILT.from) / QUILT.step), d = y - QUILT.from - k * QUILT.step, o = k * 31.7 + side * 57; return -0.0036 * Math.exp(-((d / 0.0062) ** 2)) + (0.0052 * wave(x / 0.0115 + o) + 0.0034 * wave(x / 0.026 + o * 2)) * Math.exp(-abs(d) / 0.013) * (1 - 0.6 * Math.exp(-((d / 0.004) ** 2))); });
  }
  const gathers = (n, seed, k) => Array.from({ length: n }, (_, i) => { const x = mix(-0.24, 0.24, (i + 0.5 + 0.7 * (rnd(i + seed) - 0.5)) / n), l = 0.05 + 0.07 * rnd(i + seed + 20); return [x, -0.05, x + 0.008 * (rnd(i + seed + 5) - 0.5), -0.05 + l * 0.5, x * (0.94 + 0.1 * rnd(i + 9)), -0.05 + l, 0.0075 + 0.004 * rnd(i + seed + 3), k * (0.7 + 0.6 * rnd(i + seed + 7))]; });
  return bakeFolds(SPAN,
    [...SLEEVE, [0.152, 0.268, 0.108, 0.232, 0.052, 0.224, 0.016, 0.0044, B], [0.156, 0.236, 0.118, 0.19, 0.07, 0.166, 0.0165, 0.0036, B], [0.24, 0.094, 0.15, 0.052, 0.03, 0.07, 0.0145, 0.0044, B], [0.23, 0.056, 0.16, 0.016, 0.066, 0.02, 0.0135, 0.0038, B], [-0.075, 0.118, 0.0, 0.092, 0.115, 0.122, 0.015, 0.0026], ...(tucked ? gathers(11, 3, 0.0034) : [[0.22, -0.03, 0.15, -0.055, 0.075, -0.05, 0.0135, 0.0032, B], [0.03, -0.028, 0.06, -0.06, 0.05, -0.1, 0.0125, 0.0022, B]])],
    [...SLACK, [0.15, 0.292, 0.12, 0.2, 0.064, 0.112, 0.019, 0.005, B], [0.158, 0.246, 0.144, 0.176, 0.108, 0.098, 0.0155, 0.0036, B], [-0.17, 0.068, 0.0, 0.03, 0.17, 0.066, 0.0145, 0.0048], [-0.115, 0.036, 0.015, 0.006, 0.146, 0.034, 0.013, 0.0042], [-0.13, 0.1, -0.04, 0.074, 0.08, 0.094, 0.0145, 0.0032], [0.236, 0.076, 0.19, 0.036, 0.12, 0.04, 0.0135, 0.0038, B], ...(tucked ? gathers(12, 40, 0.0038) : [[-0.13, -0.026, -0.03, -0.05, 0.09, -0.03, 0.0135, 0.0032], [0.045, -0.05, 0.062, -0.08, 0.058, -0.112, 0.0125, 0.0024, B]])]);
});
// Trousers: the crotch is at y .79, the knee at .42 and the hem at .1. x is straight across, the legs at .093 to .14.
/** `kind` is pressed, jeans or loose, and `v` is any number: no two pairs hang alike, and neither do the two legs of one, as he has his weight on the one and the cloth is slacker on the other. */
export const legFolds = (kind, v) => once(`legs-${kind}-${v}`, () => {
  let q = v * 41 + { pressed: 1, jeans: 13, loose: 29 }[kind]; const r = () => rnd(q++ + 0.37), stiff = { pressed: 0.62, jeans: 1.1, loose: 0.95 }[kind], jeans = kind === 'jeans', pressed = kind === 'pressed';
  const leg = (s, back) => {
    const slack = (s > 0) === (v % 2 === 0) ? 1 : 0.6, out = [];
    const fold = (x0, y0, x1, y1, x2, y2, w, h, chance = 1) => { const j = (x, k) => x + k * (r() - 0.5), P = [j(x0, 0.014), j(y0, 0.03), j(x1, 0.024), j(y1, 0.034), j(x2, 0.016), j(y2, 0.03)], wide = w * (0.85 + 0.4 * r()), high = h * stiff * (0.7 + 0.55 * r()); if (r() > chance) return; out.push([...(s > 0 ? P : [-P[4], P[5], -P[2], P[3], -P[0], P[1]]), wide, high]); };
    if (back) {
      fold(0.016, 0.728, 0.08, 0.69, 0.16, 0.722, 0.0165, 0.0056); fold(0.03, 0.676, 0.09, 0.63, 0.15, 0.6, 0.019, 0.004 * slack); // under the seat
      fold(0.176, 0.486, 0.13, 0.448, 0.082, 0.45, 0.0135, 0.0058); fold(0.046, 0.436, 0.092, 0.4, 0.148, 0.41, 0.0135, 0.0056); fold(0.176, 0.392, 0.13, 0.352, 0.076, 0.33, 0.016, 0.0042 * slack, 0.75); // behind the knee, from either side in turn
      fold(0.072, 0.35, 0.13, 0.27, 0.176, 0.2, 0.021, 0.0036 * slack);
    } else {
      fold(0.012, 0.744, 0.07, 0.758, 0.148, 0.812, 0.0135, 0.005); fold(0.014, 0.708, 0.08, 0.7, 0.158, 0.742, 0.015, 0.0042, 0.8); if (jeans) fold(0.02, 0.672, 0.07, 0.655, 0.13, 0.67, 0.013, 0.0034);
      fold(0.17, 0.7, 0.128, 0.58, 0.066, 0.48, 0.023, 0.0046 * slack); // the long one, from the hip to the inside of the knee
      fold(0.176, 0.462, 0.13, 0.43, 0.07, 0.442, 0.0165, 0.0042); fold(0.05, 0.404, 0.1, 0.372, 0.15, 0.31, 0.02, 0.0038 * slack, 0.8);
    }
    // where it meets the shoe: one deep break, and in anything longer the cloth piles up over that, a little to one side each time
    const side = r() < 0.5; const at = (y, w, h, c) => fold(side ? 0.196 : 0.066, y + 0.024, 0.13, y - 0.012, side ? 0.07 : 0.194, y + 0.01, w, h, c); at(0.158, 0.0135, back ? 0.005 : 0.0066); if (!pressed) fold(side ? 0.068 : 0.196, 0.218, 0.13, 0.196, side ? 0.168 : 0.098, 0.208, 0.0145, 0.0044 * slack); if (jeans) { fold(0.09, 0.128, 0.14, 0.116, 0.19, 0.13, 0.0085, 0.004); fold(side ? 0.19 : 0.07, 0.262, 0.13, 0.244, side ? 0.094 : 0.17, 0.25, 0.014, 0.0034 * slack, 0.7); }
    if (pressed) for (const [y0, y1] of [[0.72, 0.36], [0.54, 0.12]]) { const x = (y) => mix(0.136, 0.1, sm(0.1, 0.72, y)); out.push([s * x(y0), y0, s * x((y0 + y1) / 2), (y0 + y1) / 2, s * x(y1), y1, 0.0052, 0.0034]); } // the crease he ironed into them
    return out;
  };
  return bakeFolds({ x: [-0.28, 0.28], y: [0.05, 0.92] }, [...leg(1, false), ...leg(-1, false)], [...leg(1, true), ...leg(-1, true)]);
});
