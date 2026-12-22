// Seamless bodies. Each garment is sculpted once in a relaxed A-pose, weighted
// to the rig, then bent by it, so sleeves and trousers have no joints to see.
import { BufferAttribute } from 'three';
import { meshSDF, cached, paint, ellipsoid, capsule, box as sBox, smin, smax } from '../core/sdf.js';

const { sin, cos, max, min, abs, hypot } = Math;
const sm = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bump = (x, w) => Math.exp(-((x / w) ** 2));

/** Joint layout, in metres. `arm` and `leg` are how far the limbs are swung out in the bind pose. */
export const RIG = { hip: 0.82, spine: 0.06, head: 0.5, shY: 0.375, upper: 0.25, hipX: 0.093, hipY: -0.03, thigh: 0.37, shin: 0.345, ankle: 0.075, arm: 0.85, leg: 0.07 };
const SP = RIG.hip + RIG.spine, SHY = SP + RIG.shY, HJ = RIG.hip + RIG.hipY, SA = sin(RIG.arm), CA = cos(RIG.arm), SL = sin(RIG.leg), CL = cos(RIG.leg);
export const BONES = { hips: 0, spine: 1, lsh: 2, lel: 3, rsh: 4, rel: 5, lhp: 6, lkn: 7, lft: 8, rhp: 9, rkn: 10, rft: 11 };
const B = BONES;

export const BUILD = { slim: [0.87, 0], mid: [1, 0], big: [1.21, 1] };
export const shoulderX = (torso, build) => 0.2 * BUILD[build][0] + (torso === 'puffer' ? 0.03 : torso === 'hoodie' || torso === 'jacket' ? 0.015 : 0);

// ---------------------------------------------------------------- weights
const armAt = (x, y, z, w) => {
  const ax = abs(x) - w, t = ax * SA + (SHY - y) * CA;
  return [t, hypot(ax - t * SA, y - SHY + t * CA, z)];
};
const armW = (t, q) => sm(0.16, 0.092 + 0.02 * sm(0.2, 0.4, t), q) * sm(-0.055, 0.1, t);
const put = (out, list) => { // strongest four, normalised
  list = list.filter(([, w]) => w > 0.004).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const s = list.reduce((a, [, w]) => a + w, 0) || 1;
  for (let i = 0; i < 4; i++) { out.i.push(list[i]?.[0] ?? 0); out.w.push(list[i] ? list[i][1] / s : 0); }
};
const upperWeights = (w) => (x, y, z) => {
  const [t, q] = armAt(x, y, z, w), a = armW(t, q), e = sm(-0.05, 0.05, t - RIG.upper), h = (1 - a) * sm(0.95, 0.8, y), R = x > 0;
  return [[B.spine, 1 - a - h], [B.hips, h], [R ? B.rsh : B.lsh, a * (1 - e)], [R ? B.rel : B.lel, a * e]];
};
const legWeights = (x, y, foot, seam = 0.9) => {
  const t = (HJ - y) / CL, mid = (1 - sm(0.0, 0.065, abs(x))) * sm(0.24, 0.1, t), g = sm(-0.02, 0.11, t) * (1 - seam * mid), // the seam between the legs stays with the hips
    k = sm(-0.075, 0.075, t - RIG.thigh), f = foot ? sm(0.155, 0.084, y) : 0, r = sm(-0.028, 0.028, x), out = [[B.hips, 1 - g]];
  for (const [s, hp, kn, ft] of [[1 - r, B.lhp, B.lkn, B.lft], [r, B.rhp, B.rkn, B.rft]]) if (s > 0.01) out.push([hp, g * s * (1 - k)], [kn, g * s * k * (1 - f)], [ft, g * s * k * f]);
  return out;
};

/** Adds skinning, plus (for cloth) the position each point would have with arms hanging, which is where fabric is mapped from. */
function weigh(geo, weights, shoulder = null) {
  const p = geo.attributes.position, out = { i: [], w: [] }, fab = shoulder === null ? null : new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i); put(out, weights(x, y, z));
    if (fab) { // measured round the body rather than straight through it, so stripes don't smear at the sides
      const [t, q] = armAt(x, y, z, shoulder), a = armW(t, q), s = Math.sign(x) || 1, lat = (abs(x) - shoulder - t * SA) * CA + (y - SHY + t * CA) * SA;
      const round = 0.172 * Math.atan2(x / 0.19, abs(z) / 0.125 + 1e-4), sleeve = shoulder + 0.04 * Math.atan2(lat, abs(z) + 1e-4);
      fab[i * 3] = round + (s * sleeve - round) * a; fab[i * 3 + 1] = y + (SHY - t - y) * a - SP; fab[i * 3 + 2] = z;
    }
  }
  geo.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(out.i), 4)); geo.setAttribute('skinWeight', new BufferAttribute(new Float32Array(out.w), 4));
  if (fab) geo.setAttribute('fab', new BufferAttribute(fab, 3));
  return geo;
}

// Bake folds and contact shadows into the cloth in bind space so they
// stay attached to the garment as it bends, including on untextured tops.
function shade(geo, value) {
  return paint(geo, (x, y, z) => {
    const v = value(x, y, z);
    return [v, v, v];
  });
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
const covered = (d, x, y, z, b, k) => smin(d, seatD(x, y + RIG.spine, z, b) - k, 0.05);
// soft creases running around the waist
const creases = (x, y, z, k = 0.003) => k * sin(y * 78 + sin(x * 14) * 1.6 + z * 12) * bump(y - 0.05, 0.1);

const TORSO = {
  tee: (b) => (x, y, z) => smax(covered(torsoD(x, y, z, b, 0.009), x, y, z, b, 0.023) - creases(x, y, z), -(y + 0.115 + sin(x * 22) * 0.004), 0.02),
  shirt: (b) => (x, y, z) => smax(torsoD(x, y, z, b, 0.007 + 0.018 * max(0, 1 - abs(y - 0.012) / 0.085)) - creases(x, y, z, 0.0035), -(y + 0.04), 0.016),
  jacket: (b) => (x, y, z) => {
    let d = torsoD(x, y, z, b, 0.02);
    d = smin(d, sBox(x, y, z, 0, -0.13, 0, 0.165 * b[0] + 0.018 - y * 0.06, 0.23, 0.12 * b[0] + 0.018 - y * 0.04, 0.09), 0.08); // the skirt hangs straight to its hem, which is cut below
    d = covered(d, x, y, z, b, 0.02) - creases(x, y, z, 0.002);
    d = smax(d, -(y + 0.2), 0.022);
    return smax(d, -sBox(x, y, z, 0, -0.18, -0.2, 0.005, 0.11, 0.12, 0.004), 0.008);
  },
  hoodie: (b) => (x, y, z) => {
    let d = covered(torsoD(x, y, z, b, 0.024), x, y, z, b, 0.014) - creases(x, y, z, 0.004);
    d = smin(d, smax(ellipsoid(x, y, z, 0, 0.42, -0.1, 0.135, 0.125, 0.09), -ellipsoid(x, y, z, 0, 0.505, -0.045, 0.092, 0.1, 0.078), 0.02), 0.03);
    const rib = 0.0016 * sin(Math.atan2(x, z) * 60) * sm(-0.06, -0.08, y);
    d = smin(d, sBox(x, y, z, 0, -0.085, 0, 0.172 * b[0] + 0.012, 0.034, 0.135 * b[0] + 0.012, 0.03), 0.02) + rib;
    return smax(d, -(y + 0.12), 0.015);
  },
  puffer: (b) => (x, y, z) => smax(covered(torsoD(x, y, z, b, 0.034), x, y, z, b, 0.012) - 0.016 * abs(sin((y + 0.02) * 34)), -(y + 0.115), 0.026),
};
// How softly cuffs and hems are cut. The mesh can't follow an edge much sharper than its own cells, and leaves it ragged.
const HEM = 0.02;
const SLEEVE = { tee: [0.073, 0.059, 0.05], shirt: [0.071, 0.062, 0.051], jacket: [0.079, 0.069, 0.058], hoodie: [0.088, 0.078, 0.061], puffer: [0.092, 0.078, 0.064] };

const armPoint = (w, t) => [w + t * SA, SHY - t * CA];
export const topGeo = (kind, build, short) => cached(`top-${kind}-${build}-${short ? 1 : 0}`, () => {
  const body = TORSO[kind](BUILD[build]), w = shoulderX(kind, build), [r0, r1, r2] = SLEEVE[kind], E = armPoint(w, RIG.upper), W = armPoint(w, 0.455);
  const f = (x, y, z) => {
    const ax = abs(x), ly = y - SP; let d = body(x, ly, z);
    const t = (ax - w) * SA + (SHY - y) * CA;
    let a = smin(capsule(ax, y, z, w, SHY, 0, E[0], E[1], 0, r0, r1), capsule(ax, y, z, E[0], E[1], 0, W[0], W[1], 0, r1, r2), 0.02);
    if (short) a = smax(a - sm(0.05, 0.17, t) * 0.014 - 0.006 * sm(0.134, 0.146, t), t - 0.17, HEM);
    else {
      a -= kind === 'puffer' ? 0.011 * abs(sin(t * 34)) : 0.0032 * sin(t * 120 + z * 22) * (bump(t - RIG.upper, 0.055) + 0.45 * bump(t - 0.42, 0.04));
      const ribbed = kind === 'hoodie' || kind === 'puffer';
      a -= (ribbed ? 0.014 : 0.006) * bump(t - 0.388, 0.027);
      a = smax(a + (ribbed ? 0.007 : -0.006) * sm(0.4, 0.42, t), t - 0.462, HEM);
    }
    return smin(d, a, kind === 'puffer' ? 0.03 : 0.055);
  };
  const geo = weigh(meshSDF(f, [-0.68, 0.65, -0.31, 0.68, 1.45, 0.31], 0.0155), upperWeights(w), w);
  return shade(geo, (x, y, z) => {
    const [t, q] = armAt(x, y, z, w), sleeve = armW(t, q);
    const cuff = sm(short ? 0.135 : 0.405, short ? 0.146 : 0.416, t);
    const pit = bump(q - 0.086, 0.056) * bump(t - 0.11, 0.125) * sm(SHY, SHY - 0.14, y);
    const neck = bump(x, 0.145) * sm(1.2, 1.38, y);
    const hem = sm(0.9, 0.73, y) * (kind === 'jacket' ? 0.13 : 0.26);
    return (1 - 0.31 * pit - 0.34 * neck - 0.24 * cuff * sleeve) * (1 - hem);
  });
});
/** Folded collar; worn by shirts and jackets. */
export const collarGeo = () => cached('collar', () => meshSDF((x, y, z) => {
  const r = hypot(x, (z + 0.008) * 1.02), yy = y - 0.492 + z * 0.16, d = smax(abs(r - 0.088 + yy * 0.42) - 0.0075, abs(yy) - 0.03, 0.005);
  const point = smax(abs(r - 0.098 + yy * 0.3) - 0.0075, max(abs(abs(x) - 0.036) - 0.024 + (0.47 - y) * 0.45, abs(y - 0.462) - 0.026, -z), 0.005); // the two points at the front
  return smin(smax(d, -capsule(x, y, z, 0, 0.45, 0.07, 0, 0.55, 0.13, 0.004, 0.034), 0.006), point, 0.006);
}, [-0.14, 0.42, -0.14, 0.14, 0.55, 0.15], 0.0062));
export const tieGeo = (build) => cached(`tie-${build}`, () => meshSDF((x, y, z) => {
  const w = 0.016 + 0.018 * sm(0.42, 0.12, y) - 0.034 * sm(0.07, 0.03, y), d = smax(smax(abs(torsoD(x, y, z, BUILD[build], 0.0135)) - 0.0075, abs(x) - w, 0.006), max(y - 0.445, 0.03 - y, -z), 0.004);
  return smin(d, smax(ellipsoid(x, y, z, 0, 0.452, 0.092, 0.021, 0.02, 0.016), -z, 0.004), 0.004);
}, [-0.06, 0.01, 0.0, 0.06, 0.49, 0.3], 0.0058));

const trousersD = (b, shorts) => {
  const K = [RIG.hipX + RIG.thigh * SL, HJ - RIG.thigh * CL], A = [RIG.hipX + 0.7 * SL, HJ - 0.7 * CL];
  return (x, y, z) => {
    const ax = abs(x), t = (HJ - y) / CL, d = seatD(x, y - RIG.hip, z, b);
    let l = shorts ? capsule(ax, y, z, RIG.hipX, HJ - 0.02, 0, K[0], K[1], 0, 0.094 * b[0], 0.096) : smin(capsule(ax, y, z, RIG.hipX, HJ - 0.02, 0, K[0], K[1], 0, 0.098 * b[0], 0.076), capsule(ax, y, z, K[0], K[1], 0, A[0], A[1], 0.002, 0.076, 0.06), 0.02);
    if (!shorts) l -= 0.0022 * sin(t * 88 + ax * 46 + z * 30) * bump(t - 0.37, 0.06) + 0.0042 * sin(t * 92 + z * 34 + ax * 20) * bump(t - 0.655, 0.045) + 0.008 * sm(0.61, 0.65, t);
    l = smax(l, t - (shorts ? 0.3 : 0.689), HEM);
    return smax(smin(d, l, 0.07), y - 0.9, 0.02);
  };
};
export const trousersGeo = (build, shorts) => cached(`legs-${build}-${shorts ? 1 : 0}`, () => {
  const b = BUILD[build], f = trousersD(b, shorts), geo = weigh(meshSDF(f, [-0.28, 0.05, -0.22, 0.28, 0.95, 0.22], 0.0155), (x, y) => legWeights(x, y, false));
  const fab = geo.attributes.position.clone();
  for (let i = 0; i < fab.count; i++) fab.setXYZ(i, fab.getX(i) / b[0], fab.getY(i) - 0.415, fab.getZ(i));
  geo.setAttribute('fab', fab);
  return shade(geo, (x, y) => {
    const fold = shorts ? 0.52 : 0.126;
    return 1 - 0.3 * sm(0.7, 0.87, y) - 0.22 * sm(fold + 0.01, fold, y) - 0.26 * bump(x, 0.064);
  });
});
/** A belt around the trousers just below the waist, with a buckle. */
export const beltGeo = (build) => cached(`belt-${build}`, () => {
  const f = trousersD(BUILD[build], false);
  return meshSDF((x, y, z) => {
    const d = f(x, y + SP, z), h = abs(y + 0.056), strap = smax(abs(d - 0.004) - 0.009, h - 0.021, 0.008); if (z < 0) return strap;
    const ax = abs(x), plate = smax(smax(abs(d - 0.01) - 0.01, max(ax - 0.035, h - 0.028), 0.006), -max(ax - 0.02, h - 0.014), 0.005);
    return smin(strap, plate, 0.003);
  }, [-0.3, -0.105, -0.28, 0.3, -0.005, 0.3], 0.0085);
});
export const neckGeo = () => cached('neck', () => meshSDF((x, y, z) => capsule(x, y, z, 0, 0.36, -0.008, 0, 0.56, -0.008, 0.066, 0.06), [-0.1, 0.3, -0.1, 0.1, 0.6, 0.1], 0.0135));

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
export const handGeo = () => cached('hand', () => meshSDF((x, y, z) => {
  let d = smin(ellipsoid(x, y, z, 0, -0.04, 0.003, 0.029, 0.048, 0.043), capsule(x, y, z, 0, 0.02, 0, 0, -0.02, 0, 0.022, 0.026), 0.02);
  for (let i = 0; i < 4; i++) { const fz = -0.026 + i * 0.0185, l = i === 0 ? 0.008 : i === 3 ? 0.005 : 0; d = smin(d, capsule(x, y, z, 0, -0.07, fz, 0.004, -0.098 + l, fz * 0.96, 0.013, 0.012), 0.007); d = smin(d, capsule(x, y, z, 0.004, -0.098 + l, fz * 0.96, 0.028, -0.109 + l, fz * 0.91, 0.012, 0.0105), 0.005); }
  return smin(d, capsule(x, y, z, 0.002, -0.022, 0.032, 0.018, -0.061, 0.057, 0.0175, 0.0145), 0.012);
}, [-0.05, -0.14, -0.06, 0.05, 0.05, 0.08], 0.0075));

// ------------------------------------------------------------ our yellow man
export const PLAYER_W = 0.215;
export const playerGeo = () => cached('player', () => {
  const w = PLAYER_W, W = armPoint(w, 0.44), at = (t) => [RIG.hipX + t * SL, HJ - t * CL], A = at(0.71);
  // Few shapes, each joined to the next with one wide blend, so that the gloss has nothing to catch on.
  const f = (x, y, z) => {
    const ax = abs(x), t = (ax - w) * SA + (SHY - y) * CA, lat = (ax - w - t * SA) * CA + (y - SHY + t * CA) * SA; // along his arm, and across it
    let d = smin(ellipsoid(x, y, z, 0, 1.13, 0, 0.192, 0.198, 0.135), ellipsoid(x, y, z, 0, 0.94, 0.017, 0.178, 0.186, 0.146), 0.096); // chest into belly, which stops short of his legs so that no fold of it shows when they cross
    d = smin(d, capsule(ax, y, z, 0, SHY - 0.004, 0, 0.128, SHY - 0.002, 0, 0.083, 0.081), 0.08); // one easy line across the shoulders
    let a = capsule(ax, y, z, w - 0.004, SHY - 0.024, 0, W[0], W[1], 0, 0.062, 0.05);
    a = smin(a, ellipsoid(lat, t, z, 0, 0.505, 0.003, 0.058, 0.081, 0.071), 0.022); // a mitt, flat to his side
    a = smin(a, capsule(lat, t, z, -0.01, 0.464, 0.054, -0.02, 0.493, 0.077, 0.03, 0.024), 0.013); // and its thumb
    d = smin(d, a, 0.075);
    let l = capsule(ax, y, z, RIG.hipX, HJ, 0, A[0], A[1], 0, 0.098, 0.06);
    l = smin(l, capsule(-ax, y, z, RIG.hipX, HJ, 0, A[0], A[1], 0, 0.098, 0.06), 0.012); // the other one: where they all but touch they are one piece, as a gap that thin can't be meshed
    l -= 0.007 * bump(y - 0.31, 0.093);
    // A broad toe and a short, flat contact patch, rolled up at each end.
    const boot = ellipsoid(ax, y, z, A[0], 0.058, 0.067, 0.087, 0.073, 0.153);
    l = smin(l, smax(boot, 0.002 - y, 0.023), 0.039);
    return smin(d, l, 0.045);
  };
  const up = upperWeights(w), weights = (x, y, z) => {
    if (y < HJ + 0.02 && abs(x) < 0.3) return legWeights(x, y, true, 0.25); // his thighs carry the seam along, or it would hang there in full view when they part
    const [t, q] = armAt(x, y, z, w), a = armW(t, q), h = (1 - a) * sm(1.0, 0.84, y);
    return up(x, y, z).filter(([b]) => b !== B.spine && b !== B.hips).concat([[B.spine, 1 - a - h], [B.hips, h]]);
  };
  const geo = weigh(meshSDF(f, [-0.7, -0.025, -0.19, 0.7, 1.38, 0.24], 0.0145), weights);
  // Warmer vinyl on the mitts, soles and underside of the body.
  return paint(geo, (x, h, z) => {
    const amber = sm(0.91, 0.01, h) * 0.07 + sm(0.13, 0.026, h) * 0.17
      + 0.17 * sm(0.486, 0.58, abs(x)) + 0.05 * sm(0.04, -0.15, z);
    return [1, 1 - amber, 1];
  });
});
