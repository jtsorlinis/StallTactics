// Signed-distance modelling + surface-nets mesher. Every organic shape in the
// game (porcelain, people, hats, bin bags) is sculpted with these.
import { BufferGeometry, BufferAttribute } from 'three';
import { PHONE } from './device.js';

const { min, max, abs, sqrt } = Math;
// Math.hypot minds about overflow, and takes ten times as long over it. A crowd is made of tens of millions of these.
export const hypot = (x, y, z = 0) => sqrt(x * x + y * y + z * z);

export function ellipsoid(x, y, z, cx, cy, cz, rx, ry, rz) {
  const px = x - cx, py = y - cy, pz = z - cz;
  const k0 = hypot(px / rx, py / ry, pz / rz);
  const k1 = hypot(px / (rx * rx), py / (ry * ry), pz / (rz * rz));
  return k1 < 1e-6 ? -min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
}

export function box(x, y, z, cx, cy, cz, hx, hy, hz, r = 0) {
  const qx = abs(x - cx) - hx + r, qy = abs(y - cy) - hy + r, qz = abs(z - cz) - hz + r;
  return hypot(max(qx, 0), max(qy, 0), max(qz, 0)) + min(max(qx, qy, qz), 0) - r;
}

export function capsule(x, y, z, ax, ay, az, bx, by, bz, ra, rb = ra) {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const px = x - ax, py = y - ay, pz = z - az;
  const h = min(1, max(0, (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz)));
  return hypot(px - dx * h, py - dy * h, pz - dz * h) - (ra + (rb - ra) * h);
}

/** Cylinder along y. */
export function cylinder(x, y, z, cx, cy, cz, r, hh, round = 0) {
  const dx = hypot(x - cx, z - cz) - r + round, dy = abs(y - cy) - hh + round;
  return min(max(dx, dy), 0) + hypot(max(dx, 0), max(dy, 0)) - round;
}

export const smin = (a, b, k) => {
  const h = max(k - abs(a - b), 0) / k;
  return min(a, b) - h * h * k * 0.25;
};
export const smax = (a, b, k) => -smin(-a, -b, k);

// The twelve edges of a cell: the corners at either end, numbered so that each bit says which side it is on, and the axis it lies along.
const EDGES = Uint8Array.from([0, 1, 2, 3, 4, 5, 6, 7].flatMap((a) => [0, 1, 2].filter((axis) => !(a & (1 << axis))).flatMap((axis) => [a, a | (1 << axis), axis])));

/** Splits the edges the surface bends over by more than `most` allows, `times` over, and puts the new points on the surface. For lips and rims, which are too tight for a mesh as even as `meshSDF` makes them. `only` can leave places out. */
export function finer(geo, f, uv = null, { times = PHONE ? 1 : 2, most = PHONE ? 0.93 : 0.968, only = null, e = 0.002 } = {}) {
  const P = [...geo.attributes.position.array], N = [...geo.attributes.normal.array], U = [...geo.attributes.uv.array]; let idx = [...geo.index.array];
  for (let pass = 0; pass < times; pass++) {
    const mids = new Map(), out = [];
    const mid = (a, b) => {
      const key = a < b ? a * 2097152 + b : b * 2097152 + a; let m = mids.get(key); if (m !== undefined) return m;
      const A = a * 3, B = b * 3; let x = (P[A] + P[B]) / 2, y = (P[A + 1] + P[B + 1]) / 2, z = (P[A + 2] + P[B + 2]) / 2;
      if (N[A] * N[B] + N[A + 1] * N[B + 1] + N[A + 2] * N[B + 2] > most || (only && !only(x, y, z))) m = -1;
      else {
        let gx = 0, gy = 0, gz = 0;
        for (let s = 0; s < 2; s++) { gx = f(x + e, y, z) - f(x - e, y, z); gy = f(x, y + e, z) - f(x, y - e, z); gz = f(x, y, z + e) - f(x, y, z - e); const l = sqrt(gx * gx + gy * gy + gz * gz) || 1, d = f(x, y, z) / max(l / (2 * e), 0.3); gx /= l; gy /= l; gz /= l; x -= gx * d; y -= gy * d; z -= gz * d; }
        m = P.length / 3; P.push(x, y, z); N.push(gx, gy, gz); U.push(...(uv ? uv(x, y, z) : [x, y]));
      }
      mids.set(key, m); return m;
    };
    const apart = (a, b) => (P[a * 3] - P[b * 3]) ** 2 + (P[a * 3 + 1] - P[b * 3 + 1]) ** 2 + (P[a * 3 + 2] - P[b * 3 + 2]) ** 2;
    for (let t = 0; t < idx.length; t += 3) {
      let a = idx[t], b = idx[t + 1], c = idx[t + 2], ab = mid(a, b), bc = mid(b, c), ca = mid(c, a); const cut = (ab >= 0) + (bc >= 0) + (ca >= 0);
      if (!cut) out.push(a, b, c);
      else if (cut === 3) out.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
      else {
        while (cut === 1 ? ab < 0 : ab >= 0) [a, b, c, ab, bc, ca] = [b, c, a, bc, ca, ab]; // turned until the odd one out is the first
        if (cut === 1) out.push(a, ab, c, ab, b, c); else if (apart(a, bc) < apart(b, ca)) out.push(c, ca, bc, a, b, bc, a, bc, ca); else out.push(c, ca, bc, a, b, ca, b, bc, ca);
      }
    }
    idx = out;
  }
  const set = (name, list, n) => geo.setAttribute(name, new BufferAttribute(new Float32Array(list), n)); set('position', P, 3); set('normal', N, 3); set('uv', U, 2); geo.setIndex(idx); return geo;
}

/**
 * Meshes f(x, y, z) inside bounds. Vertices are snapped onto the true surface
 * and normals come from the field's gradient, so low cell counts still shade
 * perfectly smooth. Nearly all of loading is spent asking f, so it is asked
 * as little as possible: eight times for most vertices, and nothing where a
 * look at the middle of a block says that the surface is nowhere near it.
 *
 * A shape made of several parts can help with `f.near(x, y, z, r)`: its value there, and a function
 * that is just as good within `r` of there but only asks the parts which matter.
 *
 * On a phone the cells are half as large again, which takes less than half as many triangles, unless it's told that `every` one counts.
 */
export function meshSDF(f, [x0, y0, z0, x1, y1, z1], fine, uv = null, { every = false } = {}) {
  const cell = PHONE && !every ? fine * 1.5 : fine;
  const nx = Math.ceil((x1 - x0) / cell) + 1;
  const ny = Math.ceil((y1 - y0) / cell) + 1;
  const nz = Math.ceil((z1 - z0) / cell) + 1;
  const nxy = nx * ny, look = f.near ?? ((x, y, z) => [f(x, y, z), f]), at = (i, j, k) => i + nx * j + nxy * k;
  const v = new Float32Array(nxy * nz);
  // Sample in 4x4x4 blocks; a block whose centre is far from the surface can't contain it. Where it isn't far, the same goes for the eight
  // smaller blocks in it, but for those only which side they're on is known: SIDE, or minus it, until somebody asks for more.
  const far = cell * 4.4, near = cell * 2, SIDE = 1e6, bx = (nx + 3) >> 2, by = (ny + 3) >> 2, bz = (nz + 3) >> 2, side = new Int8Array(bx * by * bz);
  for (let kb = 0, b = 0; kb < nz; kb += 4) for (let jb = 0; jb < ny; jb += 4) for (let ib = 0; ib < nx; ib += 4, b++) {
    const c = f(x0 + (ib + 1.5) * cell, y0 + (jb + 1.5) * cell, z0 + (kb + 1.5) * cell), ie = min(ib + 4, nx), je = min(jb + 4, ny), ke = min(kb + 4, nz);
    if (abs(c) > far) { side[b] = c < 0 ? -1 : 1; for (let k = kb; k < ke; k++) for (let j = jb; j < je; j++) { const q = at(0, j, k); v.fill(c, q + ib, q + ie); } continue; }
    for (let ks = kb; ks < ke; ks += 2) for (let js = jb; js < je; js += 2) for (let is = ib; is < ie; is += 2) {
      const [m, g] = look(x0 + (is + 0.5) * cell, y0 + (js + 0.5) * cell, z0 + (ks + 0.5) * cell, cell * 0.87), all = m > near ? SIDE : m < -near ? -SIDE : 0;
      for (let k = ks; k < min(ks + 2, ke); k++) for (let j = js; j < min(js + 2, je); j++) for (let i = is; i < min(is + 2, ie); i++) v[at(i, j, k)] = all || g(x0 + i * cell, y0 + j * cell, z0 + k * cell);
    }
  }
  // Blocks with nothing but the same side all round are quiet: there's nothing to find in them.
  const quiet = new Uint8Array(side.length);
  for (let k = 0, b = 0; k < bz; k++) for (let j = 0; j < by; j++) for (let i = 0; i < bx; i++, b++) {
    const s = side[b]; let same = s !== 0;
    for (let c = 1; same && c < 8; c++) { const p = i + (c & 1), q = j + ((c >> 1) & 1), r = k + (c >> 2); if (p < bx && q < by && r < bz) same = side[p + bx * (q + by * r)] === s; }
    quiet[b] = same ? 1 : 0;
  }

  const ids = new Int32Array(nxy * nz).fill(-1);
  const pos = [], nor = [], uvs = [], idx = [], V = new Float64Array(8);
  const e = fine * 0.35;

  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0, row = bx * ((j >> 2) + by * (k >> 2)), o = at(0, j, k); i < nx - 1; i++) {
    if (!(i & 3) && quiet[row + (i >> 2)]) { i += 3; continue; }
    let mask = 0; const q = o + i;
    if (v[q] < 0) mask |= 1; if (v[q + 1] < 0) mask |= 2; if (v[q + nx] < 0) mask |= 4; if (v[q + nx + 1] < 0) mask |= 8;
    if (v[q + nxy] < 0) mask |= 16; if (v[q + nxy + 1] < 0) mask |= 32; if (v[q + nxy + nx] < 0) mask |= 64; if (v[q + nxy + nx + 1] < 0) mask |= 128;
    if (mask === 0 || mask === 255) continue;
    for (let c = 0; c < 8; c++) { const ci = i + (c & 1), cj = j + ((c >> 1) & 1), ck = k + (c >> 2), p = at(ci, cj, ck); if (abs(v[p]) === SIDE) v[p] = f(x0 + ci * cell, y0 + cj * cell, z0 + ck * cell); V[c] = v[p]; }
    let sx = 0, sy = 0, sz = 0, n = 0, gx = 0, gy = 0, gz = 0;
    for (let q = 0; q < 36; q += 3) {
      const a = EDGES[q], b = EDGES[q + 1], axis = EDGES[q + 2], va = V[a], vb = V[b];
      if (axis === 0) gx += vb - va; else if (axis === 1) gy += vb - va; else gz += vb - va;
      if (((mask >> a) & 1) === ((mask >> b) & 1)) continue;
      const t = va / (va - vb);
      sx += (a & 1) + (axis === 0 ? t : 0);
      sy += ((a >> 1) & 1) + (axis === 1 ? t : 0);
      sz += (a >> 2) + (axis === 2 ? t : 0);
      n++;
    }
    let x = x0 + (i + sx / n) * cell, y = y0 + (j + sy / n) * cell, z = z0 + (k + sz / n) * cell;
    // The cell's own corners say which way the surface is, near enough to walk to it by.
    let l = sqrt(gx * gx + gy * gy + gz * gz) || 1; const rise = max(l / (4 * cell), 0.3); gx /= l; gy /= l; gz /= l;
    const [d0, g] = look(x, y, z, cell * 1.56); // it won't stray further than that from here
    for (let s = 0; s < 2; s++) {
      let d = s ? g(x, y, z) : d0, r = rise;
      if (s && abs(d) > cell * 0.06) { // it missed, as it will by a crease: look again from here
        gx = g(x + e, y, z) - g(x - e, y, z); gy = g(x, y + e, z) - g(x, y - e, z); gz = g(x, y, z + e) - g(x, y, z - e);
        l = sqrt(gx * gx + gy * gy + gz * gz) || 1; gx /= l; gy /= l; gz /= l; r = max(l / (2 * e), 0.3);
      }
      d = max(-cell * 0.6, min(cell * 0.6, d / r)); x -= gx * d; y -= gy * d; z -= gz * d;
    }
    gx = g(x + e, y, z) - g(x - e, y, z); gy = g(x, y + e, z) - g(x, y - e, z); gz = g(x, y, z + e) - g(x, y, z - e);
    l = sqrt(gx * gx + gy * gy + gz * gz) || 1;
    ids[at(i, j, k)] = pos.length / 3;
    pos.push(x, y, z);
    nor.push(gx / l, gy / l, gz / l);
    if (uv) uvs.push(...uv(x, y, z)); else uvs.push(x, y);
  }

  const quad = (a, b, c, d) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    const ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2];
    const ux = pos[c * 3] - ax, uy = pos[c * 3 + 1] - ay, uz = pos[c * 3 + 2] - az;
    const wx = pos[d * 3] - pos[b * 3], wy = pos[d * 3 + 1] - pos[b * 3 + 1], wz = pos[d * 3 + 2] - pos[b * 3 + 2];
    const fx = uy * wz - uz * wy, fy = uz * wx - ux * wz, fz = ux * wy - uy * wx;
    const face = (q) => fx * nor[q * 3] + fy * nor[q * 3 + 1] + fz * nor[q * 3 + 2];
    if (face(a) + face(b) + face(c) + face(d) >= 0) idx.push(a, b, c, a, c, d); else idx.push(a, c, b, a, d, c);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1, row = bx * ((j >> 2) + by * (k >> 2)), o = at(0, j, k); i < nx - 1; i++) {
    if (quiet[row + (i >> 2)]) { i |= 3; continue; }
    const q = o + i, s = v[q] < 0;
    if (s !== v[q + 1] < 0) quad(ids[q], ids[q - nx], ids[q - nx - nxy], ids[q - nxy]);
    if (s !== v[q + nx] < 0) quad(ids[q], ids[q - nxy], ids[q - 1 - nxy], ids[q - 1]);
    if (s !== v[q + nxy] < 0) quad(ids[q], ids[q - 1], ids[q - 1 - nx], ids[q - nx]);
  }

  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  geo.userData.shared = true;
  return geo;
}

/** Vertex colours in the sculpt's local coordinates. */
export function paint(geo, color) {
  const p = geo.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) c.set(color(p.getX(i), p.getY(i), p.getZ(i)), i * 3);
  geo.setAttribute('color', new BufferAttribute(c, 3));
  return geo;
}

/** Deform a sculpt and carry its smooth normals along with the surface. */
export function reshape(geo, f, e = 0.003) {
  const g = geo.clone(), P = g.attributes.position, N = g.attributes.normal;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i), k = abs(ny) < 0.9 ? [nz, 0, -nx] : [0, -nz, ny], l = sqrt(k[0] ** 2 + k[1] ** 2 + k[2] ** 2) || 1, [a, b, c] = k.map((v) => v / l), u = ny * c - nz * b, v = nz * a - nx * c, w = nx * b - ny * a; // two ways along the surface
    const o = f(x, y, z), p = f(x + a * e, y + b * e, z + c * e), q = f(x + u * e, y + v * e, z + w * e), A = p.map((s, j) => s - o[j]), B = q.map((s, j) => s - o[j]), n = [A[1] * B[2] - A[2] * B[1], A[2] * B[0] - A[0] * B[2], A[0] * B[1] - A[1] * B[0]], out = f(x + nx * e, y + ny * e, z + nz * e), s = (n[0] * (out[0] - o[0]) + n[1] * (out[1] - o[1]) + n[2] * (out[2] - o[2]) < 0 ? -1 : 1) / (sqrt(n[0] ** 2 + n[1] ** 2 + n[2] ** 2) || 1);
    P.setXYZ(i, ...o); N.setXYZ(i, n[0] * s, n[1] * s, n[2] * s);
  }
  g.computeBoundingSphere(); return g;
}

const cache = new Map();
/** Builds a geometry once and reuses it for the life of the page. */
export function cached(key, make) {
  if (!cache.has(key)) {
    const g = make();
    g.userData.shared = true;
    cache.set(key, g);
  }
  return cache.get(key);
}
