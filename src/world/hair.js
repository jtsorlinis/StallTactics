// Hair, lock by lock. A thin cap fits the scalp and fades away at the hairline. Over it lie tapering locks that start at the crown, fall the way hair
// falls and end in a point. Only the shapes are made here: how they shine is in character.js.
import { BufferGeometry, BufferAttribute } from 'three';
import { cached, ellipsoid, capsule, smin, hypot } from '../core/sdf.js';
import { PHONE, fewer } from '../core/device.js';

const { sin, cos, max, min, abs, atan2, sqrt, PI } = Math;
const sm = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const rnd = (i) => { const q = sin(i * 127.1 + 3.7) * 43758.5453; return q - Math.floor(q); };

export const headD = (x, y, z, k = 0) => smin(
  ellipsoid(x, y, z, 0, 0.185, -0.005, 0.158 + k, 0.172 + k, 0.166 + k),
  ellipsoid(x, y, z, 0, 0.104, 0.019, 0.149 + k, 0.114 + k, 0.137 + k), 0.06);

// ------------------------------------------------------------------- scalp
const MY = 0.18, MZ = -0.005, E = 0.0015; // the middle of the skull
const skull = (x, y, z) => smin(headD(x, y, z), capsule(x, y, z, 0, -0.015, -0.01, 0, 0.06, -0.01, 0.056, 0.06), 0.05); // with the neck it's joined to
/** Where a line from the middle of the skull through this point comes out of it, and which way is straight up from there. */
export function scalp(x, y, z) {
  const l = hypot(x, y - MY, z - MZ) || 1, dx = x / l, dy = (y - MY) / l, dz = (z - MZ) / l; let k = 0.165; for (let i = 0; i < 6; i++) k -= skull(dx * k, MY + dy * k, MZ + dz * k);
  const px = dx * k, py = MY + dy * k, pz = MZ + dz * k, nx = skull(px + E, py, pz) - skull(px - E, py, pz), ny = skull(px, py + E, pz) - skull(px, py - E, pz), nz = skull(px, py, pz + E) - skull(px, py, pz - E), m = hypot(nx, ny, nz) || 1;
  return [px, py, pz, nx / m, ny / m, nz / m];
}
// How low hair grows, going round from the forehead (0) past the temple, sideburn and ear to the nape (pi).
const LINE = [[0, 0.292], [0.4, 0.294], [0.72, 0.284], [0.95, 0.232], [1.05, 0.162], [1.18, 0.142], [1.3, 0.158], [1.4, 0.203], [1.6, 0.214], [1.78, 0.203], [1.9, 0.14], [2.1, 0.088], [2.6, 0.06], [PI, 0.052]];
const along = (T, a) => { let i = 1; while (i < T.length - 1 && T[i][0] < a) i++; const [a0, y0] = T[i - 1], [a1, y1] = T[i]; return y0 + (y1 - y0) * sm(a0, a1, a); };
/** How far inside the hairline a point of the scalp is, in metres; negative is bare skin. */
const ROUND = Float64Array.from({ length: 97 }, (_, i) => (i / 96) * PI), RIM = ROUND.map((a) => along(LINE, a));
const edge = (x, y, z) => { // starts with what lies straight up or down from here, and looks further round either way only while there could still be something nearer
  const a = atan2(abs(x), z), r = max(0.1, hypot(x, z)), from = Math.round((a / PI) * 96); let d = 9;
  for (let i = from; i < 97; i++) { const p = (a - ROUND[i]) * r; if (p * p >= d) break; const q = y - RIM[i], e = p * p + q * q; if (e < d) d = e; }
  for (let i = from - 1; i >= 0; i--) { const p = (a - ROUND[i]) * r; if (p * p >= d) break; const q = y - RIM[i], e = p * p + q * q; if (e < d) d = e; }
  return y < along(LINE, a) ? -sqrt(d) : sqrt(d);
};

// ------------------------------------------------------------------ making
const begin = () => ({ pos: [], nor: [], uv: [], col: [], flow: [], idx: [], n: 0 });
/**
 * Only the green of a hair's colour is its own: how light it is just there. Blue is how light it is round about, on the whole, and red how wide the locks are there, in tenths of a metre: for when it's
 * seen from too far off to tell one lock from the next, or from what's under them (`afar`, in character.js). A lock's width comes here with its flow, as 2 and a bit.
 */
const GRID = [new Float32Array(32768), new Float32Array(32768), new Float32Array(32768), new Float32Array(32768)], gridAt = (v) => max(0, min(31, ((v + 0.5) * 32) | 0));
const evenOut = ({ pos, nor, col, flow, n }) => {
  const [sum, much, wide, locks] = GRID, at = (i) => (gridAt(pos[i]) * 32 + gridAt(pos[i + 1])) * 32 + gridAt(pos[i + 2]); for (const g of GRID) g.fill(0);
  for (let i = 0; i < n; i++) { const p = i * 3, k = at(p), f = flow[i * 4 + 3], lock = f > 1.5, out = (max(0, nor[p] * pos[p] + nor[p + 1] * (pos[p + 1] - MY) + nor[p + 2] * (pos[p + 2] - MZ)) ** 2 + 1e-6) * (lock ? 1 : 0.15); sum[k] += col[p] * out; much[k] += out; if (lock) { wide[k] += f - 2; locks[k]++; } } // what faces outwards is what gets seen
  for (let i = 0; i < n; i++) { const k = at(i * 3); col[i * 3 + 2] = sum[k] / much[k]; col[i * 3] = locks[k] ? max(0.02, wide[k] / locks[k]) : 1; }
};
const finish = (H) => {
  evenOut(H);
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(H.pos), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(H.nor), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(H.uv), 2));
  g.setAttribute('color', new BufferAttribute(new Float32Array(H.col), 3)); g.setAttribute('flow', new BufferAttribute(new Float32Array(H.flow), 4)); g.setIndex(H.idx); g.computeBoundingSphere(); return g;
};
const unit = (x, y, z) => { const l = hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
/** The hair's own direction at a point of the scalp, laid flat against it. */
const flat = ([x, y, z], nx, ny, nz) => { const d = x * nx + y * ny + z * nz; return unit(x - nx * d, y - ny * d, z - nz * d); };

/** Follows the hair along the scalp from a root for `len`, a step at a time, the way `flow(x, y, z, s)` says. It stops early where `stop` says so. The first step is only `lead` long, if that's given. */
function trace(root, flow, len, steps, stop, lead) {
  let at = scalp(...root); const out = [at];
  for (let i = 1; i <= steps; i++) {
    const [x, y, z, nx, ny, nz] = at, [tx, ty, tz] = flat(flow(x, y, z, (i - 0.5) / steps), nx, ny, nz), q = lead && i === 1 ? lead : len / steps; at = scalp(x + tx * q, y + ty * q, z + tz * q); if (stop?.(at)) break; out.push(at);
  }
  return out;
}

/**
 * A lock lying along `way`, whose points are [x, y, z, and which way is up]. `w` and `h` are half its width and its height at the thickest,
 * `ride(s)` how far off the scalp it is, `tone` how light. `root` is how wide it starts; it always ends in a point. With `melt` its end is lit like the
 * hair it sinks into. With `flatness` a little of this carries up the whole lock, including the curve of the skin under a cropped beard.
 * Hair lets light through, so with `glow` the underside of a lock is lit much as the head behind it would be.
 * On a phone it has half as many sides, spread over the top of it where they're seen, and only every other one of its points along.
 */
const OVERHEAD = { 4: [-0.26, 0.87, 2.27, 3.4], 3: [-0.17, 1.57, 3.31] };
function lay(H, way, { w, h, ride = () => 0, tone = 1, root = 0.5, tip = 2.2, dark = 0.3, belly = 0.38, melt = 0, flatness = 0, groove = 0, glow = 0, sides: AROUND = 8 }, seed = 0) {
  if (PHONE) { AROUND = AROUND > 5 ? 4 : 3; if (AROUND === 4) h *= 1.12; }
  const n = way.length, S = n - 1; if (S < 2) return; const rows = way.map((_, i) => i).filter((i) => !PHONE || i === S || (i % 2 === 0 && i !== S - 1)), P = way.map(([x, y, z, nx, ny, nz], i) => { const r = ride(i / S, i); return [x + nx * r, y + ny * r, z + nz * r]; }), first = H.n, shift = rnd(seed) * 0.5;
  for (const i of rows) {
    const s = i / S, a = P[max(0, i - 1)], b = P[min(S, i + 1)], T = unit(b[0] - a[0], b[1] - a[1], b[2] - a[2]), U = flat([way[i][3], way[i][4], way[i][5]], ...T), [ux, uy, uz] = U, sx = T[1] * uz - T[2] * uy, sy = T[2] * ux - T[0] * uz, sz = T[0] * uy - T[1] * ux;
    const body = (q) => (root + (1 - root) * sm(0, belly, q)) * max(0, 1 - q ** tip) ** 0.7, k = max(0.02, body(s)), slope = (body(min(1, s + 0.04)) - body(max(0, s - 0.04))) / (min(1, s + 0.04) - max(0, s - 0.04)), step = hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / ((min(S, i + 1) - max(0, i - 1)) / S);
    for (let j = 0; j < AROUND; j++) {
      const q = PHONE ? OVERHEAD[AROUND][j] : (j / AROUND) * PI * 2, c = cos(q), v = sin(q), cut = groove && v > 0.95 ? groove : 0, hh = (v > 0 ? h : h * 0.5) * (1 - cut), X = c * w * k, Y = v * hh * k; H.pos.push(P[i][0] + sx * X + ux * Y, P[i][1] + sy * X + uy * Y, P[i][2] + sz * X + uz * Y);
      // square to the lens, then tipped by however fast the lock is narrowing here
      const nx = c / w, ny = v / hh, nl = hypot(nx, ny), out = -((c * w * nx + v * hh * ny) / nl) * slope / step, gone = flatness + (1 - flatness) * melt * sm(0.3, 0.75, s), M = unit((sx * nx + ux * ny) / nl + T[0] * out, (sy * nx + uy * ny) / nl + T[1] * out, (sz * nx + uz * ny) / nl + T[2] * out), through = glow * sm(0.35, -0.35, v), N = gone ? unit(...M.map((e, k) => mix(e, mix(U[k], way[i][k + 3], flatness), gone))) : through ? unit(M[0] + P[i][0] / 0.17 * through, M[1] + (P[i][1] - MY) / 0.17 * through, M[2] + (P[i][2] - MZ) / 0.17 * through) : M;
      H.nor.push(...N); H.uv.push(c * w + shift, s); H.flow.push(...T, 2 + 20 * w);
      const t = tone * (1 - 0.6 * cut) * (1 - dark * (1 - gone) * (1 - max(0, v)) ** 1.5) * (0.74 + 0.26 * sm(0, 0.32, s)) * (1 + 0.1 * s); H.col.push(t, t, t);
    }
  }
  for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < AROUND; j++) { const a = first + i * AROUND + j, b = first + i * AROUND + ((j + 1) % AROUND), c = a + AROUND, d = b + AROUND; H.idx.push(a, c, b, b, c, d); }
  H.n += rows.length * AROUND;
}

const BEARINGS = (() => { const n = 240, w = [0]; for (let i = 1; i <= n; i++) { const a = (i / n) * PI; w.push(w[i - 1] + 1 + 9 * min(1, abs(along(LINE, a) - along(LINE, a - PI / n)) * 90)); } const out = [], m = PHONE ? 28 : 40; for (let k = 0, i = 0; k <= m; k++) { const to = (k / m) * w[n]; while (i < n && w[i] < to) i++; out.push((i / n) * PI); } return [...out.slice(1).reverse().map((a) => -a), ...out]; })();
const polar = (y) => Math.acos(max(-1, min(1, (y - MY) / 0.166)));
/** Where on the scalp a cap has its points, a row at a time, with the bearing of each. Most heads of hair have theirs in the same places. */
const shells = new Map(), shell = (rows, past) => { const key = `${rows},${past}`; if (!shells.has(key)) shells.set(key, [...Array.from({ length: rows + 1 }, (_, j) => 1 - (1 - j / rows) ** 1.35), 1 + past * 0.35, 1 + past * 0.7, 1 + past].flatMap((v) => BEARINGS.map((a) => { const p = polar(along(LINE, abs(a))) * v + 1e-4; return [scalp(sin(p) * sin(a) * 0.166, MY + cos(p) * 0.166, MZ + sin(p) * cos(a) * 0.166), abs(a)]; }))); return shells.get(key); };
/**
 * What the locks lie on: a shell over the scalp, `lift(p, a)` thick at a point p whose bearing from the front is a. Its rows follow the hairline, and past
 * that it dives under the skin, so it has no rim. `cover(p, a)` is how much of the scalp it hides, for hair that is clipped short. If it's `shorn` there's only a dyed strip down
 * the middle, and either side of that a stubble of the colour he was born with; the shader sees to where one ends and the other starts, which is finer than the points here are.
 * If it's `wispy`, some hairs start sooner than others where it gives out, as they do in a beard. Hair that was clipped fades evenly, but hair that is long and combed doesn't.
 * `strand` tells one hair from the next, and is the same all along each. Left out, they hang straight down.
 */
function cap(H, lift, { cover = () => 1, flow = () => [0, -1, 0], tone = () => 1, rows = 24, past = 0.13, comb = 1, strand, shorn = false, wispy = false } = {}) {
  const first = H.n, L = [], N = BEARINGS.length, on = shell(fewer(rows), past), M = on.length / N;
  for (const [s, b] of on) {
    const k = lift(s, b); L.push(k);
    H.pos.push(s[0] + s[3] * k, s[1] + s[4] * k, s[2] + s[5] * k); H.nor.push(s[3], s[4], s[5]); const f = flat(flow(s[0], s[1], s[2], 0), s[3], s[4], s[5]); H.flow.push(...f, min(1.4, cover(s, b)));
    H.uv.push(strand ? strand(s) : (atan2(s[0], -s[2] - 0.02) * 0.13 + s[0] * 0.3) * comb, shorn ? 2 : wispy ? 1 : 0.5); const t = tone(s, b); H.col.push(t, t, t);
  }
  const at = (i, j, k) => H.pos[(first + j * N + i) * 3 + k], sink = (i) => L[i] < -0.0015;
  for (let j = 1; j < M; j++) for (let i = 0; i < N; i++) {
    const l = i ? i - 1 : N - 2, r = i < N - 1 ? i + 1 : 1, u = j - 1, d = min(M - 1, j + 1), e = (k) => at(r, j, k) - at(l, j, k), f = (k) => at(i, u, k) - at(i, d, k), o = (first + j * N + i) * 3;
    const q = unit(e(1) * f(2) - e(2) * f(1), e(2) * f(0) - e(0) * f(2), e(0) * f(1) - e(1) * f(0)), k = sm(0, 0.35, H.flow[(first + j * N + i) * 4 + 3]); for (let c = 0; c < 3; c++) H.nor[o + c] = mix(H.nor[o + c], q[c], k); // where the skin shows it's lit as skin
  }
  for (let j = 0; j + 1 < M; j++) for (let i = 0; i + 1 < N; i++) { const a = j * N + i, b = a + 1, c = a + N, d = c + 1; if (sink(a) && sink(b) && sink(c) && sink(d)) continue; H.idx.push(first + a, first + c, first + b, first + b, first + c, first + d); }
  H.n += M * N;
}

/** A lock that comes up from under the ones behind it and only shows from halfway along: `crest` is how far it ends up above the cap, whose thickness is `lift`. */
const grow = (H, way, lift, { crest = 0.55, flick = 0, out = 0.55, cut, ...o }, seed) => { const L = way.map((p) => lift(p, atan2(abs(p[0]), p[2]))); lay(H, way, { root: 0.12, belly: 0.55, tip: 2.4, ...o, ride: (s, i) => under(cut, way[i][1], L[i] + mix(-o.h * 1.5, o.h * crest, sm(0, out, s)) + flick * s * s, 0.011) }, seed); };

/** Roots spread evenly over the scalp, wherever `keep` is happy, as [x, y, z, index]. */
const roots = (n, keep, from = 0) => { const out = []; for (let i = 0; i < n; i++) { const v = 1 - ((i + 0.5) / n) * 1.75, q = sqrt(max(0, 1 - v * v)), t = i * 2.39996 + from, s = scalp(cos(t) * q, MY + v, MZ + sin(t) * q); if (keep(s[0], s[1], s[2])) out.push([s[0], s[1], s[2], i]); } return out; };

// ------------------------------------------------------------------ styles
// Hair under a hat stays under it: above the rim nothing may stand further off the scalp than this.
const under = (cut, y, k, most = 0.012) => (cut ? mix(k, min(k, most), sm(cut - 0.022, cut + 0.004, y)) : k);
const CROWN = [0.022, 0.338, -0.085]; // the whorl everything starts from, a little to one side as most are
const away = (x, y, z) => unit(x - CROWN[0], y - CROWN[1], z - CROWN[2]);
/** Clipped back and sides: how thick the cap is, and how far in from the hairline, against how far it takes to hide the skin. The line itself is drawn by the shader. */
const fade = (e, a, back = 0.044) => e / mix(0.0055, back, sm(1.22, 1.5, a));
const clipped = (cut, full = 0.013, soft = 0.075) => [(s) => { const e = edge(s[0], s[1], s[2]); return under(cut, s[1], -0.004 + 0.0047 * sm(-0.0085, -0.0005, e) + full * sm(0.002, soft, e)); }, (s, a) => fade(edge(s[0], s[1], s[2]), a)];
const light = (s) => 0.7 + 0.34 * sm(0.08, 0.34, s[1]);

/** The way a short cut lies: out from the crown, then forward and over to one side on top, and down everywhere else. */
const SWEPT = (over = 0.55, on = 0.9) => (x, y, z) => { const [ax, ay, az] = away(x, y, z), top = sm(0.25, 0.32, y) * sm(-0.09, -0.02, z), back = sm(0.03, -0.06, z); return [ax * (1 - top * 0.5) + over * top, ay * 0.7 - (1 - top) * 0.75, az * (1 - top * 0.3) + on * top + 0.28 * (1 - back) * (1 - top)]; };

const dist = (x, y, z) => hypot(x - CROWN[0], y - CROWN[1], z - CROWN[2]);
/** A tight taper at the nape and above the ears, a looser wave on top.
 * The short locks sink at both ends, with a few tips free over the forehead. */
function shortCut(H, cut, { top = true } = {}) {
  const [lift] = clipped(cut, 0.014, 0.094), swept = SWEPT(0.72);
  const flow = (x, y, z) => {
    const [dx, dy, dz] = swept(x, y, z);
    const t = sm(0.165, 0.022, dist(x, y, z)), [a, b, c] = WHORL(x, y, z);
    return [mix(dx, a, t), mix(dy, b, t), mix(dz, c, t)];
  };
  const trimmed = (p) => sm(0.03, 0.093, edge(p[0], p[1], p[2]));
  cap(H, lift, { flow, tone: (s) => 0.83 * light(s), wispy: true,
    cover: (s, a) => fade(edge(s[0], s[1], s[2]), a, 0.031) });
  const locks = roots(294, (x, y, z) => (top || y < 0.295 || z < -0.05)
    && edge(x, y, z) > 0.033 && (!cut || y < cut + 0.075));
  for (const [x, y, z, i] of locks) {
    const crown = sm(0.153, 0.021, dist(x, y, z));
    const front = sm(0.265, 0.328, y) * sm(-0.06, 0.0, z);
    const length = (0.158 + front * 0.035 - crown * 0.052) * (0.76 + 0.49 * rnd(i));
    const lean = 0.23 * sin(49 * x - 41 * z) + 0.18 * (rnd(i + 5) - 0.5);
    const way = trace([x, y, z], (a, b, c, t) => {
      const f = flow(a, b, c);
      return [f[0] + lean + 0.42 * front * t, f[1], f[2] + 0.35 * lean];
    }, length, 8, (p) => edge(p[0], p[1], p[2]) < (p[2] > 0.08 && p[1] > 0.24 ? -0.021 : 0.018));
    const m = way.length - 1;
    if (m < 4 || (cut && way[m][1] > cut - 0.027)) continue;
    const free = top ? sm(0.03, 0.096, way[m][2]) * sm(0.218, 0.265, way[m][1]) : 0;
    const w = (0.018 + 0.003 * front) * (0.69 + 0.62 * rnd(i + 9));
    const h = 0.007 + 0.0026 * front + 0.0016 * crown;
    const root = light(way[m >> 1]) * (0.84 + 0.26 * rnd(i + 5));
    const heights = way.map((p, k) => {
      const t = k / m;
      const reach = mix(trimmed(p) * (1 - sm(0.6, 1.22, t)), 1, free);
      const liftOff = sm(0, 0.46, t) * reach * (0.79 + 0.19 * crown + 0.41 * front + 0.27 * rnd(i + 24));
      return under(cut, p[1], lift(p) + h * (liftOff - 1.22) + 0.007 * free * t * t, 0.011);
    });
    lay(H, way, { w, h, tone: root, belly: 0.53, tip: 2.6, root: 0.14, glow: 0.45,
      melt: 0.42 * (1 - free), ride: (s, k) => heights[k] }, i);
  }
  if (cut) return;
  // Broad strokes all part from the same small off-centre whorl. A shorter,
  // lighter ridge over the leading side keeps the part visible in profile.
  for (let i = 0; i < 39; i++) {
    const high = i >= 29, count = high ? 10 : 29;
    const base = ((i % count) + 0.43 * rnd(i)) * (2 * PI / count);
    const turn = 0.59 + 0.32 * rnd(i + 80), way = [];
    const arc = (high ? 0.53 : 1.32) * (0.82 + 0.38 * rnd(i + 32));
    for (let j = 0; j <= 12; j++) {
      const t = j / 12, a = base + turn * sm(-0.22, 0.82, t);
      const q = (high ? -0.12 : 0.012 + 0.17 * rnd(i + 13)) + arc * t;
      const x = sin(q) * sin(a), z = sin(q) * cos(a), y = cos(q);
      const p = scalp(x * 0.99 + 0.12 * y, MY + y * 0.88 + z * 0.46 - x * 0.11,
        MZ - y * 0.46 + z * 0.89 + x * 0.055);
      if (edge(...p) < 0.03 || (!top && p[2] > 0.022)) break;
      way.push(p);
    }
    if (way.length < 6) continue;
    const crest = high ? 0.016 : 0.011 + 0.0055 * rnd(i + 72);
    const drape = way.map((p, k) => {
      const t = k / (way.length - 1), liftOff = sm(0, high ? 0.48 : 0.32, t) * (1 - sm(0.68, 1.29, t));
      return lift(p) - 0.008 + crest * liftOff * trimmed(p);
    });
    lay(H, way, { w: (high ? 0.013 : 0.020) * (0.73 + 0.51 * rnd(i + 9)), h: high ? 0.004 : 0.0068,
      tone: 0.86 + 0.24 * rnd(i + 55), root: 0.05, belly: 0.43, tip: 2.05, glow: 0.86, melt: 0.71,
      ride: (s, k) => drape[k] }, 800 + i);
  }
}
/** Round from the whorl and then down, which is how it lies when it's too short to do anything else. */
const WHORL = (x, y, z) => { const [ax, ay, az] = away(x, y, z), k = sm(0.13, 0.015, dist(x, y, z)) * 1.25, c = cos(k), s = sin(k), on = sm(0.27, 0.33, y) * sm(-0.05, 0.03, z); return [ax * c - az * s, ay - 0.35 * sm(0.3, 0.2, y), ax * s + az * c + 0.5 * on]; };
/** Hair clipped to a few millimetres: a nap of small tufts, each lying on the next. They're made of very little, as it takes a lot of them. */
function nap(H, lift, n, keep, tone, { w = 0.0056, h = 0.0036, long = 0.0165 } = {}) {
  for (const [x, y, z, i] of roots(n, keep, 0.4)) {
    const a = scalp(x, y, z), N = a.slice(3), g = WHORL(x, y, z), f = flat([g[0] + (rnd(i + 2) - 0.5) * 0.7, g[1] + (rnd(i + 3) - 0.5) * 0.5, g[2] + (rnd(i + 4) - 0.5) * 0.7], ...N), sx = f[1] * N[2] - f[2] * N[1], sy = f[2] * N[0] - f[0] * N[2], sz = f[0] * N[1] - f[1] * N[0], e = sm(0.002, 0.03, edge(x, y, z)), L = long * (0.8 + 0.45 * rnd(i)) * mix(0.42, 1, e), W = w * (0.8 + 0.5 * rnd(i + 9)) * mix(0.3, 1, e), k = lift(a, atan2(abs(a[0]), a[2])) - h * 0.5 * (1 - e), t = tone(a) * (0.8 + 0.36 * rnd(i + 5)), first = H.n; // down to a stubble by the hairline
    for (const [along, up, wide, high, dim] of [[0, -0.7, 0.6, 0.9, 0.78], [0.42, 0.1, 1, 1, 1], [1, 0.5, 0, 0, 1.08]]) for (const c of wide ? [-1, 0, 1] : [0]) {
      const o = k + h * up + (c ? 0 : h * high * 0.8); H.pos.push(a[0] + f[0] * L * along + sx * W * wide * c + N[0] * o, a[1] + f[1] * L * along + sy * W * wide * c + N[1] * o, a[2] + f[2] * L * along + sz * W * wide * c + N[2] * o);
      const q = c * 0.62, r = along * 0.3 - 0.12; H.nor.push(...unit(N[0] + sx * q + f[0] * r, N[1] + sy * q + f[1] * r, N[2] + sz * q + f[2] * r)); H.uv.push(c * W + rnd(i), along); H.flow.push(...f, 2 + 20 * W); const b = t * dim * (c ? 0.84 : 1); H.col.push(b, b, b);
    }
    for (const [p, q, r] of [[0, 3, 1], [1, 3, 4], [1, 4, 2], [2, 4, 5], [3, 6, 4], [4, 6, 5]]) H.idx.push(first + p, first + r, first + q); H.n += 7;
  }
}

/** Hair that has been combed: every lock starts at the hairline and runs the way `flow` says, side by side with the next, on a cap `lift` thick. */
function combed(H, flow, lift, { skip, n = 34, len = 0.34, vary = 0.2, w = 0.0165, h = 0.006, from = -PI, to = PI, inset = 0.0025, stop, cut, tail = 2.6, steps = 12, crest = 0.5 }) {
  for (let i = 0; i < n; i++) {
    const a = from + (i + 0.5 + 0.45 * (rnd(i + 22) - 0.5)) * (to - from) / n;
    if (skip?.(abs(a))) continue;
    const p = polar(along(LINE, abs(a)) + (inset.call ? inset(abs(a), i) : inset) + 0.006 * rnd(i + 47));
    const start = [sin(p) * sin(a) * 0.166, MY + cos(p) * 0.166, MZ + sin(p) * cos(a) * 0.166];
    const way = trace(start, flow, (len.call ? len(start) : len) * (1 + vary * (rnd(i + 3) - 0.5)), steps, stop, 0.007);
    const m = way.length - 1;
    if (m < 5) continue;
    // A lock glides out of the cap as it swells, starting a few millimetres
    // either side of its neighbours. Keep the lower side bedded in the hair.
    const rise = 0.035 + 0.31 * rnd(i + 21) + crest * 0.28;
    const length = 0.14 + 0.17 * rnd(i + 38);
    lay(H, way, {
      w: w * (0.85 + 0.35 * rnd(i)), h: h * 0.76, root: 0.03, belly: 0.24, tip: tail,
      melt: 1, flatness: 0.49, dark: 0.14, tone: light(way[m >> 1]) * (0.92 + 0.16 * rnd(i + 5)),
      ride: (t, k) => {
        const s = way[k], base = lift(s, atan2(abs(s[0]), s[2]));
        const on = mix(0.16, rise, sm(0, length, t)) - 0.49 * sm(0.66, 1, t);
        return under(cut, s[1], base + h * on, 0.011);
      },
    }, i);
  }
}
/**
 * A ringlet: one lock wound like a spring, tightly enough that its turns overlap, so only the outside of it is made, round a dark core that stops you looking in at the ends. It stands
 * up from its root and then lies along the head, the way `fall` says, for `len`. `r` is how far it is from its middle to its outside, `high` how far off the cap it lies.
 */
const COIL = (PHONE ? [-1.9, 0, 1.9] : [-1.9, -0.95, 0, 0.95, 1.9]).map((q) => [sin(q), cos(q) * (cos(q) > 0 ? 1 : 0.5), sin(q), cos(q)]);
function ringlet(H, c, fall, lift, i, { len, r, high, turns, cut, tone = 1 }) {
  const n = c.slice(3), f = flat(fall, ...n), e = scalp(c[0] + f[0] * len, c[1] + f[1] * len, c[2] + f[2] * len), off = (p) => lift(p, atan2(abs(p[0]), p[2])) * 0.75, wire = r * 0.42, wide = (len / turns) * 0.62, first = H.n, S = Math.round(turns * fewer(13)), turn = i % 2 ? 1 : -1, start = rnd(i + 12) * 6.3, shift = rnd(i) * 0.5, lit = tone * light(c);
  const a = under(cut, c[1], off(c) + high, 0.009) + r * 0.9, b = under(cut, e[1], off(e) + high * 0.6, 0.009), A = [0, 1, 2].map((q) => c[q] + n[q] * (off(c) - r) - f[q] * r * 0.4), B = [0, 1, 2].map((q) => c[q] + n[q] * a + f[q] * len * 0.12), C = [0, 1, 2].map((q) => e[q] + e[q + 3] * b);
  const mid = (s) => [0, 1, 2].map((q) => A[q] * (1 - s) ** 2 + B[q] * 2 * s * (1 - s) + C[q] * s * s), at = (s) => { // the middle of the lock there, and which way is out of the spring
    const T = unit(...[0, 1, 2].map((q) => (1 - s) * (B[q] - A[q]) + s * (C[q] - B[q]))), U = flat(n, ...T), p = start + turn * s * turns * 2 * PI, x = cos(p), y = sin(p), O = unit(U[0] * x + (T[1] * U[2] - T[2] * U[1]) * y, U[1] * x + (T[2] * U[0] - T[0] * U[2]) * y, U[2] * x + (T[0] * U[1] - T[1] * U[0]) * y), R = (r - wire) * (1 - 0.6 * s ** 3); return [...mid(s).map((v, q) => v + O[q] * R), ...O];
  };
  for (let k = 0; k <= S; k++) {
    const s = k / S, P = at(s), p0 = at(max(0, s - 0.01)), p1 = at(min(1, s + 0.01)), T = unit(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]), U = flat(P.slice(3), ...T), V = [T[1] * U[2] - T[2] * U[1], T[2] * U[0] - T[0] * U[2], T[0] * U[1] - T[1] * U[0]], size = max(0.02, (0.8 + 0.2 * sm(0, 0.1, s)) * max(0, 1 - s ** 7) ** 0.7), W = wide * size, h = wire * size;
    for (const [x, y, nx, ny] of COIL) { H.pos.push(P[0] + V[0] * x * W + U[0] * y * h, P[1] + V[1] * x * W + U[1] * y * h, P[2] + V[2] * x * W + U[2] * y * h); H.nor.push(...unit(V[0] * nx / wide + U[0] * ny / wire, V[1] * nx / wide + U[1] * ny / wire, V[2] * nx / wide + U[2] * ny / wire)); H.uv.push(x * wide + shift, s); H.flow.push(...T, 2 + 20 * wide); const t = lit * (1 - 0.62 * (1 - max(0, ny)) ** 1.5) * (0.74 + 0.26 * sm(0, 0.32, s)) * (1 + 0.1 * s); H.col.push(t, t, t); }
    const w = COIL.length; if (k < S) for (let j = 0; j + 1 < w; j++) { const v = first + k * w + j; H.idx.push(v, v + 1, v + w, v + 1, v + w + 1, v + w); }
  }
  H.n += (S + 1) * COIL.length;
  lay(H, [0.02, 0.2, 0.45, 0.7, 0.88].map((s) => [...mid(s), ...n]), { w: r - wire * 0.7, h: r - wire * 0.7, root: 0.7, belly: 0.3, tip: 3, dark: 0.3, sides: 5, tone: lit * 0.4 }, i);
}
/** A tuft of the tightest curls: most of a turn of a fat spring `r` across, closing to a point at the top. It's made of very little, as it takes a thousand. `m` is the way the head faces there: they catch the light mostly as one soft mass. */
function knot(H, [x, y, z], n, m, r, i, tone) {
  const e1 = flat([sin(i), cos(i * 1.7), 0.4], ...n), e2 = [n[1] * e1[2] - n[2] * e1[1], n[2] * e1[0] - n[0] * e1[2], n[0] * e1[1] - n[1] * e1[0]], first = H.n, turn = i % 2 ? 1 : -1, S = fewer(6);
  for (let k = 0; k <= S; k++) {
    const s = k / S, a = turn * s * 5.1, R = r * (0.6 - 0.24 * s), up = r * (0.05 + 0.62 * sin(s * 2)), fat = r * (k === S ? 0.05 : 0.4 * (1 - 0.35 * s * s)), ca = cos(a), sa = sin(a), rx = e1[0] * ca + e2[0] * sa, ry = e1[1] * ca + e2[1] * sa, rz = e1[2] * ca + e2[2] * sa, tx = turn * (e2[0] * ca - e1[0] * sa), ty = turn * (e2[1] * ca - e1[1] * sa), tz = turn * (e2[2] * ca - e1[2] * sa);
    for (let q = 0; q < 4; q++) { const b = (q + 0.5) * PI * 0.5, u = cos(b), v = sin(b), nx = rx * u + n[0] * v, ny = ry * u + n[1] * v, nz = rz * u + n[2] * v; H.pos.push(x + rx * R + n[0] * up + nx * fat, y + ry * R + n[1] * up + ny * fat, z + rz * R + n[2] * up + nz * fat); H.nor.push(...unit(nx + m[0] * 1.5, ny + m[1] * 1.5, nz + m[2] * 1.5)); H.uv.push(u * fat, s); H.flow.push(tx, ty, tz, 2); const t = tone * (0.68 + 0.32 * sm(-0.55, 0.6, v + s * 0.35 + u * 0.25)); H.col.push(t, t, t); }
  }
  for (let k = 0; k < S; k++) for (let q = 0; q < 4; q++) { const a = first + k * 4 + q, b = first + k * 4 + ((q + 1) % 4); if (turn > 0) H.idx.push(a, b, a + 4, b, b + 4, a + 4); else H.idx.push(a, a + 4, b, b, a + 4, b + 4); }
  H.n += (S + 1) * 4;
}
/** Every lock runs to one place at the back and is tied there. */
const tied = (H, cut, [gx, gy, gz], reach) => {
  const near = (s) => hypot(s[0] - gx, s[1] - gy, s[2] - gz), stop = (s) => near(s) < reach, out = unit(0, gy - MY, gz - MZ);
  const flow = (x, y, z) => { const q = unit(gx - x, gy - y, gz - z), o = sm(-0.02, 0.06, z) * sm(0.2, 0.3, y), ear = sm(0.1, 0.14, abs(x)) * sm(-0.075, -0.01, z) * sm(0.262, 0.2, y); return [q[0], q[1] + o * 0.5 + ear * 1.1, q[2]]; }, lift = (s) => { const e = edge(s[0], s[1], s[2]); return under(cut, s[1], -0.004 + 0.0047 * sm(-0.0085, -0.0005, e) + 0.0095 * sm(0, 0.03, e)); };
  cap(H, lift, { cover: (s, a) => fade(edge(s[0], s[1], s[2]), a, 0.02), flow, tone: light, wispy: true, strand: (s) => atan2(s[0], (s[2] - gz) * out[1] - (s[1] - gy) * out[2]) * 0.135 });
  for (const [x, y, z, i] of roots(290, (x, y, z) => edge(x, y, z) > 0.022 && near([x, y, z]) > reach + 0.034 && !(cut && y > cut + 0.02)).sort((a, b) => near(b) - near(a))) { // what grows nearest to where it's tied lies on top, and all of it gets narrower on the way there
    const way = trace([x, y, z], flow, min(near([x, y, z]) - reach + 0.012, 0.2 * (0.75 + 0.5 * rnd(i))), 10, stop), m = way.length - 1; if (m > 3) grow(H, way, lift, { w: 0.0098 * (0.6 + 0.8 * rnd(i + 9)), h: 0.0046, crest: 0.25 + 0.5 * rnd(i + 21), out: 0.8, root: 0.03, belly: 0.6, tip: 1.9, cut, tone: light(way[m >> 1]) * (0.84 + 0.32 * rnd(i + 5)) }, i);
  }
  combed(H, flow, lift, { n: 78, inset: (a, i) => 0.0025 + sm(1.84, 2.2, a) * (0.007 + 0.02 * rnd(i + 90)), skip: (a) => a > 0.93 && a < 1.84, // up from the nape they come out of the wisps, each from its own height: all from the line itself, their points made it a saw
    len: (s) => min(0.42, near(s) * 1.35), w: 0.0122, h: 0.0052, crest: 0.3, stop, cut, tail: 6, steps: 13 });
};
const HAIR = {
  short: (H, cut) => shortCut(H, cut),
  buzz: (H, cut) => {
    const lift = (s) => { const e = edge(s[0], s[1], s[2]); return under(cut, s[1], -0.004 + 0.0047 * sm(-0.0085, -0.0005, e) + 0.0036 * sm(0, 0.014, e)); }; cap(H, lift, { cover: (s, a) => fade(edge(s[0], s[1], s[2]), a, 0.022), flow: WHORL, tone: (s) => 0.86 * light(s) }); nap(H, lift, 1700, (x, y, z) => fade(edge(x, y, z), atan2(abs(x), z), 0.022) > 1.1 && !(cut && y > cut + 0.02), light); // none where the clipping lets the skin through: a bristle there is a black speck on his neck
  },
  slick: (H, cut) => {
    const flow = (x, y, z) => { const back = sm(0.0, -0.13, z), low = sm(0.3, 0.2, y); return [-x * 2.4 * back - 0.33 * sm(0.18, 0.32, y) * sm(0, 0.095, z), mix(0.3 * sm(0, 0.1, z) - 0.3 * low * sm(0.06, -0.02, z), -1.25, back), mix(-1, -0.6, back)]; }, [lift] = clipped(cut, 0.0125, 0.03), stop = (s) => s[2] < 0.03 && edge(s[0], s[1], s[2]) < 0.014;
    cap(H, lift, { cover: (s, a) => fade(edge(s[0], s[1], s[2]), a, 0.034), flow, tone: light, wispy: true });
    for (const [x, y, z, i] of roots(270, (x, y, z) => edge(x, y, z) > 0.03 && y < 0.33 && z < 0.05 && !(cut && y > cut + 0.05)).sort((a, b) => a[1] - b[1])) { // the sides and the back, from the nape up, all combed the same way as the top that goes over them
      const way = trace([x, y, z], flow, 0.15 * (0.75 + 0.5 * rnd(i)), 8, stop), m = way.length - 1; if (m > 4) grow(H, way, lift, { w: 0.0135 * (0.75 + 0.6 * rnd(i + 9)), h: 0.0056, crest: 0.28 + 0.4 * rnd(i + 21), root: 0.2, belly: 0.45, tip: 2.6, cut, tone: light(way[m >> 1]) * (0.86 + 0.28 * rnd(i + 5)) }, i);
    }
    combed(H, flow, lift, { n: 37, from: -1.22, to: 1.22, len: 0.4, vary: 0.5, w: 0.0148, h: 0.0062, stop, cut, steps: 19 });
  },
  quiff: (H, cut) => {
    shortCut(H, cut, { top: false }); const [lift] = clipped(cut);
    for (const [row, n, back, tall] of [[0, 13, 0, 0.058], [1, 12, 0.036, 0.05], [2, 11, 0.074, 0.038], [3, 9, 0.112, 0.024]]) for (let i = 0; i < n; i++) { // waves of it, the first the highest, all going up and over and off to one side
      const u = ((i + 0.5 + (row % 2) * 0.4) / n) * 2 - 1, p = scalp(u * 0.128 - 0.012, MY + 0.131 + back * 0.52 - 0.025 * u * u, MZ + 0.119 - back), way = trace(p, (a, b, c, s) => [0.55 + 0.5 * s - a * 2.2, 0.5, -1], (0.15 + 0.05 * rnd(i + row * 9)) * (1 - 0.2 * abs(u)), 13), up = tall * (1 - 0.5 * u * u) * (0.86 + 0.28 * rnd(i + 3 + row));
      lay(H, way, { w: 0.0215 * (0.8 + 0.45 * rnd(i + 7 + row)), h: 0.009, root: 0.77, belly: 0.22, tip: 2.35, glow: 0.58, melt: 0.21, ride: (s, k) => lift(way[k], 0) * 0.75 - 0.006 * (1 - sm(0, 0.19, s)) + up * sin(min(1, s * 1.04) ** 0.82 * PI * 0.94) ** 0.99, tone: 0.98 * (0.84 + 0.32 * rnd(i + row * 5)) }, i + row * 20);
    }
  },
  mohawk: (H) => {
    const lift = (s) => { const e = edge(s[0], s[1], s[2]); return -0.004 + 0.0047 * sm(-0.0085, -0.0005, e) + 0.0014 * sm(0, 0.01, e); };
    cap(H, lift, { cover: (s, a) => fade(edge(s[0], s[1], s[2]), a, 0.03), flow: WHORL, tone: () => 0.55, shorn: true });
    const n = 21; for (const [row, side] of [-1, 1, 0].entries()) for (let i = 0; i < n; i++) { // stood up with a great deal of soap: the outer rows lean in and the middle one stands proud of them
      const t = (i + row * 0.33) / n, a = mix(0.98, -1.72, t) + 0.05 * (rnd(i + row * 7) - 0.5), p = scalp(side * 0.0135, MY + cos(a), MZ + sin(a)), long = mix(0.1, 0.15, sin(PI * min(1, t * 1.3) ** 0.8)) * (1 - 0.5 * sm(0.72, 1, t)) * (side ? 0.82 : 1) * (0.86 + 0.28 * rnd(i + row * 13)), T = [0, -sin(a), cos(a)], lean = 0.3 + 0.35 * rnd(i + 9 + row), out = side * (0.006 + 0.012 * rnd(i + row * 3));
      lay(H, Array.from({ length: 9 }, (_, k) => { const s = k / 8, o = long * s, b = lean * o * s; return [p[0] + out * s * (1.6 - s), p[1] + p[4] * (o - 0.014) - T[1] * b, p[2] + p[5] * (o - 0.014) - T[2] * b, side || (i % 2 ? 1 : -1), 0.05, 0]; }), { w: 0.0225 * (0.8 + 0.4 * rnd(i + row)), h: 0.0095, root: 0.7, belly: 0.35, tip: 1.6, dark: 0.26, groove: 0.36, tone: (side ? 0.84 : 0.98) * (0.84 + 0.28 * rnd(i + 3 + row)) }, i + row * 30);
    }
  },
  wild: (H) => { // he's had both hands in it all day: it stands off his head in clumps, all lengths, going every way there is
    const lift = (s) => { const e = edge(s[0], s[1], s[2]); return -0.004 + 0.0047 * sm(-0.0085, -0.0005, e) + 0.018 * sm(0, 0.035, e); }, flow = SWEPT(0.2); cap(H, lift, { cover: (s, a) => fade(edge(s[0], s[1], s[2]), a, 0.02), flow, tone: (s) => 0.74 * light(s) });
    for (const [x, y, z, i] of roots(132, (x, y, z) => edge(x, y, z) > (z > 0.05 ? 0.004 : 0.012) && !(abs(x) > 0.128 && y < 0.225 && z > -0.05))) {
      const c = scalp(x, y, z), n = c.slice(3), g = away(x, y, z), near = sm(0.1, 0.03, dist(x, y, z)), J = (k) => rnd(i * 3 + k) - 0.5, f = flat([g[0] + J(1) * (0.8 + near), g[1] * 0.6 + J(2) * 0.7, g[2] + J(3) * (0.8 + near)], ...n), v = [f[1] * n[2] - f[2] * n[1], f[2] * n[0] - f[0] * n[2], f[0] * n[1] - f[1] * n[0]], brow = sm(0.06, 0.11, z), L = (0.092 + 0.065 * rnd(i + 8)) * (1 - 0.3 * sm(0.17, 0.08, y)) * (1 - 0.25 * brow), rise = mix(0.45, 0.95, max(near, sm(0.24, 0.33, y))) + 0.45 * J(7) + 0.35 * brow, bend = J(9) * 0.7;
      for (let j = -1.5; j <= 1.5; j++) { // four to a clump, fanned at the root and drawn together at the tip
        const root = scalp(x + v[0] * j * 0.0145 - f[0] * 0.016, y + v[1] * j * 0.0145 - f[1] * 0.016, z + v[2] * j * 0.0145 - f[2] * 0.016), l = L * (1 - 0.13 * abs(j) - 0.12 * rnd(i + j + 60)), up = 0.012 + 0.004 * rnd(i + j);
        lay(H, Array.from({ length: 7 }, (_, m) => { const s = m / 6, A = (1 - s) ** 2, B = 2 * s * (1 - s), C = s * s; return [...[0, 1, 2].map((q) => A * (root[q] + root[q + 3] * 0.006) + B * (c[q] + f[q] * l * 0.52 + n[q] * (l * 0.16 + up) + v[q] * j * 0.0125) + C * (c[q] + f[q] * l * 0.82 + n[q] * (l * rise + up) + v[q] * (l * bend + j * 0.0032))), ...[0, 1, 2].map((q) => n[q] - f[q] * rise * s * 1.2 + v[q] * j * 0.22 * (1 - s))]; }), { w: 0.0175, h: 0.0082, root: 0.4, belly: 0.4, tip: 1.6, dark: 0.24, groove: 0.3, glow: 1.5, tone: light(c) * (0.8 + 0.16 * (2 - abs(j)) + 0.16 * rnd(i + j + 5)) * 0.9 }, i * 5 + j);
      }
    }
  },
  curly: (H, cut) => { // piled up on top, close to the head at the sides and the nape, and packed so that they hide what they grow from
    const [lift] = clipped(cut, 0.02, 0.03), top = (s) => sm(0.2, 0.31, s[1]), fall = (x, y, z) => { const [ax, ay, az] = away(x, y, z); return [ax, ay * 0.8 - 0.6 * sm(0.3, 0.2, y), az + 0.5 * sm(0.02, 0.1, z)]; };
    cap(H, lift, { cover: (s, a) => fade(edge(s[0], s[1], s[2]), a, 0.02), flow: SWEPT(0), tone: (s) => 0.32 * light(s), comb: 0 });
    const one = (c, way, i, k, o) => { const u = top(c), r = k * (0.88 + 0.3 * rnd(i + 2)); ringlet(H, c, way, lift, i, { len: 0.047 * r, r: 0.0172 * r, high: 0.003 + 0.02 * u * rnd(i + 4), turns: 2 + 0.7 * rnd(i + 6), cut, tone: 0.84 + 0.3 * rnd(i + 5), ...o }); };
    for (const [x, y, z, i] of roots(290, (x, y, z) => edge(x, y, z) > 0.019 && !(cut && y > cut + 0.004))) { const c = scalp(x, y, z), g = fall(x, y, z), j = (k) => 1.1 * (rnd(i * 3 + k) - 0.5); one(c, [g[0] + j(1), g[1] + j(2), g[2] + j(3)], i, mix(0.82, 1.14, top(c))); }
    if (!cut) for (let i = 0; i < 48; i++) { // the ones at the edge come out over the forehead and the temples, so that no line shows where it starts
      const a = mix(-PI, PI, (i + 0.5) / 48) + 0.05 * (rnd(i + 70) - 0.5), front = sm(1.25, 0.8, abs(a)), y = along(LINE, abs(a)) + mix(0.012, 0.022, front), r = 0.166, p = polar(y), c = scalp(sin(p) * sin(a) * r, MY + cos(p) * r, MZ + sin(p) * cos(a) * r), g = away(c[0], c[1], c[2]);
      one(c, [g[0] + 0.7 * (rnd(i + 71) - 0.5), g[1] - 0.6, g[2]], i + 700, mix(0.68, 0.92, front), { high: mix(0.001, 0.007, front) });
    }
  },
  afro: (H) => {
    const round = (s) => { const e = edge(s[0], s[1], s[2]), t = min(1, max(0, e) / 0.07), up = sm(0.1, 0.3, s[1]); return e < 0 ? -0.004 + 0.0047 * sm(-0.0085, -0.0005, e) : 0.0007 + (0.07 + 0.014 * up) * sqrt(1 - (1 - t) ** 2); }, tuft = [];
    cap(H, round, { cover: () => 1, flow: SWEPT(0), tone: (s) => 0.7 * light(s), rows: 26, comb: 0 }); // dark, being what is seen between the tufts, right up to where it comes out of the skin: it stands so steeply there that a fade would be a band of airbrushing 2 cm wide
    for (const [x, y, z, i] of roots(960, (x, y, z) => edge(x, y, z) > 0.0015, 0.7)) tuft.push([scalp(x, y, z), i]);
    for (const [c, i] of tuft) { // each a little spring standing off the head, leaning its own way, on the cap's own surface
      const on = round(c), j = (k) => rnd(i * 5 + k) - 0.5, R = 0.0165 + 0.007 * rnd(i + 1), n = unit(c[3] + j(1) * 0.9, c[4] + 0.1 + j(2) * 0.9, c[5] + j(3) * 0.9), up = on - 0.003 + 0.005 * sm(0.03, 0.07, on), o = [c[0] + c[3] * up, c[1] + c[4] * up, c[2] + c[5] * up]; knot(H, o, n, c.slice(3), R * (0.4 + 0.6 * sm(0, 0.045, on)), i, light(c) * (0.84 + 0.34 * rnd(i + 5)));
    }
  },
  // What is left when the top has gone, and the few long ones he combs across it.
  ring: (H, cut) => {
    const top = (s) => 0.28 - s[1] - 0.009 * sin(s[0] * 40) - 0.39 * max(0, s[2]), flow = (x, y, z) => [x * 0.3, -0.55 - 0.5 * sm(0, -0.1, z), -0.8 * sm(-0.14, -0.05, z)], worn = (a, b) => min(a, b) - max(0, 0.034 - abs(a - b)) ** 2 / 0.136, lift = (s) => { const e = worn(edge(s[0], s[1], s[2]), top(s)); return under(cut, s[1], -0.004 + 0.0047 * sm(-0.0085, -0.0005, e) + 0.0105 * sm(0.002, 0.045, e)); }; // it has worn away roundly at the temples, with no corner there
    cap(H, lift, { cover: (s, a) => { const e = edge(s[0], s[1], s[2]), t = top(s), k = fade(e, a, 0.034); return min(k, t / (0.017 * max(0.3, hypot(s[3], s[5]))), fade(worn(e, t), a, 0.034)); }, flow, tone: light, wispy: true });
    for (const q of [-1, 1]) for (let i = 0; i < 18; i++) { // from the temples back over the ears. The sideburns are left to the cap: locks as short as they'd have to be look like beads
      const j = i + 60 + 40 * q, y = mix(0.262, 0.214, (i % 9 + rnd(j)) / 9); let a = 0.7; while (a < 1.2 && along(LINE, a) > y) a += 0.01; a += 0.05 + 0.12 * rnd(j + 1) + (i > 8 ? 0.33 : 0);
      const p = polar(y), way = trace([q * sin(p) * sin(a) * 0.166, y, MZ + sin(p) * cos(a) * 0.166], (x, b, zz) => [0, -0.12 - 1.6 * sm(-0.03, -0.09, zz), -1], 0.13, 8, (s) => worn(edge(s[0], s[1], s[2]), top(s)) < 0.004); if (way.length > 4) grow(H, way, lift, { w: 0.0105 + 0.004 * rnd(j + 3), h: 0.0054, root: 0.05, crest: 0.45, tip: 2.6, cut, tone: light(way[2]) * (0.88 + 0.24 * rnd(j + 4)) }, i + 400 + q * 40);
    }
    for (const [x, y, z, i] of roots(430, (x, y, z) => edge(x, y, z) > 0.026 && top([x, y, z]) > -0.004 && z < 0.045)) { const way = trace([x, y, z], (a, b, c) => { const f = flow(a, b, c), q = (rnd(i + 40) - 0.5) * 0.34; return [f[0] + q, f[1], f[2] + q * 0.5]; }, 0.135 * (0.75 + 0.5 * rnd(i)), 8, (s) => edge(s[0], s[1], s[2]) < 0.014), m = way.length - 1; if (m > 3 && !(cut && way[m][1] > cut - 0.006)) grow(H, way, lift, { w: 0.0128 * (0.7 + 0.6 * rnd(i + 9)), h: 0.0052, crest: 0.25 + 0.4 * rnd(i + 21), root: 0.06, belly: 0.42, tip: 2.8, cut, tone: light(way[m >> 1]) * (0.88 + 0.26 * rnd(i + 5)) }, i); }
    if (!cut) for (let i = 0; i < 28; i++) {
      // Each little group comes out of the same thinning hairline,
      // above the temple. Keep the sweep clear of a raised eyebrow.
      const b = i % 6, z = 0.029 - b * 0.017 + (rnd(i + 2) - 0.5) * 0.015;
      const way = trace([-0.152, 0.247 - 0.003 * b, z], (x, y, zz, t) =>
        [1, 0, 0.24 * (0.28 - t) + 0.076 * sin(t * 9 + b) + 0.09 * (rnd(i + 11) - 0.5)],
      0.276 + 0.084 * rnd(i), 21, (s) => s[0] > 0.126);
      lay(H, way, {
        w: 0.0022 + 0.0027 * rnd(i + 7), h: 0.0022, root: 0.18, belly: 0.22,
        tip: 2.7, sides: 7, flatness: 0.13, melt: 0.78,
        ride: (t) => mix(-0.0025, 0.0006 + 0.0015 * rnd(i), sm(0, 0.17, t) * sm(1, 0.75, t)),
        tone: 0.86 + 0.24 * rnd(i),
      }, i + 300);
    }
  },
  // Parted near the middle and tucked behind the ears.
  long: (H, cut) => {
    const PART = 0.026, dir = (a, y) => { const p = polar(y); return [sin(p) * sin(a), cos(p), sin(p) * cos(a)]; }, lift = (s) => { const e = edge(s[0], s[1], s[2]); return under(cut, s[1], -0.004 + 0.0047 * sm(-0.0085, -0.0005, e) + 0.013 * sm(0, 0.03, e) - 0.009 * Math.exp(-(((s[0] - PART) / 0.006) ** 2)) * sm(-0.1, -0.04, s[2])); };
    cap(H, lift, { cover: (s, a) => fade(edge(s[0], s[1], s[2]), a, 0.02), flow: (x, y, z) => { const q = x - PART * sm(-0.12, -0.06, z); return [Math.sign(q) * sm(0.2, 0.3, y), -1, -0.8 * sm(-0.1, 0.05, z)]; }, tone: light });
    let i = 0; for (const [layer, n] of [[0, 14], [1, 15]]) for (const side of [-1, 1]) for (let k = 0; k < n; k++) { // each lies over the edge of the next, as tiles do, or they'd cut through one another
      const t = (k + 0.5 + layer * 0.3) / n, z = mix(0.127, -0.1, min(1, t * 1.12)), root = scalp((PART * (1 - sm(0.55, 0.95, t)) + side * 0.004) * 1.02, MY + sqrt(max(0, 0.0274 - z * z)), MZ + z), a = unit(root[0], root[1] - MY, root[2] - MZ), b = dir(side * mix(1.98, 3.16, t ** 0.85), 0.13), w = Math.acos(min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])), way = [], M = 11, J = (q) => rnd(i * 7 + q), over = sm(0.55, 0.8, t), lap = unit(side * over, 0, over - 1);
      const late = layer ? 0 : 0.4 * sm(0.45, 0.8, t), pile = 0.0026 * n * max(0, min(t - 0.42, 1 - t)); // they crowd together at the crown, so each comes out from under the last there, and the lower layer starts further down, out of sight
      for (let j = 0; j <= M; j++) { const s = j / M, u = mix(late, 1, s), p = sin((1 - u) * w) / sin(w), q = sin(u * w) / sin(w), high = 0.05 * sin(u * PI) * sm(0.5, 0, t), c = scalp(a[0] * p + b[0] * q, MY + a[1] * p + b[1] * q + high, MZ + a[2] * p + b[2] * q), o = under(cut, c[1], lift(c) + mix(-0.013, 0.0045 + 0.0075 * layer + pile * sm(0.75, 0.2, u), sm(0, 0.17, s)) + 0.0025 * J(9) * (1 - sm(0.4, 0.6, t)), 0.013 + pile); way.push([c[0] + c[3] * o, c[1] + c[4] * o, c[2] + c[5] * o, c[3] + lap[0] * 0.42, c[4], c[5] + lap[2] * 0.42]); }
      let [x, y, zz] = way[M]; const o = unit(x, 0, zz - 0.02), end = mix(-0.075, -0.155, sm(0.1, 0.6, t)) - 0.05 * J(3) + 0.035 * layer, steps = 9, fall = (y - end) / steps, wave = 0.0032 + 0.003 * J(5), at = J(6) * 6; for (let j = 1; j <= steps; j++) { y -= fall; const s = j / steps; x = x * (1 - 0.022 * sm(0, 0.3, s) * sm(1, 0.5, s)) + o[0] * (0.0035 - 0.004 * s) + wave * sin(j * 0.95 + at); zz += o[2] * (0.0035 - 0.005 * s) + wave * 0.6 * cos(j * 0.8 + at); way.push([x, y, zz, o[0] + lap[0] * 0.42, 0.02 + 0.3 * max(0, s - 0.6), o[2] + lap[2] * 0.42]); }
      lay(H, way, { w: 0.0215 * (0.8 + 0.4 * J(1)), h: 0.0088, root: 0.35, belly: 0.25, tip: 3.6, dark: 0.34, glow: 1.2, groove: 0.26, tone: (0.8 + 0.14 * layer) * (0.84 + 0.32 * J(2)) }, i++);
    }
  },
  ponytail: (H, cut, at) => tied(H, cut, at, 0.03),
  bun: (H) => {
    const s = scalp(0, 0.352, -0.112), B = s.slice(0, 3), n = s.slice(3), C = [0, B[1] + n[1] * 0.052, B[2] + n[2] * 0.052], f = [0, -n[2], n[1]]; tied(H, 0, B, 0.028); // wound round on itself, and the end tucked in
    for (const s of [-1, 1]) lay(H, Array.from({ length: 7 }, (_, k) => { const t = (k / 6 - 0.5) * 0.088; return [C[0], C[1] + n[1] * t, C[2] + n[2] * t, 0, f[1] * s, f[2] * s]; }), { w: 0.043, h: 0.043, root: 0.55, belly: 0.45, tip: 3, dark: 0.1, tone: 0.7 }, 80 + s);
    for (let i = 0; i < 9; i++) lay(H, Array.from({ length: 11 }, (_, k) => { const s = k / 10, p = mix(2.55, 0.05, s), a = i * 0.698 + s * 2.5, X = sin(p) * cos(a), Y = sin(p) * sin(a), Z = cos(p) * 0.86, u = [X, n[1] * Z + f[1] * Y, n[2] * Z + f[2] * Y], r = 0.046; return [C[0] + u[0] * r, C[1] + u[1] * r, C[2] + u[2] * r, ...u]; }), { w: 0.0205, h: 0.0115, root: 0.5, belly: 0.4, tip: 3, tone: 0.86 + 0.22 * rnd(i) }, i + 90);
  },
};

// The tail of a ponytail, which hangs from the back of the head.
const TAIL = [0, 0.252, -0.182];
/** Where a ponytail is tied: high at the back, or through the gap over the strap of a cap, or else low down, where whatever he has on his head leaves off. */
export const tieAt = (hat, cut) => (!hat ? TAIL : hat === 'cap' ? [0, 0.283, -0.172] : [0, cut - 0.057, -0.192]);
export const tailGeo = (at) => cached(`ponytail-${at}`, () => {
  const H = begin(), brief = min(1, 0.78 + 3 * max(0, at[1] - 0.18)), spine = [[0.264, -0.168], [0.254, -0.187], [0.24, -0.2025], [0.212, -0.217], [0.172, -0.2225], [0.124, -0.221], [0.072, -0.2155], [0.02, -0.208], [-0.032, -0.201]], fat = [0.012, 0.0125, 0.0138, 0.026, 0.034, 0.0345, 0.029, 0.0195, 0.008];
  for (let i = 0; i < 11; i++) { const inner = i > 7, a = (i / (inner ? 3 : 8)) * PI * 2 + 0.3, long = 1 - 0.18 * rnd(i + 4); lay(H, spine.map(([y, z], k) => { const r = fat[k] * (inner ? 0.35 : 0.72), q = a + k * 0.12; return [cos(q) * r + 0.004 * sin(k + i), at[1] - 0.002 + (y - 0.25) * (y < 0.25 ? long * brief : long), z + sin(q) * r + at[2] - TAIL[2], cos(q), 0.05, sin(q)]; }), { w: 0.0185, h: 0.011, root: 0.45, belly: 0.4, tip: 2.4, tone: 0.86 + 0.24 * rnd(i + 5) }, i + 60); }
  return finish(H);
});

// ------------------------------------------------------------------ beards
/** Goes smoothly through [bearing from the front, height] in turn, without going past any of them. */
const through = (T) => { const slope = T.map((p, i) => { if (!i || i === T.length - 1) return 0; const [a, b, c] = [T[i - 1], p, T[i + 1]], l = (b[1] - a[1]) / (b[0] - a[0]), r = (c[1] - b[1]) / (c[0] - b[0]); return l * r <= 0 ? 0 : (2 * l * r) / (l + r); }); return (a) => { let i = 1; while (i < T.length - 1 && T[i][0] < a) i++; const [a0, y0] = T[i - 1], [a1, y1] = T[i], w = a1 - a0, t = min(1, max(0, (a - a0) / w)), u = 1 - t; return y0 * (1 + 2 * t) * u * u + y1 * t * t * (1 + 2 * u) + w * t * u * (slope[i - 1] * u - slope[i] * t); }; };
const LIPS = through([[0, 0.046], [0.25, 0.047], [0.36, 0.054], [0.45, 0.071], [0.53, 0.091], [0.62, 0.104], [0.74, 0.109], [0.88, 0.115], [1, 0.127], [1.08, 0.149], [1.14, 0.18], [1.2, 0.222], [1.26, 0.238], [1.33, 0.236], [1.38, 0.205], [1.41, 0.17], [1.47, 0.142], [1.57, 0.121], [1.66, 0.099], [1.71, 0.076]]);
const UNDERNEATH = through([[0, 0.0175], [0.35, 0.0195], [0.7, 0.026], [1.1, 0.0345], [1.4, 0.0435], [1.62, 0.057], [1.71, 0.076]]);
/** Places along the front of it, where the smallest locks come out, evenly spaced from the chin to the sideburn. */
const EDGE = (() => { const out = []; let a = 0.02, y = LIPS(a), left = 0; for (let b = 0.02; b < 1.24; b += 0.002) { const h = LIPS(b); left -= hypot((b - a) * 0.155, h - y); a = b; y = h; if (left <= 0) { out.push([a, y]); left += 0.0064; } } return out; })();
const OUTLINE = Array.from({ length: 231 }, (_, i) => { const b = (i / 230) * 1.71; return [b, LIPS(b), UNDERNEATH(b)]; });
/** How far inside the outline a place on the face is, in metres; negative is bare skin. */
const inside = (b, y) => { let d = 9; for (const [c, t, u] of OUTLINE) { const p = (b - c) * 0.155; if (p * p > d) continue; d = min(d, p * p + (y - t) ** 2, p * p + (y - u) ** 2); } return (b < 1.71 && y < LIPS(b) && y > UNDERNEATH(b) ? 1 : -1) * sqrt(d); };

const swoosh = (H, out, k, up = 1) => { for (const side of [-1, 1]) for (const [y0, y1, y2, w, r] of [[0.113, 0.106, 0.098, 0.0125, 0.012], [0.117, 0.115, 0.109, 0.011, 0.0165], [0.107, 0.0985, 0.0905, 0.0095, 0.0085]]) lay(H, trace([side * 0.004, y0, 0.16], (x, y, z, s) => [side, (s < 0.5 ? y1 - y0 : (y2 - y1) + 0.05 * up * s * s) / (out * 0.5), -0.2], out, 9), { w: w * k, h: 0.0085 * k, root: 0.55, belly: 0.3, tip: 2.1, ride: () => r * k - 0.004, tone: 0.86 + 0.3 * rnd(y0 * 999) }, y0 * 1e4 + side); };
const BEARDS = {
  tash: (H) => swoosh(H, 0.094, 1.12, 1.7),
  goatee: (H) => { // a tuft on the chin, coming to a point, and a small moustache to keep it company
    for (const [row, n, y, wide, long] of [[3, 9, 0.013, 0.088, 0.05], [2, 9, 0.024, 0.094, 0.058], [1, 7, 0.0345, 0.08, 0.064], [0, 5, 0.0425, 0.05, 0.068]]) for (let i = 0; i < n; i++) { const u = (i + 0.5) / n - 0.5, way = trace([u * wide, y - 0.05 * u * u, 0.14], (x) => [-x * 6, -1, 0.2], long * (0.9 + 0.2 * rnd(i + row * 9)), 8); lay(H, way, { w: (0.62 * wide) / n + 0.0035, h: 0.0062, root: 0.5, belly: 0.4, tip: 2, dark: 0.36, groove: 0.3, ride: (s) => -0.005 + (0.014 + 0.0026 * (3 - row) + 0.017 * s) * sm(0, 0.42, s) * (1 - 0.5 * abs(u)), tone: (0.78 + 0.05 * (3 - row)) * (0.86 + 0.28 * rnd(i + row * 5)) }, i + 500 + row * 20); }
    swoosh(H, 0.066, 0.8, -0.6);
  },
  full: (H) => {
    // The skin it grows from has an outline of its own: along the lower lip and round the corner of the mouth, over the cheek and up in front of the ear into the sideburn, then back
    // down behind the jaw and under the chin. Every point knows how far inside that it is, and is as thick and as dense as that allows.
    const at = (p, d) => { const chin = sm(0.066, 0.036, p[1]) * sm(0.95, 0.2, abs(p[0])), long = (0.0115 + 0.031 * chin) * sm(0, mix(0.034, 0.02, chin), d) * mix(1, 0.3, sm(0.11, 0.185, p[1])); return -0.004 + 0.005 * sm(-0.003, 0.001, d) + long; };
    const point = (a, y) => { const p = polar(y), s = scalp(0.17 * sin(a) * sin(p), y, MZ + 0.17 * cos(a) * sin(p)), d = inside(abs(a), y), k = at([a, y], d); return [s[0] + s[3] * k, s[1] + s[4] * k, s[2] + s[5] * k, s[3], s[4], s[5], d]; };
    const fall = (x, y, z) => [-x * 3, -1, sm(0.14, 0.02, z) * sm(0.02, 0.12, y) * 0.7 + 0.12], cols = 132, rows = 62, id = new Map();
    const vertex = (i, j) => {
      const key = i * 100 + j; if (id.has(key)) return id.get(key); const a = 1.78 * ((2 * i) / cols - 1), y = 0.244 - (0.238 * j) / rows, [x, h, z, nx, ny, nz, d] = point(a, y); H.pos.push(x, h, z); H.nor.push(nx, ny, nz); H.flow.push(...flat(fall(x, h, z), nx, ny, nz), min(1.4, max(0, d) / 0.0125));
      H.uv.push(a * 0.152 + 0.0016 * sin(a * 11 + y * 60), 1.1); const t = (0.8 + 0.1 * sm(0, 0.16, y)) * (1 + 0.035 * cos(31 * a + y * 40)); H.col.push(t, t, t); id.set(key, H.n); return H.n++;
    };
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { if (inside(abs(1.78 * ((2 * i + 1) / cols - 1)), 0.244 - (0.238 * (j + 0.5)) / rows) < -0.0045) continue; const [p, q, r, s] = [vertex(i, j), vertex(i + 1, j), vertex(i, j + 1), vertex(i + 1, j + 1)]; H.idx.push(p, r, q, q, r, s); }
    // On top of that lie locks, thin at the root and thrown a little apart. A row of small ones comes out all along the edge, so that it's never a line; longer ones overlap down the cheeks;
    // and round the chin their ends come clear and break up the outline.
    let seed = 760; const lock = (a, y, len, lean, o, free = 0) => {
      const N = 9, way = []; let b = a, h = y; for (let i = 0; i < N; i++) { const t = i / (N - 1); if (h > UNDERNEATH(abs(b)) + 0.004 || !way.length) way.push(point(b, h)); else { const p = way.at(-1), q = way.at(-2) ?? p, l = hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) || 1, g = 0.0006 + 0.0011 * free; way.push([p[0] + ((p[0] - q[0]) / l) * g, p[1] + ((p[1] - q[1]) / l - 0.5) * g, p[2] + ((p[2] - q[2]) / l + 0.5) * g, p[3], p[4], p[5], p[6]]); } b += ((lean + 0.35 * sin(t * PI + seed)) * len) / (N - 1) / 0.16; h -= len / (N - 1); }
      lay(H, way, { sides: 6, root: 0.13, tip: 1.7, belly: 0.42, dark: 0.24, melt: 0.5, flatness: 0.45, ...o }, seed++);
    };
    for (const d of [-1, 1]) {
      EDGE.forEach(([a, y], i) => { const r = (k) => rnd(i * 13 + k + d), up = sm(0.13, 0.2, y); lock(d * (a + 0.012 * (r(1) - 0.3)), y - 0.001 - 0.006 * r(2), 0.015 + 0.013 * r(3) + 0.012 * up, d * (0.32 * sm(0.3, 0.55, a) - 0.1) + 0.3 * (r(4) - 0.5), { sides: 5, w: 0.0026 + 0.0016 * r(5), h: 0.0014 + 0.0008 * r(6), tone: 0.8 + 0.26 * r(7), ride: (t) => -0.0014 + 0.0022 * sm(0, 0.4, t) }); });
      for (let row = 0; row < 4; row++) for (let i = 0; i < 13; i++) { const r = (k) => rnd(i * 17 + row * 71 + k + d * 5), a = 0.42 + ((i + 0.5 * (row % 2) + 0.5 * (r(1) - 0.5)) / 13) * 1.2, y = LIPS(a) - 0.011 - 0.023 * row - 0.008 * r(2); if (inside(a, y) < 0.006) continue; lock(d * a, y, 0.03 + 0.022 * r(3), d * -0.16 + 0.36 * (r(4) - 0.5), { w: 0.0052 + 0.003 * r(5), h: 0.0028 + 0.0012 * r(6), tone: 0.76 + 0.3 * r(7), ride: (t) => -0.0022 + 0.0042 * sm(0, 0.5, t) }, 0.5); }
    }
    for (let row = 0; row < 3; row++) for (let i = 0; i < 13; i++) { const r = (k) => rnd(i * 19 + row * 53 + k), a = (((i + 0.5 * (row % 2) + 0.4 * (r(1) - 0.5)) / 12) * 2 - 1) * (0.86 - 0.1 * row), y = min(LIPS(abs(a)) - 0.008, 0.052) - 0.012 * row; lock(a, y, 0.04 + 0.02 * r(3) - 0.006 * row, -a * 0.35 + 0.3 * (r(4) - 0.5), { w: 0.0062 + 0.003 * r(5), h: 0.0036 + 0.0014 * r(6), tone: 0.74 + 0.3 * r(7), ride: (t) => -0.0026 + 0.0055 * sm(0, 0.5, t) }, 1); }
    // Each half of the moustache starts under the nose, flat at the roots, and runs down into the beard past the corner of the mouth. Shorter wisps break the sweep.
    for (const d of [-1, 1]) for (let i = 0; i < 5; i++) {
      const r = [0.103, 0.092, 0.08, 0.066, 0.05][i] + 0.002 * d;
      const curve = Array.from({ length: 13 }, (_, j) => { const t = j / 12; return scalp(d * (t * r - 0.002), 0.113 + 0.006 * sin(t * PI) - 0.029 * t * t + [0, -0.008, 0.01, -0.0045, 0.0045][i] * sm(0, 0.5, t), 0.166 - 0.032 * t * t); });
      lay(H, curve, { w: [0.013, 0.008, 0.0075, 0.0065, 0.006][i], h: [0.0105, 0.0075, 0.0065, 0.0095, 0.0085][i], root: 0.4, tip: 2, belly: 0.32, tone: [0.94, 0.8, 1.06, 0.88, 1.12][i], dark: 0.2, ride: (t) => -0.001 + [0.0105, 0.009, 0.011, 0.0115, 0.0125][i] * sm(-0.07, 0.21, t) }, 819 + i * 5 + d);
    }
  },
};
export const beardGeo = (k) => cached(`beard-${k}`, () => { const H = begin(); BEARDS[k](H); return finish(H); });
/**
 * His left eyebrow: short hairs laid along the forehead, blunt towards the nose and thin at the temple. It's drawn in its own frame, facing straight out of the skin, so it can be tilted without either
 * end coming away. `sitBrow` puts one `y` up the face, leaning back just as far as the forehead does there. Low down it rides out over the eyelid.
 */
export const sitBrow = (b, y) => { const q = y - 0.24; b.position.y = y; b.position.z = 0.1372 - 0.354 * q - 4.39 * q * q + 0.0145 * sm(0.26, 0.236, y); b.rotation.x = -Math.atan(0.354 + 8.78 * q); };
export const browGeo = () => cached('brow', () => {
  const H = begin();
  // Run the main arch from the nose to the tail in one curve. Short
  // strokes spring from inside it, so there's no row of blunt cut ends.
  const arch = (from, to, offset, slope, z, steps) => Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps, x = mix(from, to, t), u = x / 0.035;
    const y = -0.0034 - 0.0063 * u * u + offset + slope * (t - 0.5);
    return [x, y, z - 0.0048 * u * u, ...unit(u * 0.27, 0, 1)];
  });
  lay(H, arch(-0.035, 0.037, 0, 0.001, 0.0003, 14), {
    w: 0.0081, h: 0.0072, root: 0.05, belly: 0.18, tip: 1.84, sides: 12,
    tone: 0.86, dark: 0.19, flatness: 0.08,
  }, 901);
  for (let i = 0; i < 7; i++) {
    const top = i % 2 ? 1 : -1, u = i / 6;
    const start = -0.034 + 0.028 * u, end = 0.002 + 0.033 * u;
    const lock = arch(start, end, top * 0.0032, 0.003 - 0.009 * u, 0.0039, 8);
    lay(H, lock, {
      w: 0.0028, h: 0.0033, root: 0.04, belly: 0.35, tip: 1.75,
      ride: (t) => 0.0021 * sin(t * PI), tone: 0.83 + 0.19 * rnd(37 + i),
      flatness: 0.19, melt: 0.85, dark: 0.22, sides: 8,
    }, 920 + i);
  }
  return finish(H);
});
/** A head of hair. `cut` is how high the rim of a hat comes, if there's one on it. */
export const hairGeo = (kind, cut, at = TAIL) => cached(`hair-${kind}-${cut ?? ''}-${kind === 'ponytail' ? at : ''}`, () => { const H = begin(); HAIR[kind](H, cut, at); const g = finish(H); g.userData.sparse = kind === 'ring'; return g; }); // `sparse`: what's combed over the top is a few strands on bare skin, and each of them shows (far.js)
