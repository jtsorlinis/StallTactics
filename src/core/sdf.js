// Signed-distance modelling + surface-nets mesher. Every organic shape in the
// game (porcelain, people, hats, bin bags) is sculpted with these.
import { BufferGeometry, BufferAttribute } from 'three';

const { hypot, min, max, abs, sqrt } = Math;

export const sphere = (x, y, z, cx, cy, cz, r) => hypot(x - cx, y - cy, z - cz) - r;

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

export function torusY(x, y, z, cx, cy, cz, R, r) {
  return hypot(hypot(x - cx, z - cz) - R, y - cy) - r;
}

export const smin = (a, b, k) => {
  const h = max(k - abs(a - b), 0) / k;
  return min(a, b) - h * h * k * 0.25;
};
export const smax = (a, b, k) => -smin(-a, -b, k);

/**
 * Finds what is near a point without trying everything: `at(x, y, z)` gives the items of `list` that come within `reach` of it, and
 * maybe a few more, in order. `ball(item)` is a sphere around an item, [x, y, z, r]. Each cell's list is made when it's first asked for.
 */
export function nearby(list, ball, reach, cell = 0.035) {
  const balls = list.map(ball), cells = new Map(), pad = reach + cell * 0.8661; // half a cell's diagonal: its points are no further than that from its middle
  return (x, y, z) => {
    const i = Math.floor(x / cell), j = Math.floor(y / cell), k = Math.floor(z / cell), key = (i + 512) * 1048576 + (j + 512) * 1024 + k + 512; let got = cells.get(key);
    if (!got) { const cx = (i + 0.5) * cell, cy = (j + 0.5) * cell, cz = (k + 0.5) * cell; cells.set(key, got = list.filter((_, n) => { const b = balls[n]; return hypot(b[0] - cx, b[1] - cy, b[2] - cz) < b[3] + pad; })); }
    return got;
  };
}

/**
 * Meshes f(x, y, z) inside bounds. Vertices are snapped onto the true surface
 * and normals come from the field's gradient, so low cell counts still shade
 * perfectly smooth. Nearly all of loading is spent asking f, so it is asked
 * as little as possible: eight times for most vertices.
 */
export function meshSDF(f, [x0, y0, z0, x1, y1, z1], cell, uv = null) {
  const nx = Math.ceil((x1 - x0) / cell) + 1;
  const ny = Math.ceil((y1 - y0) / cell) + 1;
  const nz = Math.ceil((z1 - z0) / cell) + 1;
  const at = (i, j, k) => i + nx * (j + ny * k);
  const v = new Float32Array(nx * ny * nz);
  // Sample in 4x4x4 blocks; a block whose centre is far from the surface can't contain it.
  const far = cell * 4.4;
  for (let kb = 0; kb < nz; kb += 4) for (let jb = 0; jb < ny; jb += 4) for (let ib = 0; ib < nx; ib += 4) {
    const c = f(x0 + (ib + 1.5) * cell, y0 + (jb + 1.5) * cell, z0 + (kb + 1.5) * cell), skip = abs(c) > far;
    for (let k = kb; k < min(kb + 4, nz); k++) for (let j = jb; j < min(jb + 4, ny); j++) for (let i = ib; i < min(ib + 4, nx); i++) {
      v[at(i, j, k)] = skip ? c : f(x0 + i * cell, y0 + j * cell, z0 + k * cell);
    }
  }

  const ids = new Int32Array(nx * ny * nz).fill(-1);
  const pos = [], nor = [], uvs = [], idx = [];
  const e = cell * 0.35;

  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0;
    for (let c = 0; c < 8; c++) if (v[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))] < 0) mask |= 1 << c;
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0, gx = 0, gy = 0, gz = 0;
    for (let a = 0; a < 8; a++) for (let axis = 0; axis < 3; axis++) {
      const b = a | (1 << axis); if (b === a) continue;
      const va = v[at(i + (a & 1), j + ((a >> 1) & 1), k + (a >> 2))];
      const vb = v[at(i + (b & 1), j + ((b >> 1) & 1), k + (b >> 2))];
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
    for (let s = 0; s < 2; s++) {
      let d = f(x, y, z), r = rise;
      if (s && abs(d) > cell * 0.06) { // it missed, as it will by a crease: look again from here
        gx = f(x + e, y, z) - f(x - e, y, z); gy = f(x, y + e, z) - f(x, y - e, z); gz = f(x, y, z + e) - f(x, y, z - e);
        l = sqrt(gx * gx + gy * gy + gz * gz) || 1; gx /= l; gy /= l; gz /= l; r = max(l / (2 * e), 0.3);
      }
      d = max(-cell * 0.6, min(cell * 0.6, d / r)); x -= gx * d; y -= gy * d; z -= gz * d;
    }
    gx = f(x + e, y, z) - f(x - e, y, z); gy = f(x, y + e, z) - f(x, y - e, z); gz = f(x, y, z + e) - f(x, y, z - e);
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
    let s = 0;
    for (const q of [a, b, c, d]) s += fx * nor[q * 3] + fy * nor[q * 3 + 1] + fz * nor[q * 3 + 2];
    if (s >= 0) idx.push(a, b, c, a, c, d); else idx.push(a, c, b, a, d, c);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = v[at(i, j, k)] < 0;
    if (s !== v[at(i + 1, j, k)] < 0) quad(ids[at(i, j, k)], ids[at(i, j - 1, k)], ids[at(i, j - 1, k - 1)], ids[at(i, j, k - 1)]);
    if (s !== v[at(i, j + 1, k)] < 0) quad(ids[at(i, j, k)], ids[at(i, j, k - 1)], ids[at(i - 1, j, k - 1)], ids[at(i - 1, j, k)]);
    if (s !== v[at(i, j, k + 1)] < 0) quad(ids[at(i, j, k)], ids[at(i - 1, j, k)], ids[at(i - 1, j - 1, k)], ids[at(i, j - 1, k)]);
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
