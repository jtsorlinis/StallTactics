// The man off the door sign. He's as plain as the pictogram he stepped out of: one smooth yellow figure with a ball for a head. But he has come straight
// from the office, so there's a collar, a good pair of shoes, and a tie that he keeps over his shoulder, as you do.
import { cached, meshSDF, paint, ellipsoid, capsule, box, smin, smax } from '../core/sdf.js';
import { surfaces, sheet, upto, mix, sm, bump, unit } from '../core/cloth.js';
import { onto, out, collar } from './tailor.js';
import { RIG, BONES as B, SP, HJ, SHY, weigh, legWeights } from './body.js';

const { sin, cos, abs, max, min, sqrt, PI } = Math, hypot = (x, y, z = 0) => sqrt(x * x + y * y + z * z);
export const HERO_W = 0.212; // from the middle of him to his shoulder joints
const WHITE = () => [1, 1, 1], SA = sin(RIG.arm), CA = cos(RIG.arm), SL = sin(RIG.leg), CL = cos(RIG.leg);

// ------------------------------------------------------------------- body
/** Chest, shoulders and belly, measured from the bottom of the spine. */
export const trunk = (x, y, z) => {
  const ax = abs(x); let d = smin(box(x, y, z, 0, 0.2, -0.004, 0.164, 0.225, 0.112, 0.108), ellipsoid(x, y, z, 0, 0.055, 0.022, 0.17, 0.2, 0.142), 0.09);
  d = smin(d, capsule(ax, y, z, 0, 0.385, -0.004, 0.198, 0.374, -0.001, 0.072, 0.0658), 0.05); // all but straight across the shoulders, like the sign
  d = smin(d, capsule(x, y, z, 0, 0.38, -0.008, 0, 0.424, -0.008, 0.08, 0.07), 0.045); // up to the neck
  return d;
};
const seat = (x, y, z) => ellipsoid(x, y, z, 0, 0.79, -0.014, 0.168, 0.138, 0.134); // all one round, as on the sign: anything more and he looks as if he forgot his trousers
const KNEE = [RIG.hipX + RIG.thigh * SL, HJ - RIG.thigh * CL], ANKLE = [RIG.hipX + 0.72 * SL, HJ - 0.72 * CL], END = 0.735, legs = (x, y, z) => { // they narrow all the way down, into his shoes, and are a little deeper there than they're wide, like the hole they go into
  const ax = abs(x), K = KNEE, A = ANKLE; return smin(capsule(ax, y, z, RIG.hipX - 0.004, HJ - 0.01, 0, K[0], K[1], 0.002, 0.089, 0.076), capsule(ax, y, z * (1 - 0.17 * sm(0.36, 0.12, y)), K[0], K[1], 0.002, A[0], A[1], -0.004, 0.076, 0.0455), 0.03);
};
const whole = (x, y, z) => smin(smin(trunk(x, y - SP, z), seat(x, y, z), 0.07), legs(x, y, z), 0.05), cut = (d, y) => smax(d, (HJ - y) / CL - END, 0.006);
const carried = (x, y) => { // hips below the waist, chest above it
  if (y < HJ + 0.02) return legWeights(x, y, true, 0.45); // down in his shoe it goes the way the shoe goes
  const h = sm(0.97, 0.82, y); return [[B.spine, 1 - h], [B.hips, h]];
};
/** All of him but his head, arms and shoes. */
export const heroGeo = () => cached('hero-body', () => {
  const f = (x, y, z) => cut(whole(x, y, z), y), up = (x, y, z) => trunk(x, y - SP, z), hips = (x, y, z) => smin(up(x, y, z), seat(x, y, z), 0.07), leg = (x, y, z) => cut(legs(x, y, z), y);
  f.near = (x, y, z, r) => { const t = up(x, y, z), s = seat(x, y, z), l = legs(x, y, z), h = smin(t, s, 0.07), clear = 0.07 + 2.6 * r; return [cut(smin(h, l, 0.05), y), h - l > clear ? leg : l - h > clear && y > 0.5 ? (s - t > clear ? up : hips) : f]; };
  return weigh(paint(meshSDF(f, [-0.27, 0.045, -0.2, 0.27, 1.42, 0.22], 0.0125), (x, y) => { const v = 1 - 0.14 * sm(0.3, 0.09, y) - 0.2 * bump(x, 0.045) * sm(0.8, 0.7, y) * sm(0.45, 0.66, y); return [v, v, v]; }), carried);
});
const ELBOW = 0.06, WRIST = 0.041, ARM = RIG.upper + 0.205;
/** How many small joints share out the bend of each of his elbows. In the skeleton they come after everybody's bones, his left arm's first. */
export const FOLDS = 5;
/** His arms are jointed at the shoulder, as on a toy, so there's nothing to pucker when he moves them. From there each is one smooth tube, which bends like a hose: every ring of it near the elbow turns by its own share of the way, so it stays as round as it was, however far he bends it. */
export const heroArms = () => cached('hero-arms', () => {
  const U = RIG.upper, along = (x, y) => (abs(x) - HERO_W) * SA + (SHY - y) * CA;
  const thick = (t) => (0.0675 * (t - U) * (t - ARM)) / (U * ARM) + (ELBOW * t * (t - ARM)) / (U * (U - ARM)) + (WRIST * t * (t - U)) / (ARM * (ARM - U)); // an easy curve through how thick it is at the shoulder, elbow and wrist
  const rows = [...upto(8).slice(0, -1), ...[...upto(4, 0, U - 0.075), ...upto(18, U - 0.065, U + 0.065), ...upto(4, U + 0.085, ARM)].map((t) => 1 + t / ARM), ...upto(7, 2, 3).slice(1)]; // the ball at the shoulder, the arm, and the ball at the wrist
  const arm = (s) => ({ us: upto(28, 0, 2 * PI), vs: rows, core: (p) => { const t = along(p[0], p[1]); return [s * (HERO_W + t * SA), SHY - t * CA, 0]; }, at: (a, v) => {
    const t = min(1, max(0, v - 1)) * ARM, q = ((v < 1 ? v - 1 : max(0, v - 2)) * PI) / 2, w = thick(t), l = t + w * sin(q), o = w * cos(q) * sin(a); return [s * (HERO_W + l * SA) + o * CA, SHY - l * CA + s * o * SA, w * cos(q) * cos(a)];
  } });
  return weigh(surfaces([arm(-1), arm(1)]), (x, y) => {
    const e = sm(-0.06, 0.06, along(x, y) - U) * (FOLDS + 1), i = min(FOLDS, Math.floor(e)), R = x > 0, joint = (k) => (k === 0 ? (R ? B.rsh : B.lsh) : k > FOLDS ? (R ? B.rel : B.lel) : Object.keys(B).length + (R ? FOLDS : 0) + k - 1);
    return [[joint(i), 1 + i - e], [joint(i + 1), e - i]];
  });
});
const spread = (x, y, z) => (hypot(x, z) - WRIST + 0.009 - 22 * min(0, y) ** 2) * 0.8; // a hand leaves the wrist as wide as the arm is there, and only then spreads, so there's no line between them
const FINGERS = [[-0.034, 0.083, -0.3], [0, 0.096, 0], [0.034, 0.086, 0.3]]; // where each starts across the palm, how long it is, and how far it leans away
/** A right hand, half closed: three fingers and a thumb, which is all a sign needs. It hangs from the wrist, thumb forward and palm in. */
export const heroHand = () => cached('hero-hand', () => paint(meshSDF((x, y, z) => {
  let d = ellipsoid(x, y, z, -0.002, -0.05, 0, 0.0355, 0.054, 0.052);
  for (let i = 0; i < 3; i++) { const c = (i - 1) * 0.0325, l = i === 1 ? 0.004 : 0, k = 0.94; d = smin(d, smin(capsule(x, y, z, -0.004, -0.08, c, -0.008, -0.113 - l, c * k, 0.0205, 0.0198), capsule(x, y, z, -0.008, -0.113 - l, c * k, -0.034, -0.133 - l, c * k * 0.95, 0.0196, 0.0176), 0.006), 0.0065); }
  d = smin(d, smin(capsule(x, y, z, -0.004, -0.024, 0.04, -0.012, -0.062, 0.068, 0.0225, 0.0205), capsule(x, y, z, -0.012, -0.062, 0.068, -0.026, -0.086, 0.073, 0.0205, 0.0185), 0.008), 0.013);
  return smin(smax(d, spread(x, y, z), 0.02), capsule(x, y, z, 0, 0, 0, 0, -0.03, 0, WRIST, 0.039), 0.012);
}, [-0.08, -0.18, -0.08, 0.06, 0.05, 0.11], 0.0068), WHITE));
/** The same hand held open, its fingers spread and a little bent: for throwing up in the air, or hiding a face in. */
export const heroPalm = () => cached('hero-palm', () => paint(meshSDF((x, y, z) => {
  let d = box(x, y, z, 0, -0.06, 0, 0.0215, 0.04, 0.0475, 0.0205);
  for (const [c, l, t] of FINGERS) { const m = c + t * 0.45 * l, e = c + t * l; d = smin(d, smin(capsule(x, y, z, 0, -0.082, c, -0.0045, -0.082 - l * 0.55, m, 0.0212, 0.0204), capsule(x, y, z, -0.0045, -0.082 - l * 0.55, m, -0.02, -0.08 - l, e, 0.0204, 0.0182), 0.006), 0.009); }
  d = smin(d, smin(capsule(x, y, z, -0.002, -0.026, 0.034, -0.009, -0.062, 0.075, 0.0245, 0.0214), capsule(x, y, z, -0.009, -0.062, 0.075, -0.021, -0.088, 0.093, 0.0214, 0.0186), 0.008), 0.016);
  return smin(smax(d, spread(x, y, z), 0.012), capsule(x, y, z, 0, 0, 0, 0, -0.026, 0, WRIST, 0.0385), 0.014);
}, [-0.07, -0.21, -0.1, 0.05, 0.05, 0.13], 0.0068), WHITE));
/** What his head bobs about on. */
export const heroNeck = () => cached('hero-neck', () => surfaces([{ us: upto(24, 0, 2 * PI), vs: upto(4), core: (p) => [0, p[1], 0], tone: (a, v) => mix(0.55, 0.86, v), at: (a, v) => [0.062 * sin(a), mix(0.41, 0.575, v), 0.062 * cos(a) - 0.004] }]));

// ----------------------------------------------------------------- collar
const FOLD = { gap: 0.13, tip: 0.4, r: [0.079, 0.08], y: [0.449, 0.486], R: [0.119, 0.111], Y: [0.366, 0.421] };
export const heroCollar = () => cached('hero-collar', () => surfaces([collar({ f: trunk }, { ...FOLD, deep: 0.075, thick: 0.0056, puff: 0.0075, clear: 0.0045 })]));

// -------------------------------------------------------------------- tie
const grad = (f, [x, y, z], e = 2e-3) => { const o = f(x, y, z); return unit([f(x + e, y, z) - o, f(x, y + e, z) - o, f(x, y, z + e) - o]); };
/** What the tie lies on: him, and the fold of his collar. */
const under = (x, y, z) => {
  const Z = z + 0.004, b = abs(Math.atan2(x, Z)), k = (1 - cos(b)) / 2, q = hypot(x, Z), r0 = mix(...FOLD.r, k), y0 = mix(...FOLD.y, k ** 0.8), r1 = mix(...FOLD.R, k), y1 = mix(...FOLD.Y, sm(FOLD.gap, 1.55, b)), dr = r1 - r0, dy = y1 - y0, t = max(0, min(1, ((q - r0) * dr + (y - y0) * dy) / (dr * dr + dy * dy)));
  return smin(trunk(x, y, z), hypot(q - r0 - dr * t, y - y0 - dy * t) - 0.0095 - 0.004 * sin(PI * t), 0.014);
};
const settle = (p, k) => { for (let i = 0; i < 6; i++) { const d = under(...p) - k; if (abs(d) < 1e-4) break; const g = grad(under, p); p = [p[0] - g[0] * d, p[1] - g[1] * d, p[2] - g[2] * d]; } return p; };
const cubic = (P, t) => { const n = P.length - 1, q = max(0, min(n - 1e-6, t * n)), i = Math.floor(q), f = q - i, a = P[max(0, i - 1)], b = P[i], c = P[i + 1], d = P[min(n, i + 2)]; return [0, 1, 2].map((e) => b[e] + 0.5 * f * (c[e] - a[e] + f * (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e] + f * (3 * (b[e] - c[e]) + d[e] - a[e])))); };
/**
 * Out from under the knot, across his collar, over the shoulder and down his back, all in one piece. From `PEG`, where it leaves the shoulder, it is hung on
 * three joints, so that it can swing and curl. `TIE` has them, each from the one before.
 */
const OVER = [[-0.008, 0.418, 0.128], [0.006, 0.408, 0.13], [0.027, 0.403, 0.127], [0.058, 0.412, 0.108], [0.091, 0.441, 0.058], [0.106, 0.462, 0], [0.108, 0.448, -0.06], [0.106, 0.406, -0.1]], LINK = 0.128, TAIL = 0.39;
const LINE = (() => {
  const top = upto(26).map((v) => settle(cubic(OVER, v), 0.0052 + 0.007 * bump(v - 0.33, 0.13))), P = top[26], down = upto(26).slice(1).map((v) => { const y = P[1] - TAIL * v; return [P[0] - 0.014 * v, y, -out(under, [P[0], min(y, P[1]), 0], [0, 0, -1], 0.3)]; });
  let far = P[2]; for (const [i, p] of down.entries()) { far = min(far, p[2] - 0.002 - 0.013 * sm(0, 9, i)); p[2] = far; } return [...top, ...down];
})(), RUN = LINE.reduce((a, p, i) => [...a, i ? a[i - 1] + hypot(p[0] - LINE[i - 1][0], p[1] - LINE[i - 1][1], p[2] - LINE[i - 1][2]) : 0], []), PEG = LINE[26];
export const TIE = [PEG, [0, -LINK, 0], [0, -LINK, 0]];
export const heroTie = () => cached('hero-tie', () => {
  const on = onto(trunk), rows = upto(LINE.length - 1, 0, LINE.length - 1), end = RUN[RUN.length - 1], half = (s) => mix(0.0125, 0.0365, sm(0, 0.2, s)) * (s > end - 0.042 ? max(0.02, (end - s) / 0.042) : 1);
  const g = surfaces([sheet([-1, -0.86, -0.4, 0, 0.4, 0.86, 1], rows, (u, i) => {
    const c = LINE[i], a = LINE[max(0, i - 1)], b = LINE[min(LINE.length - 1, i + 1)], t = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), n = i > 26 ? [0, 0, -1] : grad(under, c), s = unit([t[1] * n[2] - t[2] * n[1], t[2] * n[0] - t[0] * n[2], t[0] * n[1] - t[1] * n[0]]), w = u * half(RUN[i]), p = [c[0] + s[0] * w, c[1] + s[1] * w, c[2] + s[2] * w];
    if (i <= 26) return settle(p, mix(-0.004, 0.0055, sm(0, 6, i)) + 0.002 * (1 - u * u) + 0.0075 * bump(i / 26 - 0.33, 0.13)); p[2] += 0.007 * u * u * sm(27, 36, i) - 0.0022 * (1 - u * u); return p;
  }, { thick: 0.0054, core: (p) => [0, 0.2, 0], tone: (u, i) => (1 - 0.3 * sm(3, 0, i)) * (1 - 0.07 * bump(abs(u) - 0.86, 0.06)) }),
  sheet(upto(6, -1, 1), upto(6), (u, v) => settle(on(u * mix(0.0255, 0.0165, v), mix(0.45, 0.396, v), 0.01), 0.0045 + 0.0105 * (1 - u ** 4) * sin(PI * mix(0.12, 0.8, v))), { lies: true, thick: 0.011, core: (p) => [0, p[1], 0], tone: (u, v) => 0.98 - 0.2 * sm(0.75, 1, v) })]);
  // where it is on the bolt of silk, six times life size so that a small drawing will do: see `club` in character.js
  const f = g.attributes.fab, p = g.attributes.position, skin = [], share = []; for (let i = 0; i < f.count; i++) { f.setXYZ(i, (f.getX(i) - 0.03) * 6, f.getY(i) * 6, 1); const d = p.getZ(i) < -0.03 ? PEG[1] - p.getY(i) : -1, e = d < 0.004 ? 0 : 1, a = sm(-0.045, 0.045, d - LINK), b = sm(-0.045, 0.045, d - 2 * LINK); skin.push(0, 1, 2, 3); share.push(1 - e, e * (1 - a), e * a * (1 - b), e * a * b); }
  const Attr = p.constructor; g.setAttribute('skinIndex', new Attr(new Uint16Array(skin), 4)); g.setAttribute('skinWeight', new Attr(new Float32Array(share), 4)); return g.translate(0, SP, 0);
});
