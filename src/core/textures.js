// Procedural surfaces. Each one is written as a height + colour + roughness
// function and baked to colour, normal and roughness maps that tile.
import { DataTexture, RGBAFormat, RepeatWrapping, LinearMipmapLinearFilter, LinearFilter, SRGBColorSpace, CanvasTexture } from 'three';

const hash = (x, y, s = 0) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const mod = (a, b) => (a >= 0 && a < b ? a : ((a % b) + b) % b);
const dist = (x, y) => Math.sqrt(x * x + y * y); // Math.hypot takes several times as long, and there are millions of these
const sm = (t) => t * t * (3 - 2 * t);
const step = (a, b, x) => sm(Math.min(1, Math.max(0, (x - a) / (b - a))));

/**
 * Value noise in octaves, repeating every `per` cells of its lattice. Baking is most of the wait for a new washroom, and this is
 * most of baking. A pixel mostly falls in the same cell as the one before it, so each octave keeps the corners of its last cell.
 */
const field = (per, oct = 1) => {
  const cell = new Int32Array(oct * 3).fill(-1), corner = new Float64Array(oct * 4);
  return (x, y, s = 0) => {
    let v = 0, a = 0.5, n = 0;
    for (let o = 0, w = per; o < oct; o++, s++, w *= 2) {
      const ix = Math.floor(x), iy = Math.floor(y), k = o * 3, q = o * 4;
      if (cell[k] !== ix || cell[k + 1] !== iy || cell[k + 2] !== s) {
        const i = mod(ix, w), j = mod(iy, w), i1 = i + 1 === w ? 0 : i + 1, j1 = j + 1 === w ? 0 : j + 1;
        cell[k] = ix; cell[k + 1] = iy; cell[k + 2] = s; corner[q] = hash(i, j, s); corner[q + 1] = hash(i1, j, s); corner[q + 2] = hash(i, j1, s); corner[q + 3] = hash(i1, j1, s);
      }
      const fx = sm(x - ix), fy = sm(y - iy), A = corner[q], B = corner[q + 1], C = corner[q + 2], D = corner[q + 3];
      v += a * (A + (B - A) * fx + (C - A) * fy + (A - B - C + D) * fx * fy); n += a; x *= 2; y *= 2; a *= 0.5;
    }
    return v / n;
  };
};

const rgb = (hex) => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// Baking goes a row of pixels at a time, so that it can be fitted in between frames when there's no hurry for it. This is what is waiting.
const waiting = [];
/** Bakes some of what is waiting, for about so many milliseconds, or all of it. Says whether any is left. */
export function bakeSome(ms = Infinity) { const end = performance.now() + ms; while (waiting.length && performance.now() < end) if (waiting[0]()) waiting.shift(); return waiting.length > 0; }
/** Forgets what is waiting: it turned out not to be wanted. */
export const bakeNone = () => { waiting.length = 0; };

/** Takes a surface as a function and makes its maps. They are blank until `bakeSome` has got round to them. */
export function bake(fn, { px = 1024, meters = 2, bump = 1, aniso = 8 } = {}) {
  const col = new Uint8Array(px * px * 4), nor = new Uint8Array(px * px * 4), rou = new Uint8Array(px * px * 4);
  const h = new Float32Array(px * px);
  const m = meters / px;
  const paint = (y) => { for (let x = 0; x < px; x++) {
    const o = fn(x * m, y * m, meters);
    const i = y * px + x, q = i * 4;
    h[i] = o.h;
    col[q] = Math.min(255, o.c[0] * 255); col[q + 1] = Math.min(255, o.c[1] * 255); col[q + 2] = Math.min(255, o.c[2] * 255); col[q + 3] = 255;
    rou[q] = 255; rou[q + 1] = Math.min(255, o.r * 255); rou[q + 2] = Math.min(255, (o.m ?? 0) * 255); rou[q + 3] = 255;
  } };
  const slope = (y) => { for (let x = 0, up = (y + 1 === px ? 0 : y + 1) * px, down = (y || px) * px - px; x < px; x++) {
    const i = y * px + x, q = i * 4;
    const dx = (h[x + 1 === px ? i + 1 - px : i + 1] - h[x ? i - 1 : i + px - 1]) / (2 * m) * bump;
    const dy = (h[up + x] - h[down + x]) / (2 * m) * bump;
    const l = 1 / Math.sqrt(dx * dx + dy * dy + 1);
    nor[q] = (-dx * l * 0.5 + 0.5) * 255; nor[q + 1] = (-dy * l * 0.5 + 0.5) * 255; nor[q + 2] = (l * 0.5 + 0.5) * 255; nor[q + 3] = 255;
  } };
  let y = 0; waiting.push(() => { if (y < px) paint(y); else slope(y - px); return ++y === px * 2; }); // the slopes need all of the heights first
  const tex = (data, srgb) => {
    const t = new DataTexture(data, px, px, RGBAFormat);
    t.wrapS = t.wrapT = RepeatWrapping;
    t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter;
    t.generateMipmaps = true; t.anisotropy = aniso;
    t.repeat.set(1 / meters, 1 / meters);
    if (srgb) t.colorSpace = SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  return { map: tex(col, true), normalMap: tex(nor), roughnessMap: tex(rou) };
}

// ------------------------------------------------------------ tile layouts
// Each returns [cell x, cell y, distance to nearest edge in metres].
const grid = (w, h, offset = 0) => (x, y) => {
  const j = Math.floor(y / h);
  const xx = x + (j & 1 ? offset * w : 0);
  const i = Math.floor(xx / w);
  const u = xx - i * w, v = y - j * h;
  return [i, j, Math.min(u, w - u, v, h - v)];
};
// Hex packing squashed by a hair so it tiles on a square texture.
const hex = (size, meters) => {
  const cols = Math.round(meters / size), w = meters / cols;
  let rows = Math.round(meters / (size * 0.866)); rows += rows & 1;
  const hh = meters / rows;
  return (x, y) => {
    let best = 1e9, second = 1e9, bi = 0, bj = 0;
    const j0 = Math.floor(y / hh);
    for (let j = j0 - 1; j <= j0 + 2; j++) {
      const off = mod(j, 2) ? 0.5 : 0;
      const i0 = Math.round(x / w - off);
      for (let i = i0 - 1; i <= i0 + 1; i++) {
        const d = dist(x - (i + off) * w, y - j * hh);
        if (d < best) { second = best; best = d; bi = mod(i, cols); bj = mod(j, rows); } else if (d < second) second = d;
      }
    }
    return [bi, bj, (second - best) * 0.5];
  };
};

/** Glazed ceramic, checker, hex and slab tiles. */
export function tiles(o) {
  const M = o.meters ?? 2;
  const layout = o.hex ? hex(o.hex, M) : grid(o.w, o.h ?? o.w, o.offset ?? 0);
  const A = rgb(o.color), B = rgb(o.color2 ?? o.color), G = rgb(o.grout);
  const gw = o.gap ?? 0.003, bevel = o.bevel ?? 0.006, vary = o.vary ?? 0.06, grime = o.grime ?? 0;
  const nxw = Math.round(M / (o.hex ?? o.w)), nyw = Math.round(M / (o.h ?? o.w ?? 1)), wobble = field(18, 2), swirl = field(4096, 5), stain = field(5, 5), V = o.marble && rgb(o.vein), fleckInk = o.speckle?.map(rgb);
  const flecks = [46, 78, 130].map((n) => ({ n, cx: -1, cy: -1, hx: 0, hy: 0, on: 0, ink: null })); // each keeps its last cell, as a field does
  return bake((x, y) => {
    let [i, j, e] = layout(x, y);
    if (!o.hex) { i = mod(i, nxw); j = mod(j, nyw); }
    const r = hash(i, j, 7), k = step(gw * 0.6, gw * 1.2, e);
    const alt = o.pattern === 'checker' ? (i + j) & 1 : o.pattern === 'dots' ? (i % 3 === 0 && j % 4 === 0 ? 1 : 0) : o.pattern === 'random' ? (r > (o.ratio ?? 0.85) ? 1 : 0) : 0;
    let c = alt ? B : A;
    const s = 1 + (hash(i, j, 3) - 0.5) * 2 * vary;
    c = [c[0] * s, c[1] * s, c[2] * s];
    let rough = o.rough ?? 0.16;
    let h = step(gw * 0.4, gw + bevel, e) * (o.depth ?? 0.0035);
    if (o.wobble) h += k * (wobble(x * 9 / M * 2, y * 9 / M * 2, i * 13 + j) - 0.5) * o.wobble;
    if (o.marble) {
      const u = x / M * 4 + r * 40, w = y / M * 4 + hash(i, j, 5) * 40;
      const wv = swirl(u, w, 11);
      const vein = Math.pow(1 - Math.abs(Math.sin((u * 0.8 + w * 0.5 + wv * 5) * 2.2)), o.veinSharp ?? 14);
      c = mix(c, V, Math.min(1, vein * (o.veinAmt ?? 0.9)) * (alt ? 0.45 : 1));
      c = mix(c, [c[0] * 0.75, c[1] * 0.75, c[2] * 0.75], wv * 0.6);
    }
    if (fleckInk) {
      for (let q = 0; q < 3; q++) {
        const f = flecks[q], n = f.n, cx = Math.floor(x / M * n), cy = Math.floor(y / M * n);
        if (f.cx !== cx || f.cy !== cy) { f.cx = cx; f.cy = cy; f.hx = hash(cx, cy, 20 + q); f.hy = hash(cx, cy, 30 + q); f.on = hash(cx, cy, 40 + q); f.ink = fleckInk[Math.floor(hash(cx, cy, 50 + q) * fleckInk.length)]; }
        if (f.on > 0.45 && dist(x / M * n - cx - 0.2 - f.hx * 0.6, (y / M * n - cy - 0.2 - f.hy * 0.6) * (0.7 + f.on * 0.6)) < 0.14 + f.on * 0.16) c = f.ink;
      }
    }
    rough += (hash(i, j, 9) - 0.5) * 0.06;
    let cc = mix(G, c, k);
    let rr = 0.85 + (rough - 0.85) * k;
    if (grime) {
      const g = stain(x / M * 5, y / M * 5, 77);
      const dirt = step(0.42, 0.78, g) * grime + (1 - step(0, 0.03, e)) * grime * 0.5;
      cc = mix(cc, [0.12, 0.1, 0.07], Math.min(0.85, dirt));
      rr = Math.min(1, rr + dirt * 0.5);
    }
    return { c: cc, h, r: rr };
  }, { meters: M, bump: o.bump ?? 1, px: o.px ?? 1024 });
}

export function concrete(o) {
  const M = o.meters ?? 3, A = rgb(o.color), B = rgb(o.color2), stain = field(4, 6), grit = field(260), vein = field(4, 6), where = field(3, 3), damp = field(3, 4);
  return bake((x, y) => {
    const n = stain(x / M * 4, y / M * 4, 3), f = grit(x / M * 260, y / M * 260, 9);
    const hair = Math.pow(1 - Math.abs(vein(x / M * 4, y / M * 4, 31) - 0.5) * 2, 110) * step(0.56, 0.68, where(x / M * 3, y / M * 3, 57));
    const J = M / 2, jx = Math.abs(mod(x + J / 2, J) - J / 2), jy = Math.abs(mod(y + J / 2, J) - J / 2), joint = 1 - step(0.002, 0.005, Math.min(jx, jy)), crack = Math.max(hair * 0.8, joint);
    let c = mix(A, B, step(0.3, 0.72, n));
    c = mix(c, [c[0] * 0.5, c[1] * 0.5, c[2] * 0.5], crack * 0.7);
    const s = 0.96 + f * 0.08;
    const wet = step(0.5, 0.62, damp(x / M * 3, y / M * 3, 91));
    return { c: [c[0] * s * (1 - wet * 0.22), c[1] * s * (1 - wet * 0.22), c[2] * s * (1 - wet * 0.22)], h: n * 0.004 + f * 0.0005 - crack * 0.003, r: (o.rough ?? 0.6) * (1 - wet * 0.65) };
  }, { meters: M });
}

/** Painted breeze-block wall with a horizontal stripe scheme. */
export function block(o) {
  const M = 3.2, g = grid(0.4, 0.2, 0.5), A = rgb(o.color), B = rgb(o.color2 ?? o.color), pores = field(90, 3), chips = field(40, 4), where = field(4, 3), tone = field(3, 4);
  return bake((x, y) => {
    const [, , e] = g(x, y);
    const f = pores(x / M * 90, y / M * 90, 5), chip = step(0.6, 0.64, chips(x / M * 40, y / M * 40, 15)) * (1 - step(0.006, 0.03, e)) * step(0.45, 0.6, where(x / M * 4, y / M * 4, 21));
    const k = step(0.002, 0.016, e);
    let c = mix(A, B, step(0.35, 0.7, tone(x / M * 3, y / M * 3, 2)));
    c = mix(c, [0.55, 0.54, 0.52], chip * 0.8);
    c = [c[0] * (0.72 + 0.28 * k), c[1] * (0.72 + 0.28 * k), c[2] * (0.72 + 0.28 * k)];
    return { c, h: k * 0.008 + f * 0.0035 - chip * 0.0015, r: (o.rough ?? 0.45) + f * 0.2 };
  }, { meters: M });
}

/** Sci-fi or cladding panels with seams, vents and bolts. */
export function panels(o) {
  const M = o.meters ?? 2, w = o.w ?? 1, h = o.h ?? 0.5, g = grid(w, h, o.offset ?? 0);
  const A = rgb(o.color), B = rgb(o.color2 ?? o.color), S = rgb(o.seam ?? 0x111111), wear = field(6, 5);
  return bake((x, y) => {
    let [i, j, e] = g(x, y);
    i = mod(i, Math.round(M / w)); j = mod(j, Math.round(M / h));
    const u = mod(x + (j & 1 ? (o.offset ?? 0) * w : 0), w), v = mod(y, h), r = hash(i, j, 4);
    const k = step(0.003, 0.007, e);
    let c = mix(A, B, r > 0.62 ? 1 : 0), hh = step(0.002, 0.014, e) * 0.006, rr = (o.rough ?? 0.35) + (r - 0.5) * 0.12, m = o.metal ?? 0;
    const bx = Math.min(u, w - u), by = Math.min(v, h - v), b = dist(bx - 0.035, by - 0.035);
    if (o.bolts && b < 0.011) { hh += 0.002; c = [c[0] * 0.7, c[1] * 0.7, c[2] * 0.72]; }
    if (o.vents && r > 0.8 && Math.abs(v - h / 2) < h * 0.27 && bx > w * 0.16) {
      const s = Math.sin(v * 190); hh += s * 0.0025; c = mix(c, S, s < -0.2 ? 0.75 : 0.1);
    }
    if (o.tread) { // raised diamond plate
      const q = 0.05, a = Math.floor(x / q) + Math.floor(y / q);
      const lx = mod(x, q) / q - 0.5, ly = mod(y, q) / q - 0.5, t = a & 1 ? lx + ly : lx - ly, s = a & 1 ? lx - ly : lx + ly;
      hh += step(0.16, 0.06, dist(t * 1.9, s * 0.62)) * 0.0022;
    }
    const n = wear(x / M * 6, y / M * 6, 8);
    c = mix(c, [c[0] * 0.8, c[1] * 0.8, c[2] * 0.82], n * (o.wear ?? 0.5));
    return { c: mix(S, c, k), h: hh, r: rr + n * 0.14, m: m * k };
  }, { meters: M, bump: o.bump ?? 0.8 });
}

/** Painted plaster. */
export function plaster(o) {
  const M = 2.4, A = rgb(o.color), stipple = field(70, 3), tone = field(3, 4);
  return bake((x, y) => {
    const f = stipple(x / M * 70, y / M * 70, 5), n = tone(x / M * 3, y / M * 3, 6), s = 0.95 + n * 0.09;
    return { c: [A[0] * s, A[1] * s, A[2] * s], h: f * 0.0016, r: 0.82 + f * 0.1 };
  }, { meters: M, px: 512 });
}

/** Bare boards running up the texture, each its own colour. The grain starts afresh where one board butts on to the next. */
export function planks(o) {
  const M = 1.8, w = 0.15, n = Math.round(M / w), A = rgb(o.color), B = rgb(o.color2), broad = field(96), thin = field(150, 3);
  return bake((x, y) => {
    const i = mod(Math.floor(x / w), n), u = mod(x, w), v = mod(y + hash(i, 3) * M, M), k = step(0.001, 0.005, Math.min(u, w - u, v, M - v));
    const grain = broad(x / M * 96, v * 1.7, i), fine = thin(x / M * 150, v * 2.8, i + 40), s = (0.74 + hash(i, 9) * 0.4) * (0.82 + 0.18 * (grain + fine)) * (0.25 + 0.75 * k);
    const c = mix(A, B, hash(i, 5)); return { c: [c[0] * s, c[1] * s, c[2] * s], h: k * 0.004 + fine * 0.0006, r: 0.8 };
  }, { meters: M, px: 512 });
}

export function brick(o) {
  const M = 2, g = grid(0.25, 0.08, 0.5), A = rgb(o.color), B = rgb(o.color2), G = rgb(o.grout), pits = field(60, 4);
  return bake((x, y) => {
    let [i, j, e] = g(x, y); i = mod(i, 8); j = mod(j, 25);
    const f = pits(x / M * 60, y / M * 60, 5), r = hash(i, j, 2);
    const k = step(0.003, 0.009, e + (f - 0.5) * 0.006);
    const s = 0.78 + r * 0.4, c = mix(A, B, hash(i, j, 12));
    return { c: mix(G, [c[0] * s, c[1] * s, c[2] * s], k), h: k * 0.009 + f * 0.005, r: 0.86 - k * 0.12 };
  }, { meters: M });
}

/** Wallpaper with a repeating ogee damask. */
export function damask(o) {
  const M = 1.2, A = rgb(o.color), B = rgb(o.color2), weave = field(300);
  return bake((x, y) => {
    const u = x / 0.3, v = y / 0.4, TAU = Math.PI * 2, n = weave(x / M * 300, y / M * 300, 3);
    // ogee trellis, with a palmette in every other cell and a bud in the rest
    const g = Math.cos(TAU * u) + Math.cos(TAU * v) + 0.16 * Math.cos(TAU * 2 * v) - 0.16, trellis = step(0.16, 0.1, Math.abs(g));
    const leaf = (px, py, ox, oy, rot, rx, ry) => { const q = px - ox, w = py - oy, c = Math.cos(rot), s = Math.sin(rot); return dist((q * c + w * s) / rx, (w * c - q * s) / ry) - 1; };
    const big = g > 0, X = Math.abs(mod(u + (big ? 0.5 : 0), 1) - 0.5) * 0.3, Y = (mod(v + (big ? 0.5 : 0), 1) - 0.5) * 0.4;
    const k = big ? Math.min(leaf(X, Y, 0, 0.035, 0, 0.014, 0.055), leaf(X, Y, 0.033, 0.022, -0.5, 0.011, 0.045), leaf(X, Y, 0.046, -0.018, -1.0, 0.009, 0.036), leaf(X, Y, 0.022, -0.052, -2.2, 0.009, 0.03), leaf(X, Y, 0, -0.085, 0, 0.007, 0.02)) : Math.min(leaf(X, Y, 0, 0, 0, 0.012, 0.03), leaf(X, Y, 0.024, 0, -0.7, 0.006, 0.02), leaf(X, Y, 0, 0.055, 0, 0.006, 0.009), leaf(X, Y, 0, -0.055, 0, 0.006, 0.009));
    const t = Math.max(trellis * 0.75, step(0.12, -0.12, k));
    const c = mix(A, B, t);
    return { c: [c[0] * (0.95 + n * 0.1), c[1] * (0.95 + n * 0.1), c[2] * (0.95 + n * 0.1)], h: t * 0.0012, r: 0.75 - t * 0.35, m: t * 0.5 };
  }, { meters: M, px: 1024 });
}

// ---------------------------------------------------------------- canvases
export function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const canvasCache = new Map();
export function cachedCanvas(key, w, h, draw) {
  if (!canvasCache.has(key)) {
    const t = canvasTexture(w, h, draw);
    t.userData.shared = true;
    canvasCache.set(key, t);
  }
  return canvasCache.get(key);
}
