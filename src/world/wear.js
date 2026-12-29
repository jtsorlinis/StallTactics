// What people put on last: spectacles, headphones, a scarf in the team's colours. And what one of them ought to put out.
import { Color } from 'three';
import { cached } from '../core/sdf.js';
import { surfaces, lace, stud, sm, mix, bump, upto, rnd, pw, unit } from '../core/cloth.js';
import { headD } from './hair.js';
import { clothD } from './body.js';
import { out } from './tailor.js';

const { sin, cos, max, min, abs, sqrt, floor, PI } = Math;
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const along = (P, t) => { const n = P.length - 1, q = max(0, min(n - 1e-6, t * n)), i = floor(q), f = q - i, g = (k) => P[max(0, min(n, k))]; return [0, 1, 2].map((c) => { const a = g(i - 1)[c], b = g(i)[c], d = g(i + 1)[c], e = g(i + 2)[c]; return b + 0.5 * f * (d - a + f * (2 * a - 5 * b + 4 * d - e + f * (3 * (b - d) + e - a))); }); };
const LEFT = (part) => ({ ...part, at: (u, v) => { const p = part.at(u, v); return [-p[0], p[1], p[2]]; }, ...(part.core ? { core: (p) => { const q = part.core([-p[0], p[1], p[2]]); return [-q[0], q[1], q[2]]; } } : { flip: !part.flip }) }), both = (parts) => parts.flat(9).flatMap((p) => [p, LEFT(p)]);

/**
 * A bar of any section following `path(t)`, for every one of `ts`. `side(t)` is the way its width goes, and `sect(q, t)` how far across and how far out
 * it comes at the angle q round it. With `cap` its ends are rounded off, that far in.
 */
function rail(ts, path, side, sect, { n = 10, tone = () => 1, cap = 0, us } = {}) {
  const a0 = ts[0], a1 = ts[ts.length - 1], frame = (t) => { const p = path(t), e = 1e-3 * (a1 - a0), a = path(t - e), b = path(t + e), T = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), s = side(t), k = s[0] * T[0] + s[1] * T[1] + s[2] * T[2], S = unit([s[0] - T[0] * k, s[1] - T[1] * k, s[2] - T[2] * k]); return [p, S, cross(T, S)]; };
  const mid = ts[ts.length >> 1]; return { us: us ?? upto(n, 0, 2 * PI), vs: ts, tone, core: () => path(mid), at: (q, t) => { const [p, S, U] = frame(t), [x, y] = sect(q, t), d = min(t - a0, a1 - t) / (cap || 1), k = cap && d < 1 ? sqrt(max(0, 1 - (1 - max(0, d)) ** 2)) : 1; return [0, 1, 2].map((c) => p[c] + (S[c] * x + U[c] * y) * k); } };
}
/** Rounded, but flatter than a circle. */
const oval = (a, b, m = 3) => (q) => [a * pw(cos(q), 2 / m), b * pw(sin(q), 2 / m)];
/** Rows from a to b, with a few more at the ends to round them off by. */
const ends = (n, a, b, cap) => [...new Set([a, a + cap * 0.08, a + cap * 0.3, a + cap * 0.62, ...upto(n, a + cap, b - cap), b - cap * 0.62, b - cap * 0.3, b - cap * 0.08, b])];

// -------------------------------------------------------------- spectacles
const TURN = 0.33, EYE = [0.0735, 0.195, 0.1585], LENS = { thick: [0.0515, 0.0545, 2.4], wire: [0.0505, 0.0545, 2.05] };
const onLens = (X, Y, Z = 0) => [EYE[0] + cos(TURN) * X + sin(TURN) * Z, EYE[1] + Y, EYE[2] - sin(TURN) * X + cos(TURN) * Z];
/** The outline of one eyepiece, `k` in from its edge. */
const eyepiece = (kind, q, k = 0) => { const [a, b, m] = LENS[kind]; return [(a - k) * pw(cos(q), 2 / m), (b - k) * pw(sin(q), 2 / m) - 0.0012 * cos(2 * q)]; };
const SPECS = {
  frame(kind) {
    const wire = kind === 'wire', rim = (q) => onLens(...eyepiece(kind, q)), ahead = [sin(TURN), 0, cos(TURN)], ear = [[0.1213, 0.213, 0.1421], [0.1312, 0.2126, 0.1368], [0.1385, 0.211, 0.119], [0.151, 0.209, 0.078], [0.159, 0.2025, 0.032], [0.1635, 0.198, -0.004], [0.162, 0.191, -0.024], [0.156, 0.18, -0.034], [0.149, 0.156, -0.038]].map((p) => { let [x, y, z] = p; for (let i = 0; i < 8; i++) { const d = headD(x, y, z) - mix(0.0034, 0.0013, sm(0.005, -0.035, z)); if (d < 0) x -= d; } return [x, y, z]; });
    const arm = rail(ends(18, 0, 1, 0.03), (t) => along(ear, max(0, min(1, t))), () => [0, 1, 0.001], wire ? (q, t) => oval(mix(0.0021, 0.0036, sm(0.62, 0.7, t)), mix(0.0019, 0.003, sm(0.62, 0.7, t)), 2)(q) : (q, t) => oval(mix(0.0066, 0.0046, sm(0.05, 0.5, t)) + 0.0012 * sm(0.7, 0.95, t), 0.0027, 3)(q), { n: wire ? 8 : 12, cap: 0.03 });
    const nose = [[0.0278, 0.2125, 0.1737], [0.0195, 0.2185, 0.1792], [0.0095, 0.2215, 0.1822], [0, 0.2222, 0.183]], bridge = [...nose, ...nose.slice(0, 3).reverse().map(([x, y, z]) => [-x, y, z])];
    return [both([rail(upto(48, 0, 2 * PI), rim, () => ahead, wire ? oval(0.0026, 0.0022, 2) : oval(0.0052, 0.0046, 3.4), { n: wire ? 8 : 12 }), arm,
      // The hinge barrel sits just behind the lug.
      rail(ends(4, -0.007, 0.007, 0.0018), (t) => [0.13, 0.212 + t, 0.136],
        () => [0.94, 0, 0.33], wire ? oval(0.0033, 0.0033, 2) : oval(0.0051, 0.0051, 2.7),
        { n: 10, cap: 0.0018, tone: (q, t) => abs(t) < 0.001 ? 0.45 : 1.04 }),
      wire ? [lace([[0.031, 0.183, 0.1735], [0.0275, 0.1795, 0.1705], [0.0262, 0.1745, 0.1665]], () => 0.0012, { sides: 5 }), stud([0.0255, 0.172, 0.166], [-0.7, 0.1, -0.3], 0.0058, 0.002)] : []]),
      rail(upto(18), (t) => along(bridge, max(0, min(1, t))), () => [0, 0.2, 1], (q, t) => oval(wire ? 0.0022 : 0.0046, wire ? 0.0022 : mix(0.0056, 0.0038, bump(t - 0.5, 0.3)), wire ? 2 : 3)(q), { n: 10 })];
  },
  lens: (kind) => both([{ us: upto(32, 0, 2 * PI), vs: [0.02, 0.35, 0.65, 0.86, 1], core: () => [EYE[0] - sin(TURN), EYE[1], EYE[2] - cos(TURN)], at: (q, v) => { const [x, y] = eyepiece(kind, q, 0.002); return onLens(x * v, y * v, 0.0035 * (1 - v * v)); } }]),
};
/** `part` is the frame or the lens; `kind` a thick plastic one or a thin wire one. */
export const specsGeo = (kind, part) => cached(`specs-${kind}-${part}`, () => surfaces(SPECS[part](kind), { off: 0.0005 })); // right in front of his eyes, and round

// -------------------------------------------------------------- headphones
const CUP = [0.1885, 0.153, -0.002], ring = (q, k, x, o = 0) => [CUP[0] + x, CUP[1] + (0.0595 * k + o) * cos(q), CUP[2] + (0.0525 * k + o) * sin(q)];
const band = (t) => { const a = mix(-0.02, PI + 0.02, t); return [0.1905 * pw(cos(a), 1.16), 0.238 + 0.156 * pw(max(0, sin(a)), 1.07) - 0.02 * max(0, -sin(a)), -0.004 - 0.012 * sin(a)]; }; // drawn in towards the head
const PHONES = {
  shell: () => {
    const S = [[0.78, -0.004, 0.5], [0.99, -0.003, 0.7], [1.015, 0.001, 1], [1.02, 0.009, 1], [1, 0.0165, 1], [0.955, 0.0212, 1], [0.9, 0.0226, 1], [0.878, 0.0222, 0.6], [0.866, 0.02, 0.4], [0.82, 0.02, 0.4], [0.808, 0.0222, 0.7], [0.78, 0.0238, 1], [0.6, 0.0252, 1], [0.3, 0.0262, 1], [0.01, 0.0265, 1]];
    return [both([{ us: upto(40, 0, 2 * PI), vs: S.map((_, i) => i), row: 3, core: () => CUP, tone: (q, v) => S[v][2], at: (q, v) => { const w = max(0, min(S.length - 1.0001, v)), i = floor(w), f = w - i; return ring(q, mix(S[i][0], S[i + 1][0], f), mix(S[i][1], S[i + 1][1], f)); } }]),
      rail(ends(44, 0, 1, 0.012), band, () => [0, 0, 1], (q, t) => oval(0.0135 + 0.0045 * sin(PI * t), 0.0043, 4)(q), { n: 14, cap: 0.012, tone: (q) => (abs(abs(cos(q)) - 0.94) < 0.03 ? 0.7 : 1) })];
  },
  pad: () => [both([{ us: upto(44, 0, 2 * PI), vs: upto(14, 0, 2 * PI), row: 3, core: (p) => { const q = Math.atan2((p[2] - CUP[2]) / 0.0525, (p[1] - CUP[1]) / 0.0595); return ring(q, 0.74, -0.0165); }, tone: (q, v) => (abs(v - PI) < 0.3 ? 0.62 : 0.9 + 0.1 * cos(v)), at: (q, v) => { const r = 0.0168 * (1 - 0.1 * bump(v - PI, 0.2)) + 0.0005 * sin(q * 17 + 2 * sin(q * 3)) * max(0, -cos(v)); return ring(q, 0.74, -0.0165 + r * 0.98 * cos(v), r * sin(v) * 0.96); } }]),
    rail(ends(48, 0.27, 0.73, 0.02), (t) => { const p = band(t), a = mix(-0.02, PI + 0.02, t), d = 0.0098; return [p[0] - d * cos(a), p[1] - d * sin(a), p[2]]; }, () => [0, 0, 1], (q, t) => { const k = 1 - 0.12 * bump(((t - 0.27) * 24) % 1 - 0.5, 0.13); return oval(0.0168 * (0.6 + 0.4 * k), 0.0078 * k, 2.6)(q); }, { n: 12, cap: 0.02, tone: (q, t) => 1 - 0.3 * bump(((t - 0.27) * 24) % 1 - 0.5, 0.1) })],
  metal: () => both([rail(ends(22, -1.72, 1.72, 0.05), (a) => [CUP[0] + 0.0105, CUP[1] + 0.0672 * cos(a), CUP[2] + 0.0602 * sin(a)], () => [1, 0, 0], oval(0.0046, 0.0026, 3.4), { n: 10, cap: 0.05 }), rail(ends(6, 0, 1, 0.05), (t) => [mix(CUP[0] + 0.0102, 0.1902, t), mix(0.219, 0.272, t), mix(-0.002, -0.0055, t)], () => [0, 0, 1], oval(0.0078, 0.0017, 4), { n: 10, cap: 0.05, tone: (q, t) => (t > 0.25 && floor(t * 26) % 2 ? 0.72 : 1) }),
    [-1, 1].map((s) => stud([CUP[0] + 0.0135, CUP[1], CUP[2] + s * 0.0602], [1, 0, 0], 0.0078, 0.0032))]),
};
export const phonesGeo = (part) => cached(`phones-${part}`, () => surfaces(PHONES[part]()));

// ------------------------------------------------------------------- scarf
const BAR = 0.0525, inks = (list) => list.map((h) => { const c = new Color(h); return [c.r, c.g, c.b]; });
/** Bars of two colours along something `len` long, `each` one so many steps, with a crisp edge between them: where to work it out, and which colour is where. */
const bars = (n, len, each) => { const e = 0.0012 / len, at = []; for (let i = 0; i < n; i++) for (let k = 0; k <= each; k++) at.push((i + (k === 0 ? e : k === each ? 1 - e : k / each)) / n); at[0] = 0; at[at.length - 1] = 1; return [at, (t) => min(n - 1, floor(t * n))]; };
const dye = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
/** Twice round the neck, the second turn lying over the first. */
export const scarfGeo = (one, two) => cached(`scarf-${one}-${two}`, () => {
  const ink = inks([one, two]), [us, which] = bars(12, 12 * BAR, 8), tuck = (a, k) => 0.5 * sin(a * 2 + k * 2.1) - 0.25 + 0.3 * sin(a * 5 + k), fold = (a, k) => 2.5 + 0.55 * sin(a * 3 + 1 + k);
  return surfaces([0, 1].map((k) => ({ us, vs: upto(30, 0, 2 * PI), row: 0, core: (p) => { const l = sqrt(p[0] ** 2 + (p[2] + 0.005) ** 2) || 1; return [(p[0] / l) * 0.1, 0.475, (p[2] / l) * 0.1 - 0.005]; },
    tone: (t, q) => { const a = t * 2 * PI, w = q > PI ? q - 2 * PI : q; return dye(ink[(which(t) + k) % 2], (0.6 + 0.4 * sm(-1, 0.45, cos(q) + 0.5 * sin(q))) * (1 - 0.34 * bump(w - tuck(a, k), 0.16) - 0.2 * bump(w - fold(a, k) + 1.1, 0.13))); },
    at: (t, q) => { const a = t * 2 * PI, w = q > PI ? q - 2 * PI : q, f = 1 - 0.17 * bump(w - tuck(a, k), 0.24) - 0.1 * bump(w - fold(a, k) + 1.1, 0.2) + 0.05 * sin(3 * q + 2 * a + k * 2) + 0.03 * sin(2 * q + 7 * a), R = 0.1 + 0.008 * k + 0.003 * sin(2 * a + k * 2) + 0.027 * f * pw(cos(q), 0.8), y = 0.4545 + 0.031 * k + (k ? 0.007 : -0.01) * cos(a) + 0.004 * sin(3 * a + k) + 0.034 * f * pw(sin(q), 0.8); return [R * sin(a), y, R * cos(a) - 0.005]; } })));
});
/**
 * An end of it, `n` bars long, falling from the turns at `x` and lying on whatever he has on. `way` is 1 for the one in front and -1 for the one behind.
 * It hangs from its own top, which is `HANG` up the spine and as far out as the turns are.
 */
export const HANG = 0.448, OUT = 0.104;
export const scarfEnd = (one, two, n, way, x, cut, build) => cached(`scarf-end-${one}-${two}-${n}-${way}-${cut}-${build}`, () => {
  const ink = inks([one, two]), len = n * BAR, [ts, which] = bars(n, len, 5), f = clothD(cut, build, { sleeves: false }), lean = (d) => -0.05 * Math.sign(x) * d + 0.003 * sin(d * 17 + way);
  const REST = upto(40).map((t) => { const d = 0.03 + t * 0.34, on = out(f, [x + lean(d), HANG - d, 0], [0, 0, way], 0.4) + 0.0125, free = 0.128, k = max(0, 0.03 - abs(on - free)) / 0.03; return max(on, free) + k * k * 0.0075; }), fall = (d) => { const q = max(0, min(39.999, ((d - 0.03) / 0.34) * 40)), i = floor(q); return mix(REST[i], REST[i + 1], q - i); };
  const path = (t) => { const d = t * len - 0.014; return [lean(d), -d, way * (mix(0.112, fall(d), sm(-0.014, 0.035, d)) - 0.005 * way - OUT + 0.0016 * sin(d * 34) * sm(0.03, 0.08, d))]; }, wide = (t) => mix(0.031, 0.0395, sm(0, 0.3, t));
  const strip = rail(ts, (t) => path(max(0, min(1, t))), () => [1, 0, 0], (q, t) => { const [w, h] = oval(wide(t), 0.0066, 5)(q), u = w / wide(t); return [w, h + way * (0.0035 * (0.4 - u * u) + 0.0024 * sin(u * 5 + t * 6) * sm(0, 0.2, t))]; }, { n: 22, tone: (q, t) => dye(ink[which(t) % 2], 0.72 + 0.28 * (0.5 - 0.5 * sin(q) * way) - 0.05 * (floor(cos(q) * 9 + 20) % 2)) }), foot = path(1), last = ink[(n - 1) % 2], next = ink[n % 2];
  const fringe = Array.from({ length: 11 }, (_, i) => { const u = (i / 10) * 2 - 1, a = foot[0] + u * 0.0365, z = foot[2], c = i % 2 ? last : next, w = rnd(i + n) - 0.5, l = 0.034 + 0.007 * rnd(i * 3 + 1); return lace([[a, foot[1] + 0.004, z], [a + 0.0006 * w, foot[1] - 0.004, z], [a + 0.002 * w, foot[1] - 0.008, z], [a + 0.005 * w, foot[1] - l * 0.6, z + 0.002 * w], [a + 0.008 * w, foot[1] - l, z]], (t) => (t < 0.35 ? 0.0021 : 0.0036 - 0.0012 * abs(t - 0.7)), { sides: 6, tone: (t) => dye(c, t < 0.4 ? 0.7 : 1) }); });
  return surfaces([strip, fringe]);
});

// ------------------------------------------------------------------- cigar
const LEAF = inks([0x5a3216, 0x7a4a24, 0xb0202c, 0xe6b84a, 0xb9b4ae, 0x6f6a66]);
/** All of a cigar but the glow, lit end up. */
export const cigarGeo = () => cached('cigar', () => {
  const P = [[0.0015, -0.066], [0.0085, -0.0655], [0.0125, -0.061], [0.014, -0.05], [0.0145, -0.034], [0.0158, -0.0338], [0.0158, -0.014], [0.0146, -0.0138], [0.015, 0.03], [0.0147, 0.048], [0.0142, 0.0482], [0.0135, 0.056], [0.0118, 0.063], [0.007, 0.0665], [0.001, 0.067]];
  return surfaces([{ us: upto(20, 0, 2 * PI), vs: P.map((_, i) => i), row: 7, core: () => [0, 0, 0], tone: (q, v) => (v === 5 || v === 6 ? (cos(q * 5) > 0.1 ? LEAF[3] : LEAF[2]) : v > 9 ? dye(LEAF[4 + (floor(q * 3 + v) % 2)], 0.9) : dye(LEAF[0], 0.8 + 0.35 * rnd(floor(q * 1.6 + v * 0.9)))), at: (q, v) => { const w = max(0, min(P.length - 1.0001, v)), i = floor(w), f = w - i, r = mix(P[i][0], P[i + 1][0], f) * (1 + (w > 9.5 ? 0.09 * sin(q * 4 + w * 3) : 0.012 * sin(q * 3 + w))); return [r * cos(q), mix(P[i][1], P[i + 1][1], f), r * sin(q)]; } }]);
});
/** Where it's burning. */
export const emberGeo = () => cached('ember', () => surfaces([{ us: upto(20, 0, 2 * PI), vs: [0, 1, 2, 3], row: 1, core: () => [0, 0.05, 0], at: (q, v) => { const w = max(0, min(2.9999, v)), i = floor(w), f = w - i, R = [0.0143, 0.0155, 0.0152, 0.0136], Y = [0.0465, 0.048, 0.0515, 0.054], r = mix(R[i], R[i + 1], f); return [r * cos(q), mix(Y[i], Y[i + 1], f) + 0.0012 * sin(q * 5), r * sin(q)]; } }]));
