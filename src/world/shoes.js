// Shoes, made on a last: the outline of a foot at the welt, a hole for the ankle at the top, and leather drawn over from one to the other. Everything else is cut to
// lie on that. A right shoe, standing on the floor with the ankle over the middle: the left one is its reflection. Where it touches the ground the walk depends on it.
import { BufferAttribute, BufferGeometry } from 'three';
import { cached, hypot } from '../core/sdf.js';
import { surfaces, sheet, lace, stud, sm, mix, bump, upto } from '../core/cloth.js';
import { BONES, HJ, RIG } from './body.js';

const { sin, cos, max, min, abs, floor, PI } = Math;
const MID = 0.03; // the outline is measured from here, a little ahead of the ankle
// Round from the heel, up the outside to the toes and back along the instep.
const OUTLINE = [[0, -0.1012], [0.034, -0.0945], [0.057, -0.066], [0.063, -0.02], [0.062, 0.03], [0.07, 0.08], [0.0785, 0.125], [0.0755, 0.168], [0.054, 0.206], [0.014, 0.2285], [-0.028, 0.223], [-0.059, 0.192], [-0.073, 0.15], [-0.071, 0.105], [-0.06, 0.06], [-0.0535, 0.02], [-0.057, -0.03], [-0.054, -0.068], [-0.032, -0.0948]];
const cubic = (a, b, c, d, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
const ring = (R, a) => { const n = R.length, q = ((((a / (2 * PI)) % 1) + 1) % 1) * n, i = floor(q); return cubic(R[(i + n - 1) % n], R[i % n], R[(i + 1) % n], R[(i + 2) % n], q - i); };

/** The kinds: how wide, how much it comes to a point, how high the ankle hole is at the front, sides and back, how wide it is, and how much toe there is. */
const KINDS = {
  sneaker: { wide: 1, top: [0.113, 0.086, 0.107], hole: [0.047, 0.061], toe: 0.049, base: 0.028 },
  oxford: { wide: 0.93, point: 0.16, top: [0.11, 0.084, 0.105], hole: [0.045, 0.06], toe: 0.041, base: 0.02 },
  western: { wide: 0.92, point: 0.55, top: [0.114, 0.1, 0.108], hole: [0.046, 0.06], toe: 0.041, base: 0.022 },
  boot: { wide: 1, top: [0.114, 0.096, 0.108], hole: [0.049, 0.061], toe: 0.053, base: 0.026 },
  moon: { wide: 1.07, top: [0.12, 0.112, 0.114], hole: [0.075, 0.084], toe: 0.05, base: 0.032 },
  hero: { wide: 1.12, top: [0.112, 0.092, 0.107], hole: [0.05, 0.064], toe: 0.056, base: 0.026 },
  sandal: { wide: 0.98, top: [0.112, 0.104, 0.104], hole: [0.047, 0.05], toe: 0.033, base: 0.03 },
};

function last({ wide, point = 0, top, hole, toe, base }) {
  const P = OUTLINE.map(([x, z]) => [x * wide * (1 - 0.6 * point * sm(0.1, 0.23, z)), z]), n = P.length, D = []; for (let i = 0; i < n; i++) for (let k = 0; k < 12; k++) { const q = [0, 1].map((c) => cubic(P[(i + n - 1) % n][c], P[i][c], P[(i + 1) % n][c], P[(i + 2) % n][c], k / 12)); D.push([Math.atan2(q[0], q[1] - MID), hypot(q[0], q[1] - MID)]); }
  D.sort((a, b) => a[0] - b[0]); const R = Array.from({ length: 96 }, (_, i) => { let a = (i / 96) * 2 * PI; if (a > PI) a -= 2 * PI; let j = D.findIndex((q) => q[0] > a); const hi = j < 0 ? [D[0][0] + 2 * PI, D[0][1]] : D[j], lo = j === 0 ? [D[D.length - 1][0] - 2 * PI, D[D.length - 1][1]] : j < 0 ? D[D.length - 1] : D[j - 1]; return mix(lo[1], hi[1], (a - lo[0]) / (hi[0] - lo[0])); });
  const edge = (a, o = 0) => { const r = ring(R, a) + o; return [r * sin(a), MID + r * cos(a)]; };
  /** Up the upper: v runs from the welt to the hole for the ankle, a is round from the toe. */
  const up = (a, v) => {
    const c = cos(a), s = sin(a), k = sm(0.2, 0.96, c), h = sm(0.2, 0.95, -c), [x0, z0] = edge(a, -0.005), x3 = hole[0] * s, z3 = -0.005 + hole[1] * c, y3 = top[1] + (top[0] - top[1]) * max(0, c) ** 2 + (top[2] - top[1]) * max(0, -c) ** 2;
    const o1 = 0.004 + 0.003 * h, o2 = 0.008 + 0.064 * k + 0.003 * h, y1 = base + 0.032 + (toe - 0.032) * k + 0.006 * h, y2 = y3 - 0.017 - 0.013 * k - 0.006 * h, w = 1 - v, A = w * w * w, B = 3 * w * w * v, C = 3 * w * v * v, E = v * v * v;
    return [x0 * A + (x0 + s * o1) * B + (x3 + s * o2) * C + x3 * E, base * A + y1 * B + y2 * C + y3 * E, z0 * A + (z0 + c * o1) * B + (z3 + c * o2) * C + z3 * E];
  };
  const on = (a, v, lift = 0) => { if (v > 1) { const q = on(a, 1, lift); return [q[0], q[1] + (v - 1) * 0.16, q[2] - (v - 1) * 0.05]; } const e = 2e-3, p = up(a, v), q0 = up(a + e, v), q1 = up(a - e, v), r0 = up(a, min(1, v + e)), r1 = up(a, max(0, v - e)), u = [q0[0] - q1[0], q0[1] - q1[1], q0[2] - q1[2]], w = [r0[0] - r1[0], r0[1] - r1[1], r0[2] - r1[2]], m = [u[2] * w[1] - u[1] * w[2], u[0] * w[2] - u[2] * w[0], u[1] * w[0] - u[0] * w[1]], g = m[0] * (p[0] - 0) + m[1] * 0.02 + m[2] * (p[2] - 0.05) < 0 ? -1 : 1, l = (hypot(...m) || 1) * g; return [p[0] + (m[0] / l) * lift, p[1] + (m[1] / l) * lift, p[2] + (m[2] / l) * lift]; };
  const W = upto(20).map((v) => up(0.3, v)[0] / sin(0.3)); // how wide it is up the front, to go straight up it
  const front = (x, v, lift) => { const q = max(0, min(19.999, v * 20)), i = floor(q), w = mix(W[i], W[i + 1], q - i); return on(Math.asin(max(-0.98, min(0.98, x / w))), v, lift); };
  // evenly spaced round the edge
  const N = 240, L = [0]; for (let i = 1; i <= N; i++) { const p = edge((i / N) * 2 * PI), q = edge(((i - 1) / N) * 2 * PI); L.push(L[i - 1] + hypot(p[0] - q[0], p[1] - q[1])); }
  const spread = (n) => upto(n).map((t) => { const l = t * L[N]; let i = 1; while (i < N && L[i] < l) i++; return ((i - 1 + (l - L[i - 1]) / (L[i] - L[i - 1])) / N) * 2 * PI; });
  /** Straight across the foot, z ahead of the ankle: from one side of the welt (-1) over to the other (1). */
  const over = (z) => { let lo = 0.02, hi = 2.6; for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2; if (edge(m, -0.005)[1] > z) lo = m; else hi = m; } return (u) => { const a = u * lo; let p = 0, q = 1; for (let i = 0; i < 14; i++) { const m = (p + q) / 2; if (up(a, m)[2] > z) p = m; else q = m; } return [a, p]; }; };
  return { up, on, over, edge, front, spread, base, top, core: (p) => [p[0] * 0.3, 0.03, max(-0.05, min(0.15, p[2]))] };
}
const read = (S, v, c) => { const q = max(0, min(S.length - 1.0001, v)), i = floor(q); return mix(S[i][c], S[i + 1][c], q - i); };
/** A sole: rings of [how far out from the edge, height, how light], from the middle of the underneath up to where the shoe sits in it. One with a heel has two rings more under there, running along the
 * `lines` it changes height on, behind the middle and ahead of it, so that the heel stops square and light can be seen under the arch. */
const sole = (Q, S, n = 48, height = (y) => y, lines = null) => ({ us: Q.spread(n), vs: [...(lines ? [0, 1 / 3, 2 / 3] : [0]), ...upto(S.length - 1, 1, S.length)], row: lines ? 7 : 5, core: () => [0, 0.01, 0.06], tone: (a, v) => (v < 1 ? 0.45 : read(S, v - 1, 2)), at: (a, v) => {
  const [x, z] = Q.edge(a, v < 1 ? S[0][0] : read(S, v - 1, 0)), y = v < 1 ? S[0][1] : read(S, v - 1, 1), d = z - MID, k = v >= 1 ? 1 : lines ? read([[0], ...lines[d < 0 ? 0 : 1].map((l, i) => [min(0.96 + i * 0.02, abs((l - MID) / (d || 1e-6)))]), [1]], v * 3, 0) : v;
  return [x * k, height(y, MID + d * k, a), MID + d * k];
} });
/** A piece cut to a shape and laid on the upper: `line(u, w)` gives [round from the toe, how far up]. */
const cut = (Q, us, ws, line, lift, o = {}) => sheet(us, ws, (u, w) => { const [a, v] = line(u, w); return Q.on(a, v, lift); }, { lies: true, thick: 0.0026, core: Q.core, ...o });
const upper = (Q, n = 56, tone = () => 1) => ({ us: Q.spread(n), vs: [0, 0.06, 0.14, 0.24, 0.36, 0.48, 0.6, 0.71, 0.81, 0.9, 1], row: 3, core: Q.core, at: Q.up, tone: (a, v) => tone(a, v) * mix(0.78, 1, sm(0, 0.1, v)) });
const collar = (Q, r, n = 30, inside = 0.05) => ({ us: upto(n, 0, 2 * PI), vs: upto(7, -0.6, PI + 0.9), row: 2, core: () => [0, 0.06, 0], tone: (a, q) => mix(1, 0.42, sm(1.6, 3, q)), at: (a, q) => { const p = Q.up(a, 1), s = sin(a), c = cos(a), o = r * cos(q), d = q > 2.6 ? (q - 2.6) * inside : 0; return [p[0] + s * (o - r * 0.6), p[1] + r * sin(q) - d, p[2] + c * (o - r * 0.6)]; } });
const tongue = (Q, half, v0, tall, lift = 0.0012) => sheet(upto(6, -1, 1), upto(8), (u, w) => Q.front(u * half * (1 - 0.25 * (1 - w)), mix(v0, 1 + tall, w), lift + 0.0016 * (1 - u * u)), { lies: true, thick: 0.004, core: Q.core, tone: (u) => 1 - 0.2 * abs(u) });
const facing = (Q, x0, x1, v0, lift, o) => [-1, 1].map((s) => sheet(upto(5), upto(8), (u, w) => { const v = mix(v0, 1, w); return Q.front(s * mix(x0, mix(x0 + 0.012, x1, sm(0, 0.8, w)) * (1 - 0.12 * bump(w, 0.12)), u), v, lift); }, { lies: true, thick: 0.0032, core: Q.core, ...o }));
const eyelets = (Q, x, vs, lift, r = 0.0032) => [-1, 1].map((s) => vs.map((v) => { const p = Q.front(s * x, v, lift), q = Q.front(s * x, v, lift + 0.01); return stud(p, [q[0] - p[0], q[1] - p[1], q[2] - p[2]], r, 0.0016, 1); }));
const across = (Q, x, v0, v1, r, lift) => lace(upto(6, -1, 1).map((u) => Q.front(u * x, mix(v0, v1, (u + 1) / 2), lift + r * 0.7 * (1 - u * u))), () => r, { sides: 6 });
/** Two loops and two ends, tied at v. */
const bow = (Q, v, r, big = 1) => [...[-1, 1].flatMap((s) => [lace([[0, 0], [0.012, 0.05], [0.027, 0.055], [0.034, 0.01], [0.03, -0.05], [0.017, -0.055], [0, 0]].map(([x, d], i) => Q.front(s * x * big, v + d * big, 0.0072 + r + 0.003 * sin((i / 6) * PI))), () => r, { sides: 6 }), lace([[0, 0], [0.01, -0.06], [0.0165, -0.13], [0.0235, -0.18]].map(([x, d], i) => Q.front(s * x * big, v + d * big, 0.0072 - 0.0012 * i)), (q) => (q > 0.97 ? r * 0.4 : r), { sides: 6 })]), stud(Q.front(0, v, 0.0066), (() => { const p = Q.front(0, v, 0), q = Q.front(0, v, 1); return [q[0] - p[0], q[1] - p[1], q[2] - p[2]]; })(), r * 1.9, r * 1.7, 0.92)];
const backstay = (Q, half, v0, v1, lift, o) => cut(Q, upto(10, -1, 1), upto(9), (u, w) => [PI + u * half * mix(1, 0.72, w), mix(v0, v1, w)], lift, o);
const heeled = (thick, breast) => [(y, z) => { const arch = sm(breast - 0.004, breast + 0.004, z) * sm(0.088, 0.05, z); return max(y, 0) + arch * thick * max(0, 1 - y / 0.0125); }, [[breast + 0.004, breast - 0.004], [0.052, 0.086]]]; // the sole lifts between the heel and the ball of the foot

// The hero runs right past the lens. Join the two edges of his sole with a
// chevron tread, reversing the cuts between heel and ball. The outer rubber
// stays on the ground and each row flexes with the same toe joint as the welt.
function tread(Q, profile) {
  const half = 56, side = sole(Q, profile, 2 * half);
  side.vs.shift(); // replace the flat triangle fan
  const rows = upto(half, 0, half).map((v) => {
    const left = Q.edge(side.us[half + v], profile[0][0]);
    const right = Q.edge(side.us[half - v], profile[0][0]);
    const shape = sm(1, 7, v) * sm(55, 49, v) * (1 - 2 * sm(19, 31, v));
    return { left, right, sweep: (right[0] - left[0]) * 0.12 * shape };
  });
  const cut = (u, v) => {
    const a = abs(u), channel = sm(0.79, 0.87, a) * sm(0.95, 0.9, a);
    const groove = v < 21 ? v % 3 === 2 : v > 27 ? v % 3 === 1 : true;
    return max(channel, groove ? sm(0.91, 0.82, a) : 0) * sm(2, 5, v) * sm(54, 51, v);
  };
  const us = [-1, -0.945, -0.89, -0.8, -0.53, -0.22, -0.055, 0, 0.055, 0.22, 0.53, 0.8, 0.89, 0.945, 1];
  return [side, {
    us, vs: rows.map((_, i) => i), quick: true,
    tone: (u, v) => mix(0.62 - 0.11 * abs(u), 0.17, cut(u, v)),
    at: (u, v) => {
      const { left, right, sweep } = rows[v], t = 0.5 + 0.5 * u;
      return [mix(left[0], right[0], t), 0.0035 * cut(u, v), mix(left[1], right[1], t) + sweep * (1 - abs(u))];
    },
  }];
}

const PARTS = {
  sneaker: (Q) => {
    const rows = [0.44, 0.535, 0.63, 0.725, 0.82], bumper = (y, z, a) => (y > 0.021 ? y + 0.0125 * sm(0.78, 1, cos(a)) * ((y - 0.021) / 0.01) : y);
    return { upper: [upper(Q), cut(Q, upto(18, -1, 1), upto(7), (u, w) => [u * 0.98, w * (0.375 - 0.12 * u * u)], 0.0016, { tone: (u, w) => 1.05 - 0.2 * bump(w - 0.9, 0.05) }), tongue(Q, 0.019, 0.42, 0.13), facing(Q, 0.0115, 0.042, 0.37, 0.0034, { tone: (u) => 1 - 0.16 * bump(u - 0.86, 0.06) }), collar(Q, 0.0072)],
      trim: [backstay(Q, 0.36, 0.5, 0.99, 0.0028, {}), [-1, 1].map((s) => cut(Q, upto(3), upto(8), (u, w) => [s * (1.76 - 0.46 * w + (u - 0.5) * 0.36 * (1 - 0.3 * w)), mix(0.04, 0.84, w)], 0.0016)), rows.slice(0, -1).flatMap((v, i) => [across(Q, 0.0205, v, rows[i + 1], 0.0031, 0.0062), across(Q, 0.0205, rows[i + 1], v, 0.0031, 0.0078)]), bow(Q, 0.83, 0.003)],
      sole: [sole(Q, [[-0.008, 0, 0.5], [-0.002, 0.0012, 0.8], [0.0026, 0.006, 1], [0.003, 0.016, 1], [0.0012, 0.0176, 0.6], [0.003, 0.0192, 1], [0.0026, 0.0275, 1], [0.0004, 0.0312, 1], [-0.006, 0.0308, 0.75]], 48, bumper)] };
  },
  oxford: (Q) => ({
    upper: [upper(Q), cut(Q, upto(18, -1, 1), upto(7), (u, w) => [u * 1.02, w * (0.33 - 0.1 * u * u)], 0.0013, { thick: 0.0024, tone: (u, w) => 1 - 0.3 * bump(w - 0.92, 0.03) }), tongue(Q, 0.016, 0.5, 0.06), facing(Q, 0.0075, 0.038, 0.47, 0.0022, { thick: 0.0026, tone: (u) => 1 - 0.26 * bump(u - 0.9, 0.05) }), backstay(Q, 0.14, 0.02, 0.98, 0.0014, { thick: 0.0024 }), collar(Q, 0.0036)],
    trim: [[0.54, 0.63, 0.72, 0.81].map((v) => across(Q, 0.0145, v, v, 0.0021, 0.0046)), bow(Q, 0.83, 0.0019, 0.8)],
    sole: [sole(Q, [[-0.007, 0, 0.5], [-0.0016, 0.0012, 0.8], [-0.0008, 0.004, 1], [-0.0008, 0.0122, 0.9], [0.0034, 0.0134, 1], [0.0036, 0.018, 1.15], [0.0012, 0.0206, 1.1], [-0.007, 0.0208, 0.6]], 64, ...heeled(0.0118, -0.028))] }),
  western: (Q) => ({
    upper: [upper(Q), cut(Q, upto(18, -1, 1), upto(7), (u, w) => [u * 0.86, w * (0.34 + 0.12 * (1 - abs(u)) ** 2 - 0.08 * u * u)], 0.0016, { thick: 0.0026, tone: (u, w) => 1 - 0.32 * bump(w - 0.9, 0.04) }), backstay(Q, 0.5, 0.02, 0.9, 0.0016, { thick: 0.0026, tone: (u, w) => 1 - 0.3 * bump(abs(u) - 0.88, 0.05) }), collar(Q, 0.004)],
    trim: [[-1, 1].flatMap((s) => [0, 0.05].map((o) => lace(upto(12).map((q) => { const v = mix(0.5, 0.97, q); return Q.front(s * (0.006 + (0.021 - o * 0.09) * sin(q * PI) ** 0.8), v, 0.0008); }), () => 0.0011, { sides: 4 })))],
    sole: [sole(Q, [[-0.008, 0, 0.5], [-0.0026, 0.0012, 0.8], [-0.001, 0.004, 1], [-0.0005, 0.0142, 0.9], [0.0036, 0.0154, 1], [0.0038, 0.0196, 1.2], [0.0012, 0.0224, 1.1], [-0.007, 0.0226, 0.6]], 64, ...heeled(0.0138, -0.03))] }),
  boot: (Q) => ({
    upper: [upper(Q), cut(Q, upto(18, -1, 1), upto(7), (u, w) => [u * 1.06, w * (0.37 - 0.1 * u * u)], 0.0014, { tone: (u, w) => 1 - 0.3 * bump(w - 0.9, 0.035) }), tongue(Q, 0.018, 0.44, 0.1), facing(Q, 0.011, 0.045, 0.41, 0.003, { tone: (u) => 1 - 0.28 * bump(u - 0.88, 0.05) }), backstay(Q, 0.62, 0.02, 0.62, 0.0018, { tone: (u, w) => 1 - 0.28 * bump(w - 0.9, 0.05) }), collar(Q, 0.0068)],
    trim: [[0.49, 0.58, 0.67, 0.76].flatMap((v) => [across(Q, 0.0195, v, v + 0.085, 0.0027, 0.0056), across(Q, 0.0195, v + 0.085, v, 0.0027, 0.007)]), bow(Q, 0.86, 0.0026, 0.9), eyelets(Q, 0.0205, [0.49, 0.575, 0.66, 0.745, 0.83], 0.0042), { us: Q.spread(48), vs: upto(4, 0, PI), row: 2, core: () => [0, 0.01, 0.06], tone: (a, q) => 1, at: (a, q) => { const [x, z] = Q.edge(a, 0.0012 + 0.0026 * sin(q)); return [x, 0.0246 + 0.0022 * cos(PI - q), z]; } }],
    sole: [sole(Q, [[-0.008, 0, 0.45], [0, 0.0012, 0.8], [0.0034, 0.0045, 1], [0.0034, 0.0118, 1], [0.0014, 0.0132, 0.62], [0.0034, 0.0146, 1], [0.0036, 0.0216, 1], [0.0008, 0.024, 0.9], [-0.007, 0.024, 0.6]], 64, ...heeled(0.0112, -0.026))] }),
  moon: (Q) => ({
    upper: [upper(Q), { us: upto(36, 0, 2 * PI), vs: upto(9, 0, 9), row: 4, core: () => [0, 0.14, -0.005], tone: (a, v) => [0.7, 0.85, 1, 1, 0.72, 1, 1, 0.95, 0.6, 0.4][Math.round(v)], at: (a, v) => { const S = [[-0.006, 0.1], [0.003, 0.108], [0.0085, 0.12], [0.0088, 0.134], [0.0045, 0.143], [0.0088, 0.151], [0.009, 0.166], [0.005, 0.175], [-0.003, 0.176], [-0.007, 0.16]]; return [(0.0775 + read(S, v, 0)) * sin(a), read(S, v, 1) + 0.006 * cos(a), 0.0035 + (0.0865 + read(S, v, 0)) * cos(a)]; } }],
    trim: [cut(Q, upto(12, -1, 1), upto(4), (u, w) => [u * 1.0, w * (0.34 - 0.1 * u * u)], 0.0024, { thick: 0.0044 }), cut(Q, upto(22, -1, 1), upto(3), (u, w) => { const v = 0.6 + 0.13 * w; return [u * 1.75, mix(v, 0.1 + 0.2 * w, sm(0.45, 1, abs(u)))]; }, 0.0034, { thick: 0.0056 })],
    sole: [sole(Q, [[-0.007, 0, 0.5], [0.001, 0.0014, 0.75], [0.005, 0.006, 1], [0.0056, 0.0135, 1], [0.0014, 0.015, 0.5], [0.0014, 0.018, 0.5], [0.0054, 0.0195, 1], [0.0056, 0.031, 1], [0.002, 0.036, 1], [-0.007, 0.036, 0.7]], 48)] }),
  hero: (Q) => ({ // as few lines as he has himself: a cap, three laces and a thick pale sole
    upper: [upper(Q), cut(Q, upto(18, -1, 1), upto(7), (u, w) => [u * 1.04, w * (0.36 - 0.1 * u * u)], 0.0018, { thick: 0.0034, tone: (u, w) => 1 - 0.3 * bump(w - 0.92, 0.035) }), tongue(Q, 0.018, 0.5, 0.05), facing(Q, 0.0085, 0.042, 0.46, 0.0032, { thick: 0.0036, tone: (u) => 1 - 0.24 * bump(u - 0.9, 0.05) }), collar(Q, 0.0058)],
    trim: [[0.55, 0.67, 0.79].map((v) => across(Q, 0.0165, v, v, 0.0034, 0.0068))],
    sole: tread(Q, [[-0.008, 0, 0.5], [-0.001, 0.0014, 0.8], [0.0032, 0.0065, 1], [0.0038, 0.0145, 1], [0.0036, 0.0225, 1], [0.0008, 0.0272, 1], [-0.007, 0.0274, 0.7]]) }),
  sandal: (Q) => {
    const strap = (z, half) => { const L = [-1, -0.92, 0, 0.92, 1].map((w) => Q.over(z + w * half)); return sheet(upto(22, -1, 1), [0, 1, 2, 3, 4], (u, w) => { const [a, v] = L[w](u); return Q.on(a, v, 0.0026); }, { lies: true, thick: 0.0048, core: Q.core, tone: (u, w) => (w === 0 || w === 4 ? 0.8 : 1) }); };
    return { upper: [upper(Q, 56, (a, v) => 1 - 0.07 * bump(v - 0.34, 0.02) * sm(0.7, 0.9, cos(a))), collar(Q, 0.003)],
      trim: [strap(0.142, 0.0205), strap(0.066, 0.0185), cut(Q, upto(16, -1, 1), upto(3), (u, w) => [PI + u * 1.42, mix(0.66, 0.4, abs(u) ** 2) + (w - 0.5) * 0.22], 0.0026, { thick: 0.0048 })],
      buckle: [0.142, 0.066].map((z) => { const q = [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]]; return lace(q.map(([x, y]) => { const [a, v] = Q.over(z + y * 0.0165)(0.62 + x * 0.1); return Q.on(a, v, 0.0066); }), () => 0.0021, { sides: 6 }); }),
      sole: [sole(Q, [[-0.007, 0, 0.35], [0.001, 0.0012, 0.4], [0.0036, 0.004, 0.45], [0.0036, 0.0092, 0.45], [0.002, 0.0098, 0.75], [0.0046, 0.0125, 1], [0.0056, 0.024, 1], [0.0044, 0.0315, 1], [0.0004, 0.0345, 1.05], [-0.008, 0.031, 0.8]], 48)] };
  },
};
/** The parts of a right shoe that are of one colour: 'upper', 'trim', 'sole', and on a sandal its 'buckle'. */
export const shoeGeo = (kind, part) => cached(`shoe-${kind}-${part}`, () => { const Q = LASTS[kind] ??= last(KINDS[kind]); return surfaces((MADE[kind] ??= PARTS[kind](Q))[part] ?? []); });
const LASTS = {}, MADE = {}, ROLLS = {};

// A shoe breaks across the ball of the foot, this far ahead of the ankle. The toe stays flat on the floor as the heel comes up, until it's bent as far as it will go, and then he's up on the tip of it.
export const BALL = 0.122;
const EASY = 0.4, MOST = 0.64, give = (z) => sm(BALL - 0.036, BALL + 0.036, z);
/** How far the toe is bent back with the heel tipped up by `p`. */
export const bend = (p) => (p <= 0 ? 0 : p < EASY ? p : MOST - (MOST - EASY) * Math.exp((EASY - p) / (MOST - EASY)));

/** Both shoes of a pair in the pose a man's bones were laid out in, each hung from its ankle and its toe. Which parts there are is as for one shoe. */
export const pairGeo = (kind, part) => cached(`pair-${kind}-${part}`, () => {
  const G = shoeGeo(kind, part), n = G.attributes.position.count, g = new BufferGeometry(), I = G.index.array, idx = new Uint16Array(I.length * 2), bones = new Uint16Array(n * 8), share = new Float32Array(n * 8);
  const reach = RIG.thigh + RIG.shin, X = RIG.hipX + reach * sin(RIG.leg), Y = HJ - reach * cos(RIG.leg) - RIG.ankle;
  for (const [name, { array, itemSize: s }] of Object.entries(G.attributes)) { const A = new Float32Array(n * 2 * s); A.set(array); A.set(array, n * s); if (name === 'normal') for (let i = 0; i < n; i++) A[i * 3] *= -1; if (name === 'position') for (let i = 0; i < n * 2; i++) { A[i * 3] = i < n ? -A[i * 3] - X : A[i * 3] + X; A[i * 3 + 1] += Y; } g.setAttribute(name, new BufferAttribute(A, s)); }
  for (let i = 0; i < I.length; i += 3) { idx[i] = I[i]; idx[i + 1] = I[i + 2]; idx[i + 2] = I[i + 1]; for (let k = 0; k < 3; k++) idx[I.length + i + k] = I[i + k] + n; } // the left one is a reflection, so it's wound the other way
  for (let i = 0; i < n * 2; i++) { const w = give(G.attributes.position.getZ(i % n)); bones[i * 4] = i < n ? BONES.lft : BONES.rft; bones[i * 4 + 1] = i < n ? BONES.ltoe : BONES.rtoe; share[i * 4] = 1 - w; share[i * 4 + 1] = w; }
  g.setAttribute('skinIndex', new BufferAttribute(bones, 4)); g.setAttribute('skinWeight', new BufferAttribute(share, 4)); g.setIndex(new BufferAttribute(idx, 1)); return g;
});

/**
 * How a shoe of this `kind` rolls over the floor, from standing on its heel to standing on its toe: for each pitch `p` from `from`, one every `step` radians, how `high` the
 * ankle is and how far `along` it has come. Read off the sole itself, bent as it will be, so that it neither sinks into the floor nor slips on it.
 */
export const rollOf = (kind, ankle) => (ROLLS[kind] ??= (() => {
  const a = shoeGeo(kind, 'sole').attributes.position, side = Array.from({ length: a.count }, (_, i) => [a.getY(i), a.getZ(i), give(a.getZ(i))]), step = 0.02, back = 45, n = 112, high = [], along = [];
  /** Every point of the sole from the ankle, tipped by p: up, and forward. */
  const tipped = (p) => { const b = bend(p), cb = cos(b), sb = sin(b), c = cos(p), s = sin(p); return side.map(([y, z, g]) => { const u = z - BALL, Y = mix(y, y * cb + u * sb, g) - ankle, Z = mix(u, u * cb - y * sb, g) + BALL; return [Y * c - Z * s, Y * s + Z * c]; }); };
  const lowest = (P) => { let best = 0; for (let i = 1; i < P.length; i++) if (P[i][0] < P[best][0] - 1e-7) best = i; return best; };
  for (const way of [1, -1]) { // from flat on the floor, over the toe and then over the heel
    let was = tipped(0), gone = 0; if (way > 0) { high[back] = -was[lowest(was)][0]; along[back] = 0; }
    for (let i = 1; i <= (way > 0 ? n - back : back); i++) { const p = way * i * step, now = tipped(p), on = lowest(tipped(p - (way * step) / 2)); gone += was[on][1] - now[on][1]; high[back + way * i] = -now[lowest(now)][0]; along[back + way * i] = gone; was = now; } // whichever point he's standing on stays where it is
  }
  return { from: -back * step, step, last: n - 1e-6, high, along };
})());
