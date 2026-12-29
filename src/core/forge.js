// Hard surfaces: things that came off a lathe, out of a press or along a mould. sdf.js sculpts what is soft; here an edge
// gets a small fillet to catch the light, and a flat stays flat, for a handful of triangles.
import { hypot } from './sdf.js';
import { fewer } from './device.js';
import { BufferGeometry, BufferAttribute, Matrix4, Quaternion, Vector3, Euler } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const { cos, sin, tan, atan2, abs, PI } = Math;

/**
 * A line with its corners rounded off. `pts` are [x, y, r], r being how round that corner is. Gives back [x, y, nx, ny, ox, oy]:
 * a point, the way the surface there faces (to the right of the direction of travel), and which way to move from it to step
 * off the line by one unit, which only differs at a square corner.
 */
export function outline(pts, { seg = 4, closed = false } = {}) {
  seg = fewer(seg); const P = [], n = pts.length, dir = (a, b) => { const x = b[0] - a[0], y = b[1] - a[1], l = hypot(x, y) || 1; return [x / l, y / l]; };
  for (let i = 0; i < n; i++) {
    const b = pts[i], a = closed ? pts[(i + n - 1) % n] : pts[i - 1], c = closed ? pts[(i + 1) % n] : pts[i + 1], r = b[2] ?? 0;
    if (!a || !c) { const d = a ? dir(a, b) : dir(b, c); P.push([b[0], b[1], d[1], -d[0], d[1], -d[0]]); continue; }
    const d = dir(a, b), e = dir(b, c), turn = atan2(d[0] * e[1] - d[1] * e[0], d[0] * e[0] + d[1] * e[1]);
    if (r < 1e-6 || abs(turn) < 1e-3) { const k = 1 / (1 + d[0] * e[0] + d[1] * e[1]), ox = (d[1] + e[1]) * k, oy = -(d[0] + e[0]) * k; P.push([b[0], b[1], d[1], -d[0], ox, oy]); if (abs(turn) > 1e-3) P.push([b[0], b[1], e[1], -e[0], ox, oy]); continue; }
    const t = r * tan(abs(turn) / 2), side = Math.sign(turn), cx = b[0] - d[0] * t - side * d[1] * r, cy = b[1] - d[1] * t + side * d[0] * r;
    for (let k = 0; k <= seg; k++) { const q = (turn * k) / seg, nx = d[1] * cos(q) + d[0] * sin(q), ny = d[1] * sin(q) - d[0] * cos(q); P.push([cx + side * nx * r, cy + side * ny * r, nx, ny, nx, ny]); }
  }
  if (closed) P.push([...P[0]]);
  return P;
}

const geometry = (pos, nor, uv, idx) => {
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); g.setIndex(idx); return g;
};
/** The quads between `rows` rows of `cols` points, facing whichever way the points' own normals do. */
const weave = (rows, cols, pos, nor) => {
  const idx = []; let s = 0;
  for (let i = 0; i + 1 < rows; i++) for (let j = 0; j + 1 < cols; j++) {
    const a = i * cols + j, b = a + 1, d = a + cols, c = d + 1, e = (p, q, k) => pos[q * 3 + k] - pos[p * 3 + k];
    s += (e(a, b, 1) * e(a, d, 2) - e(a, b, 2) * e(a, d, 1)) * nor[a * 3] + (e(a, b, 2) * e(a, d, 0) - e(a, b, 0) * e(a, d, 2)) * nor[a * 3 + 1] + (e(a, b, 0) * e(a, d, 1) - e(a, b, 1) * e(a, d, 0)) * nor[a * 3 + 2];
    idx.push(a, b, d, b, c, d);
  }
  if (s < 0) for (let k = 0; k < idx.length; k += 3) [idx[k + 1], idx[k + 2]] = [idx[k + 2], idx[k + 1]];
  return idx;
};

/** Turned on a lathe about y. `pts` are [radius, height, rounding], starting at the bottom and going up the outside. */
export function turned(pts, { around = 32, seg = 4 } = {}) {
  around = fewer(around, 10);
  const P = outline(pts, { seg }), pos = [], nor = [], uv = [], len = [0]; for (let j = 1; j < P.length; j++) len.push(len[j - 1] + hypot(P[j][0] - P[j - 1][0], P[j][1] - P[j - 1][1]));
  for (let i = 0; i <= around; i++) { const a = (i / around) * PI * 2, c = cos(a), s = sin(a); P.forEach(([r, y, nx, ny], j) => { pos.push(r * c, y, r * s); nor.push(nx * c, ny, nx * s); uv.push(i / around, len[j]); }); }
  return geometry(pos, nor, uv, weave(around + 1, P.length, pos, nor));
}

/**
 * A moulding: `section` is a closed outline [across, out, rounding], run along `path`, which lies flat in the y-z plane as [z, y, rounding].
 * Across is x, and out is to the right of the way the path goes. Square corners are mitred.
 */
export function swept(path, section, { seg = 8, fine = 3, closed = false } = {}) {
  const A = outline(path, { seg, closed }), S = outline(section, { seg: fine, closed: true }), pos = [], nor = [], uv = []; let l = 0;
  A.forEach(([z, y, nz, ny, oz, oy], i) => { if (i) l += hypot(z - A[i - 1][0], y - A[i - 1][1]); let k = 0; S.forEach(([w, h, nw, nh], j) => { if (j) k += hypot(w - S[j - 1][0], h - S[j - 1][1]); pos.push(w, y + oy * h, z + oz * h); nor.push(nw, ny * nh, nz * nh); uv.push(l, k); }); });
  return geometry(pos, nor, uv, weave(A.length, S.length, pos, nor));
}
/** A rounded bar's section, `w` across by `h` deep. */
export const bar = (w, h, r) => [[-w / 2, -h / 2, r], [w / 2, -h / 2, r], [w / 2, h / 2, r], [-w / 2, h / 2, r]];

/** A straight length of moulding along x, from a closed outline [z, y, rounding]. The ends are left open: they're always against something. */
export function run(section, len, { seg = 3 } = {}) {
  const S = outline(section, { seg, closed: true }), pos = [], nor = [], uv = [];
  for (const x of [-len / 2, len / 2]) { let k = 0; S.forEach(([z, y, nz, ny], j) => { if (j) k += hypot(z - S[j - 1][0], y - S[j - 1][1]); pos.push(x, y, z); nor.push(0, ny, nz); uv.push(x, k); }); }
  return geometry(pos, nor, uv, weave(2, S.length, pos, nor));
}

/** Several parts made into one, so that a fitting costs a single draw. Each is [geometry, x, y, z, rx, ry, rz, scale]. */
export function welded(parts) {
  const e = new Euler(), q = new Quaternion(), v = new Vector3(), s = new Vector3();
  return mergeGeometries(parts.map(([g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, k = 1]) => {
    const c = g.clone(); for (const n of Object.keys(c.attributes)) if (!['position', 'normal', 'uv'].includes(n)) c.deleteAttribute(n);
    if (!c.index) c.setIndex(Array.from({ length: c.attributes.position.count }, (_, i) => i));
    return c.applyMatrix4(new Matrix4().compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), Array.isArray(k) ? s.set(...k) : s.setScalar(k)));
  }));
}
