// The man off the door sign. He's as plain as the pictogram he stepped out of: one smooth yellow figure with a ball for a head. But he has come straight
// from the office, so there's a collar, a good pair of shoes, and a tie that he keeps over his shoulder, as you do.
import { BufferAttribute } from 'three';
import { cached, meshSDF, paint, reshape, ellipsoid, capsule, box, smin, smax } from '../core/sdf.js';
import { surfaces, sheet, upto, mix, sm, bump, unit } from '../core/cloth.js';
import { out, collar } from './tailor.js';
import { RIG, BONES as B, SP, HJ, SHY, weigh, legWeights } from './body.js';

const { sin, cos, abs, max, min, sqrt, PI } = Math, hypot = (x, y, z = 0) => sqrt(x * x + y * y + z * z);
export const HERO_W = 0.212; // from the middle of him to his shoulder joints
const WHITE = () => [1, 1, 1], SA = sin(RIG.arm), CA = cos(RIG.arm), SL = sin(RIG.leg), CL = cos(RIG.leg);

// ------------------------------------------------------------------- body
// Three shapes make his chest: how each is placed and how big it is. The shader has the same three, below.
const CHEST = [[0, 0.2, -0.004], [0.164, 0.225, 0.112], 0.108], BELLY = [[0, 0.055, 0.022], [0.17, 0.2, 0.142]], YOKE = [[0, 0.385, -0.004], [0.142, 0.377, -0.002], 0.072, 0.066]; // all but straight across the shoulders, like the sign
/** Chest, shoulders and belly, measured from the bottom of the spine. */
const torso = (x, y, z) => smin(smin(box(x, y, z, ...CHEST[0], ...CHEST[1], CHEST[2]), ellipsoid(x, y, z, ...BELLY[0], ...BELLY[1]), 0.09), capsule(abs(x), y, z, ...YOKE[0], ...YOKE[1], YOKE[2], YOKE[3]), 0.05);
/** The same, with the round top that stops his collar being an open pipe. */
export const trunk = (x, y, z) => smin(torso(x, y, z), ellipsoid(x, y, z, 0, 0.428, -0.004, 0.0645, 0.044, 0.0645), 0.016);
const seat = (x, y, z) => ellipsoid(x, y, z, 0, 0.79, -0.014, 0.168, 0.138, 0.134); // all one round, as on the sign: anything more and he looks as if he forgot his trousers
const KNEE = [RIG.hipX + RIG.thigh * SL, HJ - RIG.thigh * CL], ANKLE = [RIG.hipX + 0.72 * SL, HJ - 0.72 * CL], END = 0.735, legs = (x, y, z) => { // they narrow all the way down, into his shoes, and are a little deeper there than they're wide, like the hole they go into
  const ax = abs(x), K = KNEE, A = ANKLE; return smin(capsule(ax, y, z, RIG.hipX - 0.004, HJ - 0.01, 0, K[0], K[1], 0.002, 0.089, 0.076), capsule(ax, y, z * (1 - 0.17 * sm(0.36, 0.12, y)), K[0], K[1], 0.002, A[0], A[1], -0.004, 0.076, 0.0455), 0.03);
};
const whole = (x, y, z) => smin(smin(trunk(x, y - SP, z), seat(x, y, z), 0.07), legs(x, y, z), 0.05), cut = (d, y) => smax(d, (HJ - y) / CL - END, 0.006);
const carried = (x, y) => { // hips below the waist, chest above it
  const h = sm(0.97, 0.82, y), low = legWeights(x, y, true, 0.45); // down in his shoe it goes the way the shoe goes. He folds at the hip over a long way, with no cloth to hide a crease
  return h === 1 ? low : [[B.spine, 1 - h], ...low.map(([b, w]) => [b, w * h])];
};
/** All of him but his head, arms and shoes. */
export const heroGeo = () => cached('hero-body', () => {
  const f = (x, y, z) => cut(whole(x, y, z), y), up = (x, y, z) => trunk(x, y - SP, z), hips = (x, y, z) => smin(up(x, y, z), seat(x, y, z), 0.07), leg = (x, y, z) => cut(legs(x, y, z), y);
  f.near = (x, y, z, r) => { const t = up(x, y, z), s = seat(x, y, z), l = legs(x, y, z), h = smin(t, s, 0.07), clear = 0.07 + 2.6 * r; return [cut(smin(h, l, 0.05), y), h - l > clear ? leg : l - h > clear && y > 0.5 ? (s - t > clear ? up : hips) : f]; };
  const shade = (x, y, z) => {
    const ankle = sm(0.3, 0.09, y), seam = sm(0.372, 0.432, y - SP) * bump(hypot(x, z + 0.004) - 0.07, 0.016);
    return dusk(0.1 * ankle + 0.55 * seam);
  };
  return limb(weigh(paint(meshSDF(f, [-0.27, 0.045, -0.2, 0.27, 1.42, 0.22], 0.0125, null, { every: true }), shade), carried), () => 0);
});
/** Which arm each point belongs to: nought for the rest of him, below it for his left and above it for his right, and one more than how many metres down the arm it is. */
const limb = (geo, of) => { const p = geo.attributes.position; return geo.setAttribute('limb', new BufferAttribute(Float32Array.from({ length: p.count }, (_, i) => of(p.getX(i), p.getY(i))), 1)); };
const ELBOW = 0.058, WRIST = 0.034, ARM = RIG.upper + 0.205, THICK = (() => { // an easy curve through how thick his arm is at the shoulder, elbow and wrist: what it is at the start, and what to add for every metre and square metre
  const U = RIG.upper, s = 0.0675 / (U * ARM), e = ELBOW / (U * (U - ARM)), w = WRIST / (ARM * (ARM - U)); return [s * U * ARM, -s * (U + ARM) - e * ARM - w * U, s + e + w];
})();
/** How thick it is so far down. It stops narrowing just before the wrist and the hand takes over from there, so that no line shows between them. */
const thick = (t) => THICK[0] + t * (THICK[1] + t * THICK[2]) - 10 * (THICK[1] + 2 * THICK[2] * ARM) * max(0, t - ARM + 0.05) ** 2, CUFF = thick(ARM);
/** How many small joints share out the bend of each of his elbows. In the skeleton they come after everybody's bones, his left arm's first. */
export const FOLDS = 5;
/** The bend of each of his wrists is shared out as well, over the last stretch of his arm: how far each of these joints goes along with the hand, and how far above it it sits. The last goes all the way, so his arm and his hand meet as one surface, whichever way he holds it. They come after the folds. */
const LAST = 0.075; export const CUFFS = [0.25, 0.5, 0.75, 1].map((k) => [k, LAST * (1 - Math.acos(1 - 2 * k) / PI)]);
/** Where a hand comes out of the rounded end of an arm the two face different ways, which would show as the edge of a glove. So there they both face straight out from the arm. `at(x, y)` gives the wrist, the way the arm goes and how much of this a point gets. */
const squareTo = (nor, pos, at) => { for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), [a, b, u, v, k] = at(x, y); if (!k) continue; const t = (x - a) * u + (y - b) * v, o = unit([x - a - t * u, y - b - t * v, z]), n = unit([mix(nor.getX(i), o[0], k), mix(nor.getY(i), o[1], k), mix(nor.getZ(i), o[2], k)]); nor.setXYZ(i, ...n); } };
/** Each of his arms is one smooth tube, from a ball at the shoulder to another at the wrist, and bends like a hose: every ring of it near the elbow turns by its own share of the way, so it stays as round as it was, however far he bends it. Where it meets his chest is up to MELT. */
export const heroArms = () => cached('hero-arms', () => {
  const U = RIG.upper, along = (x, y) => (abs(x) - HERO_W) * SA + (SHY - y) * CA;
  const rows = [...upto(10).slice(0, -1), ...[...upto(11, 0, U - 0.075), ...upto(18, U - 0.065, U + 0.065), ...upto(9, U + 0.085, ARM)].map((t) => 1 + t / ARM), ...upto(7, 2, 3).slice(1)]; // the ball at the shoulder, the arm, and the ball at the wrist
  const arm = (s) => ({ us: upto(32, 0, 2 * PI), vs: rows, core: (p) => { const t = along(p[0], p[1]); return [s * (HERO_W + t * SA), SHY - t * CA, 0]; }, at: (a, v) => {
    const t = min(1, max(0, v - 1)) * ARM, q = ((v < 1 ? v - 1 : max(0, v - 2)) * PI) / 2, w = thick(t), l = t + w * sin(q), o = w * cos(q) * sin(a); return [s * (HERO_W + l * SA) + o * CA, SHY - l * CA + s * o * SA, w * cos(q) * cos(a)];
  } });
  const tubes = surfaces([arm(-1), arm(1)], { every: true }); squareTo(tubes.attributes.normal, tubes.attributes.position, (x, y) => { const s = Math.sign(x); return [s * (HERO_W + ARM * SA), SHY - ARM * CA, s * SA, -CA, along(x, y) > ARM ? 1 : 0]; });
  return limb(weigh(tubes, (x, y) => {
    const left = ARM - along(x, y); if (left < LAST) { const c = (0.5 - 0.5 * cos(PI * min(1, 1 - left / LAST))) * CUFFS.length, i = min(CUFFS.length - 1, Math.floor(c)), joint = (k) => (k ? Object.keys(B).length + 2 * FOLDS + (x > 0 ? CUFFS.length : 0) + k - 1 : x > 0 ? B.rel : B.lel); return [[joint(i), 1 + i - c], [joint(i + 1), c - i]]; }
    const e = sm(-0.06, 0.06, along(x, y) - U) * (FOLDS + 1), i = min(FOLDS, Math.floor(e)), R = x > 0, joint = (k) => (k === 0 ? (R ? B.rsh : B.lsh) : k > FOLDS ? (R ? B.rel : B.lel) : Object.keys(B).length + (R ? FOLDS : 0) + k - 1);
    return [[joint(i), 1 + i - e], [joint(i + 1), e - i]];
  }), (x, y) => Math.sign(x) * (1 + max(0, along(x, y))));
});
const V = (v) => `vec3(${v.map((n) => n.toFixed(5)).join()})`, N = (n) => n.toFixed(6);
/**
 * His arms and his chest are separate, so that nothing puckers when he moves, but he looks as if he were moulded in one. Wherever the two come near each other at the shoulder, every point
 * of both is moved out, whatever he's doing, to where the surface would be if one had been melted into the other, and faces the way it would. So they meet along no line at all. Further down
 * the arm it stops, or his arms would be webbed. Which way it faces is worked out again for every pixel, or the two sets of triangles would show through each other as teeth along the crease.
 * In order: what both shaders need, what goes at the top of a vertex shader, what goes in it once the bones have had their say, and the two pieces for the pixels.
 */
const SHARED = `
  uniform vec3 uJoint[2], uLimb[2]; // where his arms start and which way they go, from his spine
  float melted(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
  float torso(vec3 p) {
    vec3 q = abs(p - ${V(CHEST[0])}) - ${V(CHEST[1])} + ${N(CHEST[2])}, e = p - ${V(BELLY[0])}, a = vec3(abs(p.x), p.yz) - ${V(YOKE[0])}, b = ${V(YOKE[1].map((v, i) => v - YOKE[0][i]))};
    float k0 = length(e / ${V(BELLY[1])}), k1 = max(length(e / ${V(BELLY[1].map((r) => r * r))}), 1e-4), h = clamp(dot(a, b) / dot(b, b), 0.0, 1.0);
    return melted(melted(length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - ${N(CHEST[2])}, k0 * (k0 - 1.0) / k1, 0.09), length(a - b * h) - mix(${N(YOKE[2])}, ${N(YOKE[3])}, h), 0.05);
  }
  float arm(vec3 p, int i, out float t) { p -= uJoint[i]; t = max(0.0, dot(p, uLimb[i])); return length(p - uLimb[i] * t) - (${N(THICK[0])} + t * (${N(THICK[1])} + t * ${N(THICK[2])})); }
  // How far a point is from the two of them melted together, given what each was where this piece of skin started out: zero is the skin itself.
  float both(vec3 p, int i, vec2 from) { float t, a = arm(p, i, t); return melted(torso(p) - from.x, a - from.y, max(0.001, 0.09 * (1.0 - smoothstep(0.0, 0.15, t)))); }
  vec4 slope(vec3 p, int i, vec2 from) { const vec2 e = vec2(0.002, -0.002); float a = both(p + e.xyy, i, from), b = both(p + e.yyx, i, from), c = both(p + e.yxy, i, from), d = both(p + e.xxx, i, from); return vec4((e.xyy * a + e.yyx * b + e.yxy * c + e.xxx * d) / 1.6e-5, (a + b + c + d) * 0.25); } // the gradient, and the distance
  varying vec4 vMeld; varying vec3 vFrom; varying mat3 vBack;`;
export const MELT = [`
  uniform mat4 uSpine, uChest; attribute float limb; // from his spine to him and back
  ${SHARED}`, `
  #ifdef USE_SKINNING
  {
    vec3 p = (uChest * vec4(transformed, 1.0)).xyz, q = p, out_ = vec3(0.0); int side = (limb == 0.0 ? p.x : limb) > 0.0 ? 1 : 0; float t, a = arm(p, side, t), b = torso(p), far = limb == 0.0 ? a : b, k = 0.09 * (1.0 - smoothstep(0.0, 0.15, t)) * (1.0 - smoothstep(1.17, 1.23, abs(limb))); /* not his forearm, which comes just as near when he bends his arm */ vec2 from = limb == 0.0 ? vec2(b, 0.0) : vec2(0.0, a);
    if (k > 0.002 && far < k && far > -k) {
      for (int i = 0; i < 3; i++) { vec4 g = slope(q, side, from); q -= g.xyz * g.w / max(dot(g.xyz, g.xyz), 0.2); out_ = g.xyz; }
      q = mix(p, q, smoothstep(-0.95 * k, -0.6 * k, far)); transformed = (uSpine * vec4(q, 1.0)).xyz; // what's well inside the other one stays there
    }
    vMeld = vec4(q, (1.0 - smoothstep(0.17, 0.21, limb == 0.0 ? distance(p, uJoint[side]) : abs(limb) - 1.0)) * (1.0 - smoothstep(0.0015, 0.005, abs(from.x)))); vFrom = vec3(from, float(side)); vBack = normalMatrix * mat3(uSpine);
    if (dot(out_, out_) > 0.0) transformedNormal = normalize(mix(transformedNormal, normalize(vBack * out_), vMeld.w)); // arm and chest look for a shadow from the same spot, or a soft one comes out scratched where they lie over each other
  }
  #else
  vMeld = vec4(0.0); vFrom = vec3(0.0); vBack = mat3(1.0); // his hands, which are too far off
  #endif`, SHARED, `
  if (vMeld.w > 0.001) { normal = normalize(mix(normal, normalize(vBack * slope(vMeld.xyz, vFrom.z > 0.5 ? 1 : 0, vFrom.xy).xyz), vMeld.w)); nonPerturbedNormal = normal; }`];

// ------------------------------------------------------------------ hands
const spread = (x, y, z) => (hypot(x, z) - CUFF + 0.009 - 22 * min(0, y) ** 2) * 0.8; // a hand leaves the wrist as wide as the arm is there, and only then spreads, so there's no line between them
const KNUCKLE = 0.086, FINGERS = [[-0.0355, 0.082, -0.27], [0, 0.099, -0.02], [0.0355, 0.091, 0.22]]; // where each starts across the palm, how long it is, and how far it leans away
const THUMB = [[-0.006, -0.026, 0.02], [-0.012, -0.063, 0.068], [-0.02, -0.1, 0.09]]; // its root, its joint and its tip
const palm = (x, y, z) => { // three bones fan out from the wrist, each with a knuckle at the end of it, and there's a pad below the thumb and another across from it
  let d = 1; for (const [c] of FINGERS) d = smin(d, smin(capsule(x, y, z, 0, -0.014, c * 0.4, 0.002, -KNUCKLE, c, 0.0255, 0.0205), hypot(x - 0.0095, y + KNUCKLE, z - c) - 0.0152, 0.01), 0.018);
  return smin(d, ellipsoid(x, y, z, -0.01, -0.05, -0.018, 0.0205, 0.034, 0.026), 0.012);
};
const fingers = (x, y, z) => { let d = 1; for (const [c, l, t] of FINGERS) { const Y = -KNUCKLE, m = c + t * 0.5 * l, e = c + t * l; d = min(d, smin(capsule(x, y, z, 0.002, Y, c, 0, Y - l * 0.5, m, 0.0196, 0.0184), capsule(x, y, z, 0, Y - l * 0.5, m, -0.01, Y - l, e, 0.0184, 0.0158), 0.005)); } return d; };
const thumb = (x, y, z) => smin(capsule(x, y, z, ...THUMB[0], ...THUMB[1], 0.0245, 0.0203), capsule(x, y, z, ...THUMB[1], ...THUMB[2], 0.0203, 0.0168), 0.006);
/** What light there is in a crease of him has been off yellow twice, so it goes orange before it goes dark. */
const dusk = (k) => [1 - 0.4 * k, 1 - 0.7 * k, 1 - 0.9 * k];
/** One hand with two poses. It's made open, with space between the fingers, so that the same surface can close without having to split at the tips. */
const openHand = () => paint(meshSDF((x, y, z) => smin(smax(smin(smin(palm(x, y, z), fingers(x, y, z), 0.011), thumb(x, y, z), 0.016), spread(x, y, z), 0.012), hypot(x, y + min(0.026, max(0, -y)), z) - mix(CUFF, 0.034, sm(0, 0.05, -y)), 0.012), [-0.06, -0.215, -0.095, 0.045, 0.05, 0.12], 0.0058, null, { every: true }), (x, y, z) => {
  const d = -y - KNUCKLE, c = z / (1 + 7 * max(0, d)); return dusk(0.7 * bump(abs(c + 0.001) - 0.0178, 0.0062) * bump(d - 0.008, 0.022) + 0.4 * bump(thumb(x, y, z) - min(palm(x, y, z), fingers(x, y, z)), 0.006) * sm(0.03, 0.05, -y) * sm(0.03, 0.045, z));
});
/** How far a finger has turned in, so far from the wrist: some of it at the knuckle, and the rest at its middle joint. */
const CURL = (d, z) => (1.42 + 0.24 * sm(0.03, -0.05, z)) * (0.42 * sm(0.066, 0.106, d) + 0.58 * sm(0.112, 0.162, d));
/** The open hand closed, `tight` times as far as when it's at rest, with the tip of the thumb taken to `to`. */
const shut = (open, tight, to) => {
  const root = THUMB[0], way = (p) => unit(p.map((q, i) => q - root[i])), u = way(THUMB[2]), v = way(to), turn = Math.acos(u[0] * v[0] + u[1] * v[1] + u[2] * v[2]), C = cos(turn), S = sin(turn);
  const axis = unit([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]);
  return reshape(open, (x, y, z) => {
    const d = -y, past = max(0, d - KNUCKLE), side = z - Math.sign(z) * 0.23 * past * sm(0.009, 0.026, abs(z) / (1 + 7 * past)); // the fingers come together as they close
    let X = 0, Y = y; if (d > 0.06) { const n = 14, h = (d - 0.06) / n; Y = -0.06; for (let i = 0; i < n; i++) { const a = tight * CURL(0.06 + (i + 0.5) * h, z); X -= sin(a) * h; Y -= cos(a) * h; } }
    const a = tight * CURL(d, z), finger = [X + x * cos(a), Y - x * sin(a), side];
    const p = [x - root[0], y - root[1], z - root[2]], own = sm(-0.008, 0.012, min(palm(x, y, z), fingers(x, y, z)) - thumb(x, y, z)) * sm(0, 0.05, hypot(...p)); if (own < 1e-3) return finger;
    const k = (axis[0] * p[0] + axis[1] * p[1] + axis[2] * p[2]) * (1 - C), w = [axis[1] * p[2] - axis[2] * p[1], axis[2] * p[0] - axis[0] * p[2], axis[0] * p[1] - axis[1] * p[0]];
    return finger.map((q, i) => mix(q, root[i] + p[i] * C + w[i] * S + axis[i] * k, own));
  }, 0.001);
};
/** His hand at rest, half closed. It has two more shapes to go to: open, and a fist with the thumb up. */
export const heroHand = () => cached('hero-hand', () => {
  const open = openHand(), hand = shut(open, 1, [-0.05, -0.105, 0.058]), up = shut(open, 2.05, [-0.012, -0.05, 0.122]);
  hand.morphAttributes.position = [open.attributes.position, up.attributes.position];
  hand.morphAttributes.normal = [open.attributes.normal, up.attributes.normal];
  for (const n of [hand.attributes.normal, ...hand.morphAttributes.normal]) squareTo(n, hand.attributes.position, (x, y) => [0, 0, 0, -1, sm(-0.036, -0.012, y)]);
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
  return surfaces([leaf, inside], { every: true });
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
  [0.001, 0.41, 0.108], [0.002, 0.381, 0.122], [0.02, 0.36, 0.136], [0.052, 0.374, 0.135],
  [0.083, 0.414, 0.101], [0.104, 0.445, 0.06], [0.111, 0.462, 0.006],
  [0.111, 0.452, -0.047], [0.108, 0.419, -0.096], [0.103, 0.377, -0.111],
];
const LINK = 0.122, TAIL = 0.372, SHOULDER = 36, ASIDE = 0.2; // it comes off his shoulder facing a little outwards, the way the shoulder slopes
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
    const u = sin(a), w = (0.0405 - 0.0185 * v + 0.0022 * sin(PI * v)) * roll;
    const x = u * w + mix(-0.006, 0.002, v);
    const y = 0.464 - 0.069 * v - (0.0075 - 0.005 * v) * u * roll + 0.0016 * cos(a);
    const z = 0.084 + 0.028 * v + (0.0235 - 0.0065 * v) * cos(a) * roll;
    return [x, y, z];
  },
  yarn: (a, v) => [0.03 + (0.036 - 0.011 * v) * a, 0.004 + v * 0.067],
  tone: (a, v) => 0.98 - 0.24 * (1 - sm(0, 0.07, min(v, 1 - v))),
};

export const heroTie = () => cached('hero-tie', () => {
  const rows = LINE.map((_, i) => i), end = RUN.at(-1);
  const half = (s) => mix(0.0185, 0.0375, sm(0, 0.13, s)) * max(0.02, min(1, (end - s) / 0.042));
  const across = [-1, -0.91, -0.73, -0.42, -0.18, 0, 0.18, 0.42, 0.73, 0.91, 1];
  const blade = sheet(across, rows, (u, i) => {
    const c = LINE[i], a = LINE[max(0, i - 1)], b = LINE[min(LINE.length - 1, i + 1)];
    const t = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    const r = i / SHOULDER;
    const turn = sm(0.78, 1, r);
    const back = [sin(ASIDE), 0, -cos(ASIDE)], n = i >= SHOULDER ? back : grad(under, c).map((v, j) => mix(mix(j === 2 ? 1 : 0, v, sm(0.28, 0.54, r)), back[j], turn));
    const s = unit([t[1] * n[2] - t[2] * n[1], t[2] * n[0] - t[0] * n[2], t[0] * n[1] - t[1] * n[0]]);
    const w = u * half(RUN[i]), p = c.map((v, j) => v + s[j] * w);
    const crown = 0.0031 * (1 - u * u), pinch = bump(u, 0.34) * bump(i - 3, 3.9);
    p[2] += (0.006 * u - crown) * turn - max(0, r - 1) * 0.011;
    if (r >= 1) return p;
    p[2] += (crown - 0.006 * pinch) * sm(0.52, 0.27, r);
    const draped = settle(p, 0.0068 + crown);
    return p.map((v, j) => mix(v, draped[j], sm(0.32, 0.57, r) * sm(0.98, 0.765, r)));
  }, {
    thick: 0.0096, core: () => [0, 0.2, 0], every: true,
    tone: (u, i) => (1 - 0.37 * sm(5, 0, i)) * (1 - 0.08 * bump(abs(u) - 0.91, 0.05)),
  });
  const g = surfaces([blade, fourInHand], { every: true });
  const f = g.attributes.fab, p = g.attributes.position, skin = [], share = [], front = across.length * rows.length;
  for (let i = 0; i < f.count; i++) {
    // Cut on the bias. Keep the weave straight across the tie, even around
    // the turn where one edge travels much further than the other.
    const row = Math.floor(i / across.length) % rows.length;
    const x = i < blade.made.P.length / 3 ? across[i % across.length] * half(RUN[row]) : f.getX(i) - 0.03;
    const y = i < blade.made.P.length / 3 ? RUN[row] : f.getY(i);
    f.setXYZ(i, x * 6, y * 6, i >= front && i < 2 * front ? -1 : 1); // the back of it is lined
    const d = p.getZ(i) < -0.03 ? PEG[1] - p.getY(i) : -1;
    const e = sm(0, 0.02, d), a = sm(-0.045, 0.045, d - LINK), b = sm(-0.045, 0.045, d - 2 * LINK);
    skin.push(0, 1, 2, 3); share.push(1 - e, e * (1 - a), e * a * (1 - b), e * a * b);
  }
  const Attr = p.constructor;
  g.setAttribute('skinIndex', new Attr(new Uint16Array(skin), 4));
  g.setAttribute('skinWeight', new Attr(new Float32Array(share), 4));
  return g.translate(0, SP, 0);
});
