// Procedural surfaces. Each one is written as a height + colour + roughness
// function and baked to colour, normal and roughness maps that tile.
import { DataTexture, RGBAFormat, RepeatWrapping, LinearMipmapLinearFilter, LinearFilter, SRGBColorSpace, CanvasTexture } from 'three';

const hash = (x, y, s = 0) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const mod = (a, b) => (a >= 0 && a < b ? a : ((a % b) + b) % b), wrap = (i, n) => { if (i >= 0 && i < n) return i; const r = (i | 0) % n; return r < 0 ? r + n : r; }; // the second is for whole numbers, and several times as quick
const dist = (x, y) => Math.sqrt(x * x + y * y); // Math.hypot takes several times as long, and there are millions of these
const sm = (t) => t * t * (3 - 2 * t);
const step = (a, b, x) => sm(Math.min(1, Math.max(0, (x - a) / (b - a))));

/**
 * Value noise in octaves, repeating every `per` cells of its lattice. Baking is most of the wait for a new washroom, and this is
 * most of baking. A pixel mostly falls in the same cell as the one before it, so each octave keeps the corners of its last cell.
 * That only helps if it's asked about one pattern: two of them, at different scales or with different seeds, want a field each.
 */
export const field = (per, oct = 1) => {
  const cell = new Int32Array(oct * 3).fill(-1), corner = new Float64Array(oct * 4), all = 1 - 0.5 ** oct;
  return (x, y, s = 0) => {
    let v = 0, a = 0.5;
    for (let o = 0, w = per; o < oct; o++, s++, w *= 2) {
      const ix = Math.floor(x), iy = Math.floor(y), k = o * 3, q = o * 4;
      if (cell[k] !== ix || cell[k + 1] !== iy || cell[k + 2] !== s) {
        const i = wrap(ix, w), j = wrap(iy, w), i1 = i + 1 === w ? 0 : i + 1, j1 = j + 1 === w ? 0 : j + 1, A = hash(i, j, s), B = hash(i1, j, s), C = hash(i, j1, s), D = hash(i1, j1, s);
        cell[k] = ix; cell[k + 1] = iy; cell[k + 2] = s; corner[q] = A; corner[q + 1] = B - A; corner[q + 2] = C - A; corner[q + 3] = A - B - C + D;
      }
      const fx = sm(x - ix), fy = sm(y - iy); v += a * (corner[q] + corner[q + 1] * fx + corner[q + 2] * fy + corner[q + 3] * fx * fy); x *= 2; y *= 2; a *= 0.5;
    }
    return v / all;
  };
};

const rgb = (hex) => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// Baking goes a row of pixels at a time, so that it can be fitted in between frames when there's no hurry for it. This is what is waiting.
const waiting = [];
/** Bakes some of what is waiting, for about so many milliseconds, or all of it. Says whether any is left. */
export function bakeSome(ms = Infinity) { const end = performance.now() + ms; while (waiting.length && performance.now() < end) if (waiting[0]()) waiting.shift(); return waiting.length > 0; }
/** Something else that takes a while: it's called again and again, for a few milliseconds at a time, until it says it has finished. */
export const later = (job) => { waiting.push(job); };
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

/** Broken stone: scattered pieces, `n` across, with straight sides. Says which piece is here, how far its edge is, and whereabouts on it this is, in units of how far apart they are. */
const shards = (n, s) => {
  const X = new Float64Array(9), Y = new Float64Array(9), id = new Int32Array(9), o = { e: 0, id: 0, x: 0, y: 0 }; let cx = -9, cy = -9;
  return (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy; let d1 = 99, d2 = 99, a = 0, b = 0;
    if (ix !== cx || iy !== cy) { cx = ix; cy = iy; for (let k = 0; k < 9; k++) { const i = (k % 3) - 1, j = ((k / 3) | 0) - 1, u = wrap(ix + i, n), v = wrap(iy + j, n); X[k] = i + 0.1 + 0.8 * hash(u, v, s); Y[k] = j + 0.1 + 0.8 * hash(u, v, s + 1); id[k] = v * n + u; } }
    for (let k = 0; k < 9; k++) { const dx = X[k] - fx, dy = Y[k] - fy, d = dx * dx + dy * dy; if (d < d1) { d2 = d1; b = a; d1 = d; a = k; } else if (d < d2) { d2 = d; b = k; } }
    o.e = (d2 - d1) / (2 * dist(X[b] - X[a], Y[b] - Y[a]) + 1e-6); o.id = id[a]; o.x = fx - X[a]; o.y = fy - Y[a]; return o;
  };
};

/**
 * The veins of a dark limestone, cracked long ago and healed with white: a few broad ones that lean one way, wander, swell and pinch, split at a narrow angle and thin out to nothing, each with a little
 * cloud beside it, and a few hairs across them. Lines all of one width look like scratches. They're drawn, as noise only ever makes wisps. The picture is `n` pixels each way and repeats. Gives how white it is at a point, both ways from 0 to 1.
 */
const veined = (n, seed) => {
  const c = Object.assign(document.createElement('canvas'), { width: n, height: n }).getContext('2d', { willReadFrequently: true }); let k = 0; const some = () => hash(k++, 5, seed), swing = () => some() - 0.5;
  c.fillRect(0, 0, n, n); c.lineCap = 'round'; const lean = -0.62;
  const line = (x, y, turn, long, wide, pale, kids) => {
    let a = turn, bend = 0; const path = []; for (let i = 0; i <= long; i++) { bend = bend * 0.9 + swing() * 0.13; a += bend * 0.42 + swing() * 0.17 + (turn - a) * 0.06; path.push([x, y]); x += Math.cos(a) * 5; y += Math.sin(a) * 5; if (kids && some() < 0.011) line(x, y, a + (some() < 0.5 ? -1 : 1) * (0.25 + 0.4 * some()), long * (0.16 + 0.3 * some()), wide * (0.25 + 0.35 * some()), pale * 0.85, kids - 1); }
    const swell = some() * 9, left = Math.min(...path.map((p) => p[0])), right = Math.max(...path.map((p) => p[0])), low = Math.min(...path.map((p) => p[1])), high = Math.max(...path.map((p) => p[1]));
    for (let ox = -Math.ceil(right / n); ox <= 1 - Math.floor(left / n); ox++) for (let oy = -Math.ceil(high / n); oy <= 1 - Math.floor(low / n); oy++) for (const [fat, more, faint] of [[3.4, 9, 0.035], [1.9, 2.6, 0.12], [1, 0, 1]]) for (let i = 1; i < path.length; i++) {
      const t = i / path.length, k = Math.min(1, t * 6, (1 - t) * 3.4) * (0.5 + 0.5 * Math.sin(i * 0.13 + swell) * Math.sin(i * 0.047 + swell * 2)) * (0.72 + 0.28 * Math.sin(i * 0.71 + swell * 3)); c.strokeStyle = `rgba(255,255,255,${(pale * faint * (0.35 + 0.65 * k)).toFixed(3)})`; c.lineWidth = Math.max(0.6, wide * (0.16 + 0.84 * k)) * fat + more;
      c.beginPath(); c.moveTo(path[i - 1][0] + ox * n, path[i - 1][1] + oy * n); c.lineTo(path[i][0] + ox * n, path[i][1] + oy * n); c.stroke();
    }
  };
  let i = 0, d; later(() => { // one line at a time: all of them at once is a hitch in the sign that covers the wait
    if (i < 19) line(some() * n, some() * n, lean + swing() * 0.7, 110 + some() * 190, 3 + 11 * some() ** 1.4, 0.6 + 0.4 * some(), 2);
    else if (i < 31) line(some() * n, some() * n, lean + 1.25 + swing() * 0.9, 26 + some() * 50, 1.1, 0.2 + 0.2 * some(), 0);
    else d = c.getImageData(0, 0, n, n).data;
    return i++ === 31;
  });
  return (x, y) => { const X = wrap(Math.floor(x * n), n), Y = wrap(Math.floor(y * n), n); return d[(Y * n + X) * 4] / 255; };
};

/** Glazed ceramic, checker, hex and slab tiles. */
export function tiles(o) {
  const M = o.meters ?? 2;
  const layout = o.hex ? hex(o.hex, M) : grid(o.w, o.h ?? o.w, o.offset ?? 0);
  const A = rgb(o.color), B = rgb(o.color2 ?? o.color), G = rgb(o.grout);
  const gw = o.gap ?? 0.003, bevel = o.bevel ?? 0.006, vary = o.vary ?? 0.06, grime = o.grime ?? 0;
  const nxw = Math.round(M / (o.hex ?? o.w)), nyw = Math.round(M / (o.h ?? o.w ?? 1)), wobble = field(18, 2), swirl = field(4096, 5), stain = field(5, 5), haze = field(4096, 2), grain = o.marble && field(4096, 4), hairs = o.marble && field(4096, 4), V = o.marble && rgb(o.vein);
  // Terrazzo: a few big pieces of stone, small ones in the gaps between them, and cement round it all. `stone` is [colour, how much of it there is], and the first are the commonest.
  const stone = o.stone?.map(([ink, share]) => [rgb(ink), share]), sand = stone && field(420), speck = stone && field(420);
  const breccia = o.breccia && shards(128, 85), veins = o.marble === 'veined' && veined(2048, 31);
  const pick = (r) => { for (const q of stone) if ((r -= q[1]) < 0) return q[0]; return stone[0][0]; };
  // Each piece's own: whether it's there at all, how far its edge is worn back, where it's chipped square across one side and which way that faces, how light it is, and its colour.
  const bed = stone && [[Math.round(M / 0.058), 81, 0.62, 0.05], [Math.round(M / 0.023), 85, 0.5, 0.09]].map(([n, s, much, gap]) => ({ n, gap, at: shards(n, s), own: Array.from({ length: n * n }, (_, id) => {
    if (hash(id, 3, s) > much) return null; const cut = hash(id, 4, s) * 6.283; return { worn: 0.16 * hash(id, 5, s) ** 2, chip: 0.17 + 0.4 * hash(id, 6, s), dx: Math.cos(cut), dy: Math.sin(cut), light: 0.95 + 0.1 * hash(id, 7, s), ink: pick(hash(id, 8, s)) };
  }) }));
  let ti = -1, tj = -1, r = 0, r5 = 0, r9 = 0, alt = 0, own = A; // what's the same all over the tile we're on
  return bake((x, y) => {
    let [i, j, e] = layout(x, y);
    if (!o.hex) { i = wrap(i, nxw); j = wrap(j, nyw); }
    if (i !== ti || j !== tj) {
      ti = i; tj = j; r = hash(i, j, 7); r5 = hash(i, j, 5); r9 = (hash(i, j, 9) - 0.5) * 0.06; const s = 1 + (hash(i, j, 3) - 0.5) * 2 * vary;
      alt = o.pattern === 'checker' ? (i + j) & 1 : o.pattern === 'dots' ? (i % 3 === 0 && j % 4 === 0 ? 1 : 0) : o.pattern === 'random' ? (r > (o.ratio ?? 0.85) ? 1 : 0) : 0; own = (alt ? B : A).map((v) => v * s);
    }
    const k = step(gw * 0.6, gw * 1.2, e); let c = own;
    let rough = o.rough ?? 0.16;
    let h = step(gw * 0.4, gw + bevel, e) * (o.depth ?? 0.0035);
    if (o.wobble) h += k * (wobble(x * 9 / M * 2, y * 9 / M * 2, i * 13 + j) - 0.5) * o.wobble;
    if (breccia) {
      // Broken dark marble, re-cemented along the faults with pale calcite and
      // ochre flecks. A second, much finer fracture crosses the main grain.
      const u = x + r * 31, v = y + r5 * 29;
      const cloud = swirl(u * 2, v * 3, 17), stria = grain(u * 11, v * 8, 19), sand = hash(Math.floor(x * 384), Math.floor(y * 384), 0);
      const q = 1.1 * u + 1.65 * v + 0.5 * cloud + 0.23 * stria, t = v * 0.81 - u * 0.87 + 0.37 * cloud;
      const e = breccia(q, t).e, cut = breccia(t * 3.3, q * 1.2).e;
      const mineral = hairs(q * 5, t * 14, 23), line = (0.003 + 0.041 * step(0.44, 0.71, stria)) * (0.75 + 0.5 * sand);
      const thread = (1 - step(0, line + 0.006, e)) * step(0.24, 0.62, cloud + (mineral - 0.5) * 0.4);
      const hair = (1 - step(0, 0.021, cut)) * step(0.48, 0.73, mineral) * 0.31;
      const seam = (1 - step(0, 0.126, e)) * step(0.41, 0.77, mineral + 0.23 * (cloud - 0.5));
      const patina = 0.75 + 0.31 * cloud + 0.18 * stria + 0.06 * sand;
      c = mix([c[0] * patina, c[1] * patina, c[2] * patina], V, Math.min(1, hair + 0.29 * seam + (0.45 + 0.35 * sand) * thread));
      c = mix(c, [0.97, 0.88, 0.72], thread * step(0.42, 0.63, mineral) * 0.53);
      rough += 0.025 * stria;
    } else if (veins) {
      const cloud = swirl(x / M * 6 + r * 40, y / M * 6 + r5 * 40, 11), white = veins(x / M / 2 + r, y / M / 2 + r5); // the block is twice as big as this, so that no vein turns up on two of the slabs
      const s = 0.82 + 0.36 * cloud; c = mix([c[0] * s, c[1] * s, c[2] * s], V, white * (o.veinAmt ?? 0.9)); rough += 0.05 * (cloud - 0.5);
    } else if (o.marble) { // Every slab is cut from somewhere else in the block. A vein is where some slow noise, drawn out along the grain, passes through its middle value: so it wanders, swells, thins out and stops, and no two are alike.
      const u = x / M * 4 + r * 40, w = y / M * 4 + r5 * 40, wv = swirl(u, w, 11), fade = haze(u * 1.1 + 3, w * 1.1 + 8, 61), bend = (wv - 0.5) * 1.3 + (fade - 0.5) * 0.5, q = u * 0.82 + w * 0.57, along = w * 0.82 - u * 0.57;
      const S = 70 / (o.veinSharp ?? 14), a = Math.abs(grain(q * 1.45 + bend, along * 0.4 + bend * 0.5, 5) - 0.5), thick = 0.3 + 1.7 * step(0.42, 0.72, wv);
      const vein = (off, wide) => (off > wide * 16 ? 0 : Math.exp(-((off / wide) ** 1.3))), few = step(0.68, 0.44, fade); // nothing to speak of is left of one so far from its middle
      const bold = vein(a, 0.0085 * S * thick) * step(0.36, 0.6, fade), fine = few && vein(Math.abs(hairs(q * 2.7 + bend * 1.5 + 9, along * 1.05 + bend, 33) - 0.5), 0.0052 * S) * few * 0.5, cloud = Math.exp(-a / (0.05 + 0.02 * S)) * step(0.4, 0.7, fade) * 0.13;
      c = mix(c, [c[0] * 0.78, c[1] * 0.78, c[2] * 0.78], wv * 0.6); c = mix(c, V, Math.min(1, Math.min(1, bold + fine) * (o.veinAmt ?? 0.9) + cloud) * (alt ? 0.45 : 1));
    }
    if (stone) {
      const g = 0.985 + 0.03 * sand(x / M * 420, y / M * 420, 19); c = [c[0] * g, c[1] * g, c[2] * g];
      for (const { n, gap, at, own } of bed) {
        const q = at(x / M * n, y / M * n), p = own[q.id]; if (!p) continue;
        const a = step(0, 0.045, Math.min(q.e - gap - p.worn, p.chip - q.x * p.dx - q.y * p.dy)); if (!a) continue;
        const t = p.light + 0.07 * (speck((x + q.id) / M * 60, y / M * 60, 23) - 0.5); c = mix(c, [p.ink[0] * t, p.ink[1] * t, p.ink[2] * t], a); rough -= 0.03 * a; break;
      }
    }
    rough += r9;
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

/** A poured floor that has been sealed, mopped and walked on for forty years. */
export function concrete(o) {
  const M = o.meters ?? 3, A = rgb(o.color), B = rgb(o.color2), tone = field(3, 5), mottle = field(16, 4), grit = field(300), vein = field(5, 5), where = field(3, 2), trowel = field(6, 3), J = M / 2;
  const gum = Array.from({ length: Math.round(M * M * 2.6) }, (_, i) => [hash(i, 1, 5) * M, hash(i, 2, 5) * M, 0.007 + 0.009 * hash(i, 3, 5), hash(i, 4, 5)]), chips = [150, 90].map((n) => ({ n, cx: -1, cy: -1, x: 0, y: 0, r: 0, l: 0 }));
  let row = -1, close = gum; return bake((x, y) => {
    if (y !== row) { row = y; close = gum.filter((g) => Math.abs(y - g[1]) < 0.02); }
    const u = x / M, v = y / M, n = tone(u * 3, v * 3, 3), m = mottle(u * 16, v * 16, 7), f = grit(u * 300, v * 300, 9), sweep = trowel(u * 6 + n * 0.9, v * 6 + m * 0.5, 13);
    const jx = Math.abs(mod(x + J / 2, J) - J / 2), jy = Math.abs(mod(y + J / 2, J) - J / 2), e = Math.min(jx, jy), joint = 1 - step(0.0026, 0.0042, e), cracked = step(0.6, 0.72, where(u * 3, v * 3, 57)), hair = cracked && Math.pow(1 - Math.abs(vein(u * 5, v * 5, 31) - 0.5) * 2, 160) * cracked;
    let c = mix(A, B, step(0.2, 0.85, n * 0.5 + m * 0.5)), s = (0.95 + f * 0.07) * (0.965 + sweep * 0.07) * (1 - 0.16 * (1 - step(0, 0.07, e)));
    for (const q of chips) { const cx = Math.floor(u * q.n), cy = Math.floor(v * q.n); if (q.cx !== cx || q.cy !== cy) { q.cx = cx; q.cy = cy; q.x = hash(cx, cy, 60); q.y = hash(cx, cy, 61); q.r = hash(cx, cy, 62); q.l = hash(cx, cy, 63); } if (q.r > 0.5 && dist(u * q.n - cx - 0.25 - q.x * 0.5, v * q.n - cy - 0.25 - q.y * 0.5) < 0.1 + q.r * 0.13) s *= 0.9 + q.l * 0.17; } // sand and stone, just showing
    let spot = 0; for (const [gx, gy, gr, gd] of close) { const dx = x - gx, dy = y - gy; if (Math.abs(dx) < 0.02 && Math.abs(dy) < 0.02) spot = Math.max(spot, step(gr * (0.92 + 0.3 * m), gr * 0.8, dist(dx, dy * (0.8 + gd * 0.4))) * (0.4 + gd * 0.45)); } // chewing gum
    const crack = Math.max(hair * 0.7, joint); s *= (1 - 0.6 * spot) * (1 - 0.62 * crack);
    return { c: [c[0] * s, c[1] * s, c[2] * s], h: n * 0.002 + m * 0.0008 + f * 0.0002 - crack * 0.003 + spot * 0.0007, r: Math.min(1, (o.rough ?? 0.6) + (m - 0.5) * 0.3 + (sweep - 0.5) * 0.24 + spot * 0.2) };
  }, { meters: M });
}

/** Concrete that was poured into a box of planks, and has kept the print of them: the joints, the grain, a hole where each tie went through, and years of drips. The planks lie along x. */
export function shuttered(o) {
  const M = 2.4, P = 0.15, A = rgb(o.color), tone = field(4, 4), grain = field(12, 3), grit = field(240), wet = field(20, 3);
  return bake((x, y) => {
    const j = Math.floor(y / P), v = y - j * P, e = Math.min(v, P - v), shift = hash(j, 3) * M, u = mod(x + shift, M / 2), end = Math.min(u, M / 2 - u), k = step(0.001, 0.006, e) * step(0.001, 0.004, end), g = grain(x / M * 12, y / M * 180, 7 + j), n = tone(x / M * 4, y / M * 4, 3), tie = dist(mod(x, 0.8) - 0.4, mod(y, 0.6) - 0.375), hole = step(0.013, 0.01, tie), ring = step(0.03, 0.012, tie) * 0.25;
    const run = step(0.56, 0.8, wet(x / M * 20, y / M * 2, 41)) * 0.22, s = (0.9 + 0.14 * hash(j, 5) + (n - 0.5) * 0.3 + (g - 0.5) * 0.12 + (grit(x / M * 240, y / M * 240, 9) - 0.5) * 0.06) * (0.7 + 0.3 * k) * (1 - run) * (1 - 0.7 * hole) * (1 - ring);
    return { c: [A[0] * s, A[1] * s, A[2] * s * (1 - run * 0.1)], h: k * 0.0035 + (hash(j, 9) - 0.5) * 0.003 * k + (g - 0.5) * 0.0011 - hole * 0.006, r: 0.88 };
  }, { meters: M, px: 512 });
}

/** Painted breeze-block wall with a horizontal stripe scheme. */
export function block(o) {
  const M = 3.2, g = grid(0.4, 0.2, 0.5), A = rgb(o.color), B = rgb(o.color2 ?? o.color), pores = field(110, 3), chips = field(34, 4), tone = field(3, 4), brush = field(200), runs = field(26, 3);
  let row = -1, v = 0, bi = -1, bj = -1, r = 0; return bake((x, y) => {
    let [i, j, e] = g(x, y); if (y !== row) { row = y; v = mod(y, 0.2); } if (i !== bi || j !== bj) { bi = i; bj = j; r = hash(wrap(i, 8), wrap(j, 16), 4); }
    const u = mod(x + (j & 1 ? 0.2 : 0), 0.4), f = pores(x / M * 110, y / M * 110, 5), k = step(0.003, 0.013, e), corner = dist(Math.min(u, 0.4 - u), Math.min(v, 0.2 - v) * 1.3);
    const luck = hash(wrap(i, 8) * 2 + (u > 0.2 ? 1 : 0), wrap(j, 16) * 2 + (v > 0.1 ? 1 : 0), 6), chip = luck < 0.84 ? 0 : step(0.012 + (luck - 0.84) * 0.12, 0.007 + (luck - 0.84) * 0.1, corner + (chips(x / M * 34, y / M * 34, 15) - 0.5) * 0.05) * step(0.001, 0.004, e), drip = step(0.62, 0.8, runs(x / M * 26, y / M * 5.2 * 5 / 26 * 5, 41)) * 0.05, roll = brush(x / M * 200, y / M * 200, 8);
    let c = mix(A, B, step(0.35, 0.7, tone(x / M * 3, y / M * 3, 2)) * 0.8 + (r - 0.5) * 0.3); const s = (0.78 + 0.22 * k) * (0.965 + 0.05 * f + 0.02 * roll) * (0.97 + r * 0.06) * (1 - drip); c = [c[0] * s, c[1] * s, c[2] * s]; c = mix(c, [0.5, 0.485, 0.46], chip * 0.85);
    return { c, h: k * 0.007 + (r - 0.5) * 0.0012 * k + f * 0.0026 * (0.4 + 0.6 * k) + roll * 0.0003 - chip * 0.002, r: Math.min(1, (o.rough ?? 0.45) + (f - 0.4) * 0.16 + (1 - k) * 0.14 + chip * 0.35) };
  }, { meters: M });
}

/**
 * Vinyl tiles in two colours, laid by somebody in a hurry. Each has streaks of the other colour running one way or the other, a shade of its own, and lies at a slant too slight to see but for what it
 * mirrors. A few have cracked, a few have lost a corner, and some were replaced out of another box.
 */
export function lino(o) {
  const M = 2, W = 0.25, n = 8, A = rgb(o.color), B = rgb(o.color2), G = rgb(o.grout), mud = [0.2, 0.145, 0.1], fine = field(4096), broad = field(4096, 2), dirt = field(5, 3), rub = field(60), rag = field(4096, 2), T = Array.from({ length: n * n }, (_, k) => {
    const i = k % n, j = (k / n) | 0, q = (s) => hash(i, j, s), odd = (i + j) & 1, box = q(11);
    return { odd, turn: q(1) > 0.5, a: q(2) * 90, b: q(3) * 90, tone: box < 0.14 ? 0.74 + 0.1 * q(4) : box > 0.87 ? 1.16 : 0.94 + 0.12 * q(4), warm: (q(5) - 0.5) * 0.09, tx: (q(6) - 0.5) * 0.011, ty: (q(7) - 0.5) * 0.011, rough: (q(8) - 0.5) * 0.13, crack: q(12) > 0.93 ? 0.25 + 0.5 * q(13) : 0, lean: (q(14) - 0.5) * 0.7, chip: q(15) > 0.9 ? 0.03 + 0.035 * q(16) : 0, cx: q(17) > 0.5, cy: q(18) > 0.5 };
  });
  return bake((x, y) => {
    const i = Math.min(n - 1, (x / W) | 0), j = Math.min(n - 1, (y / W) | 0), t = T[j * n + i], u = x - i * W, v = y - j * W, e = Math.min(u, W - u, v, W - v), a = t.turn ? v : u, b = t.turn ? u : v;
    const f1 = step(0.68, 0.9, fine(a * 34 + t.a, b * 210 + t.b, 3)), f2 = step(0.52, 0.8, broad(a * 8 + t.b, b * 34 + t.a, 9)), rubbed = rub(x / M * 60, y / M * 60, 5), grime = step(0.5, 0.82, dirt(x / M * 5, y / M * 5, 77)) * 0.3 + (1 - step(0, 0.022, e)) * 0.26;
    let c = t.odd ? mix(B, mud, f1 * 0.24 + f2 * 0.22) : mix(A, B, f1 * 0.17 + f2 * 0.09); const s = t.tone * (0.95 + 0.1 * rubbed); c = [c[0] * s * (1 + t.warm), c[1] * s, c[2] * s * (1 - t.warm)];
    let r = 0.25 + t.rough + 0.14 * rubbed + 0.1 * f1, h = (u - W / 2) * t.tx + (v - W / 2) * t.ty; c = mix(c, [0.1, 0.08, 0.055], Math.min(0.8, grime)); r += grime * 0.45;
    if (t.crack) { const d = Math.abs(b - W * t.crack - (a - W / 2) * t.lean - 0.016 * (rag(a * 40 + t.a, 0.5, 21) - 0.5)), k = 1 - step(0.0007, 0.002, d); c = mix(c, [0.05, 0.04, 0.03], k * 0.9); h -= k * 0.0012 - (b > W * t.crack ? 0.0005 : 0); r += k * 0.3; }
    if (t.chip) { const d = (t.cx ? W - u : u) + (t.cy ? W - v : v) + 0.014 * (rag(a * 60 + t.b, b * 60, 27) - 0.5), k = 1 - step(t.chip - 0.0015, t.chip + 0.0015, d); c = mix(c, [0.19 + 0.05 * rubbed, 0.15 + 0.05 * rubbed, 0.105], k); h -= k * 0.0022; r = r + (0.92 - r) * k; }
    const joint = 1 - step(0.0008, 0.0022, e); return { c: mix(c, G, joint * 0.85), h: h - joint * 0.0011, r: Math.min(1, r + joint * 0.5) };
  }, { meters: M });
}

/** A suspended ceiling: mineral tiles, pricked and wormed all over to soak up the noise, laid in a grid of white metal strips. */
export function suspended(o) {
  const M = 2.4, W = 0.6, g = grid(W, W), A = rgb(o.color), T = rgb(o.strip), worm = field(64, 2), prick = field(300), lay = field(24, 2);
  return bake((x, y) => {
    let [i, j, e] = g(x, y); i = wrap(i, 4); j = wrap(j, 4); const r = hash(i, j, 3), turn = hash(i, j, 4) > 0.5, u = turn ? y : x, v = turn ? x : y;
    const strip = 1 - step(0.0105, 0.0125, e), gap = (1 - strip) * (1 - step(0.0135, 0.019, e)), on = 1 - strip;
    const hole = step(0.66, 0.78, worm(u / M * 64, v / M * 176, 5 + i + j * 4)) * 0.6 + step(0.78, 0.9, prick(x / M * 300, y / M * 300, 9)) * 0.45, tone = 0.975 + 0.035 * r + 0.02 * (lay(x / M * 24, y / M * 24, 2) - 0.5);
    const s = tone * (1 - 0.2 * hole * on) * (1 - 0.42 * gap), c = strip > 0.5 ? T : [A[0] * s, A[1] * s, A[2] * s];
    return { c, h: on * (-0.0032 * gap - 0.0011 * hole) + strip * 0.0004, r: strip > 0.5 ? 0.42 : 0.94 };
  }, { meters: M, bump: 0.8 });
}

/** Sci-fi or cladding panels with seams, vents and bolts. */
export function panels(o) {
  const M = o.meters ?? 2, w = o.w ?? 1, h = o.h ?? 0.5, g = grid(w, h, o.offset ?? 0);
  const A = rgb(o.color), B = rgb(o.color2 ?? o.color), S = rgb(o.seam ?? 0x111111), wear = field(6, 5);
  return bake((x, y) => {
    let [i, j, e] = g(x, y);
    i = wrap(i, Math.round(M / w)); j = wrap(j, Math.round(M / h));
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
/** Two book-matched leaves of ash. Unlike the tiled surfaces, this fills a single door face. */
export function veneer() {
  const warp = field(12, 2), growth = field(52, 2), fibre = field(247), flax = rgb(0x9b8a75), oak = rgb(0x5f5042); // smoked, or the man in front of it, who is yellow, disappears into it
  return bake((x, y) => {
    const u = Math.abs(x - 0.5);
    const lean = warp(u * 9.5, y * 2.7, 15) - 0.5;
    const across = u + lean * 0.032 + 0.007 * Math.sin(y * 5 + u * 28);
    const ring = dist(across - 0.238, 0.195 * (y - 0.42));
    const curl = growth(across * 51, y * 4.6, 41);
    const late = step(0.38, 0.95, Math.sin(231 * ring + curl * 8 + lean * 7));
    const pore = fibre(across * 245, y * 24, 7);
    const ink = 0.37 + lean * 0.29 + (curl - 0.5) * 0.39 + (pore - 0.5) * 0.51 + 0.18 * late + (x < 0.5 ? -0.025 : 0.025);
    return { c: mix(flax, oak, ink), r: 0.42 + 0.105 * pore, h: -0.000075 * (pore + late * 0.4) };
  }, { meters: 1, px: 384 });
}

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
    let [i, j, e] = g(x, y); i = wrap(i, 8); j = wrap(j, 25);
    const f = pits(x / M * 60, y / M * 60, 5), r = hash(i, j, 2);
    const k = step(0.003, 0.009, e + (f - 0.5) * 0.006);
    const s = 0.78 + r * 0.4, c = mix(A, B, hash(i, j, 12));
    return { c: mix(G, [c[0] * s, c[1] * s, c[2] * s], k), h: k * 0.009 + f * 0.005, r: 0.86 - k * 0.12 };
  }, { meters: M });
}

/**
 * One repeat of a damask, white on black: a pomegranate among acanthus leaves, in an ogee of leafy stems. Everything is drawn once on
 * the right and once, mirrored, on the left. `w` by `h` pixels, and it goes half a repeat up in every other column.
 */
function damaskMask(px, across, up) {
  const c = document.createElement('canvas'); c.width = c.height = px; const g = c.getContext('2d', { willReadFrequently: true }), W = px / across, H = px / up, PI = Math.PI, one = document.createElement('canvas'); one.width = Math.ceil(W * 2); one.height = Math.ceil(H * 2); const o = one.getContext('2d');
  // Everything is measured in widths of the repeat, from its middle, with y going up.
  const X = (x) => one.width / 2 + x * W, Y = (y) => one.height / 2 - y * W, both = (fn) => { for (const m of [1, -1]) fn(m); };
  const spine = (x, y, a, len, bend, n = 46) => { const p = []; for (let i = 0; i <= n; i++) { const t = i / n, q = a + bend * t ** 1.25; p.push([x, y, q, t]); x += (Math.cos(q) * len) / n; y += (Math.sin(q) * len) / n; } return p; };
  const line = (m, p, wide) => { for (let i = 1; i < p.length; i++) { o.lineWidth = Math.max(0.4, wide(p[i][3]) * W); o.beginPath(); o.moveTo(X(m * p[i - 1][0]), Y(p[i - 1][1])); o.lineTo(X(m * p[i][0]), Y(p[i][1])); o.stroke(); } };
  /** An acanthus leaf, lobed down both sides, with its veins cut back out of it. */
  const leaf = (x, y, a, len, wide, bend, lobes = 5) => both((m) => {
    const p = spine(x, y, a, len, bend, 90), edge = (s) => p.map(([px_, py_, q, t]) => { const f = (t * lobes) % 1, w = wide * Math.sin(PI * Math.min(1, t ** 0.72 * 0.97 + 0.03)) ** 0.85 * (0.6 + 0.4 * Math.sqrt(Math.sin(PI * Math.min(0.999, f * 0.94 + 0.03)))), l = w * 0.42 * Math.sin(PI * t); return [px_ - s * Math.sin(q) * w + Math.cos(q) * l, py_ + s * Math.cos(q) * w + Math.sin(q) * l]; });
    o.globalCompositeOperation = 'source-over'; o.fillStyle = '#fff'; o.beginPath(); [...edge(1), ...edge(-1).reverse()].forEach(([u, v], i) => o[i ? 'lineTo' : 'moveTo'](X(m * u), Y(v))); o.closePath(); o.fill();
    o.globalCompositeOperation = 'destination-out'; o.strokeStyle = '#000'; o.lineCap = 'round'; line(m, p.slice(4, 80), (t) => 0.0105 * (1 - t) + 0.002);
    for (let i = 0; i < lobes - 1; i++) for (const s of [1, -1]) { const k = p[Math.round(((i + 0.16) / lobes) * 90)], w = wide * Math.sin(PI * Math.min(1, k[3] ** 0.72)) * 0.62, q = k[2] + s * 0.82; o.lineWidth = Math.max(0.5, 0.0052 * W); o.beginPath(); o.moveTo(X(m * k[0]), Y(k[1])); o.quadraticCurveTo(X(m * (k[0] + Math.cos(q) * w * 0.6)), Y(k[1] + Math.sin(q) * w * 0.6), X(m * (k[0] + Math.cos(q - s * 0.3) * w * 1.2)), Y(k[1] + Math.sin(q - s * 0.3) * w * 1.2)); o.stroke(); }
    o.globalCompositeOperation = 'source-over';
  });
  const stem = (x, y, a, len, bend, w0, w1) => both((m) => { o.strokeStyle = '#fff'; o.lineCap = 'round'; line(m, spine(x, y, a, len, bend), (t) => w0 + (w1 - w0) * t); });
  const dot = (x, y, r, hole = 0) => both((m) => { o.fillStyle = '#fff'; o.beginPath(); o.arc(X(m * x), Y(y), r * W, 0, 7); o.fill(); if (hole) { o.globalCompositeOperation = 'destination-out'; o.beginPath(); o.arc(X(m * x), Y(y), hole * W, 0, 7); o.fill(); o.globalCompositeOperation = 'source-over'; } });
  const R = H / W / 2; // half a repeat, up
  // the ogee: a stem from the foot of the repeat out to its side and in again at the top, leafing as it goes
  both((m) => { o.strokeStyle = '#fff'; o.lineCap = 'round'; for (const s of [1, -1]) { o.lineWidth = 0.021 * W; o.beginPath(); o.moveTo(X(0), Y(-s * R)); o.bezierCurveTo(X(m * 0.05), Y(-s * R * 0.62), X(m * 0.5), Y(-s * R * 0.62), X(m * 0.5), Y(0)); o.stroke(); } });
  for (const s of [1, -1]) { leaf(0.2, s * R * -0.68, s > 0 ? 0.2 : -0.1, 0.17, 0.034, s * 1.3, 3); leaf(0.375, s * R * -0.46, s > 0 ? 2.1 : -2.3, 0.17, 0.034, s * 1.2, 3); } for (const k of [1, -1]) { stem(0.5, 0.02 * k, Math.PI - 0.55 * k, 0.17, 1.9 * k, 0.012, 0.005); dot(0.367, 0.034 * k, 0.014); } leaf(0.49, 0, Math.PI, 0.2, 0.034, 0, 4); dot(0.5, 0, 0.042, 0.017); leaf(0.5, 0.045, 1.571, 0.12, 0.032, 0, 3); leaf(0.5, -0.045, -1.571, 0.12, 0.032, 0, 3);
  // what stands in it
  stem(0, -R + 0.02, 1.571, 0.28, 0, 0.014, 0.022); stem(0.012, -0.36, 0.5, 0.42, -3.9, 0.02, 0.006); dot(0.168, -0.335, 0.021);
  leaf(0.02, -0.3, -0.12, 0.33, 0.066, 1.75, 6); leaf(0.035, -0.23, 0.32, 0.36, 0.074, 1.5, 6); leaf(0.06, -0.13, 0.86, 0.38, 0.064, 0.95, 6); leaf(0.075, 0.12, 0.95, 0.23, 0.046, -1.5, 4); leaf(0.03, 0.17, 1.2, 0.27, 0.046, -0.75, 4); leaf(0, 0.165, 1.571, 0.33, 0.05, 0, 5); leaf(0.0, -0.31, -1.571, 0.13, 0.04, 0, 3);
  o.fillStyle = '#fff'; o.globalCompositeOperation = 'destination-out'; o.beginPath(); o.ellipse(X(0), Y(-0.02), 0.124 * W, 0.208 * W, 0, 0, 7); o.fill(); o.globalCompositeOperation = 'source-over'; o.beginPath(); o.ellipse(X(0), Y(-0.02), 0.103 * W, 0.186 * W, 0, 0, 7); o.fill();
  o.save(); o.beginPath(); o.ellipse(X(0), Y(-0.02), 0.088 * W, 0.171 * W, 0, 0, 7); o.clip(); o.globalCompositeOperation = 'destination-out'; o.lineWidth = 0.0075 * W; for (let i = -9; i <= 9; i++) for (const s of [1, -1]) { o.beginPath(); o.moveTo(X(i * 0.047 - s * 0.2), Y(-0.32)); o.lineTo(X(i * 0.047 + s * 0.2), Y(0.28)); o.stroke(); } o.restore();
  g.fillStyle = '#000'; g.fillRect(0, 0, px, px); for (let i = -1; i <= across; i++) for (let j = -1; j <= up; j++) for (const h of [0, 0.5]) g.drawImage(one, (i + 0.5 + h) * W - one.width / 2, (j + 0.5 + h) * H - one.height / 2);
  const d = g.getImageData(0, 0, px, px).data, out = new Float32Array(px * px); for (let i = 0; i < out.length; i++) out[i] = d[i * 4] / 255; return out;
}
/** Flocked wallpaper: a damask in the same colour as its ground, or nearly, that shows by how it takes the light. */
export function damask(o) {
  const M = 1.6, px = 1024, A = rgb(o.color), B = rgb(o.color2), weave = field(400), slub = field(9, 4), across = 3, up = 2; let mask;
  return bake((x, y) => {
    mask ??= damaskMask(px, across, up); const i = Math.min(px - 1, Math.round((x / M) * px)), j = Math.min(px - 1, Math.round((y / M) * px)), t = mask[(px - 1 - j) * px + i], n = weave((x / M) * 400, (y / M) * 400, 3), w = slub((x / M) * 9, (y / M) * 9, 8);
    const c = mix(A, B, t), s = (0.93 + n * 0.1) * (0.9 + w * 0.2); return { c: [c[0] * s, c[1] * s, c[2] * s], h: t * 0.0011 + n * 0.00012, r: 0.62 - t * 0.16 + n * 0.1, m: t * (o.metal ?? 0.35) };
  }, { meters: M, px });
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
