// Hats, made the way hats are: panels and a peak, a brim with a bound edge, a ribbon round the crown. Every part is a surface worked out from a formula, so
// a brim can be as thin as felt and a seam can be sharp. They're all worn a little back on the head: see character.js.
import { BufferGeometry, BufferAttribute } from 'three';
import { cached, hypot } from '../core/sdf.js';
import { surfaces, cord, stud, sm, mix, bump, upto, rnd, pw } from '../core/cloth.js';
import { signTexture, drawMan } from './kit.js';

const { sin, cos, max, min, abs, sqrt, sign, PI } = Math;
const ROUND = upto(72, 0, PI * 2);
/** A band round a crown whose outline is `rim(a)`, from y0 to y1, standing `o` off it, with its edges turned under. */
const ribbon = (rim, y0, y1, o, tone, us = ROUND) => ({ us, vs: [0, 0.03, 0.12, 0.5, 0.88, 0.97, 1], tone, at: (a, v) => { const [x, z] = rim(a), l = hypot(x, z), k = 1 + (o * min(1, min(v, 1 - v) * 9)) / l; return [x * k, mix(y0, y1, v), z * k]; } });

// -------------------------------------------------------------------- caps
const CAP = { x: 0.177, z: 0.188, y: 0.224, h: 0.156 };
const capAt = (a, v, o = 0) => { // round from the front; from the rim to the button
  const q = v * PI * 0.5, f = 0.5 + 0.5 * cos(a), p = mix(0.92, 0.6, f * f), r = max(0, cos(q)) ** p + o / 0.18, d = (((a * 3) / PI + 0.5) % 1 + 1) % 1 - 0.5, seam = bump((d * PI) / 3 * r, 0.016), puff = 0.0035 * cos(d * PI) * sin(q * 2);
  const k = r * (1 - 0.013 * seam * sm(0, 0.06, v)) + puff / 0.18; return [CAP.x * k * sin(a), CAP.y + CAP.h * pw(sin(q), 0.94) + o * sin(q), CAP.z * k * cos(a)];
};
const PANELS = Array.from({ length: 6 }, (_, k) => [0, 0.018, 0.04, 0.075, 0.2, 0.5236, 0.847, 0.972, 1.007, 1.029].map((o) => (k * PI) / 3 + o)).flat().concat(PI * 2);
const capYarn = (a, v) => [((((a * 3) / PI + 0.5) % 1 + 1) % 1 - 0.5) * (PI / 3) * 0.18 * cos(v * PI * 0.5), v * 0.25], FLAT = (u, v, [x, , z]) => [x, z]; // every panel is cut out on its own, and a brim in one piece
const capTone = (a, v) => { const d = abs((((a * 3) / PI + 0.5) % 1 + 1) % 1 - 0.5) * (PI / 3) * cos(v * PI * 0.5); return 1 - 0.36 * bump(d, 0.012) - 0.1 * bump(d - 0.036, 0.007) - 0.1 * sm(0.05, 0, v); };
const peak = (long, drop, bend, stitched, tone = 1) => {
  const from = (u) => { const a = u * 1.17; return [CAP.x * 0.985 * sin(a), CAP.y + 0.004, CAP.z * 0.985 * cos(a), a]; };
  const at = (side) => (u, w) => { const [x, y, z, a] = from(u), l = long * max(0, 1 - u * u) ** 0.6, dx = sin(a) * 0.38, dz = mix(cos(a), 1, 0.7), X = x + dx * l * w, Z = z + dz * l * w, t = 0.0032 * sqrt(max(0, 1 - w ** 6)) * sqrt(max(0, 1 - u ** 8)); return [X, y - drop * w * l * 8 - bend * X * X * (0.35 + 0.65 * w) + side * t - (stitched && side > 0 ? 0.0007 * [0.2, 0.36, 0.52, 0.68, 0.82, 0.93].reduce((s, q) => s + bump(w - q, 0.012), 0) : 0), Z]; };
  const rows = stitched ? [0, 0.1, ...[0.2, 0.36, 0.52, 0.68, 0.82, 0.93].flatMap((q) => [q - 0.026, q, q + 0.026]), 0.985, 1] : upto(9); const us = upto(30, -1, 1);
  return [{ us, vs: rows, at: at(1), flip: true, yarn: FLAT, tone: (u, w) => tone * (stitched ? 1 - 0.2 * [0.2, 0.36, 0.52, 0.68, 0.82, 0.93].reduce((s, q) => s + bump(w - q, 0.014), 0) : 1) }, { us, vs: upto(5), at: at(-1), yarn: FLAT, tone: () => tone * 0.62 }];
};
const turn = (part) => ({ ...part, at: (u, v) => { const [x, y, z] = part.at(u, v); return [-x, y, -z]; } });
const cap = (backwards) => { // with a gap at the back, and a strap across it
  const arch = (a) => 0.3 * sqrt(max(0, 1 - ((a - PI) / 0.44) ** 2)), at = (a, v) => capAt(a, mix(arch(a), 1, v)), us = [...PANELS.filter((a) => abs(a - PI) > 0.46), ...upto(18, PI - 0.445, PI + 0.445)].sort((a, b) => a - b);
  const parts = [{ us, vs: [0, 0.035, 0.08, 0.16, 0.26, 0.37, 0.48, 0.59, 0.7, 0.8, 0.89, 0.96, 1], at, yarn: capYarn, tone: (a, v) => capTone(a, mix(arch(a), 1, v)) - 0.16 * sm(0.045, 0.02, v) * sm(0.5, 0.42, abs(a - PI)) }, { us, vs: upto(3, 0, 0.3), at: (a, v) => { const [x, y, z] = capAt(a, mix(arch(a), 1, v)); return [x * 0.978, y, z * 0.978]; }, flip: true, tone: () => 0.4 }, ...peak(0.128, 0.022, 0.9, true), stud([0, CAP.y + CAP.h - 0.002, 0], [0, 1, 0], 0.0125, 0.0075, 0.86)];
  for (let k = 0; k < 6; k++) { const a = ((k + 0.5) * PI) / 3, p = capAt(a, 0.6), q = capAt(a, 0.6, 0.01); parts.push({ us: upto(12, 0, PI * 2), vs: upto(6, 0, PI * 2), tone: () => 0.74, at: (u, v) => { const n = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = hypot(...n), e = [cos(a), 0, -sin(a)], f = [(n[1] * e[2] - n[2] * e[1]) / l, (n[2] * e[0] - n[0] * e[2]) / l, (n[0] * e[1] - n[1] * e[0]) / l], R = 0.0058 + 0.0019 * cos(v), o = 0.0019 * sin(v); return [0, 1, 2].map((c) => p[c] + (e[c] * cos(u) + f[c] * sin(u)) * R + (n[c] / l) * o); } }); }
  parts.push(ribbon((a) => [capAt(a, 0)[0], capAt(a, 0)[2]], CAP.y + 0.001, CAP.y + 0.019, 0.002, () => 0.8, upto(16, PI - 0.52, PI + 0.52)), ...upto(5, PI - 0.2, PI + 0.2).map((a) => { const p = capAt(a, 0); return stud([p[0] * 1.012, CAP.y + 0.01, p[2] * 1.012], [p[0], 0, p[2]], 0.0036, 0.002, 0.45); }));
  return surfaces(backwards ? parts.map(turn) : parts);
};
/** The badge sewn to the front of it, wherever the front is. */
export const capBadge = (back) => cached(`cap-badge${back ? 1 : 0}`, () => { const at = (u, v) => { const x = (u - 0.5) * 2, y = (v - 0.5) * 2, k = 0.034, p = capAt((x * k) / CAP.z, 0.36 + (y * k) / 0.225, 0.0022); return back ? [-p[0], p[1], -p[2]] : p; }; return surfaces([{ us: upto(10), vs: upto(10), at, map: (u, v) => [u, v] }]); });
export const badgeTexture = (ink, on) => signTexture(`cap-badge${ink}${on}`, 128, 128, (c, w) => {
  c.fillStyle = on; c.beginPath(); c.arc(w / 2, w / 2, w * 0.47, 0, 7); c.fill(); c.strokeStyle = ink; c.lineWidth = w * 0.045; c.beginPath(); c.arc(w / 2, w / 2, w * 0.4, 0, 7); c.stroke(); drawMan(c, w / 2, w * 0.5, w * 0.56, ink);
  c.globalCompositeOperation = 'source-atop'; c.strokeStyle = 'rgba(0,0,0,.13)'; c.lineWidth = 1; for (let i = -w; i < w; i += 4) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + w, w); c.stroke(); } // thread
});

// ------------------------------------------------------------------ beanie
const beanie = () => {
  const RIBS = 34, us = upto(RIBS * 4, 0, PI * 2), rib = (a) => 1 - abs(cos((a * RIBS) / 2)) ** 1.6, X = 0.174, Z = 0.183;
  const crown = (a, v) => { const q = v * PI * 0.5, r = max(0, cos(q)) ** 0.8, k = r * (1 + 0.008 * sin(q * 2)) - (0.0042 * rib(a) * (0.35 + r * 0.65) * min(1, r * 6)) / 0.18; return [X * k * sin(a), 0.226 + 0.17 * pw(sin(q), 0.96), Z * k * cos(a) - 0.016 * v * v]; };
  // the turn-up: under the bottom edge, up the outside and over the top
  const FOLD = [[-0.002, 0.196], [0.003, 0.1875], [0.0095, 0.1865], [0.0145, 0.193], [0.0158, 0.206], [0.016, 0.222], [0.0154, 0.2375], [0.0125, 0.2455], [0.007, 0.2475], [0.001, 0.243]], fold = (a, v) => { const t = min(FOLD.length - 1.001, max(0, v)), i = Math.floor(t), f = t - i, o = mix(FOLD[i][0], FOLD[i + 1][0], f), y = mix(FOLD[i][1], FOLD[i + 1][1], f), k = o - 0.0036 * rib(a) * sm(0.004, 0.012, o); return [(X + k) * sin(a), y, (Z + k) * cos(a)]; };
  const ribs = (a, v = 0) => 1 - 0.3 * rib(a) * (1 - v * 0.5);
  const parts = [{ us, vs: upto(15, 0.04, 1), at: crown, tone: (a, v) => ribs(a, v) * mix(0.72, 1, sm(0.06, 0.2, v)) }, { us, vs: FOLD.map((_, i) => i), at: fold, tone: (a, v) => ribs(a) * (0.8 + 0.2 * sm(1, 4, v)) }];
  const M = [0, 0.424, -0.018], tufts = 230; parts.push({ us: upto(18, 0, PI * 2), vs: upto(10, 0, PI), tone: () => 0.6, at: (u, v) => [M[0] + 0.036 * sin(v) * sin(u), M[1] - 0.036 * cos(v), M[2] + 0.036 * sin(v) * cos(u)] });
  const g = surfaces(parts), pos = [...g.attributes.position.array], nor = [...g.attributes.normal.array], col = [...g.attributes.color.array], uv = [...g.attributes.uv.array], fab = [...g.attributes.fab.array], idx = [...g.index.array]; let n = pos.length / 3; // and a ball of cut yarn, each end of it lit as if it were part of the ball
  for (let i = 0; i < tufts; i++) { const y = 1 - ((i + 0.5) / tufts) * 2, q = sqrt(1 - y * y), t = i * 2.39996, d = [cos(t) * q, y, sin(t) * q].map((e, k) => e + (rnd(i * 3 + k) - 0.5) * 0.35), l = hypot(...d), o = d.map((e) => e / l), long = 0.05 + 0.009 * rnd(i + 7), a = abs(o[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], e1 = [a[1] * o[2] - a[2] * o[1], a[2] * o[0] - a[0] * o[2], a[0] * o[1] - a[1] * o[0]], m = hypot(...e1), e2 = [(o[1] * e1[2] - o[2] * e1[1]) / m, (o[2] * e1[0] - o[0] * e1[2]) / m, (o[0] * e1[1] - o[1] * e1[0]) / m];
    for (const [r, h, tone] of [[0.0062, 0.03, 0.55], [0.0052, long, 1.02 + 0.12 * rnd(i)], [0, long + 0.002, 1.08]]) for (let k = 0; k < 4; k++) { const w = (k * PI) / 2; for (let c = 0; c < 3; c++) { pos.push(M[c] + o[c] * h + ((e1[c] / m) * cos(w) + e2[c] * sin(w)) * r); nor.push(o[c] * 0.8 + ((e1[c] / m) * cos(w) + e2[c] * sin(w)) * 0.45); col.push(tone); fab.push(0); } uv.push(0, 0); }
    for (let j = 0; j < 2; j++) for (let k = 0; k < 4; k++) { const A = n + j * 4 + k, B = n + j * 4 + ((k + 1) % 4); idx.push(A, B, A + 4, B, B + 4, A + 4); } n += 12; }
  const out = new BufferGeometry(); for (const [k, a, s] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3], ['fab', fab, 3]]) out.setAttribute(k, new BufferAttribute(new Float32Array(a), s)); out.setIndex(idx); out.computeBoundingSphere(); return out;
};

// ------------------------------------------------------------------- brims
/** A brim from an inner to an outer oval, bent by `lift(x, z)`, as thin as felt, with a cord bound round its edge. */
const brim = ([x0, z0], [x1, z1], y, lift, { thick = 0.0042, edge = 0.0044, tone = () => 1, vs = upto(9), bound = 0.7 } = {}) => {
  const at = (o) => (a, v) => { const X = mix(x0, x1, v) * sin(a), Z = mix(z0, z1, v) * cos(a); return [X, y + lift(X, Z, v) + o, Z]; };
  return [{ us: ROUND, vs, at: at(thick / 2), flip: true, tone, yarn: FLAT }, { us: ROUND, vs, at: at(-thick / 2), yarn: FLAT, tone: (a, v) => 0.72 * tone(a, v) }, cord(ROUND, (a) => at(0)(a, 1), edge, () => bound)];
};
const cowboy = () => {
  const Y = 0.236, lift = (x, z, v) => (0.115 * (abs(x) / 0.3) ** 2.4 - 0.03 * (z / 0.31) ** 2) * sm(0, 0.35, v) * (0.5 + 0.5 * v) + 0.004 * v;
  const crown = (a, v) => { // sides that lean in, a dent along the top and a pinch either side of the front
    const s = v * 1.62, up = min(1, s), over = max(0, s - 1) / 0.62, r = (1 - 0.13 * pw(up, 1.5)) * (over > 0 ? max(0, cos((over * PI) / 2)) ** 0.62 : 1), f = 1 - 0.13 * sm(0.0, 1, cos(a)) * up; let x = 0.169 * r * sin(a) * f, y = Y + 0.149 * up - 0.004 + 0.026 * sin((over * PI) / 2), z = 0.181 * r * cos(a);
    const high = sm(0.55, 1, up); y -= high * (0.052 * bump(x, 0.036) * sm(-0.19, -0.1, z) * (1 - 0.62 * sm(0.07, 0.15, z)) + 0.016 * over * sm(-0.02, -0.14, z) + 0.008 * sm(0.05, 0.17, z)); const pinch = 0.019 * high * bump(z - 0.075, 0.06) * bump(abs(x) - 0.105, 0.055); x -= sign(x) * pinch; y -= pinch * 0.7; return [x, y, z];
  };
  return surfaces([...brim([0.165, 0.177], [0.292, 0.318], Y, lift, { tone: (a, v) => 1 - 0.22 * sm(0.12, 0, v) - 0.12 * bump(v - 0.93, 0.02), vs: [0, 0.06, 0.16, 0.28, 0.4, 0.52, 0.64, 0.76, 0.87, 0.93, 1], bound: 0.62 }), { us: ROUND, vs: [...upto(7, 0, 0.55), 0.6, 0.64, 0.68, 0.73, 0.78, 0.83, 0.88, 0.93, 0.97, 1], at: crown, tone: (a, v) => 1 - 0.3 * sm(0.12, 0, v) }]);
};
const cowboyBand = () => { const rim = (a) => [0.1695 * sin(a) * (1 - 0.02 * sm(0, 1, cos(a))), 0.1815 * cos(a)], us = upto(60, 0, PI * 2); return surfaces([ribbon(rim, 0.243, 0.271, 0.0045, () => [0.3, 0.19, 0.12], us), ...[-1, 1].map((q) => cord(us, (a) => { const [x, z] = rim(a); return [x * 1.029, 0.257 + q * 0.0095, z * 1.029]; }, 0.0011, () => [0.62, 0.46, 0.3], 5)), ...upto(4, 1.28, 1.86).map((a, i) => { const [x, z] = rim(a); return stud([x * 1.022, 0.257, z * 1.022], [x, 0, z], i === 2 ? 0.0125 : 0.007, 0.0055, [0.92, 0.9, 0.84]); })]); };

const HAT = { x: 0.158, z: 0.168 };
const tophat = () => {
  const lift = (x, z, v) => (0.062 * (abs(x) / 0.25) ** 2.8 - 0.014 * (z / 0.265) ** 2) * sm(0, 0.4, v), P = [[0.0, 0.246], [0.0, 0.262], [-0.0045, 0.3], [-0.0065, 0.35], [-0.004, 0.4], [0.0035, 0.45], [0.0075, 0.468], [0.0072, 0.4735], [0.0045, 0.4775], [0.0, 0.479]];
  const wall = (a, v) => { const t = min(P.length - 1.001, max(0, v)), i = Math.floor(t), f = t - i, o = mix(P[i][0], P[i + 1][0], f), y = mix(P[i][1], P[i + 1][1], f); return [(HAT.x + o) * sin(a), y, (HAT.z + o) * cos(a)]; };
  return surfaces([...brim([0.152, 0.162], [0.246, 0.266], 0.252, lift, { tone: (a, v) => 1 - 0.25 * sm(0.1, 0, v), bound: 0.8, edge: 0.005 }), { us: ROUND, vs: P.map((_, i) => i), at: wall, tone: (a, v) => 1 - 0.2 * bump(a - PI, 0.012) * (v < 6 ? 1 : 0) }, { us: ROUND, vs: upto(4), at: (a, v) => [(HAT.x + 0.0005) * (1 - v) * sin(a), 0.479 + 0.0025 * v, (HAT.z + 0.0005) * (1 - v) * cos(a)] }]);
};
const tophatBand = () => { // corded silk, and a flat bow on the left
  const rim = (a) => [(HAT.x + 0.0005) * sin(a), (HAT.z + 0.0005) * cos(a)], on = (a, y, o) => { const [x, z] = rim(a), l = hypot(x, z), k = 1 + o / l; return [x * k, y, z * k]; }, M = 1.42;
  return surfaces([ribbon(rim, 0.257, 0.296, 0.003, (a, v) => 0.94 + 0.06 * sin(v * 40)), ...[-1, 1].map((s) => ({ us: upto(8), vs: upto(6), flip: s < 0, tone: (u) => mix(0.62, 1.04, sm(0, 0.35, u)), at: (u, v) => on(M + s * u * 0.235, 0.2765 + (v - 0.5) * 0.041 * mix(0.55, 1, sm(0, 0.5, u)) + (s * 0.004 + 0.007 * (v - 0.5)) * u, 0.0035 + 0.0085 * pw(sin(min(1, u * 1.02) * PI), 0.7)) })), { us: upto(6), vs: upto(6), tone: () => 0.9, at: (u, v) => on(M + (u - 0.5) * 0.092, 0.2765 + (v - 0.5) * 0.028, 0.004 + 0.0095 * sqrt(max(0, 1 - ((u - 0.5) * 2) ** 4)) * sqrt(max(0, 1 - ((v - 0.5) * 2) ** 6))) }]);
};

const bucket = () => {
  const P = [[0.0, 0.232], [-0.002, 0.25], [-0.006, 0.28], [-0.0115, 0.312], [-0.0155, 0.33], [-0.021, 0.3425], [-0.03, 0.3485], [-0.042, 0.351]], X = 0.176, Z = 0.186, ROWS = [0.14, 0.3, 0.46, 0.62, 0.78, 0.92];
  const wall = (a, v) => { const t = min(P.length - 1.001, max(0, v)), i = Math.floor(t), f = t - i, o = mix(P[i][0], P[i + 1][0], f), y = mix(P[i][1], P[i + 1][1], f) + 0.003 * sin(a * 3 + 1) * sm(0, 4, v); return [(X + o + 0.0022 * sin(a * 5 + t * 1.1)) * sin(a), y, (Z + o + 0.0022 * sin(a * 5 + t * 1.1)) * cos(a)]; };
  const lift = (x, z, v) => { const a = Math.atan2(x, z); return -(0.05 - 0.026 * sm(0.2, 1, cos(a))) * v - 0.012 * v * v + 0.005 * v * sin(a * 3 + 0.6) - 0.0009 * ROWS.reduce((s, q) => s + bump(v - q, 0.014), 0); }, line = (v) => ROWS.reduce((s, q) => s + bump(v - q, 0.016), 0);
  const parts = [...brim([0.174, 0.184], [0.25, 0.262], 0.236, lift, { thick: 0.005, edge: 0.0034, bound: 0.86, tone: (a, v) => 1 - 0.17 * line(v) - 0.25 * sm(0.07, 0, v), vs: [0, 0.05, ...ROWS.flatMap((q) => [q - 0.03, q, q + 0.03]), 1] }), { us: ROUND, vs: P.map((_, i) => i), at: wall, yarn: (a, v, p) => [a * 0.178, p[1]], tone: (a, v) => 1 - 0.24 * sm(0.5, 0, v) - 0.2 * bump(v - 4.4, 0.35) - 0.25 * bump(abs(abs(a - PI) - PI / 2), 0.014) * (v < 4.5 ? 1 : 0) }, { us: ROUND, vs: upto(4), yarn: FLAT, at: (a, v) => { const [x, y, z] = wall(a, 7); return [x * (1 - v), mix(y, 0.3555, sm(0, 0.7, v)), z * (1 - v)]; } }];
  for (const s of [-1, 1]) for (const d of [-0.16, 0.16]) { const p = wall((s * PI) / 2 + d, 2.2); parts.push(stud([p[0] * 1.003, p[1], p[2] * 1.003], [p[0], 0.12 * abs(p[0]), p[2]], 0.0075, 0.0028, 0.62), stud([p[0] * 1.012, p[1], p[2] * 1.012], [p[0], 0.12 * abs(p[0]), p[2]], 0.004, 0.0012, 0.16)); }
  return surfaces(parts);
};

// ------------------------------------------------------------ the captain's
const PIL = { x: 0.176, z: 0.186 }, tip = (z) => 0.13 * (z + 0.02); // it stands up at the front
const pilotTop = () => {
  const P = [[0.0, 0.268], [0.006, 0.276], [0.026, 0.296], [0.04, 0.309], [0.0455, 0.316], [0.0465, 0.3215], [0.0435, 0.3265], [0.03, 0.334], [0.0, 0.343], [-0.06, 0.352], [-0.14, 0.3555], [-0.176, 0.3555]];
  const at = (a, v) => { const t = min(P.length - 1.001, max(0, v)), i = Math.floor(t), f = t - i, o = mix(P[i][0], P[i + 1][0], f), y = mix(P[i][1], P[i + 1][1], f), x = (PIL.x + o) * sin(a), z = (PIL.z + (o < 0 ? (o * PIL.z) / PIL.x : o)) * cos(a); return [x, y + tip(z) * sm(0, 4, v) + 0.0018 * sin(a * 7) * sm(1, 3, v) * sm(7, 4, v), z]; };
  return surfaces([{ us: ROUND, vs: P.map((_, i) => i), at, yarn: (a, v, p) => (v < 5 ? [a * 0.2, p[1]] : [p[0], p[2]]), tone: (a, v) => 1 - 0.28 * sm(1.5, 0, v) }, cord(ROUND, (a) => { const p = at(a, 5); return [p[0] * 1.004, p[1], p[2] * 1.004]; }, 0.0032, () => 0.82, 6)]);
};
const pilotBand = () => { const rim = (a) => [PIL.x * sin(a), PIL.z * cos(a)]; return surfaces([ribbon(rim, 0.226, 0.272, 0.004, (a, v) => 0.8 + 0.12 * sin(v * 60) * sin(a * 260)), { us: ROUND, vs: upto(2, 0, 1), at: (a, v) => [PIL.x * 0.985 * sin(a), 0.226 + 0.03 * v, PIL.z * 0.985 * cos(a)], flip: true, tone: () => 0.5 }, ...peak(0.1, 0.055, 1.05, false).map((p) => ({ ...p, at: (u, v) => { const q = p.at(u, v); return [q[0], q[1] + 0.006, q[2]]; } }))]); };
const pilotGold = () => { // braid over the peak, oak leaves along its edge, and wings
  const parts = []; for (const o of [-0.0028, 0.0028]) parts.push({ us: upto(64, -1.22, 1.22), vs: upto(6, 0, PI * 2), at: (a, q) => { const r = 0.0034, w = a * 26 + (o > 0 ? PI : 0), y = 0.239 + 0.0024 * sin(w) + r * sin(q), k = 1 + (0.0075 + 0.0024 * cos(w) + r * cos(q)) / 0.18; return [PIL.x * k * sin(a), y, PIL.z * k * cos(a)]; } });
  for (const s of [-1, 1]) { const p = [PIL.x * 1.045 * sin(1.25 * s), 0.239, PIL.z * 1.045 * cos(1.25)]; parts.push(stud(p, [p[0], 0, p[2]], 0.0095, 0.006)); }
  const front = (x, y, o) => { const a = x / 0.19, k = 1 + o / 0.19; return [(PIL.x + 0.022) * k * sin(a), y, (PIL.z + 0.022) * k * cos(a)]; }, face = (x, y, o) => { const p = front(x, y, o); p[2] += (y - 0.29) * 0.9; return p; };
  const oval = (cx, cy, rx, ry, rot, h) => ({ us: upto(14, 0, PI * 2), vs: upto(4, 0, PI / 2), at: (u, v) => { const X = cos(u) * rx * cos(v), Y = sin(u) * ry * cos(v), c = cos(rot), q = sin(rot); return face(cx + X * c - Y * q, cy + X * q + Y * c, h * sin(v) + 0.004); } });
  parts.push(oval(0, 0.294, 0.0125, 0.0165, 0, 0.008)); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) parts.push(oval(s * (0.026 + 0.006 * (3 - i)), 0.3015 - i * 0.0062, 0.0205 + 0.005 * (3 - i) * 0.8, 0.0036, s * (0.16 - i * 0.07), 0.0045));
  return surfaces(parts);
};

const MAKE = { cap: () => cap(false), capBack: () => cap(true), beanie, cowboy, tophat, bucket, pilot: pilotTop }, TRIM = { cowboy: cowboyBand, tophat: tophatBand, pilot: pilotBand, gold: pilotGold };
export const hatGeo = (k) => cached(`hat-${k}`, MAKE[k]);
export const trimGeo = (k) => cached(`hat-trim-${k}`, TRIM[k]);
/** How high each comes down to: hair above that has to keep out of its way. */
export const UNDER = { cap: 0.246, capBack: 0.246, beanie: 0.214, cowboy: 0.258, tophat: 0.268, pilot: 0.246, bucket: 0.246 };
