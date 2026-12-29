// Things that are cut out and sewn. Each part is a surface worked out from a formula, so a brim can be as thin as felt, a collar can have points and a seam
// can be sharp. sdf.js sculpts what is soft all through; forge.js makes what is hard.
import { hypot } from './sdf.js';
import { PHONE } from './device.js';
import { BufferGeometry, BufferAttribute } from 'three';

const { sin, cos, max, min, abs, sqrt, PI } = Math;
export const sm = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const mix = (a, b, t) => a + (b - a) * t, bump = (x, w) => Math.exp(-((x / w) ** 2)), upto = (n, a = 0, b = 1) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
export const rnd = (i) => { const q = sin(i * 127.1 + 3.7) * 43758.5453; return q - Math.floor(q); };
export const pw = (x, p) => Math.sign(x) * abs(x) ** p; // a power that doesn't mind going a hair below nothing, which is how the slope at an edge is found
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const unit = (a) => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** How far off a part may be on a phone, `off` at the most: small ones less, or a button would have four corners. Its points are those in P from number `from` on. */
const give = (P, from, off) => { const lo = [9, 9, 9], hi = [-9, -9, -9]; for (let i = from * 3; i < P.length; i++) { const c = i % 3; lo[c] = min(lo[c], P[i]); hi[c] = max(hi[c], P[i]); } return min(off, 0.04 * max(...hi.map((q, c) => q - lo[c]))); };
/**
 * Which of `n` rows of points, each `m` long, are worth having on a phone: not those that lie within `off` of a straight line between the ones either side, face much the same way and are much
 * the same tone. There's never more than four centimetres from one to the next, as some of this has to bend. `at(i, k)` is the number of the k-th point of row i, in P, N and T.
 */
const needed = (n, m, at, off, P, T, N = null) => {
  const straight = (a, c) => { for (let k = 0; k < m; k++) {
    const A = at(a, k) * 3, C = at(c, k) * 3, dx = P[C] - P[A], dy = P[C + 1] - P[A + 1], dz = P[C + 2] - P[A + 2], l = dx * dx + dy * dy + dz * dz; if (l > 0.0016) return false;
    for (let b = a + 1; b < c; b++) {
      const B = at(b, k) * 3, x = P[B] - P[A], y = P[B + 1] - P[A + 1], z = P[B + 2] - P[A + 2], t = l > 1e-12 ? max(0, min(1, (x * dx + y * dy + z * dz) / l)) : 0; if ((x - dx * t) ** 2 + (y - dy * t) ** 2 + (z - dz * t) ** 2 > off * off) return false;
      if (N) { const u = mix(N[A], N[C], t), v = mix(N[A + 1], N[C + 1], t), w = mix(N[A + 2], N[C + 2], t); if (u * N[B] + v * N[B + 1] + w * N[B + 2] < 0.9 * sqrt(u * u + v * v + w * w)) return false; }
      for (let c = 0; c < 3; c++) if (abs(T[B + c] - mix(T[A + c], T[C + c], t)) > 0.12) return false;
    }
  } return true; };
  const keep = [0]; for (let a = 0; a < n - 1;) { let b = a + 1; while (b + 1 < n && b - a < 5 && straight(a, b + 1)) b++; keep.push(b); a = b; } return keep;
};

/**
 * One mesh out of several surfaces. Each has `at(u, v)`, giving a point, worked out at every one of `us` along every one of `vs`; it faces the side from which
 * u runs to the right as v goes up, or the other if it's `flip`ped, or away from `core(p)`, a point inside, if it has one. `tone(u, v)` is how light it is there,
 * and `yarn(u, v, p)` where that is on the bolt of cloth it was cut from. A part can also be a ready-made piece from `sheet`. With `swatch` it isn't cut from the
 * garment's own cloth but from one of the few others drawn along the bottom of it: see SWATCH in tailor.js. On a phone it's made of no more points than it takes, give or take `off` metres, unless `every` one counts.
 */
export function surfaces(parts, { every = !PHONE, off = 0.002 } = {}) {
  const pos = [], nor = [], uv = [], col = [], fab = [], own = [], idx = []; let first = 0;
  for (const part of parts.flat(9)) {
    if (part.made) { const { P, N, T, F, I } = part.made, n = P.length / 3; for (const q of P) pos.push(q); for (const q of N) nor.push(q); for (let i = 0; i < n; i++) { uv.push(F[i * 2], F[i * 2 + 1]); fab.push(F[i * 2], F[i * 2 + 1], 1); col.push(T[i], T[i], T[i]); own.push(part.swatch ?? -1); } for (const q of I) idx.push(q + first); first += n; continue; }
    const { us, vs, at, tone = () => 1, map = null, yarn = null, core = null, swatch = -1 } = part; let flip = !!part.flip;
    const e = 1.5e-3, K = part.quick ? vs.map((v) => us.map((u) => at(u, v))) : null, near = (j, i) => K[max(0, min(vs.length - 1, j))][max(0, min(us.length - 1, i))]; // `quick` ones are slow to work out, so their slopes come from the points either side
    const face = K ? (u, v) => { const i = us.indexOf(u), j = vs.indexOf(v); return j < 0 ? [0, 0, 0] : cross(sub(near(j, i + 1), near(j, i - 1)), sub(near(j + 1, i), near(j - 1, i))); } : (u, v) => cross(sub(at(u + e, v), at(u - e, v)), sub(at(u, v + e), at(u, v - e)));
    if (core) { const u = us[us.length >> 1], v = vs[part.row ?? vs.length >> 1], p = at(u, v); flip = dot(face(u, v), sub(p, core(p))) < 0; }
    const S = flip ? -1 : 1; let up = 0; vs.forEach((v, j) => { let l = 0; us.forEach((u, i) => {
      const p = K ? K[j][i] : at(u, v); let n = face(u, v), k = hypot(...n);
      if (k < 1e-10) { // At a pole, borrow the slope just beside it. A sampled surface only knows its actual rows.
        const step = j < vs.length / 2 ? 1 : -1;
        n = face(u, K ? vs[j + step] : v + step * 0.02);
        k = hypot(...n) || 1;
      }
      if (i) { const o = pos.length - 3; l += hypot(p[0] - pos[o], p[1] - pos[o + 1], p[2] - pos[o + 2]); } else if (j) { const o = (first + (j - 1) * us.length) * 3; up += hypot(p[0] - pos[o], p[1] - pos[o + 1], p[2] - pos[o + 2]); }
      pos.push(...p); nor.push((S * n[0]) / k, (S * n[1]) / k, (S * n[2]) / k); uv.push(...(map ? map(u, v) : [l, up])); fab.push(...(yarn ? yarn(u, v, p) : [l, up]), 1); own.push(swatch); const t = tone(u, v); if (t.length) col.push(...t); else col.push(t, t, t);
    }); });
    let N = us.length, M = vs.length;
    if (!every) {
      const all = N, most = give(pos, first, off), across = needed(N, M, (i, k) => first + k * all + i, most, pos, col, nor), up = needed(M, N, (j, k) => first + j * all + k, most, pos, col, nor); let to = first; N = across.length; M = up.length;
      for (const j of up) for (const i of across) { const at = first + j * all + i; for (const [list, n] of [[pos, 3], [nor, 3], [uv, 2], [col, 3], [fab, 3], [own, 1]]) for (let k = 0; k < n; k++) list[to * n + k] = list[at * n + k]; to++; }
      for (const [list, n] of [[pos, 3], [nor, 3], [uv, 2], [col, 3], [fab, 3], [own, 1]]) list.length = to * n;
    }
    for (let j = 0; j + 1 < M; j++) for (let i = 0; i + 1 < N; i++) { const a = first + j * N + i, b = a + 1, c = a + N, d = c + 1; if (flip) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); } first += N * M;
  }
  const g = new BufferGeometry(); for (const [k, a, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3], ['fab', fab, 3]]) g.setAttribute(k, new BufferAttribute(new Float32Array(a), n)); g.setIndex(idx); g.computeBoundingSphere(); g.userData.swatch = own; return g;
}

/**
 * A piece of cloth `thick` through, lying where `at(u, v)` puts its middle, with its edges rolled. `core(p)` is a point underneath, so it knows which side is out.
 * Unless it `lies` on something its underside is made too.
 */
export function sheet(us, vs, at, { thick = 0.005, tone = () => 1, core = () => [0, 0, 0], lies = false, swatch, every = !PHONE } = {}) {
  let G = vs.map((v) => us.map((u) => at(u, v))); if (!every) { const n = us.length, all = G.flat(2), most = give(all, 0, 0.002), shade = vs.flatMap((v) => us.flatMap((u) => { const t = tone(u, v); return [t, t, t]; })), across = needed(n, vs.length, (i, k) => k * n + i, most, all, shade), up = needed(vs.length, n, (j, k) => j * n + k, most, all, shade); us = across.map((i) => us[i]); vs = up.map((j) => vs[j]); G = up.map((j) => across.map((i) => G[j][i])); }
  const C = us.length, R = vs.length, P = [], N = [], T = [], F = [], I = [], h = thick / 2, up = [], len = [];
  const pick = (j, i) => G[max(0, min(R - 1, j))][max(0, min(C - 1, i))]; let S = 0;
  const normal = (j, i) => cross(sub(pick(j, i + 1), pick(j, i - 1)), sub(pick(j + 1, i), pick(j - 1, i))); { const p = pick(R >> 1, C >> 1); S = dot(normal(R >> 1, C >> 1), sub(p, core(p))) < 0 ? -1 : 1; }
  for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) { const n = unit(normal(j, i)).map((q) => q * S); up.push(n); len.push(i ? len[len.length - 1] + hypot(...sub(G[j][i], G[j][i - 1])) : 0, j ? len[((j - 1) * C + i) * 2 + 1] + hypot(...sub(G[j][i], G[j - 1][i])) : 0); if (i) len[len.length - 2] = len[(j * C + i - 1) * 2] + hypot(...sub(G[j][i], G[j][i - 1])); }
  const layer = (side) => { const first = P.length / 3; for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) {
    const p = G[j][i], n = up[j * C + i], e = [0, 0, 0], edge = i === 0 || i === C - 1 || j === 0 || j === R - 1; if (edge) { for (const q of [i === 0 ? pick(j, 1) : i === C - 1 ? pick(j, C - 2) : null, j === 0 ? pick(1, i) : j === R - 1 ? pick(R - 2, i) : null]) if (q) { const d = unit(sub(p, q)); for (let c = 0; c < 3; c++) e[c] += d[c]; } }
    const k = side * h * (edge ? 0.4 : 1), m = edge ? unit(n.map((q, c) => q * side + 1.1 * unit(e)[c])) : n.map((q) => q * side); P.push(p[0] + n[0] * k, p[1] + n[1] * k, p[2] + n[2] * k); N.push(...m); T.push(tone(us[i], vs[j]) * (side < 0 ? 0.7 : 1) * (edge ? 0.92 : 1)); F.push(len[(j * C + i) * 2], len[(j * C + i) * 2 + 1]);
  } for (let j = 0; j + 1 < R; j++) for (let i = 0; i + 1 < C; i++) { const a = first + j * C + i, b = a + 1, c = a + C, d = c + 1; if (side * S > 0) I.push(a, b, c, b, d, c); else I.push(a, c, b, b, c, d); } return first; };
  const top = layer(1), rim = [...Array.from({ length: C }, (_, i) => i), ...Array.from({ length: R - 1 }, (_, j) => (j + 1) * C + C - 1), ...Array.from({ length: C - 1 }, (_, i) => (R - 1) * C + C - 2 - i), ...Array.from({ length: R - 2 }, (_, j) => (R - 2 - j) * C)]; let low;
  if (lies) { low = P.length / 3; const at0 = new Map(); rim.forEach((q, k) => { at0.set(q, k); const o = (top + q) * 3, n = up[q]; P.push(P[o] - n[0] * h * 1.6, P[o + 1] - n[1] * h * 1.6, P[o + 2] - n[2] * h * 1.6); N.push(N[o] - n[0] * 0.6, N[o + 1] - n[1] * 0.6, N[o + 2] - n[2] * 0.6); T.push(T[top + q] * 0.7); F.push(F[q * 2], F[q * 2 + 1]); }); rim.forEach((q, k) => { const r = rim[(k + 1) % rim.length], a = top + q, b = top + r, c = low + k, d = low + ((k + 1) % rim.length); if (S > 0) I.push(a, c, b, b, c, d); else I.push(a, b, c, b, d, c); }); } else {
    low = layer(-1); rim.forEach((q, k) => { const r = rim[(k + 1) % rim.length], a = top + q, b = top + r, c = low + q, d = low + r; if (S > 0) I.push(a, c, b, b, c, d); else I.push(a, b, c, b, d, c); });
  }
  return { made: { P, N, T, F, I }, swatch };
}

/** A cord along `line(u)`, `r` thick. Out is away from the y axis. */
export const cord = (us, line, r, tone, n = 8) => ({ us, vs: upto(n, 0, PI * 2), tone, at: (u, q) => { const [x, y, z] = line(u), l = hypot(x, z) || 1, o = r * cos(q); return [x + (x / l) * o, y + r * sin(q), z + (z / l) * o]; } });
/** A cord that can go any way it likes, through `pts`, `r(s)` thick from end to end. */
export const lace = (pts, r, { sides = 7, tone = () => 1, swatch } = {}) => {
  const n = pts.length, T = pts.map((_, i) => unit(sub(pts[min(n - 1, i + 1)], pts[max(0, i - 1)]))); let U = unit(cross(T[0], abs(T[0][1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])); const A = T.map((t) => { U = unit(sub(U, t.map((q) => q * dot(U, t)))); return [U, cross(t, U)]; });
  return { us: upto(sides, 0, PI * 2), vs: pts.map((_, i) => i), swatch, tone: (u, v) => tone(v / (n - 1)), core: (p) => { let b = 0, d = 9; pts.forEach((q, i) => { const e = hypot(...sub(p, q)); if (e < d) { d = e; b = i; } }); return pts[b]; }, at: (u, v) => { const q = max(0, min(n - 1, v)), i = min(n - 2, Math.floor(q)), f = q - i, k = r(q / (n - 1)), c = cos(u) * k, s = sin(u) * k; return [0, 1, 2].map((e) => mix(pts[i][e], pts[i + 1][e], f) + mix(A[i][0][e], A[i + 1][0][e], f) * c + mix(A[i][1][e], A[i + 1][1][e], f) * s); } };
};
/** A dome of a button at (x, y, z), facing the way (nx, ny, nz) points. */
export const stud = ([x, y, z], [nx, ny, nz], r, h, tone = 1, swatch) => { const l = hypot(nx, ny, nz) || 1, n = [nx / l, ny / l, nz / l], a = abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]; let e = [a[1] * n[2] - a[2] * n[1], a[2] * n[0] - a[0] * n[2], a[0] * n[1] - a[1] * n[0]]; const m = hypot(...e); e = e.map((q) => q / m); const f = [n[1] * e[2] - n[2] * e[1], n[2] * e[0] - n[0] * e[2], n[0] * e[1] - n[1] * e[0]];
  return { us: upto(16, 0, PI * 2), vs: upto(5, 0, PI / 2), swatch, tone: () => tone, at: (u, v) => { const R = r * cos(v), o = h * sin(v), c = cos(u) * R, s = sin(u) * R; return [x + e[0] * c + f[0] * s + n[0] * o, y + e[1] * c + f[1] * s + n[1] * o, z + e[2] * c + f[2] * s + n[2] * o]; } }; };
/** A button: a rim, a dished middle and four holes, which at any distance are just a darker middle. */
export const button = (p, n, r, swatch, tone = 1) => { const b = stud(p, n, r, r * 0.42, tone, swatch), at = b.at, c = unit(n); return { ...b, vs: [0, 0.25, 0.5, 0.75, 1, 1.25, 1.57], tone: (u, v) => tone * (v > 1.15 ? 0.62 : v > 0.9 ? 0.86 : 1), at: (u, v) => { const q = at(u, v), k = r * 0.17 * sm(0.75, 1.15, v); return [q[0] - c[0] * k, q[1] - c[1] * k, q[2] - c[2] * k]; } }; };
