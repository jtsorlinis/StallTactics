// The man off the door sign. He's as plain as the pictogram he stepped out of: one smooth yellow figure with a ball for a head. But he has come straight
// from the office, so there's a collar, a good pair of shoes, and a tie that he keeps over his shoulder, as you do.
import { cached, meshSDF, paint, reshape, ellipsoid, capsule, box, smin, smax } from '../core/sdf.js';
import { surfaces, sheet, upto, mix, sm, bump, unit } from '../core/cloth.js';
import { out, collar } from './tailor.js';
import { RIG, BONES as B, SP, HJ, SHY, weigh, legWeights } from './body.js';

const { sin, cos, abs, max, min, sqrt, PI } = Math, hypot = (x, y, z = 0) => sqrt(x * x + y * y + z * z);
export const HERO_W = 0.212; // from the middle of him to his shoulder joints
const WHITE = () => [1, 1, 1], SA = sin(RIG.arm), CA = cos(RIG.arm), SL = sin(RIG.leg), CL = cos(RIG.leg);

// ------------------------------------------------------------------- body
/** Chest, shoulders and belly, measured from the bottom of the spine. */
export const trunk = (x, y, z) => {
  const ax = abs(x); let d = smin(box(x, y, z, 0, 0.2, -0.004, 0.164, 0.225, 0.112, 0.108), ellipsoid(x, y, z, 0, 0.055, 0.022, 0.17, 0.2, 0.142), 0.09);
  d = smin(d, capsule(ax, y, z, 0, 0.385, -0.004, 0.187, 0.374, -0.001, 0.072, 0.0648), 0.05); // all but straight across the shoulders, like the sign
  // Finish just inside the shoulder ball. A soft rolled lip keeps the
  // two surfaces from grazing each other as he swings his arms.
  return smax(d, ax - 0.181, 0.024);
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
  const shade = (x, y, z) => {
    const ankle = sm(0.3, 0.09, y), thigh = bump(x, 0.045) * sm(0.8, 0.7, y) * sm(0.45, 0.66, y);
    const joint = sm(0.15, 0.184, abs(x)) * sm(0.29, RIG.shY, y - SP);
    const seam = sm(0.372, 0.432, y - SP) * bump(hypot(x, z + 0.004) - 0.07, 0.022);
    const v = 1 - 0.14 * ankle - 0.2 * thigh - 0.49 * joint - 0.33 * seam;
    return [v, v, v];
  };
  return weigh(paint(meshSDF(f, [-0.27, 0.045, -0.2, 0.27, 1.42, 0.22], 0.0125), shade), carried);
});
const ELBOW = 0.06, WRIST = 0.041, ARM = RIG.upper + 0.205;
/** How many small joints share out the bend of each of his elbows. In the skeleton they come after everybody's bones, his left arm's first. */
export const FOLDS = 5;
/** His arms are jointed at the shoulder, as on a toy, so there's nothing to pucker when he moves them. From there each is one smooth tube, which bends like a hose: every ring of it near the elbow turns by its own share of the way, so it stays as round as it was, however far he bends it. */
export const heroArms = () => cached('hero-arms', () => {
  const U = RIG.upper, along = (x, y) => (abs(x) - HERO_W) * SA + (SHY - y) * CA;
  const thick = (t) => (0.0675 * (t - U) * (t - ARM)) / (U * ARM) + (ELBOW * t * (t - ARM)) / (U * (U - ARM)) + (WRIST * t * (t - U)) / (ARM * (ARM - U)); // an easy curve through how thick it is at the shoulder, elbow and wrist
  const rows = [...upto(10).slice(0, -1), ...[...upto(4, 0, U - 0.075), ...upto(18, U - 0.065, U + 0.065), ...upto(4, U + 0.085, ARM)].map((t) => 1 + t / ARM), ...upto(7, 2, 3).slice(1)]; // the ball at the shoulder, the arm, and the ball at the wrist
  const arm = (s) => ({ us: upto(32, 0, 2 * PI), vs: rows, core: (p) => { const t = along(p[0], p[1]); return [s * (HERO_W + t * SA), SHY - t * CA, 0]; }, at: (a, v) => {
    const t = min(1, max(0, v - 1)) * ARM, q = ((v < 1 ? v - 1 : max(0, v - 2)) * PI) / 2, w = thick(t), l = t + w * sin(q), o = w * cos(q) * sin(a); return [s * (HERO_W + l * SA) + o * CA, SHY - l * CA + s * o * SA, w * cos(q) * cos(a)];
  } });
  return weigh(surfaces([arm(-1), arm(1)]), (x, y) => {
    const e = sm(-0.06, 0.06, along(x, y) - U) * (FOLDS + 1), i = min(FOLDS, Math.floor(e)), R = x > 0, joint = (k) => (k === 0 ? (R ? B.rsh : B.lsh) : k > FOLDS ? (R ? B.rel : B.lel) : Object.keys(B).length + (R ? FOLDS : 0) + k - 1);
    return [[joint(i), 1 + i - e], [joint(i + 1), e - i]];
  });
});
const spread = (x, y, z) => (hypot(x, z) - WRIST + 0.009 - 22 * min(0, y) ** 2) * 0.8; // a hand leaves the wrist as wide as the arm is there, and only then spreads, so there's no line between them
const FINGERS = [[-0.034, 0.083, -0.3], [0, 0.096, 0], [0.034, 0.086, 0.3]]; // where each starts across the palm, how long it is, and how far it leans away
/** One hand with two poses. Start with space between the fingers so
 * the same surface can curl up without having to split at the tips. */
const openHand = () => paint(meshSDF((x, y, z) => {
  let d = box(x, y, z, 0, -0.06, 0, 0.0215, 0.04, 0.0475, 0.0205);
  for (const [c, l, t] of FINGERS) { const m = c + t * 0.45 * l, e = c + t * l; d = smin(d, smin(capsule(x, y, z, 0, -0.082, c, -0.0045, -0.082 - l * 0.55, m, 0.0212, 0.0204), capsule(x, y, z, -0.0045, -0.082 - l * 0.55, m, -0.02, -0.08 - l, e, 0.0204, 0.0182), 0.006), 0.009); }
  d = smin(d, smin(capsule(x, y, z, -0.002, -0.026, 0.034, -0.009, -0.062, 0.075, 0.0245, 0.0214), capsule(x, y, z, -0.009, -0.062, 0.075, -0.021, -0.088, 0.093, 0.0214, 0.0186), 0.008), 0.016);
  return smin(smax(d, spread(x, y, z), 0.012), capsule(x, y, z, 0, 0, 0, 0, -0.026, 0, WRIST, 0.0385), 0.014);
}, [-0.07, -0.21, -0.1, 0.05, 0.05, 0.13], 0.0068), WHITE);

export const heroHand = () => cached('hero-hand', () => {
  const open = openHand();
  const hand = reshape(open, (x, y, z) => {
    // Bend the centre line through a circular arc. The knuckle side of
    // each finger travels farther than the inside, keeping the pads round.
    const d = -y, palm = sm(0.003, 0.065, d), wrist = 0.062;
    const thumb = sm(0.033, 0.069, z) * sm(0.137, 0.096, d);
    const a = max(0, d - wrist) * 7.85;
    const rise = sm(0.086, 0.182, d);
    const r = 0.095 + x * (1 + 0.25 * palm * sm(0.137, 0.08, d)) + 0.017 * rise;
    const twist = 0.19 * thumb;
    const down = mix(min(d, wrist) + sin(a) * r, d, thumb) - 0.027;
    const along = z - 0.023 * Math.sign(z) * sm(0.004, 0.054, abs(z)) * rise - 0.036;
    return [
      cos(a) * r - 0.095 - 0.002 * palm - 0.003 * thumb,
      -0.027 - cos(twist) * down - sin(twist) * along,
      0.036 + cos(twist) * along - sin(twist) * down,
    ];
  }, 0.001);
  hand.morphAttributes.position = [open.attributes.position];
  hand.morphAttributes.normal = [open.attributes.normal];
  hand.computeBoundingSphere();
  return hand;
});

// ----------------------------------------------------------------- collar
const FOLD = { gap: 0, tip: 0.4, r: [0.0735, 0.076], y: [0.451, 0.456], R: [0.119, 0.111], Y: [0.366, 0.409] };
export const heroCollar = () => cached('hero-collar', () => {
  const leaf = collar({ f: trunk }, { ...FOLD, stand: false, thick: 0.0056, puff: 0.0075, clear: 0.0045 });
  // The inside is visible from above. Turn the linen over the edge of
  // the opening, then down inside the shoulders.
  const inside = {
    us: upto(52, 0, 2 * PI), vs: [-1, -0.2, 0, ...upto(6, 0.3, PI)], flip: true,
    tone: (a, v) => mix(0.54, 1, sm(-0.5, 1.2, v)),
    at(a, v) {
      const k = (1 - cos(a)) / 2, angle = max(0, v);
      const fold = mix(...FOLD.r, k), y = mix(...FOLD.y, k ** 0.8);
      const r = fold - 0.0005 - 0.005 * cos(angle);
      const lift = max(0, 0.0045 - trunk(fold * sin(a), y, fold * cos(a) - 0.004));
      return [r * sin(a), y + lift + 0.004 * sin(angle) + 0.052 * min(0, v), r * cos(a) - 0.004];
    },
  };
  return surfaces([leaf, inside]);
});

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
const OVER = [
  [0.001, 0.412, 0.109], [0, 0.391, 0.119], [0.016, 0.375, 0.131], [0.048, 0.384, 0.129],
  [0.081, 0.416, 0.097], [0.104, 0.445, 0.06], [0.111, 0.462, 0.006],
  [0.111, 0.452, -0.047], [0.108, 0.419, -0.096], [0.103, 0.377, -0.111],
];
const LINK = 0.122, TAIL = 0.372, SHOULDER = 36;
const LINE = (() => {
  const top = upto(SHOULDER).map((v) => {
    const p = cubic(OVER, v), rest = settle(p, 0.0063);
    return p.map((q, j) => mix(q, rest[j], sm(0.32, 0.57, v) * sm(0.98, 0.765, v)));
  });
  const peg = top[SHOULDER];
  // Allow for the full width of the silk. The back curves more in the
  // middle than where the centre line of the tie happens to land.
  let z = peg[2];
  const down = upto(26).slice(1).map((v) => {
    const y = peg[1] - TAIL * v, x = peg[0] - 0.014 * v;
    const reach = out(under, [x - 0.044, y, 0], [0, 0, -1], 0.3);
    z = min(z, -reach - 0.008 - 0.004 * sm(0.26, 0.92, v));
    return [x, y, z];
  });
  return [...top, ...down];
})();
const RUN = [0], PEG = LINE[SHOULDER];
for (let i = 1; i < LINE.length; i++) {
  const a = LINE[i - 1], b = LINE[i];
  RUN.push(RUN[i - 1] + hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
}
export const TIE = [PEG, [0, -LINK, 0], [0, -LINK, 0]];

// A four-in-hand is slightly lopsided. Round the two lips of the wrap
// back in on themselves and pinch the blade where it comes through.
const fourInHand = {
  us: upto(24, -PI, PI), vs: [0, 0.025, 0.058, 0.12, 0.24, 0.48, 0.71, 0.86, 0.945, 0.98, 1],
  flip: true,
  at(a, v) {
    const roll = 0.04 + 0.96 * sm(0, 0.094, v) * sm(1, 0.91, v);
    const u = sin(a), w = (0.032 - 0.016 * v + 0.0018 * sin(PI * v)) * roll;
    const x = u * w + mix(-0.006, 0.002, v);
    const y = 0.457 - 0.059 * v - (0.006 - 0.004 * v) * u * roll + 0.0014 * cos(a);
    const z = 0.084 + 0.025 * v + (0.0195 - 0.006 * v) * cos(a) * roll;
    return [x, y, z];
  },
  yarn: (a, v) => [0.03 + (0.029 - 0.009 * v) * a, 0.004 + v * 0.057],
  tone: (a, v) => 0.98 - 0.24 * (1 - sm(0, 0.07, min(v, 1 - v))),
};

export const heroTie = () => cached('hero-tie', () => {
  const rows = LINE.map((_, i) => i), end = RUN.at(-1);
  const half = (s) => mix(0.012, 0.0365, sm(0, 0.212, s)) * max(0.02, min(1, (end - s) / 0.042));
  const across = [-1, -0.91, -0.73, -0.42, -0.18, 0, 0.18, 0.42, 0.73, 0.91, 1];
  const blade = sheet(across, rows, (u, i) => {
    const c = LINE[i], a = LINE[max(0, i - 1)], b = LINE[min(LINE.length - 1, i + 1)];
    const t = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    const r = i / SHOULDER;
    const turn = sm(0.78, 1, r);
    const n = i >= SHOULDER ? [0, 0, -1] : grad(under, c).map((v, j) => {
      const z = j === 2 ? 1 : 0;
      return mix(mix(z, v, sm(0.28, 0.54, r)), -z, turn);
    });
    const s = unit([t[1] * n[2] - t[2] * n[1], t[2] * n[0] - t[0] * n[2], t[0] * n[1] - t[1] * n[0]]);
    const w = u * half(RUN[i]), p = c.map((v, j) => v + s[j] * w);
    const crown = 0.0031 * (1 - u * u), pinch = bump(u, 0.34) * bump(i - 3, 3.9);
    p[2] += (0.006 * u - crown) * turn;
    if (r >= 1) return p;
    p[2] += (crown - 0.006 * pinch) * sm(0.52, 0.27, r);
    const draped = settle(p, 0.0068 + crown);
    return p.map((v, j) => mix(v, draped[j], sm(0.32, 0.57, r) * sm(0.98, 0.765, r)));
  }, {
    thick: 0.0068, core: () => [0, 0.2, 0],
    tone: (u, i) => (1 - 0.37 * sm(5, 0, i)) * (1 - 0.08 * bump(abs(u) - 0.91, 0.05)),
  });
  const g = surfaces([blade, fourInHand]);
  const f = g.attributes.fab, p = g.attributes.position, skin = [], share = [];
  for (let i = 0; i < f.count; i++) {
    // Cut on the bias. Keep the weave straight across the tie, even around
    // the turn where one edge travels much further than the other.
    const row = Math.floor(i / across.length) % rows.length;
    const x = i < blade.made.P.length / 3 ? across[i % across.length] * half(RUN[row]) : f.getX(i) - 0.03;
    const y = i < blade.made.P.length / 3 ? RUN[row] : f.getY(i);
    f.setXYZ(i, x * 6, y * 6, 1);
    const d = p.getZ(i) < -0.03 ? PEG[1] - p.getY(i) : -1;
    const e = sm(0, 0.02, d), a = sm(-0.045, 0.045, d - LINK), b = sm(-0.045, 0.045, d - 2 * LINK);
    skin.push(0, 1, 2, 3); share.push(1 - e, e * (1 - a), e * a * (1 - b), e * a * b);
  }
  const Attr = p.constructor;
  g.setAttribute('skinIndex', new Attr(new Uint16Array(skin), 4));
  g.setAttribute('skinWeight', new Attr(new Float32Array(share), 4));
  return g.translate(0, SP, 0);
});
