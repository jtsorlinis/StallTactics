// Seamless bodies. Each garment is sculpted once in a relaxed A-pose, weighted
// to the rig, then bent by it, so sleeves and trousers have no joints to see.
import { BufferGeometry, BufferAttribute } from 'three';
import { meshSDF, cached, paint, ellipsoid, capsule, box as sBox, smin, smax } from '../core/sdf.js';
import { surfaces, sheet, lace, upto } from '../core/cloth.js';
import { sewn, band, girth, onto, out, tieParts, swatchAt, cutaway, quilt, TRUNK } from './tailor.js';

const { sin, cos, max, min, abs, sqrt, PI } = Math, hypot = (x, y, z = 0) => sqrt(x * x + y * y + z * z);
const sm = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bump = (x, w) => Math.exp(-((x / w) ** 2));

/** Joint layout, in metres. `arm` and `leg` are how far the limbs are swung out in the bind pose. */
export const RIG = { hip: 0.82, spine: 0.06, head: 0.5, shY: 0.375, upper: 0.25, hipX: 0.093, hipY: -0.03, thigh: 0.37, shin: 0.345, ankle: 0.075, arm: 0.85, leg: 0.07 };
export const SP = RIG.hip + RIG.spine, SHY = SP + RIG.shY, HJ = RIG.hip + RIG.hipY;
const SA = sin(RIG.arm), CA = cos(RIG.arm), SL = sin(RIG.leg), CL = cos(RIG.leg);
export const BONES = { hips: 0, spine: 1, lsh: 2, lel: 3, rsh: 4, rel: 5, lhp: 6, lkn: 7, lft: 8, rhp: 9, rkn: 10, rft: 11, ltoe: 12, rtoe: 13 };
const B = BONES;

export const BUILD = { slim: [0.87, 0], mid: [1, 0], big: [1.21, 1] };
/** How far out the arms hang, which puts more between them in a thick coat. */
export const shoulderX = (torso, build) => 0.2 * BUILD[build][0] + (torso === 'puffer' ? 0.03 : torso === 'hoodie' || torso === 'jacket' ? 0.015 : 0);

// ---------------------------------------------------------------- weights
const armAt = (x, y, z, w) => {
  const ax = abs(x) - w, t = ax * SA + (SHY - y) * CA;
  return [t, hypot(ax - t * SA, y - SHY + t * CA, z)];
};
const armW = (t, q) => sm(0.16, 0.092 + 0.02 * sm(0.2, 0.4, t), q) * sm(-0.055, 0.1, t);
const BY = new Uint16Array(4), HOW = new Float64Array(4), put = (index, weight, at, list) => { // the strongest four, normalised
  let n = 0, s = 0; for (const [b, w] of list) if (w > 0.004 && (n < 4 || w > HOW[3])) { let i = n < 4 ? n++ : 3; for (; i > 0 && HOW[i - 1] < w; i--) { HOW[i] = HOW[i - 1]; BY[i] = BY[i - 1]; } HOW[i] = w; BY[i] = b; }
  for (let i = 0; i < n; i++) s += HOW[i]; for (let i = 0; i < n; i++) { index[at + i] = BY[i]; weight[at + i] = HOW[i] / s; }
};
const upperWeights = (w) => (x, y, z) => {
  const [t, q] = armAt(x, y, z, w), a = armW(t, q), e = sm(-0.05, 0.05, t - RIG.upper), h = (1 - a) * sm(0.95, 0.8, y), R = x > 0, g = a > 0.01 ? 0 : 0.75 * sm(0.81, 0.69, y), r = sm(-0.1, 0.1, x); // the skirt of a long one is carried along by the legs
  return g ? [[B.spine, 1 - h], [B.hips, h * (1 - g)], [B.lhp, h * g * (1 - r)], [B.rhp, h * g * r]] : [[B.spine, 1 - a - h], [B.hips, h], [R ? B.rsh : B.lsh, a * (1 - e)], [R ? B.rel : B.lel, a * e]];
};
export const legWeights = (x, y, foot, seam = 0.9) => {
  const t = (HJ - y) / CL, mid = (1 - sm(0.0, 0.065, abs(x))) * sm(0.24, 0.1, t), g = (foot ? sm(-0.07, 0.17, t) : sm(-0.02, 0.11, t)) * (1 - seam * mid), // the seam between the legs stays with the hips
    k = sm(-0.075, 0.075, t - RIG.thigh), f = foot ? sm(0.155, 0.084, y) : 0, r = sm(-0.028, 0.028, x), out = [[B.hips, 1 - g]];
  for (const [s, hp, kn, ft] of [[1 - r, B.lhp, B.lkn, B.lft], [r, B.rhp, B.rkn, B.rft]]) if (s > 0.01) out.push([hp, g * s * (1 - k)], [kn, g * s * k * (1 - f)], [ft, g * s * k * f]);
  return out;
};

/**
 * Adds skinning, plus (for cloth) where on the fabric each point was cut from: `fab` as part of the body, and `arm` as part of a sleeve, laid out as if the arms
 * hung straight. The fourth number of `fab` is how much it belongs to the arm. Halfway is the armhole, where the shader goes from one to the other all at once, as
 * a tailor does. What's cut from one of the other cloths is all mapped to its scrap.
 */
export function weigh(geo, weights, shoulder = null) {
  const p = geo.attributes.position, nor = geo.attributes.normal, index = new Uint16Array(p.count * 4), weight = new Float32Array(p.count * 4), fab = shoulder === null ? null : new Float32Array(p.count * 4), arm = fab && new Float32Array(p.count * 2), own = geo.userData.swatch;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i); put(index, weight, i * 4, weights(x, y, z));
    if (fab) { // measured round the body rather than straight through it, so stripes don't smear at the sides, but straight up and over the tops of the shoulders, where they would all run into one line
      const [t, q] = armAt(x, y, z, shoulder), a = armW(t, q), s = Math.sign(x) || 1, lat = (abs(x) - shoulder - t * SA) * CA + (y - SHY + t * CA) * SA;
      const deep = abs(z) / 0.125, over = sm(0.3, 0.85, nor.getY(i)) * max(0, Math.sqrt(max(0, 1 - (x / 0.19) ** 2)) - deep), round = 0.172 * Math.atan2(x / 0.19, deep + over + 1e-4), sleeve = 0.2 + 0.0427 * Math.atan2(lat, abs(z) + 1e-4), k = own?.[i] ?? -1;
      if (k === 99) fab.set([(y - SP - 0.4) * 1.05, x * 0.95 + 0.3 * z + 0.2, 1, 0], i * 4); else if (k >= 0) fab.set([swatchAt(k), -0.243, 1, 0], i * 4); else { fab.set([round, y - SP + 0.1 * over, z, a], i * 4); arm.set([s * sleeve, SHY - t - SP], i * 2); }
    }
  }
  geo.setAttribute('skinIndex', new BufferAttribute(index, 4)); geo.setAttribute('skinWeight', new BufferAttribute(weight, 4));
  if (fab) { geo.setAttribute('fab', new BufferAttribute(fab, 4)); geo.setAttribute('arm', new BufferAttribute(arm, 2)); }
  return geo;
}

/** Bakes contact shadows into the cloth in bind space, so they stay with the garment as it bends, on top of whatever tone its sewn parts have. */
const shade = (geo, value) => { const was = geo.attributes.color?.array, own = geo.userData.swatch; let i = 0; return paint(geo, (x, y, z) => { const v = own?.[i] >= 0 && own[i] < 99 ? 1 : value(x, y, z), o = i++ * 3; return was ? [v * was[o], v * was[o + 1], v * was[o + 2]] : [v, v, v]; }); };
/** Sculpts the plain part of a garment. The last few are kept, as what's sewn on is often all that differs: a dinner jacket with a bow tie or without, trousers with loops for a belt or without. */
const lately = new Map(), sculpt = (key, f, box) => { const g = lately.get(key) ?? meshSDF(f, box, 0.0155); lately.delete(key); lately.set(key, g); if (lately.size > 20) lately.delete(lately.keys().next().value); return g; };
/** Sews parts onto a sculpted body, `up` being how far above the floor their heights are measured from. */
function join(up, base, ...rest) {
  const all = [base, ...rest], N = all.reduce((n, g) => n + g.attributes.position.count, 0), pos = new Float32Array(N * 3), nor = new Float32Array(N * 3), uv = new Float32Array(N * 2), col = new Float32Array(N * 3).fill(1), own = new Int16Array(N).fill(-1), idx = new (N > 65535 ? Uint32Array : Uint16Array)(all.reduce((n, g) => n + g.index.count, 0)); let first = 0, o = 0;
  for (const g of all) {
    const { position: p, normal, uv: map, color } = g.attributes, I = g.index.array; pos.set(p.array, first * 3); nor.set(normal.array, first * 3); uv.set(map.array, first * 2); if (color) col.set(color.array, first * 3); if (g.userData.swatch) own.set(g.userData.swatch, first);
    if (g !== base) for (let i = first; i < first + p.count; i++) pos[i * 3 + 1] = p.getY(i - first) + up; for (let i = 0; i < I.length; i++) idx[o++] = I[i] + first; first += p.count;
  }
  const g = new BufferGeometry(); for (const [k, a, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(k, new BufferAttribute(a, n)); g.setIndex(new BufferAttribute(idx, 1)); g.computeBoundingSphere(); g.userData.swatch = own; return g;
}

// ------------------------------------------------------------------ torso
export function torsoD(x, y, z, [w, belly], k = 0) {
  let d = smin(ellipsoid(x, y, z, 0, 0.28, 0, 0.2 * w + k, 0.2 + k, 0.131 * w + k), ellipsoid(x, y, z, 0, 0.06, 0, 0.166 * w + k, 0.2 + k, 0.123 * w + k), 0.1);
  d = smin(d, capsule(abs(x), y, z, 0, 0.41, -0.005, 0.145 * w, 0.385, -0.005, 0.066 + k), 0.09);
  if (belly) d = smin(d, ellipsoid(x, y, z, 0, 0.105, 0.048, 0.237 + k, 0.218 + k, 0.204 + k), 0.1);
  return d;
}
// seat of the trousers, relative to the hip joint
const seatD = (x, y, z, [w, b]) => {
  let d = smin(ellipsoid(x, y, z, 0, 0.01, -0.005, 0.168 * w, 0.13, 0.126 * w), ellipsoid(abs(x), y, z, 0.062, -0.02, -0.058, 0.09, 0.09, 0.084), 0.06);
  if (b) d = smin(d, ellipsoid(x, y, z, 0, 0.05, 0.02, 0.19, 0.1, 0.16), 0.06);
  return d;
};
const TOP = 0.858, HEM = { true: 0.3, false: 0.689 }; // how high trousers come, and how far down the leg
const legD = (b, shorts) => { // one leg, with no end to it
  const K = [RIG.hipX + RIG.thigh * SL, HJ - RIG.thigh * CL], A = [RIG.hipX + 0.75 * SL, HJ - 0.75 * CL];
  return (x, y, z) => { const t = (HJ - y) / CL; return shorts ? capsule(x, y, z, RIG.hipX, HJ - 0.02, 0, K[0], K[1], 0, 0.094 * b[0], 0.096) : smin(capsule(x, y, z, RIG.hipX, HJ - 0.02, 0, K[0], K[1], 0, 0.098 * b[0], 0.076), capsule(x, y, z, K[0], K[1], 0, A[0], A[1], -0.009, 0.076, 0.0635), 0.02) - 0.0085 * sm(0.55, 0.67, t); };
};
const trousersD = (b, shorts) => { const leg = legD(b, shorts); return (x, y, z) => smin(seatD(x, y - RIG.hip, z, b), leg(abs(x), y, z), 0.07); };
/** What a loose top falls over: the hips, `k` clear of them, and straight down from there. */
const covered = (b) => { const f = trousersD(b, false); return (d, x, ly, z, k) => (ly + SP > RIG.hip + 0.3 ? d : smin(d, f(x, max(ly + SP, 0.778), z) - k, 0.05)); }; // up at the chest they're nowhere near
const loose = (k, hips, full = () => 0) => (b) => { const over = covered(b); return (x, y, z) => over(torsoD(x, y, z, b, k + full(y)), x, y, z, hips); };

// What each top is cut from: the body of it with no ends, how round the sleeves are at the shoulder, elbow and wrist, how big the hole for the neck is, and
// where its hem comes to, going round from the front. The rest is sewn on in tailor.js.
const EVEN = (y) => () => y;
const CUTS = {
  tee: { body: loose(0.009, 0.008), sleeve: [0.073, 0.062, 0.05], short: true, neck: 0.086, edge: (a) => -0.118 + 0.003 * sin(a * 3 + 1) },
  jumper: { body: loose(0.015, 0.009, (y) => 0.009 * bump(y + 0.04, 0.05)), sleeve: [0.077, 0.068, 0.054], blouse: 0.009, neck: 0.086, edge: EVEN(-0.112) },
  shirt: { body: (b) => (x, y, z) => smax(torsoD(x, y, z, b, 0.008 + 0.02 * bump(y - 0.012, 0.046)), seatD(x, y + RIG.spine, z, b) + 0.004 - 0.1 * sm(-0.036, 0.03, y) - 3 * max(0, y - 0.02), 0.02), sleeve: [0.072, 0.064, 0.05], blouse: 0.008, neck: 0.085, edge: EVEN(-0.05) }, // tucked in, with a little spare above the belt
  overshirt: { body: loose(0.013, 0.01), sleeve: [0.075, 0.066, 0.052], blouse: 0.007, neck: 0.086, edge: (a) => -0.132 + 0.036 * sin(a) ** 2 },
  hawaii: { body: loose(0.014, 0.012), sleeve: [0.078, 0.068, 0.056], short: true, neck: 0.088, vee: 0.362, edge: EVEN(-0.118) },
  suit: { body: (b) => { const over = covered(b); return (x, y, z) => over(smin(torsoD(x, y, z, b, 0.02), sBox(x, y, z, 0, -0.13, 0, 0.165 * b[0] + 0.02 - y * 0.06, 0.23, 0.12 * b[0] + 0.02 - y * 0.04, 0.09), 0.08), x, y, z, 0.013); }, sleeve: [0.079, 0.069, 0.058], neck: 0.088, edge: (a) => cutaway(0.172 * Math.atan2(sin(a) / 0.19, cos(a) / 0.125)), torso: 'jacket' }, // the skirt hangs straight to its hem
  bomber: { body: loose(0.02, 0.011, (y) => 0.012 * bump(y + 0.035, 0.05)), sleeve: [0.084, 0.074, 0.06], blouse: 0.012, neck: 0.092, edge: EVEN(-0.106), torso: 'jacket' },
  hoodie: { body: loose(0.022, 0.012, (y) => 0.012 * bump(y + 0.045, 0.05)), sleeve: [0.086, 0.076, 0.06], blouse: 0.013, neck: 0.094, edge: EVEN(-0.118), torso: 'hoodie' },
  puffer: { body: loose(0.046, 0.02), sleeve: [0.099, 0.087, 0.072], padded: 0.021, blouse: 0.002, neck: 0.094, edge: EVEN(-0.118), torso: 'puffer' },
  crew: { body: loose(0.017, 0.011), sleeve: [0.08, 0.071, 0.058], blouse: 0.006, neck: 0.09, edge: EVEN(-0.112) },
};
const armPoint = (w, t) => [w + t * SA, SHY - t * CA];
/** A sleeve with no end to it, from the bottom of the spine up. */
const sleeveD = (w, { sleeve: [r0, r1, r2], short, blouse = 0 }) => {
  const E = armPoint(w, RIG.upper), W = armPoint(w, 0.5); return (x, ly, z) => {
    const ax = abs(x), y = ly + SP, t = (ax - w) * SA + (SHY - y) * CA, a = smin(capsule(ax, y, z, w, SHY, 0, E[0], E[1], 0, r0, r1), capsule(ax, y, z, E[0], E[1], 0, W[0], W[1], 0, r1, r2 - 0.002), 0.02);
    return short ? a - sm(0.05, 0.17, t) * 0.013 : a - blouse * bump(t - 0.385, 0.03) - 0.0035 * bump(t - RIG.upper, 0.05);
  };
};
/** Where the edge of a hood lies when it's down, `a` round from the front, on a top whose cloth is `f`: the middle of the roll, and how thick it is there. */
const hoodLine = (f) => { const L = Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * PI; return 0.2 + out(f, [0.102 * sin(a), 0.2, 0.102 * cos(a) - 0.004], [0, 1, 0], 0.4); }); return (a) => { const b = abs(a), i = min(23, Math.floor((b / PI) * 24)), k = (b / PI) * 24 - i, r = 0.0165 + 0.0155 * sm(0.3, 2.6, b), R = 0.101 + 0.008 * sm(1, 2.8, b); return [[R * sin(a), L[i] + (L[i + 1] - L[i]) * k + r * 0.5, R * cos(a) - 0.004], r]; }; };
/** The hood of a hoodie, down: a thick roll round the neck whose ends cross at the throat, and the rest of it hanging behind like a sack. */
const hoodGeo = (build, line) => cached(`hood-${build}`, () => { const table = upto(48, -PI, PI).map((a) => line(a)); return meshSDF((x, y, z) => {
  const roll = (s) => { const a = Math.atan2(s * x, z + 0.004), past = max(0, -a - 0.24), q = a + past, i = min(47, max(0, ((q + PI) / (2 * PI)) * 48)), j = Math.floor(i), k = i - j, A = table[j], B2 = table[min(48, j + 1)], r = (A[1] + (B2[1] - A[1]) * k) * (1 - 0.3 * sm(0.5, -0.24, a)), R = hypot(x, z + 0.004), Y = A[0][1] + (B2[0][1] - A[0][1]) * k - 0.02 * sm(0.42, -0.24, a), O = 0.101 + 0.008 * sm(1, 2.8, abs(q)) + (s > 0 ? 0.004 : -0.002) * sm(0.5, 0, a); return a < -1.6 ? 1 : hypot(R - O, y - Y, past * 0.1) - r; };
  const w = 0.137 - 0.03 * sm(0.4, 0.29, y), u = y + 2.2 * x * x, sack = smax(ellipsoid(x, y, z, 0, 0.386 + 0.5 * x * x, -0.138, w, 0.112, 0.062), -ellipsoid(x, y, z, 0, 0.496, -0.104, 0.088, 0.08, 0.042), 0.016) - 0.0062 * (0.5 - abs(sin(u * 41 + 0.4))) * bump(u - 0.395, 0.055) * sm(0.13, 0.05, abs(x)) + 0.0032 * bump(x, 0.0075) * sm(0.44, 0.4, y);
  return smin(smin(roll(1), roll(-1), 0.004), sack, 0.022);
}, [-0.17, 0.22, -0.24, 0.17, 0.56, 0.16], 0.0092); });

const pattern = (C, build) => {
  const body = C.body(BUILD[build]), w = shoulderX(C.torso, build), sleeve = sleeveD(w, C); return { body, sleeve, w, // and both of them quilted, if it's a padded one, `k` being how much
    chest: C.padded ? (x, ly, z, k = 1) => body(x, ly, z) + k * C.padded * quilt(ly) * (z > 0 ? 1 - 0.8 * bump(x, 0.013) : 1) : body, arm: C.padded ? (x, ly, z, k = 1) => sleeve(x, ly, z) + k * C.padded * 0.82 * quilt(RIG.shY - (abs(x) - w) * SA - (SHY - ly - SP) * CA) : sleeve };
};
/** The outside of a top with no ends to it, for something to be worn over. A strap squashes the quilting, most of it. */
export const clothD = (cut, build, { sleeves = true, quilted = 1 } = {}) => { const C = CUTS[cut.split('+')[0]], { chest, arm } = pattern(C, build), k = C.padded ? 0.035 : 0.055; return (x, ly, z) => { const d = chest(x, ly, z, quilted); return sleeves ? smin(d, arm(x, ly, z, quilted), k) : d; }; };
export const topGeo = (cut, build) => cached(`top-${cut}-${build}`, () => {
  const [name, ...has] = cut.split('+'), C = CUTS[name], { body, sleeve, chest, arm, w } = pattern(C, build), end = C.short ? 0.172 : 0.462, IN = C.padded ? 0.021 : 0.008, K = C.padded ? 0.035 : 0.055;
  const trunk = (x, y, z) => { // the ends stop short of where they'll be, behind what's sewn over them
    const ly = y - SP; let d = chest(x, ly, z);
    if (ly < 0.12) { const a = Math.atan2(x, z), e = C.edge(a), slope = ly < e + 0.1 ? (C.edge(a + 0.01) - e) / 0.0018 : 0; d = smax(d, (e - ly) / hypot(1, slope) + IN, 0.005); }
    if (ly > 0.2) { const hole = max(hypot(x, z - 0.003) - C.neck + 0.007 * sm(0.01, -0.03, z), 0.385 - ly); d = smax(d, -(C.vee && z > 0 ? min(hole, abs(x) - (ly - C.vee) * 0.62) : hole), 0.008); } return d;
  };
  const limb = (x, y, z) => smax(arm(x, y - SP, z), (abs(x) - w) * SA + (SHY - y) * CA - end + IN, 0.005), f = (x, y, z) => smin(trunk(x, y, z), limb(x, y, z), K);
  f.near = (x, y, z, r) => { const d = trunk(x, y, z), a = limb(x, y, z), clear = K + 2.6 * r; return [smin(d, a, K), a - d > clear ? trunk : d - a > clear ? limb : f]; }; // a sleeve is nowhere near most of a chest
  const hood = name === 'hoodie' ? hoodLine(body) : null, G = { f: body, hood, rim: 0.198 + out(body, [0, 0.2, C.neck + 0.002], [0, 1, 0], 0.4), on: onto(body), behind: onto(body, true), cuff: end, edge: C.edge, foot: min(...[0, 0.8, 1.6, 2.4, PI].map(C.edge)), trim: has.includes('trim'), bow: has.includes('bow'), square: has.includes('square'), braces: has.includes('braces'),
    arm: (s) => ({ f: sleeve, mid: (t) => [s * (w + t * SA), RIG.shY - t * CA, 0], way: (a) => [s * CA * sin(a), SA * sin(a), cos(a)], core: (p) => { const t = (abs(p[0]) - w) * SA + (RIG.shY - p[1]) * CA; return [s * (w + t * SA), RIG.shY - t * CA, 0]; } }) };
  const geo = join(SP, sculpt(`${name}-${build}`, f, [-0.68, 0.65, -0.31, 0.68, 1.45, 0.31]), surfaces(sewn(name, G)), ...(hood ? [hoodGeo(build, hood)] : []));
  return shade(weigh(geo, upperWeights(w), w), (x, y, z) => {
    const [t, q] = armAt(x, y, z, w), pit = bump(q - 0.086, 0.056) * bump(t - 0.11, 0.125) * sm(SHY, SHY - 0.14, y), neck = bump(x, 0.13) * bump(z, 0.13) * sm(1.24, 1.36, y);
    return (1 - 0.3 * pit - 0.22 * neck) * (1 - 0.1 * sm(0.86, 0.74, y));
  });
});
/** A tie on a shirt of its own colour. */
export const tieGeo = (build) => cached(`tie-${build}`, () => surfaces(tieParts(CUTS.shirt.body(BUILD[build]))));

export const legAxis = (s) => ({ mid: (t) => [s * (RIG.hipX + t * SL), HJ - t * CL, 0], way: (a) => [s * CL * sin(a), SL * sin(a), cos(a)], core: (p) => [s * (RIG.hipX + ((HJ - p[1]) / CL) * SL), p[1], 0] });
/** With `belt` they have loops for one. Those `under` a loose top are taken in at the waist, where nobody sees them, or they come through it when he turns. */
export const trousersGeo = (build, shorts, belt = false, under = false) => cached(`legs-${build}-${shorts ? 1 : 0}${belt ? 1 : 0}${under ? 1 : 0}`, () => {
  const b = BUILD[build], cut = trousersD(b, shorts), taken = (y) => (under ? 0.018 * sm(0.784, 0.84, y) : 0), whole = (x, y, z) => cut(x, y, z) + taken(y), leg = legD(b, shorts), end = HEM[!!shorts], fall = shorts ? () => end : (a) => end - 0.007 + 0.024 * ((1 - cos(a)) / 2); // long ones are cut lower behind, to cover the heel
  const seat = (x, y, z) => seatD(x, y - RIG.hip, z, b), limb = (x, y, z) => leg(abs(x), y, z), both = (x, y, z) => smin(seat(x, y, z), limb(x, y, z), 0.07), ways = [both, seat, limb].map((d) => [(x, y, z) => d(x, y, z) + taken(y), (x, y, z) => { const t = (HJ - y) / CL; return smax(smax(d(x, y, z) + taken(y), t - fall(Math.atan2(abs(x) - RIG.hipX - t * SL, z)) + 0.008, 0.005), y - TOP + 0.012, 0.012); }]), f = ways[0][1];
  f.near = (x, y, z, r) => { const s = seat(x, y, z), l = limb(x, y, z), clear = 0.07 + 2.6 * r, w = ways[l - s > clear ? 1 : s - l > clear ? 2 : 0]; return y + r > TOP - 0.075 || (HJ - y) / CL + r > end - 0.07 ? [f(x, y, z), w[1]] : [smin(s, l, 0.07) + taken(y), w[0]]; }; // the ends only matter near the ends
  const front = onto(whole), back = onto(whole, true), size = girth(whole, TRUNK, [TOP - 0.06, TOP - 0.03, TOP]), fold = [[-0.05, -0.002, 0.8], [-0.0475, 0.0014, 0.78], [-0.044, 0.0026, 1], [-0.004, 0.003, 1], [-0.001, 0.002, 1], [0, -0.001, 0.9], [-0.004, -0.005, 0.6], [-0.03, -0.008, 0.45]], turn = [[-0.0268, -0.005, 0.7], [-0.026, 0.001, 0.74], [-0.022, 0.002, 1], [-0.006, 0.0028, 1], [-0.0012, 0.002, 1], [0, -0.0004, 0.88], [-0.002, -0.0035, 0.6], [-0.024, -0.007, 0.4]];
  const loop = (on, x) => sheet([-1, -0.8, 0, 0.8, 1], upto(7), (u, v) => on(x + u * 0.0068, TOP + 0.002 - 0.053 * v, 0.0035 + 0.0085 * sin(PI * min(1, max(0, v * 1.12 - 0.06))) ** 0.35), { lies: true, thick: 0.003, core: (p) => [0, p[1], 0] });
  const parts = [band(TRUNK, size, () => TOP, fold, { around: 72 }), [-1, 1].map((s) => { const A = legAxis(s), one = (x, y, z) => leg(s * x, y, z); return band(A, girth(one, A, shorts ? [end - 0.05, end] : [end - 0.05, end - 0.01, end + 0.02], 0.14, 36), fall, turn, { around: 36 }); }), belt ? [loop(front, 0.082), loop(front, -0.082), loop(front, 0.215), loop(front, -0.215), loop(back, 0), loop(back, 0.125), loop(back, -0.125)] : [],
    { us: [0, 1, 2, 3, 4], vs: upto(8), core: (p) => [0, p[1], 0], tone: (u) => (u < 0.5 ? 0.66 : 1), at: (u, v) => { const q = [[0, -0.002], [0.001, 0.002], [0.006, 0.0026], [0.02, 0.0014], [0.034, -0.0008]], i = max(0, min(3, Math.floor(u))), k = u - i; return front(-0.006 + q[i][0] * (1 - k) + q[i + 1][0] * k, TOP - 0.05 - 0.085 * v, (q[i][1] * (1 - k) + q[i + 1][1] * k) * (1 - sm(0.6, 1, v)) - 0.003 * sm(0.75, 1, v)); } }]; // the fly
  const geo = weigh(join(0, sculpt(`legs-${build}-${shorts ? 1 : 0}${under ? 1 : 0}`, f, [-0.28, 0.05, -0.22, 0.28, 0.95, 0.24]), surfaces(parts)), (x, y) => legWeights(x, y, false)), p = geo.attributes.position, fab = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); fab.set([x / b[0], y - 0.415, z, 2 + 0.08 * Math.atan2(z, abs(x) - RIG.hipX - ((HJ - y) / CL) * SL)], i * 4); } geo.setAttribute('fab', new BufferAttribute(fab, 4));
  return shade(geo, (x, y) => (1 - 0.24 * sm(0.74, 0.8, y) * sm(0.858, 0.8, y)) * (1 - 0.26 * bump(x, 0.05) * sm(0.86, 0.78, y)));
});
/** A belt round the top of the trousers, stitched along both edges. */
const STRAP = [[-0.0405, 0.0022, 0.6], [-0.0402, 0.0078, 0.9], [-0.037, 0.0092, 1], [-0.0335, 0.0094, 0.74], [-0.031, 0.0094, 1], [-0.0095, 0.0094, 1], [-0.007, 0.0094, 0.74], [-0.0035, 0.0092, 1], [-0.0003, 0.0078, 0.9], [0, 0.0022, 0.6]];
const waist = (build) => { const f = trousersD(BUILD[build], false); return (x, y, z) => f(x, y + SP, z); };
export const beltGeo = (build) => cached(`belt-${build}`, () => { const f = waist(build), top = TOP - SP - 0.0055, on = onto(f), tip = 0.074; return surfaces([band(TRUNK, girth(f, TRUNK, [top - 0.04, top - 0.02, top]), () => top, STRAP, { around: 80 }), sheet(upto(5, -1, 1), [0, 0.05, 0.3, 0.6, 0.8, 0.92, 1], (u, v) => on(0.012 + tip * v, top - 0.0202 + u * 0.0172 * Math.sqrt(max(0.02, 1 - sm(0.78, 1, v) * 0.96)), 0.0125), { lies: true, thick: 0.0036, core: (p) => [0, p[1], 0], tone: (u) => (abs(abs(u) - 0.8) < 0.1 ? 0.74 : 1) })]); });
export const buckleGeo = (build) => cached(`buckle-${build}`, () => {
  const on = onto(waist(build)), y = TOP - SP - 0.0257, W = 0.0235, H = 0.0265, c = 0.007, P = [[-W + c, -H], [W - c, -H], [W, -H + c], [W, H - c], [W - c, H], [-W + c, H], [-W, H - c], [-W, -H + c]], ring = P.flatMap(([x, z], i) => { const [u, v] = P[(i + 1) % 8]; return [0, 0.5].map((k) => on(x + (u - x) * k, y + z + (v - z) * k, 0.0155)); });
  return surfaces([lace([...ring, ring[0], ring[1]], () => 0.0046, { sides: 8 }), lace([on(-W, y, 0.0165), on(-W * 0.3, y, 0.019), on(W * 0.55, y, 0.0185), on(W + 0.002, y, 0.0195)], () => 0.0032, { sides: 6 })]);
});
/** The neck, and as much of the shoulders and chest as an open collar shows. */
export const neckGeo = (build) => cached(`neck-${build}`, () => { const b = BUILD[build]; return meshSDF((x, y, z) => smin(capsule(x, y, z, 0, 0.36, -0.008, 0, 0.56, -0.008, 0.066, 0.06), smax(torsoD(x, y, z, b, -0.001 - 0.008 * sm(0, -0.03, z)), max(hypot(x, z) - (z > 0 ? 0.137 : 0.1), 0.335 - y), 0.01), z > 0 ? 0.04 : 0.022), [-0.15, 0.32, -0.15, 0.15, 0.6, 0.19], 0.0135); });

// ------------------------------------------------------------------- skin
export const bareArmsGeo = (w) => cached(`arms-${w.toFixed(3)}`, () => {
  const E = armPoint(w, RIG.upper), W = armPoint(w, 0.45), F = armPoint(w, 0.31);
  const f = (x, y, z) => { const ax = abs(x), t = (ax - w) * SA + (SHY - y) * CA, d = smin(capsule(ax, y, z, w, SHY, 0, E[0], E[1], 0, 0.056, 0.045), capsule(ax, y, z, E[0], E[1], 0, W[0], W[1], 0, 0.046, 0.034), 0.02); return smax(smin(d, ellipsoid(ax, y, z, F[0], F[1], 0.002, 0.05, 0.062, 0.047), 0.03), 0.1 - t, 0.01); };
  return weigh(meshSDF(f, [-0.64, 0.86, -0.07, 0.64, 1.26, 0.07], 0.0125), upperWeights(w));
});
export const bareLegsGeo = () => cached('legs-bare', () => {
  const at = (t) => [RIG.hipX + t * SL, HJ - t * CL], K = at(RIG.thigh), A = at(0.7), C = at(0.48);
  const f = (x, y, z) => { const ax = abs(x), d = smin(capsule(ax, y, z, RIG.hipX, HJ, 0, K[0], K[1], 0, 0.074, 0.057), capsule(ax, y, z, K[0], K[1], 0, A[0], A[1], 0, 0.055, 0.04), 0.03); return smax(smin(d, ellipsoid(ax, y, z, C[0], C[1], -0.016, 0.056, 0.11, 0.056), 0.04), y - 0.62, 0.01); };
  return weigh(meshSDF(f, [-0.24, 0.05, -0.11, 0.24, 0.66, 0.11], 0.0135), (x, y) => legWeights(x, y, false));
});
// A sock from the top of its cuff down to inside the shoe: [how far down, how far off the leg, how light, whether it's a stripe]. The wrinkles are where it has slipped.
const SOCK = [[-0.014, -0.004, 0.5], [-0.002, 0.0008, 0.8], [0, 0.0032, 0.95], [-0.0016, 0.0056, 1], [-0.0098, 0.0062, 1], [-0.01, 0.0062, 1, 1], [-0.0172, 0.0063, 1, 1], [-0.0174, 0.0063, 1], [-0.0216, 0.0063, 1], [-0.0218, 0.0063, 1, 1], [-0.029, 0.0062, 1, 1], [-0.0292, 0.0062, 1], [-0.036, 0.006, 1], [-0.0382, 0.0046, 0.84], [-0.043, 0.004, 0.97], [-0.07, 0.0038, 1], [-0.1, 0.0036, 1], [-0.111, 0.0052, 1], [-0.119, 0.0032, 0.88], [-0.128, 0.0066, 1], [-0.137, 0.0036, 0.86], [-0.146, 0.0078, 1], [-0.155, 0.004, 0.82], [-0.169, 0.003, 0.7]];
/** It's measured from the knee, and follows the leg all the way round, since a calf sticks out behind. */
export const sockGeo = () => cached('sock', () => {
  const shin = (x, y, z) => smin(capsule(x, y, z, 0, 0, 0, 0, RIG.thigh - 0.7, 0, 0.055, 0.04), ellipsoid(x, y, z, 0, RIG.thigh - 0.48, -0.016, 0.056, 0.11, 0.056), 0.04), tube = band(TRUNK, girth(shin, TRUNK, upto(9, -0.16, -0.36), 0.14, 24), (a) => -0.177 + 0.0025 * cos(a), SOCK, { around: 28 });
  return surfaces([{ ...tube, row: 6, tone: (a, v) => (SOCK[v][3] ? [0.08, 0.14, 0.27] : SOCK[v][2]) }]);
});
export const handGeo = (open = false) => cached(open ? 'applauding' : 'hand', () => meshSDF((x, y, z) => {
  let d = smin(smax(ellipsoid(x, y, z, 0, -0.04, 0.003, 0.029, 0.048, 0.043), (hypot(x, z) - 0.0262 - 24 * min(0, y) ** 2) * 0.8, 0.012), capsule(x, y, z, 0, 0.02, 0, 0, -0.02, 0, 0.0262, 0.0262), 0.008); // it leaves the wrist as wide as the arm is there and only then spreads, so on a bare arm there's no line between them, even when it's bent
  if (open) {
    // Loose fingers on a flat palm. The thumb stays outside the striking surface.
    for (let i = 0; i < 4; i++) {
      const f = -0.026 + i * 0.0185, end = [-0.112, -0.127, -0.133, -0.125][i];
      d = smin(d, capsule(x, y, z, 0, -0.071, f, 0.008, end, f * 1.32, 0.013, 0.0105), 0.007);
    }
    return smin(d, capsule(x, y, z, 0.002, -0.025, 0.03, 0.01, -0.075, 0.063, 0.0175, 0.0145), 0.018);
  }
  for (let i = 0; i < 4; i++) { const fz = -0.026 + i * 0.0185, l = i === 0 ? 0.008 : i === 3 ? 0.005 : 0; d = smin(d, capsule(x, y, z, 0, -0.07, fz, 0.004, -0.098 + l, fz * 0.96, 0.013, 0.012), 0.007); d = smin(d, capsule(x, y, z, 0.004, -0.098 + l, fz * 0.96, 0.028, -0.109 + l, fz * 0.91, 0.012, 0.0105), 0.005); }
  return smin(d, capsule(x, y, z, 0.002, -0.025, 0.03, 0.018, -0.061, 0.057, 0.0175, 0.0145), 0.018);
}, [-0.05, -0.16, -0.06, 0.05, 0.05, 0.09], 0.0075, null, { every: true }));
