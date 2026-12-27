// What people carry on their backs, which from behind is most of what you see of them. Heights are up from the bottom of the spine, metres throughout.
import { cached, hypot } from '../core/sdf.js';
import { surfaces, sheet, lace, sm, mix, bump, upto, rnd, pw, unit } from '../core/cloth.js';
import { clothD } from './body.js';
import { out } from './tailor.js';

const { sin, cos, max, min, abs, floor, PI } = Math;
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const read = (S, v, c) => { const q = max(0, min(S.length - 1.0001, v)), i = floor(q); return mix(S[i][c], S[i + 1][c], q - i); };
const along = (P, t) => { const n = P.length - 1, q = max(0, min(n - 1e-6, t * n)), i = floor(q), f = q - i, g = (k) => P[max(0, min(n, k))]; return [0, 1, 2].map((c) => { const a = g(i - 1)[c], b = g(i)[c], d = g(i + 1)[c], e = g(i + 2)[c]; return b + 0.5 * f * (d - a + f * (2 * a - 5 * b + 4 * d - e + f * (3 * (b - d) + e - a))); }); };
const grad = (f, [x, y, z], e = 2e-3) => { const o = f(x, y, z); return unit([f(x + e, y, z) - o, f(x, y + e, z) - o, f(x, y, z + e) - o]); };
/** Moves a point straight in or out until it's `lift` off the cloth. */
const lay = (f, p, lift) => { for (let i = 0; i < 10; i++) { const d = f(...p) - lift; if (abs(d) < 1.5e-4) break; const g = grad(f, p); p = [p[0] - g[0] * d * 0.9, p[1] - g[1] * d * 0.9, p[2] - g[2] * d * 0.9]; } return p; };

// The way a strap goes: from the top of the pack over the shoulder, down the chest, under the arm and back to the bottom corner.
const OVER = [[0.066, 0.31, -0.19], [0.076, 0.4, -0.12], [0.1, 0.475, -0.03], [0.116, 0.445, 0.07], [0.121, 0.365, 0.125], [0.127, 0.275, 0.14], [0.141, 0.19, 0.135], [0.17, 0.125, 0.085], [0.186, 0.08, 0], [0.164, 0.03, -0.1], [0.124, 0.01, -0.19]], WIDE = [[0.1, 0.33, -0.17], [0.113, 0.4, -0.125], [0.139, 0.46, -0.03], [0.147, 0.435, 0.06], [0.149, 0.36, 0.105], [0.153, 0.27, 0.115], [0.163, 0.195, 0.11], [0.18, 0.14, 0.07], [0.188, 0.11, 0], [0.168, 0.085, -0.09], [0.125, 0.08, -0.17]];
/** What a strap lies on: over the shoulder it is the sleeve as well, but under the arm only the body, since the arm moves. */
const bearer = (cut, build) => { const all = clothD(cut, build, { quilted: 0.3 }), body = clothD(cut, build, { sleeves: false, quilted: 0.3 }); return (x, y, z) => mix(body(x, y, z), all(x, y, z), sm(0.3, 0.38, y)); };
const harness = (f, s, WAY = OVER) => {
  const spine = upto(60).map((t) => { const [x, y, z] = along(WAY, t); return lay(f, [s * x, y, z], 0); }), C = (t) => along(spine, t);
  return (half, t0, t1, lift, o = {}) => sheet(o.us ?? [-1, -0.82, 0, 0.82, 1], upto(o.n ?? 26), (u, v) => { const t = mix(t0, t1, v), p = C(t), a = C(max(0, t - 0.008)), b = C(min(1, t + 0.008)), w = unit(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], grad(f, p))), k = u * (typeof half === 'function' ? half(v) : half); return lay(f, [p[0] + w[0] * k, p[1] + w[1] * k, p[2] + w[2] * k], (typeof lift === 'function' ? lift(u, v) : lift)); }, { lies: true, thick: 0.003, core: (p) => [p[0] * 0.5, min(0.36, p[1]), 0], ...o });
};
/** How far back the cloth is behind him. */
const backOf = (f) => max(...[0.05, 0.15, 0.25, 0.32].map((y) => out(f, [0, y, 0], [0, 0, -1], 0.4)));

const PACK = { mid: 0.155, w: 0.141, h: 0.2 };
const ring = (u, inset, { mid, w, h } = PACK, n0 = 5, n1 = 2.7) => { const n = mix(n0, n1, (1 + cos(u)) / 2); return [(w - inset) * pw(sin(u), 2 / n), mid + (h - inset) * pw(cos(u), 2 / n)]; };
// From where it lies against his back, round to the middle of the front: [in from the outline, how far back, how light].
const SIDE = [[0.012, -0.075, 0.6], [0, 0.012, 0.8], [-0.005, 0.045, 1], [-0.0035, 0.083, 1], [0.0005, 0.0905, 0.8], [0.0045, 0.0925, 0.45], [0.0045, 0.0985, 0.45], [0.0005, 0.1005, 0.8], [-0.0025, 0.108, 1], [0.001, 0.128, 1], [0.0085, 0.1425, 0.96], [0.021, 0.152, 1], [0.045, 0.159, 1], [0.08, 0.163, 1], [0.12, 0.165, 1], [0.141, 0.1652, 1]];
const deep = (y) => mix(1.06, 0.72, sm(0.06, 0.37, y)); // it's thinner at the top, and everything in it has sunk to the bottom
const crease = (x, y) => 0.0035 * bump(y - 0.225 - 0.5 * abs(x) + 0.9 * x * x, 0.016) * sm(0.02, 0.07, abs(x)) - 0.003 * bump(y - 0.255 - 0.35 * abs(x), 0.02) + 0.0022 * bump(y - 0.29 + 0.3 * x, 0.012);

function backpack(cut, build) {
  const f = bearer(cut, build), zb = -backOf(f) + 0.012, us = upto(64, 0, 2 * PI), core = () => [0, 0.15, zb - 0.06];
  const hull = (u, v) => { const [x, y] = ring(u, read(SIDE, v, 0)), z = read(SIDE, v, 1), k = v > 8 ? sm(8, 12, v) : 0; return [x, y, zb - (z > 0 ? z * deep(y) : z) - k * crease(x, y)]; };
  const FRONT = SIDE.slice(9), face = (x, y) => { const q = max(0, min(PACK.w - abs(x), PACK.mid + PACK.h - y, y - PACK.mid + PACK.h)); let i = 0; while (i < FRONT.length - 2 && FRONT[i + 1][0] < q) i++; const [a, b] = [FRONT[i], FRONT[i + 1]]; return zb - mix(a[1], b[1], max(0, min(1, (q - a[0]) / (b[0] - a[0])))) * deep(y) - crease(x, y) * sm(0.02, 0.05, q); }; // where the front panel is
  const flank = (y) => PACK.w * (1 - min(0.999, abs((y - PACK.mid) / PACK.h)) ** 4.4) ** (1 / 4.4);
  // the pocket on the front, a bag of its own
  const P = { mid: 0.062, w: 0.104, h: 0.083 }, BAG = [[0.002, -0.03, 0.55], [0, 0.0005, 0.7], [-0.0035, 0.013, 1], [0, 0.0245, 1], [0.008, 0.0325, 0.97], [0.022, 0.0365, 1], [0.05, 0.0385, 1], [0.078, 0.039, 1], [0.083, 0.039, 1]], pocket = (u, v) => { const [x, y] = ring(u, read(BAG, v, 0), P, 4.6, 5.5), z = read(BAG, v, 1); return [x, y, zb - 0.158 * deep(y) - z * mix(1.08, 0.86, sm(0, 0.14, y)) - 0.0016 * sin(x * 60 + 1) * sm(3, 6, v)]; };
  const path = (at, us, r, sides = 6, o = {}) => lace(us.map(at), typeof r === 'function' ? r : () => r, { sides, ...o }), teeth = (n) => (s) => (floor(s * n) % 2 ? 0.5 : 1);
  const tab = (p, len, tilt = 0) => sheet([-1, 0, 1], upto(4), (u, v) => [p[0] + u * mix(0.0042, 0.0028, v) + tilt * v * len, p[1] - v * len, p[2] - 0.0035 - 0.002 * v], { thick: 0.0024, core: (q) => [q[0], q[1], q[2] + 0.1] });
  const right = harness(f, 1), left = harness(f, -1), pad = (h) => h((v) => 0.0215 * mix(0.86, 1, sm(0, 0.25, v)) * mix(1, 0.72, sm(0.86, 1, v)), 0.02, 0.6, 0.0062, { us: [-1, -0.9, -0.72, 0, 0.72, 0.9, 1], thick: 0.0112, n: 30, tone: (u) => (abs(u) > 0.68 && abs(u) < 0.8 ? 0.72 : 1) });
  const web = (h) => [h(0.0098, 0.585, 1, 0.0022, { n: 22, thick: 0.0026 }), h(0.0074, 0.5, 0.62, (u, v) => 0.0128 - 0.0085 * sm(0.7, 1, v), { n: 8, thick: 0.0026 }), h(0.0136, 0.592, 0.63, 0.0078, { n: 4, thick: 0.007, tone: (u, v) => (abs(v - 0.5) < 0.15 ? 0.4 : 0.8) }), h(0.0215, 0.34, 0.352, 0.0126, { n: 2, thick: 0.0024 })];
  const top = ring(0, 0)[1];
  return {
    body: [{ us, vs: SIDE.map((_, i) => i), row: 9, core, at: hull, tone: (u, v) => read(SIDE, v, 2) }, { us, vs: BAG.map((_, i) => i), row: 4, core: () => [0, 0.06, zb - 0.1], at: pocket, tone: (u, v) => read(BAG, v, 2) }], pads: [pad(right), pad(left)], webs: [web(right), web(left)],
    trim: [{ us: upto(60, -2.35, 2.35), vs: [0, 1, 2, 3, 4], row: 2, core, tone: () => 0.8, at: (u, v) => { const p = hull(u, 5.5), q = hull(u, 3), d = [-0.0105, -0.0085, 0, 0.0085, 0.0105][v] ?? 0, k = [-0.004, 0.0052, 0.0058, 0.0052, -0.004][v] ?? 0, l = hypot(q[0], q[1] - PACK.mid) || 1; return [p[0] + (q[0] / l) * k, p[1] + ((q[1] - PACK.mid) / l) * k, p[2] + d]; } }, path((u) => { const p = hull(u, 5.5), l = hypot(p[0], p[1] - PACK.mid); return [p[0] + (p[0] / l) * 0.0062, p[1] + ((p[1] - PACK.mid) / l) * 0.0062, p[2]]; }, upto(76, -2.35, 2.35), 0.0026, 5, { tone: (s) => (floor(s * 76) % 2 ? 1.6 : 0.8) }), path((u) => { const [x, y] = ring(u, 0.0062); return [x, y, zb - 0.1395 * deep(y) - 0.0012]; }, upto(72, 0, 2 * PI), 0.0027, 6), path((u) => { const p = pocket(u, 3.6); return [p[0], p[1], p[2] - 0.0012]; }, upto(44, -1.16, 1.16), 0.0028, 6, { tone: teeth(44) }), path((u) => pocket(u, 1.1), upto(60, 0, 2 * PI), 0.0022, 5),
      path((u) => [u * 0.031, top - 0.012 + 0.047 * (1 - u ** 4), zb - 0.03 - 0.004 * u * u], upto(14, -1, 1), 0.0058, 7),
      [-1, 1].map((s) => sheet(upto(8, -1, 1), upto(7), (u, v) => { const y = mix(-0.028, 0.074, v); return [s * (flank(y) + 0.0045 + 0.0085 * (1 - u * u) * sin(PI * mix(0.12, 0.78, v))), y, zb - 0.055 * deep(y) + u * 0.046]; }, { lies: true, thick: 0.0036, core, tone: (u, v) => (v > 0.88 ? 1 : 0.62) })),
      [[-0.0085, 0], [0.0085, 0]].map(([x]) => sheet([-1, 1], [0, 1], (u, v) => [x + u * 0.0031, 0.2425 + v * 0.0155, face(x, 0.25) - 0.0072], { lies: true, thick: 0.002, core }))],
    metal: [tab([0.016, hull(0.12, 5.5)[1] - 0.002, hull(0.12, 5.5)[2] - 0.003], 0.027, 0.16), tab([-0.004, hull(0, 5.5)[1] - 0.002, hull(0, 5.5)[2] - 0.003], 0.027, -0.1), tab([0.071, pocket(0.8, 3.6)[1], pocket(0.8, 3.6)[2] - 0.003], 0.023, 0.1)],
    patch: sheet(upto(6, -1, 1), upto(6, -1, 1), (u, v) => { const x = (u - v) * 0.0205, y = 0.25 + (u + v) * 0.0205; return [x, y, face(0, 0.25) + (face(x, y) - face(0, 0.25)) * 0.5 - 0.0045]; }, { lies: true, thick: 0.0044, core, tone: (u, v) => (max(abs(u), abs(v)) > 0.6 && max(abs(u), abs(v)) < 0.8 ? 0.72 : 1) }),
    // the airline's label, stuck to itself round the handle
    tag: sheet(upto(4, -1, 1), upto(34), (u, v) => { const x = -0.036 + 0.0145 * u - 0.036 * v, y = top + 0.026 - 0.142 * v; return [x, y - 0.0025 * u, (y > top - 0.004 ? mix(zb - 0.034, face(x, top - 0.004) - 0.005, sm(top + 0.026, top - 0.004, y) ** 0.8) : face(x, y) - 0.005) - 0.004 * sin(PI * v) - 0.003 * sm(0.8, 1, v)]; }, { thick: 0.0014, core, tone: (u, v) => (v > 0.38 && v < 0.72 && abs(u) < 0.8 ? (rnd(floor(v * 34 + 0.5)) > 0.45 ? 0.05 : 1) : (v > 0.79 && v < 0.84) || (v > 0.24 && v < 0.3 && u < 0.3) ? 0.3 : 1) }),
  };
}

const SHELL = { mid: 0.215, w: 0.137, h: 0.185 };
function lifePack(cut, build) {
  const f = bearer(cut, build), zb = -backOf(f) + 0.014, us = upto(60, 0, 2 * PI), core = () => [0, 0.2, zb - 0.04], rim = (u, o) => ring(u, o, SHELL, 7, 5);
  const S = [[0.004, -0.06, 0.6], [0.004, 0.022, 0.8], [0, 0.026, 1], [0, 0.05, 1], [0.0035, 0.052, 0.55], [0.0035, 0.056, 0.55], [0, 0.058, 1], [0.0005, 0.088, 1], [0.006, 0.1, 1], [0.017, 0.1075, 1], [0.031, 0.109, 1], [0.0335, 0.1052, 0.62], [0.037, 0.1042, 0.85], [0.07, 0.1042, 0.92], [0.137, 0.1042, 0.92]];
  const shell = (u, v) => { const [x, y] = rim(u, read(S, v, 0)); return [x, y, zb - read(S, v, 1) * mix(1, 0.84, sm(0.24, 0.41, y))]; }, back = (y) => zb - 0.1042 * mix(1, 0.84, sm(0.24, 0.41, y));
  const tube = (list, n = 10) => list.map(([p, q, r, o]) => lace(upto(o?.n ?? 1).map((t) => [0, 1, 2].map((c) => mix(p[c], q[c], t))), typeof r === 'function' ? r : () => r, { sides: n }));
  const disc = (x, y, r, h, o = 0) => ({ us: upto(18, 0, 2 * PI), vs: [0, 1, 2, 3, 4], row: 1, core: () => [x, y, zb], tone: (u, v) => [0.7, 1, 1, 0.9, 0.9][v] ?? 1, at: (u, v) => { const k = [[1, -0.004], [1, h * 0.8], [0.9, h], [0.55, h - o], [0.02, h - o]], i = max(0, min(3, floor(v))), t = v - i, R = r * mix(k[i][0], k[i + 1][0], t), z = mix(k[i][1], k[i + 1][1], t); return [x + R * sin(u), y + R * cos(u), back(y) - z]; } });
  const slab = (x, y, w, h, d, lift = 0, tone = 1) => sheet([-1, -0.9, 0.9, 1], [-1, -0.8, 0.8, 1], (u, v) => [x + u * w, y + v * h, back(y) - lift - d / 2], { lies: true, thick: d, core, tone: () => tone });
  // the hoses loop up out of the top and into the ring round his neck
  const hose = (s) => { const P = [[0.05, 0.385, zb - 0.045], [0.054, 0.423, zb - 0.052], [0.062, 0.455, zb - 0.045], [0.071, 0.476, zb - 0.018], [0.075, 0.478, mix(zb, -0.105, 0.6)], [0.074, 0.472, -0.103]].map(([x, y, z]) => [s * x, y, z]), n = 44; return { tube: lace(upto(n).map((t) => along(P, t)), (t) => 0.0102 + 0.0015 * (floor(t * n + 0.5) % 2), { sides: 10, tone: (t) => (floor(t * n + 0.5) % 2 ? 1 : 0.62) }), ends: [lace([[s * 0.05, 0.392, zb - 0.045], [s * 0.05, 0.398, zb - 0.0455], [s * 0.0502, 0.4085, zb - 0.0465], [s * 0.0502, 0.409, zb - 0.0465]], (t) => (t > 0.9 ? 0.0124 : 0.0148), { sides: 14 }), lace([along(P, 0.87), along(P, 0.875), along(P, 0.94), along(P, 1)], (t) => (t < 0.1 ? 0.0105 : 0.0142), { sides: 14 })] }; }, H = [hose(1), hose(-1)];
  const right = harness(f, 1, WIDE), left = harness(f, -1, WIDE), web = (h) => [h(0.0125, 0.02, 1, 0.0028, { n: 44, thick: 0.0034, tone: (u) => (abs(u) > 0.5 && abs(u) < 0.95 ? 0.8 : 1) })];
  const tank = (s, r, y0, y1, rows) => ({ us: upto(20, 0, 2 * PI), vs: rows.map((_, i) => i), row: rows.length >> 1, core: () => [s * 0.1335, (y0 + y1) / 2, zb - 0.052], tone: (u, v) => read(rows, v, 2), at: (u, v) => { const R = r + read(rows, v, 0), y = mix(y0, y1, read(rows, v, 1)); return [s * 0.1335 + R * sin(u), y, zb - 0.052 + R * cos(u)]; } }), T = [-1, 1];
  return {
    body: [{ us, vs: S.map((_, i) => i), row: 7, core, at: shell, tone: (u, v) => read(S, v, 2) }, T.map((s) => tank(s, 0.031, 0.055, 0.335, [[-0.0305, 0, 0.7], [-0.02, 0.012, 0.85], [-0.006, 0.045, 1], [0, 0.1, 1], [0, 0.5, 1], [0, 0.9, 1], [-0.006, 0.955, 1], [-0.02, 0.988, 1], [-0.0305, 1, 1]])), slab(-0.052, 0.335, 0.034, 0.018, 0.004)],
    accent: [T.map((s) => [0.115, 0.275].map((y) => tank(s, 0.0312, y - 0.011, y + 0.011, [[-0.004, -0.02, 0.6], [0.003, 0, 0.9], [0.0038, 0.1, 1], [0.0038, 0.9, 1], [0.003, 1, 0.9], [-0.004, 1.02, 0.6]]))), slab(0, 0.098, 0.096, 0.0062, 0.0018), slab(0, 0.082, 0.096, 0.0025, 0.0018)], rings: H.map((h) => h.ends), webs: [web(right), web(left), H.map((h) => h.tube)],
    dark: [[0, 1, 2, 3, 4].map((i) => slab(-0.052, 0.182 + i * 0.0165, 0.034, 0.0044, 0.0026, 0, 0.6)), slab(0.053, 0.239, 0.037, 0.051, 0.0046), slab(-0.063, 0.3405, 0.0175, 0.0032, 0.001, 0.004, 1.3), slab(-0.056, 0.3305, 0.0245, 0.0022, 0.001, 0.004, 1.3), T.map((s) => tank(s, 0.0095, 0.33, 0.352, [[-0.003, 0, 0.8], [0, 0.15, 1], [0, 0.8, 1], [-0.004, 1, 1], [-0.009, 1, 0.8]]))],
    metal: [disc(0.053, 0.14, 0.0165, 0.0065, 0.003), disc(-0.052, 0.14, 0.0125, 0.0055, 0.0025), [[-0.108, 0.372], [0.108, 0.372], [-0.108, 0.058], [0.108, 0.058]].map(([x, y]) => disc(x, y, 0.0046, 0.0052, 0))],
    lamp: [[0.0235, 0.27], [0.0165, 0.2445], [0.0205, 0.219]].map(([w, y]) => slab(0.053 - 0.0235 + w, y, w, 0.0062, 0.003, 0.0044)),
  };
}

const MADE = new Map(), make = { backpack, lifePack };
/** Of the parts, these are fast to his body; the rest is the pack itself, which can ride up and down. */
export const FAST = { pads: 'body', webs: 'trim', rings: 'accent' };
/** One colour's worth of a pack, fitted to whatever its wearer has on. */
export const packGeo = (kind, part, cut, build) => { const key = `${kind}-${cut.split('+')[0]}-${build}`; return cached(`${key}-${part}`, () => { if (!MADE.has(key)) MADE.set(key, make[kind](cut, build)); return surfaces([MADE.get(key)[part]]); }); };
