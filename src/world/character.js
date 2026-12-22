// People: sculpted heads on seamless bodies, animated by blending target poses
// with feet that stay planted (two-bone leg solver).
import * as THREE from 'three';
import { meshSDF, cached, nearby, paint, ellipsoid, capsule, sphere, box as sBox, cylinder, smin, smax } from '../core/sdf.js';
import { canvasTexture } from '../core/textures.js';
import { clamp, damp, lerp, smooth } from '../core/tween.js';
import { drawMan, FONT, glow, std, box } from './kit.js';
import { hookLights } from './lights.js';
import { Walk } from './walk.js';
import { faceLight, patch, eyeMaterial, aimEye, npcMouth, heroFace, PLAYER_HEAD } from './faces.js';
import { RIG, BUILD, PLAYER_W, shoulderX, topGeo, collarGeo, trousersGeo, beltGeo, bareArmsGeo, bareLegsGeo, handGeo, playerGeo, tieGeo, neckGeo, torsoD } from './body.js';

const { sin, cos, max, min, abs, hypot, PI } = Math;
const sculpt = (key, f, b, cell = 0.014, tint = null) => cached(`c-${key}`, () => (tint ? paint(meshSDF(f, b, cell), tint) : meshSDF(f, b, cell)));
const puff = (x, y, z, cx, cy, cz, r) => Math.exp(-((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) / (r * r));
// Warmth where the blood is near the skin: the cheeks, the end of the nose, the ears.
const BLUSH = (x, y, z) => { const ax = abs(x), k = min(1, 0.9 * puff(ax, y, z, 0.092, 0.12, 0.13, 0.048) + 0.5 * puff(ax, y, z, 0, 0.134, 0.19, 0.034) + 0.6 * puff(ax, y, z, 0.18, 0.155, 0, 0.045)); return [1 + 0.18 * k, 1 - 0.34 * k, 1 - 0.25 * k]; };
// Hair is lighter where the room's light lands on it and darker where it is cut close.
const SHEEN = (x, y, z) => { const v = 0.6 + 0.56 * smooth(0.06, 0.33, y + z * 0.15) + strands(x, y, z, 0.085); return [v * 1.04, v, v]; };

// -------------------------------------------------------------------- head
const headD = (x, y, z, k = 0) => smin(
  ellipsoid(x, y, z, 0, 0.185, -0.005, 0.158 + k, 0.172 + k, 0.166 + k),
  ellipsoid(x, y, z, 0, 0.104, 0.019, 0.149 + k, 0.114 + k, 0.137 + k), 0.06);

const HEAD = () => sculpt('head', (x, y, z) => {
  let d = headD(x, y, z);
  d = smin(d, capsule(x, y, z, 0, -0.015, -0.01, 0, 0.06, -0.01, 0.056, 0.06), 0.05);
  const ax = abs(x);
  const ear = smax(ellipsoid(ax, y, z, 0.17, 0.151, -0.002, 0.029, 0.045, 0.034), -ellipsoid(ax, y, z, 0.193, 0.158, 0.009, 0.014, 0.026, 0.018), 0.008);
  d = smin(d, ear, 0.014);
  d = smax(d, -ellipsoid(ax, y, z, 0.066, 0.196, 0.178, 0.045, 0.04, 0.03), 0.03); // shallow sockets
  return smin(d, ellipsoid(x, y, z, 0, 0.144, 0.168, 0.039, 0.032, 0.038), 0.032);
}, [-0.22, -0.17, -0.21, 0.22, 0.4, 0.24], 0.0125, BLUSH);

const G = {
  shoe: () => sculpt('shoe', (x, y, z) => {
    let d = smin(ellipsoid(x, y, z, 0, 0.048, 0.1, 0.068, 0.054, 0.112), ellipsoid(x, y, z, 0, 0.067, -0.01, 0.059, 0.073, 0.079), 0.06);
    d = smin(d, capsule(x, y, z, 0, 0.1, -0.012, 0, 0.12, -0.014, 0.046, 0.046), 0.03);
    d -= 0.004 * smooth(0.12, 0.15, z) * smooth(0.02, 0.05, y); // toe cap
    return smax(smax(d, -(y - 0.022), 0.008), y - 0.125, 0.008);
  }, [-0.09, 0, -0.12, 0.09, 0.16, 0.24], 0.0105),
  sole: () => sculpt('sole', (x, y, z) => {
    const sole = smin(hypot(x, (z - 0.1) * 0.61) - 0.072, hypot(x, (z + 0.008) * 0.73) - 0.063, 0.023);
    return smax(sole, abs(y - 0.015) - 0.015, 0.009);
  }, [-0.09, -0.02, -0.12, 0.09, 0.06, 0.24], 0.009),
  lace: () => sculpt('lace', (x, y, z) => {
    let d = 1;
    for (let i = 0; i < 3; i++) {
      const h = 0.126 - 0.009 * i, l = 0.037 + i * 0.026;
      d = min(d, capsule(x, y + 8 * x * x, z, -0.033, h, l, 0.033, h, l, 0.006));
    }
    return d;
  }, [-0.05, 0.07, 0.02, 0.05, 0.14, 0.12], 0.005),
};

// ------------------------------------------------------------- hair & hats
const hairline = (y, z, a = 0.055, s = 0.85) => z - a - (y - 0.2) * s;
const nape = (y, z, n = 0.07, x = 0) => n + max(0, abs(x) - 0.04) * 0.5 - y - max(0, z) * 0.9;
const taper = (x, y, n) => smooth(n - 0.005, n + 0.1, y - max(0, abs(x) - 0.04) * 0.5); // clipped short towards the neck
// combed strands running down from the crown
const strands = (x, y, z, k) => k * (sin(Math.atan2(x, z + 0.04) * 13 + y * 12) + 0.45 * sin(Math.atan2(x, z + 0.04) * 26 + y * 24));
const rnd = (i) => { const q = sin(i * 127.1) * 43758.5453; return q - Math.floor(q); };
// a cluster of locks over the scalp; skips anything in front of the hairline
const LOCKS = (n, lift, r0, r1, a, s, base) => {
  const L = [];
  for (let i = 0; i < n; i++) {
    const v = 1 - (i + 0.5) / n * 1.62, q = Math.sqrt(1 - v * v), t = i * 2.39996, dx = cos(t) * q, dz = sin(t) * q; let k = 0.16;
    for (let j = 0; j < 5; j++) k -= headD(dx * k, 0.18 + v * k, dz * k - 0.005);
    k += lift; const x = dx * k, y = 0.18 + v * k, z = dz * k - 0.005; if (hairline(y, z, a, s) < 0.004 && nape(y, z, base) < 0.004) L.push([x, y, z, r0 + (r1 - r0) * rnd(i + 3)]);
  }
  return L;
};
const FAR = 0.075; // further off than this, a lock makes no difference to the surface
const lockField = (near, x, y, z, k) => { let d = FAR; for (const [a, b, c, r] of near(x, y, z)) { const e = hypot(x - a, y - b, z - c) - r; d = e < d + k ? smin(d, e, k) : d; } return d; };
// hair that has been pulled at all day: tapering spikes, every one a different length and lean
const SPIKES = (n) => LOCKS(n, -0.006, 0, 1, 0.075, 0.8, 0.06).map(([x, y, z, r], i) => {
  const dx = x + (rnd(i * 3 + 1) - 0.5) * 0.13, dy = y - 0.15 + 0.04 + (rnd(i * 3 + 2) - 0.5) * 0.1, dz = z + (rnd(i * 3 + 5) - 0.5) * 0.13, l = hypot(dx, dy, dz), k = (0.05 + r * 0.1) / l; return [x, y, z, x + dx * k, y + dy * k, z + dz * k];
});
let curls, puffs, spikes;
const HAIR = {
  short: (x, y, z) => { const t = taper(x, y, 0.05); return smax(smax(headD(x, y, z, 0.002 + t * 0.021 + 0.023 * max(0, (y - 0.15) * 5)) - strands(x, y, z, 0.0045) * t * min(1, max(0, (0.36 - y) * 12)), hairline(y, z, 0.039 + 0.025 * sin(x * 26 + 0.5)), 0.02), nape(y, z, 0.055, x), 0.008); },
  buzz: (x, y, z) => smax(smax(headD(x, y, z, -0.003 + 0.011 * taper(x, y, 0.065)), hairline(y, z, 0.07), 0.008), nape(y, z, 0.06, x), 0.005),
  slick: (x, y, z) => smax(smax(headD(x, y, z, 0.026) - 0.004 * sin(x * 90), hairline(y, z, 0.09, 0.6), 0.02), nape(y, z, 0.035, x), 0.014),
  quiff: (x, y, z) => {
    const fringe = ellipsoid(x, y - x * 0.22, z, 0.016, 0.342, 0.084, 0.14, 0.066, 0.092);
    const crest = ellipsoid(x, y - x * 0.32, z, -0.035, 0.397, 0.012, 0.132, 0.052, 0.09);
    return smin(HAIR.short(x, y, z), smin(fringe, crest, 0.028) - 0.003 * sin(y * 98 - x * 24 + z * 55), 0.035);
  },
  curly: (x, y, z) => { curls ??= nearby(LOCKS(120, 0.022, 0.027, 0.04, 0.085, 0.8, 0.05), (l) => l, FAR); return smin(lockField(curls, x, y, z, 0.013), smax(smax(headD(x, y, z, 0.012), hairline(y, z, 0.07), 0.02), nape(y, z, 0.06), 0.02), 0.015); },
  afro: (x, y, z) => { puffs ??= nearby(LOCKS(170, 0.085, 0.036, 0.048, 0.1, 0.6, 0.06), (l) => l, FAR); return smin(lockField(puffs, x, y, z, 0.03), smax(smax(smin(sphere(x, y, z, 0, 0.25, -0.03, 0.225), headD(x, y, z, 0.03), 0.05), hairline(y, z, 0.075, 0.5), 0.03), nape(y, z, 0.05), 0.02), 0.03); },
  wild: (x, y, z) => { spikes ??= nearby(SPIKES(95), ([a, b, c, e, f, g]) => [(a + e) / 2, (b + f) / 2, (c + g) / 2, 0.15], 0); let d = smax(smax(headD(x, y, z, 0.014), hairline(y, z, 0.07), 0.02), nape(y, z, 0.06), 0.015); for (const [a, b, c, e, f, g] of spikes(x, y, z)) if (hypot(x - (a + e) / 2, y - (b + f) / 2, z - (c + g) / 2) < 0.15) d = smin(d, capsule(x, y, z, a, b, c, e, f, g, 0.03, 0.005), 0.012); return d; },
  // what is left when the top has gone: fades into the scalp above, hugs the ears
  ring: (x, y, z) => { const t = smooth(0.275, 0.185, y + 0.018 * sin(x * 30)) * smooth(0.075, -0.015, z); return smax(headD(x, y, z, -0.006 + 0.026 * t) - strands(x, y, z, 0.0022) * t, nape(y, z, 0.07), 0.015); },
  long: (x, y, z) => smax(smin(headD(x, y, z, 0.026), smax(ellipsoid(x, y, z, 0, 0.02, -0.07, 0.155, 0.24, 0.105), -(y + 0.16), 0.03), 0.06) - 0.0032 * sin(x * 80 + sin(y * 20)), hairline(y, z, 0.03, 0.75), 0.03),
  bun: (x, y, z) => smin(HAIR.short(x, y, z), sphere(x, y, z, 0, 0.37, -0.1, 0.066) - 0.003 * sin(Math.atan2(x, y - 0.37) * 14), 0.016),
  ponytail: (x, y, z) => HAIR.short(x, y, z),
  mohawk: (x, y, z) => min(smax(smax(headD(x, y, z, 0.006), hairline(y, z, 0.07), 0.01), nape(y, z, 0.1), 0.01), smax(smin(headD(x, y, z, 0.085 + 0.022 * sin(Math.atan2(y - 0.18, z) * 22)), headD(x, y, z, 0.02), 0.02), max(abs(x) - 0.026, hairline(y, z, 0.11, 0.5), 0.1 - y), 0.02)),
};
// Below each hat's rim only; nothing may poke through the crown.
const UNDER = { cap: 0.246, capBack: 0.246, beanie: 0.212, cowboy: 0.258, hardhat: 0.232, tophat: 0.268, pilot: 0.238, bucket: 0.236 };
const hairGeo = (k, hat) => {
  const cut = UNDER[hat], f = HAIR[k];
  return sculpt(`hair-${k}-${cut ?? ''}`, cut ? (x, y, z) => smax(smin(f(x, y, z), 1, 0.001), max(y - cut, headD(x, y, z, 0.034)), 0.006) : f, [-0.34, -0.22, -0.36, 0.34, 0.56, 0.3], k === 'curly' || k === 'afro' || k === 'wild' ? 0.0125 : 0.0145, SHEEN);
};

// The tail of a ponytail and the band that holds it, which hang from the back of the head.
const TAIL = [0, 0.252, -0.182];
const tailGeo = () => sculpt('ponytail', (x, y, z) => smin(smin(capsule(x, y, z, 0, 0.25, -0.185, 0, 0.15, -0.247, 0.027, 0.046), capsule(x, y, z, 0, 0.15, -0.247, 0, -0.01, -0.236, 0.046, 0.011), 0.03), sphere(x, y, z, 0, 0.252, -0.18, 0.03), 0.01) - 0.0032 * sin(Math.atan2(x, z + 0.24) * 9 + y * 22), [-0.08, -0.06, -0.32, 0.08, 0.31, -0.12], 0.0105, SHEEN);

const dome = (x, y, z, k, cut) => smax(headD(x, y, z, k), cut - y, 0.022); // rims are rounded off, or the mesh leaves them ragged
const HATS = {
  cap: (x, y, z) => smin(smin(dome(x, y, z, 0.034, 0.222), sphere(x, y, z, 0, 0.393, -0.005, 0.015), 0.008), smax(cylinder(x, y + z * 0.1 + x * x * 0.9, z, 0, 0.254, 0.153, 0.139, 0.013, 0.011), -z + 0.08, 0.01), 0.01),
  capBack: (x, y, z) => min(dome(x, y, z, 0.034, 0.222), smax(cylinder(x, y - z * 0.12 + x * x * 0.9, z, 0, 0.245, -0.16, 0.134, 0.013, 0.011), z + 0.08, 0.01)),
  beanie: (x, y, z) => min(smin(smax(headD(x, y, z, 0.037 + 0.02 * max(0, y - 0.25)) - 0.0035 * sin(Math.atan2(x, z) * 34), 0.21 - y, 0.01), sphere(x, y, z, 0, 0.44, -0.02, 0.046) - 0.004 * sin(x * 150) * sin(y * 150) * sin(z * 150), 0.01), smax(headD(x, y, z, 0.053) - 0.0038 * sin(Math.atan2(x, z) * 34), abs(y - 0.214) - 0.036, 0.02)),
  cowboy: (x, y, z) => {
    const lift = x * x * 1.35 - z * z * 0.45;
    const brim = smax(hypot(x / 1.02, z / 1.15) - 0.28, abs(y - 0.255 - lift) - 0.0165, 0.012);
    let crown = smax(ellipsoid(x, y, z, 0, 0.28, -0.005, 0.18, 0.21, 0.195), 0.25 - y, 0.02);
    crown = smax(crown, -capsule(x, y, z, 0, 0.5, -0.14, 0, 0.5, 0.14, 0.045), 0.04);
    return smin(brim, crown, 0.02);
  },
  hardhat: (x, y, z) => min(smin(dome(x, y, z, 0.042, 0.225), smax(headD(x, y, z, 0.058), abs(x) - 0.022, 0.01), 0.015), smax(headD(x, 0.22 + (y - 0.22) * 0.2, z - 0.01, 0.075), abs(y - 0.222) - 0.008, 0.008)),
  tophat: (x, y, z) => min(smax(hypot(x / 1.04, z) - 0.25, abs(y - 0.258 - x * x * 0.7) - 0.0125, 0.014), cylinder(x, y, z, 0, 0.4, -0.005, 0.162 + (y - 0.27) * 0.07, 0.142, 0.012)),
  pilot: (x, y, z) => min(smin(smax(headD(x, y, z, 0.034), abs(y - 0.242) - 0.03, 0.018), smax(ellipsoid(x, y - z * 0.12, z, 0, 0.315, 0, 0.232, 0.064, 0.232), 0.262 - y, 0.02), 0.025), smax(cylinder(x, y + z * 0.35, z, 0, 0.27, 0.13, 0.125, 0.0115, 0.0095), -z + 0.1, 0.01)),
  // The brim is a good two cells thick: any thinner and the mesh tears holes in it.
  bucket: (x, y, z) => smin(dome(x, y, z, 0.036, 0.226), smax(abs(hypot(x, z) - 0.197 - (0.25 - y) * 0.8) - 0.0195, max(y - 0.262, 0.172 - y), 0.022), 0.008),
};
const hatGeo = (k) => sculpt(`hat-${k}`, HATS[k], [-0.34, 0.1, -0.36, 0.34, 0.62, 0.36], 0.0135, (x, y, z) => {
  let v = 1;
  if (k === 'cap' || k === 'capBack') {
    const seam = Math.cos(3 * Math.atan2(x, z)) ** 12;
    v = y < 0.243 ? 0.57 : 1 - seam * 0.26;
  } else if (k === 'beanie') v = 0.74 + 0.26 * smooth(0.24, 0.26, y);
  else if (k === 'pilot') v = y < 0.265 ? 0.46 : 1;
  return [v, v, v];
});

const BEARDS = {
  full: (x, y, z) => {
    const line = 0.037 + 0.121 * smooth(0.061, 0.17, abs(x));
    const edge = max(y - line, -z - 0.016);
    const full = smooth(0.004, -0.062, edge); // thin where it starts and thick at the chin, so it grows out of the face instead of being strapped to it
    const jaw = headD(x, y, z, -0.004 + full * (0.026 + 0.02 * smooth(0.11, 0, y))) - 0.0025 * sin(x * 105 + z * 40) * full;
    const beard = smax(jaw - 0.009 * cos(x * 59) * smooth(0.085, 0, y) * full, edge, 0.012);
    return min(beard, BEARDS.tash(x, y, z));
  },
  goatee: (x, y, z) => smax(headD(x, y, z, 0.017) - 0.0015 * sin(x * 160), ellipsoid(x, y, z, 0, 0.008, 0.125, 0.048, 0.04, 0.095), 0.014),
  tash: (x, y, z) => smin(capsule(abs(x), y, z, 0.014, 0.108, 0.169, 0.051, 0.101, 0.154, 0.017, 0.014), capsule(abs(x), y, z, 0.051, 0.101, 0.154, 0.078, 0.115, 0.142, 0.014, 0.005), 0.01),
};
const beardGeo = (k) => sculpt(`beard-${k}`, BEARDS[k], [-0.2, -0.08, -0.08, 0.2, 0.2, 0.24], k === 'tash' ? 0.0065 : 0.009, (x, y, z) => {
  const v = 0.68 + 0.3 * smooth(-0.02, 0.12, y) + strands(x, y, z, 0.08);
  return [v, v, v];
});

const backpackGeo = (build, puffer) => sculpt(`backpack-${build}${puffer ? '-puffer' : ''}`, (x, y, z) => {
  let d = sBox(x, y, z, 0, 0.2, -0.215, 0.14, 0.2, 0.085, 0.06);
  d = smin(d, sBox(x, y, z, 0, 0.12, -0.305, 0.1, 0.09, 0.03, 0.03), 0.015);
  d = smin(d, capsule(x, y, z, -0.03, 0.42, -0.2, 0.03, 0.42, -0.2, 0.012), 0.01);
  // straps lie on the body, over the shoulder and down to the ribs. A puffer's quilting stands
  // prouder than any other top, so there they ride over it instead of showing only in its seams.
  const lift = puffer ? 0.045 : 0.03, half = puffer ? 0.014 : 0.011;
  return min(d, smax(abs(torsoD(x, y, z, BUILD[build], lift)) - half, max(abs(abs(x) - 0.108 - max(0, 0.36 - y) * 0.12) - 0.021, 0.17 - y, -0.17 - z), 0.006));
}, [-0.24, -0.05, -0.38, 0.24, 0.57, 0.34], 0.0125);
const lifePackGeo = () => sculpt('lifepack', (x, y, z) => min(sBox(x, y, z, 0, 0.22, -0.19, 0.13, 0.17, 0.06, 0.03), capsule(abs(x), y, z, 0.075, 0.12, -0.25, 0.075, 0.33, -0.25, 0.04)), [-0.2, 0, -0.34, 0.2, 0.46, -0.06], 0.0135);

// ---------------------------------------------------------------- fabrics
// Front of the body uses the left half of the texture, the back uses the right. There are hundreds of tops to wear and each takes up
// two megabytes, more than a phone has to spare, so only the last few worn are kept. Drawing one again takes next to no time.
const wardrobe = new Map();
const fabric = (key, draw) => {
  const t = wardrobe.get(key) ?? canvasTexture(1024, 512, (c) => { for (const [x, back] of [[0, false], [512, true]]) { c.save(); c.beginPath(); c.rect(x, 0, 512, 512); c.clip(); c.translate(x, 0); draw(c, back); c.restore(); } });
  wardrobe.delete(key); wardrobe.set(key, t); return t; // what was worn last is at the end
};
/** Throws out what hasn't been worn lately. Only between crowds, when nobody has any of it on. */
export function tidyWardrobe(keep = 16) { for (const [key, t] of wardrobe) { if (wardrobe.size <= keep) return; t.dispose(); wardrobe.delete(key); } }
const placket = (c, back, ink = 'rgba(20,30,50,.16)') => {
  c.strokeStyle = ink; c.lineWidth = 3; c.beginPath();
  if (back) { c.moveTo(90, 166); c.quadraticCurveTo(256, 190, 422, 166); c.moveTo(256, 180); c.lineTo(256, 512); } else { c.moveTo(243, 0); c.lineTo(243, 512); c.moveTo(269, 0); c.lineTo(269, 512); }
  c.stroke(); if (back) return; c.fillStyle = 'rgba(255,255,255,.95)'; for (let y = 70; y < 500; y += 62) { c.beginPath(); c.arc(256, y, 6.5, 0, 7); c.fill(); c.stroke(); }
  c.fillStyle = 'rgba(20,30,50,.05)'; c.beginPath(); c.moveTo(318, 172); c.lineTo(384, 172); c.lineTo(384, 232); c.lineTo(351, 250); c.lineTo(318, 232); c.closePath(); c.fill(); c.lineWidth = 2.5; c.stroke(); c.beginPath(); c.moveTo(318, 184); c.lineTo(384, 184); c.stroke(); // breast pocket
};
// One monochrome map for the whole wardrobe. The pocket tops sit just below the belt.
const trouserSeams = (c, back) => {
  c.fillStyle = '#fff'; c.fillRect(0, 0, 512, 512);
  c.strokeStyle = '#bdbdbd'; c.lineWidth = 4;
  for (const x of [164, 348]) {
    c.save(); c.translate(x, 119); c.rotate(x < 256 ? -0.1 : 0.1);
    if (back) {
      c.fillStyle = '#f5f5f5'; c.fillRect(-44, 0, 88, 15);
      c.strokeRect(-44, 0, 88, 15);
      c.fillStyle = '#aaa'; c.beginPath(); c.arc(0, 25, 5, 0, 7); c.fill();
    } else {
      c.beginPath(); c.moveTo(0, -56); c.lineTo(x < 256 ? -76 : 76, 42); c.stroke();
    }
    c.restore();
  }
};
const FABRIC = {
  suit: ([a, lapel, shirt, tie, square]) => (c, back) => {
    const poly = (fill, ...p) => { c.fillStyle = fill; c.beginPath(); p.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x, y)); c.closePath(); c.fill(); }, seam = 'rgba(0,0,0,.34)';
    c.fillStyle = a; c.fillRect(0, 0, 512, 512); c.strokeStyle = seam; c.lineWidth = 4; c.lineJoin = 'round';
    if (back) { c.beginPath(); c.moveTo(256, 60); c.lineTo(256, 512); c.stroke(); return; }
    poly(shirt, [186, 20], [326, 20], [256, 292]);
    if (tie === 'bow') { poly('#0c0c10', [256, 74], [212, 50], [212, 100], [256, 76], [300, 100], [300, 50]); c.fillStyle = '#0c0c10'; for (const y of [130, 168, 206]) { c.beginPath(); c.arc(256, y, 5, 0, 7); c.fill(); } } else { poly(tie, [240, 56], [272, 56], [266, 86], [282, 220], [256, 270], [230, 220], [246, 86]); c.strokeStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.moveTo(244, 86); c.lineTo(268, 86); c.stroke(); }
    for (const s of [-1, 1]) { const q = [[70, 14], [112, 84], [98, 128], [126, 138], [0, 306], [58, 40]].map(([x, y]) => [256 + s * x, y]); poly(lapel, ...q); c.strokeStyle = seam; c.stroke(); }
    c.beginPath(); c.moveTo(256, 304); c.lineTo(262, 512); c.stroke(); for (const y of [328, 376]) { c.fillStyle = 'rgba(0,0,0,.6)'; c.beginPath(); c.arc(246, y, 8, 0, 7); c.fill(); c.strokeStyle = 'rgba(255,255,255,.25)'; c.lineWidth = 2; c.stroke(); }
    c.strokeStyle = seam; c.lineWidth = 4; c.strokeRect(346, 168, 54, 8); if (square) poly(square, [350, 168], [358, 142], [370, 158], [380, 138], [396, 168]); for (const x of [96, 344]) c.strokeRect(x, 396, 74, 14);
  },
  oxford: ([a]) => (c, back) => { c.fillStyle = a; c.fillRect(0, 0, 512, 512); placket(c, back); },
  stripes: ([a, b]) => (c) => { c.fillStyle = a; c.fillRect(0, 0, 512, 512); c.fillStyle = b; for (let y = 12; y < 512; y += 52) c.fillRect(0, y, 512, 22); },
  pin: ([a, b]) => (c, back) => { c.fillStyle = a; c.fillRect(0, 0, 512, 512); c.fillStyle = b; for (let x = 6; x < 512; x += 24) c.fillRect(x, 0, 2.5, 512); placket(c, back); },
  plaid: ([a, b, d]) => (c, back) => {
    c.fillStyle = a; c.fillRect(0, 0, 512, 512); c.globalAlpha = 0.5; c.fillStyle = b;
    for (let i = 0; i < 512; i += 84) { c.fillRect(i, 0, 40, 512); c.fillRect(0, i, 512, 40); }
    c.globalAlpha = 0.85; c.fillStyle = d; for (let i = 18; i < 512; i += 84) { c.fillRect(i, 0, 4, 512); c.fillRect(0, i, 512, 4); } c.globalAlpha = 1; placket(c, back, 'rgba(0,0,0,.35)');
  },
  hoodie: ([a]) => (c, back) => {
    c.fillStyle = a; c.fillRect(0, 0, 512, 512);
    c.fillStyle = 'rgba(0,0,0,.19)'; c.fillRect(0, 383, 512, 129);
    c.strokeStyle = 'rgba(0,0,0,.24)'; c.lineWidth = 5; c.lineJoin = 'round'; c.beginPath();
    if (back) { c.moveTo(256, 0); c.lineTo(256, 196); }
    else { c.moveTo(130, 374); c.lineTo(130, 327); c.lineTo(184, 264); c.lineTo(328, 264); c.lineTo(382, 327); c.lineTo(382, 374); c.closePath(); }
    c.stroke();
    if (back) return;
    for (const x of [212, 300]) {
      c.fillStyle = '#303344'; c.beginPath(); c.arc(x, 71, 9, 0, 7); c.fill();
      c.strokeStyle = '#f8efd9'; c.lineWidth = 8; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x, 72); c.lineTo(x + (x < 256 ? -7 : 3), x < 256 ? 188 : 165); c.stroke();
    }
  },
  jersey: ([a, b, num, name]) => (c, back) => {
    c.fillStyle = a; c.fillRect(0, 0, 512, 512); c.fillStyle = b; c.fillRect(0, 352, 512, 18); c.fillRect(0, 378, 512, 8);
    c.beginPath(); c.ellipse(256, 27, 79, back ? 31 : 59, 0, 0, 2 * PI); c.fill();
    c.textAlign = 'center'; if (back) { c.font = `900 178px ${FONT}`; c.fillText(num, 256, 300); c.font = `900 46px ${FONT}`; c.fillText(name, 256, 146); } else { c.font = `900 124px ${FONT}`; c.fillText(num, 256, 268); }
  },
  hawaii: ([a, b, d]) => (c) => {
    c.fillStyle = a; c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 46; i++) { const x = (i * 197) % 512, y = (i * 131 + (i % 7) * 23) % 512; c.save(); c.translate(x, y); c.rotate(i); c.fillStyle = i % 3 ? b : d; for (let k = 0; k < 5; k++) { c.rotate(1.2566); c.beginPath(); c.ellipse(0, -15, 8, 15, 0, 0, 7); c.fill(); } c.fillStyle = a; c.beginPath(); c.arc(0, 0, 5, 0, 7); c.fill(); c.restore(); }
  },
  hivis: ([a]) => (c) => { c.fillStyle = a; c.fillRect(0, 0, 512, 512); c.fillStyle = '#eef1ea'; c.fillRect(0, 300, 512, 34); c.fillRect(0, 370, 512, 34); c.fillRect(150, 0, 30, 310); c.fillRect(332, 0, 30, 310); },
  braces: ([a, b]) => (c, back) => { c.fillStyle = a; c.fillRect(0, 0, 512, 512); c.strokeStyle = b; c.lineWidth = 20; c.beginPath(); if (back) { c.moveTo(150, 60); c.lineTo(256, 250); c.lineTo(362, 60); c.moveTo(256, 250); c.lineTo(256, 512); } else { c.moveTo(160, 60); c.lineTo(170, 512); c.moveTo(352, 60); c.lineTo(342, 512); } c.stroke(); placket(c, back); },
  leather: ([a, b]) => (c, back) => { c.fillStyle = a; c.fillRect(0, 0, 512, 512); c.strokeStyle = 'rgba(255,255,255,.12)'; c.lineWidth = 3; c.strokeRect(96, 120, 320, 500); if (back) { c.fillStyle = b; c.beginPath(); c.arc(256, 262, 74, 0, 7); c.fill(); c.fillStyle = a; c.beginPath(); c.arc(256, 262, 62, 0, 7); c.fill(); drawMan(c, 256, 262, 92, b); c.fillStyle = b; c.textAlign = 'center'; c.font = `900 44px ${FONT}`; c.fillText('NO.1 CLUB', 256, 172); } },
  crew: ([a, b, num]) => (c) => {
    c.fillStyle = a; c.fillRect(0, 0, 512, 512);
    c.fillStyle = b; c.fillRect(0, 92, 512, 44); c.fillRect(0, 340, 512, 14);
    c.strokeStyle = 'rgba(0,0,0,.18)'; c.lineWidth = 4; c.strokeRect(130, 136, 252, 204);
    c.fillStyle = '#273450'; c.beginPath(); c.roundRect(277, 155, 91, 57, 12); c.fill();
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = `900 48px ${FONT}`; c.fillText(num, 322, 202);
  },
};
const rim = { uRim: { value: new THREE.Color() } }, rimBase = new THREE.Color(0.5, 0.6, 0.75);
export const setRim = (color, k) => { rimBase.set(color).multiplyScalar(k); dimRim(1); };
export const dimRim = (p) => { faceLight.value = p; rim.uRim.value.copy(rimBase).multiplyScalar(0.1 + 0.9 * p); };

// What each kind of surface does with the room's main lamp, on top of the ordinary shading.
const SURFACE = {
  // Light gets a little way into skin and comes out red, so the edge of a shadow on it is warm and soft. The hero's vinyl does the same in amber.
  soft: `outgoingLight += diffuseColor.rgb * uTint * lamp * exp(-pow((nl - 0.04) / 0.34, 2.0)) * 0.2;`,
  // Hair shines in a band round the head, broken up strand by strand, wherever its fall turns the light towards you.
  hair: `vec3 fall = up - normal * dot(up, normal); fall = normalize(fall / max(length(fall), 0.05) + normal * (strand * 0.11 - 0.06));
        float th = dot(fall, normalize(directionalLights[0].direction + toEye)), band = pow(max(0.0, 1.0 - th * th), 70.0) + 0.35 * pow(max(0.0, 1.0 - th * th), 14.0);
        outgoingLight += lamp * band * smoothstep(-0.25, 0.5, nl) * mix(diffuseColor.rgb, vec3(1.0), 0.16) * uShine;`,
  // The nap of a cloth catches light at its edges, which is what tells wool from plastic.
  nap: `outgoingLight += diffuseColor.rgb * lamp * pow(1.0 - facing, 2.0) * saturate(nl * 0.6 + 0.4) * 0.3 * (1.0 - 0.8 * diffuseColor.g); // white has none to spare`,
};
const SKIN_GLOW = new THREE.Color(0.62, 0.21, 0.13), VINYL_GLOW = new THREE.Color(1.4, 0.94, 0.15);

function clothMaterial({ color = 0xffffff, rough = 0.82, map = null, metal = 0, coat = 0, ghost = false, tint = false, weave = false, soft = null, hair = 0, scalp = null, heat = null }) {
  const m = coat ? new THREE.MeshPhysicalMaterial({ color, roughness: rough, metalness: metal, clearcoat: coat, clearcoatRoughness: 0.2 }) : new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  if (map) m.map = map;
  if (tint) m.vertexColors = true; // for sculpts that were painted
  if (ghost) { m.transparent = true; m.opacity = 0; }
  const fab = map || weave, at = hair || heat, own = ghost ? '' : (soft ? SURFACE.soft : '') + (hair ? SURFACE.hair : '') + (weave ? SURFACE.nap : '');
  m.onBeforeCompile = (s) => {
    hookLights(s); s.uniforms.uRim = rim.uRim; if (soft) s.uniforms.uTint = { value: soft }; if (hair) { s.uniforms.uShine = { value: hair }; s.uniforms.uScalp = { value: scalp }; } if (heat) s.uniforms.uHeat = heat;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>${fab ? '\nvarying vec3 vFab; attribute vec3 fab;' : ''}${at ? '\nvarying vec3 vAt;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>${fab ? '\nvFab = fab;' : ''}${at ? '\nvAt = position;' : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec3 uRim;${fab ? ' varying vec3 vFab;' : ''}${at ? ' varying vec3 vAt;' : ''}${soft ? ' uniform vec3 uTint;' : ''}${hair ? ' uniform float uShine; uniform vec3 uScalp;' : ''}${heat ? ' uniform float uHeat;' : ''}`)
      .replace('#include <map_fragment>', map ? `vec2 q = vec2(clamp(vFab.x / 0.56, -0.496, 0.496), (vFab.y + 0.25) / 0.78);
        vec2 cuv = vec2(vFab.z < 0.0 ? 0.75 - q.x * 0.5 : 0.25 + q.x * 0.5, q.y);
        diffuseColor *= textureGrad(map, cuv, dFdx(q) * 0.5, dFdy(q) * 0.5);` : '')
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${weave ? `vec2 yarn = vFab.xy * 820.0; diffuseColor.rgb *= 1.0 + (1.0 - smoothstep(0.6, 1.9, max(fwidth(yarn.y), 0.5 * fwidth(yarn.x)))) * (0.06 * sin(yarn.x + yarn.y) + 0.03 * sin(yarn.x - yarn.y)); // a twill, close up` : ''}
        ${hair ? `float round = atan(vAt.x, vAt.z + 0.04), strand = 0.5 * sin(round * 19.0 + vAt.y * 12.0) + 0.3 * sin(round * 47.0 - vAt.y * 9.0) + 0.2 * sin(round * 101.0 + vAt.y * 15.0);
        diffuseColor.rgb *= 1.0 + 0.1 * strand;
        diffuseColor.rgb = mix(uScalp * 0.82, diffuseColor.rgb, 0.3 + 0.7 * max(smoothstep(0.045, 0.135, vAt.y - max(0.0, abs(vAt.x) - 0.04) * 0.5 + max(0.0, vAt.z) * 0.9), smoothstep(-0.18, -0.2, vAt.z))); // clipped short towards the neck, where the skin shows through` : ''}
        ${heat ? 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.075, 0.012), 0.88 * smoothstep(-0.42, 0.42, uHeat * 2.5 - 1.45 - vAt.y / 0.242) * smoothstep(0.0, 0.15, uHeat)); // fills up like a thermometer' : ''}`)
      .replace('#include <opaque_fragment>', `vec3 toEye = normalize(vViewPosition), up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), lamp = directionalLights[0].color; float facing = saturate(dot(normal, toEye)), rimF = pow(1.0 - facing, 3.0), nl = dot(normal, directionalLights[0].direction);
        outgoingLight += uRim * rimF * (0.25 + diffuseColor.rgb * (1.0 - 0.4 * diffuseColor.g)) * smoothstep(-0.7, 0.15, dot(normal, up)); // it comes from overhead, so not on the underside of a hem
        ${own}
        ${ghost ? 'diffuseColor.a *= 0.5 + 0.5 * pow(1.0 - facing, 1.6); outgoingLight = mix(outgoingLight, diffuseColor.rgb * 1.5, 0.6);' : ''}
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `cloth${map ? 1 : 0}${coat ? 1 : 0}${ghost ? 1 : 0}${weave ? 1 : 0}${soft ? 1 : 0}${hair ? 1 : 0}${heat ? 1 : 0}`;
  return m;
}

// ------------------------------------------------------------------- crowd
const SKIN = [0xf6d3bd, 0xeab996, 0xd29a6f, 0xb07a4f, 0x8a5a38, 0x5f3c27];
const HAIRC = [0x1a1411, 0x3a2417, 0x6d4526, 0xa8702f, 0xd9b263, 0x8d8f92, 0xb5482a];
const hexs = (n) => `#${n.toString(16).padStart(6, '0')}`;

export function randomLook(venue, rng) {
  const p = rng.pick, look = { skin: p(SKIN), hairColor: p(HAIRC), build: p(['slim', 'mid', 'mid', 'big']), height: rng.range(0.95, 1.06), hair: p(['short', 'short', 'quiff', 'buzz', 'buzz', 'slick', 'curly', 'ring', 'ring', 'afro', 'ponytail', 'bun']), seed: rng() * 100, shoes: 0x1c1a1a, pants: 0x2b3038 };
  if (rng() < 0.4) look.beard = p(['full', 'full', 'goatee', 'tash']);
  if (rng() < 0.22) look.glasses = p([0x17181b, 0x5a3420, 0xb08a3e]);
  const fab = (kind, args) => { look.fabric = [kind, args]; };
  if (venue === 'office') {
    look.torso = p(['shirt', 'shirt', 'shirt', 'jacket']); look.pants = p([0x2b303a, 0x4a4038, 0x1f2a44, 0x6b6250, 0x3d3f45]); look.shoes = p([0x2a1a12, 0x141416, 0x5b3520]);
    if (look.torso === 'jacket') { look.shirt = p([0x27324a, 0x3a3d42, 0x5a4a3c]); look.collar = 0xffffff; const t = p(['#a3212d', '#d08a2a', '#2f6b4f']); fab('suit', [hexs(look.shirt), hexs(look.shirt), '#f6f6f2', t, t]); } else {
      look.shirt = p([0xffffff, 0xbfd8f2, 0xf2c4cf, 0xd8ecd2, 0xf3e2b0]); look.belt = look.shoes; const r = rng();
      if (r < 0.3) fab('pin', [hexs(look.shirt), '#5a82b8']); else if (r < 0.55) fab('braces', [hexs(look.shirt), p(['#a3212d', '#1c2f55', '#2c2c2c'])]); else fab('oxford', [hexs(look.shirt)]);
      if (r < 0.3 || r > 0.5) look.tie = p([0xa3212d, 0x1c2f55, 0x2f6b4f, 0xd08a2a, 0x5a3a78]);
    }
  } else if (venue === 'bar') {
    look.torso = p(['tee', 'jacket', 'hoodie', 'tee', 'shirt']); look.pants = p([0x2f4567, 0x1e2a3f, 0x23262b, 0x50607a]); look.shoes = p([0x6b4325, 0x18181a, 0xc9c3b5]); look.hair = p(['short', 'long', 'mohawk', 'curly', 'ponytail', 'ring', 'afro', 'buzz']);
    if (look.torso === 'jacket') { look.shirt = 0x1b1a1c; look.rough = 0.36; fab('leather', ['#1d1b1e', p(['#e8d9b0', '#d84a3a', '#8fd0c8'])]); } else if (look.torso === 'tee' || look.torso === 'shirt') { look.torso = 'shirt'; look.untucked = true; const k = p([['#a92b2b', '#191919', '#f1d9a0'], ['#2f5d87', '#16243a', '#e9e2cf'], ['#4b7a3d', '#1d2b1a', '#f0d36b'], ['#c77a2a', '#3a2114', '#fff1cf']]); look.trimColor = new THREE.Color(k[0]).multiplyScalar(0.8).getHex(); fab('plaid', k); } else look.shirt = p([0x4b4f57, 0x7a2f3a, 0x2e4c48, 0xd2a13b]);
    look.hat = rng() < 0.4 ? p(['beanie', 'capBack', 'cap']) : null; look.hatColor = p([0x28303a, 0xb0392e, 0xd0a53a, 0x3c5a4a]); if (look.hair === 'mohawk') { look.hat = null; look.hairColor = p([0xff3d8b, 0x37e07c, 0x3cb7ff]); }
  } else if (venue === 'airport') {
    look.torso = p(['hoodie', 'tee', 'puffer', 'jacket', 'shirt']); look.pants = p([0x3b4252, 0x8a7d66, 0x23272f, 0x5a6b84]); look.shoes = p([0xf1f1ee, 0x22252a, 0xd4453a]); look.shirt = p([0x3f7fbf, 0xe2703a, 0x4aa37a, 0xd94f5c, 0x6a5aa8, 0xe9b93c, 0x8b959f]); const r = rng();
    if (r < 0.2) { look.torso = 'jacket'; look.shirt = 0x18223c; look.hat = 'pilot'; look.hatColor = 0x18223c; look.hair = 'short'; look.pants = 0x18223c; look.collar = 0xffffff; look.shoes = 0x111114; fab('suit', ['#18223c', '#18223c', '#f6f6f2', '#11151f', '#e0b04c']); } else if (r < 0.42) { look.torso = 'tee'; look.short = true; look.shorts = true; look.pants = 0xcdb78d; fab('hawaii', p([['#1f9c94', '#ffd36e', '#ff7a59'], ['#e4572e', '#ffe2b0', '#2aa39a'], ['#2d5fa8', '#ffffff', '#ffcf4d']])); look.hat = 'bucket'; look.hatColor = 0xe8dcc0; } else { look.backpack = rng() < 0.6 ? p([0xd6482f, 0x2b6cb0, 0xe0a526, 0x2f8f6b]) : null; look.headphones = rng() < 0.45; }
  } else if (venue === 'stadium') {
    const home = rng() < 0.58; look.torso = 'tee'; look.short = true; look.shorts = rng() < 0.35; look.pants = look.shorts ? 0xe8e4d8 : p([0x2f4567, 0x23262b, 0x8a7d66]); look.shoes = p([0xf1f1ee, 0x22252a, 0xd4453a]);
    const [n, name] = p([[7, 'FLUSH'], [10, 'WIZZ'], [31, 'STREAM'], [9, 'TINKLE'], [46, 'GAPSON'], [12, 'DRIPP'], [88, 'LEEKS'], [23, 'STALL'], [19, 'ZIPP'], [4, 'PORCEL'], [66, 'PUDDLE'], [1, 'BOWLES']]); // a fixed squad, so textures stay bounded
    look.shirt = home ? 0xf0b51f : 0x2a57b8; fab('jersey', home ? ['#f2b81f', '#15284f', n, name] : ['#2a57b8', '#ffffff', n, name]);
    if (rng() < 0.45) { look.hat = p(['cap', 'capBack', 'beanie']); look.hatColor = home ? 0x15284f : 0xc4c9d0; } look.scarf = !look.hat && rng() < 0.5 ? (home ? [0x15284f, 0xf2b81f] : [0xffffff, 0x2a57b8]) : null;
  } else if (venue === 'casino') {
    look.torso = 'jacket'; look.collar = 0xffffff; look.shoes = 0x0e0e10; look.rough = 0.6; const r = rng(); look.hair = p(['slick', 'slick', 'short', 'ring', 'curly', 'ponytail']);
    if (r < 0.4) { look.shirt = 0x1a1a20; look.pants = 0x1a1a20; } else if (r < 0.65) { look.shirt = p([0x7b1f3a, 0x1f5a4f, 0x3d2f6b, 0xd8cdb4]); look.pants = look.shirt === 0xd8cdb4 ? 0xd8cdb4 : 0x1a1a20; look.rough = 0.45; } else if (r < 0.85) { look.shirt = 0xcdb88e; look.pants = 0x4a3826; look.hat = 'cowboy'; look.hatColor = p([0xe9dfc8, 0x6b4325, 0x1d1a1a]); look.shoes = 0x6b3a1c; } else { look.shirt = 0x1a1a20; look.pants = 0x1a1a20; look.hat = 'tophat'; look.hatColor = 0x151518; }
    const dark = look.shirt === 0x1a1a20, west = look.hat === 'cowboy'; fab('suit', [hexs(look.shirt), west ? '#4a3826' : dark ? '#0b0b0e' : '#141418', west ? '#7a2f2a' : '#f6f2ea', west ? '#e9c46a' : 'bow', west ? null : dark ? '#b3263a' : '#f6f2ea']);
  } else {
    look.torso = p(['puffer', 'tee', 'shirt']); const c = p([[0xf2f4f6, 0xf0662c], [0xe8762e, 0xffffff], [0x3f6fd1, 0xffffff], [0xf2f4f6, 0x2fb8c9]]); look.shirt = c[0]; look.pants = c[0]; look.shoes = 0x2a3140; look.gloves = 0x2a3140; fab('crew', [hexs(c[0]), hexs(c[1]), p(['07', '12', '31', '88', '42'])]); if (look.torso === 'shirt') look.belt = 0x2a3140; look.lifePack = rng() < 0.55 ? c[1] : null; look.rough = 0.55;
    if (rng() < 0.45) { look.skin = p([0x62c47a, 0x8f7fe0, 0x5bc0c9]); look.alien = true; look.hair = null; look.beard = null; look.glasses = null; }
  }
  return look;
}

/** The loose cannon: whoever he was, but with his hair on end, nothing covering it, and never so dark that it's lost against the wall. */
const BRIGHT = { 0x1a1411: 0xd8d4cc, 0x3a2417: 0xb5482a, 0x6d4526: 0xd9b263 };
export const agitate = (look) => ({ ...look, hairColor: BRIGHT[look.hairColor] ?? look.hairColor, wild: true, hat: null, headphones: false, glasses: null, hair: look.alien ? null : 'wild' });

const FURY = new THREE.Color(0xe0371c);
const PLAYER = 0xffca10; // comes out as the sign's yellow under these lamps

// --------------------------------------------------------------------- rig
const JOINTS = ['hipX', 'hipY', 'hipZ', 'hipRX', 'hipRY', 'hipRZ', 'spX', 'spY', 'spZ', 'hdX', 'hdY', 'hdZ', 'lsX', 'lsY', 'lsZ', 'lE', 'rsX', 'rsY', 'rsZ', 'rE', 'hop', 'sq'];
// feet: x, z on the floor, lift, pitch (heel up +), yaw (toes out), knee splay
const FOOT = ['x', 'z', 'y', 'p', 'r', 'k'];
const X_AXIS = new THREE.Vector3(1, 0, 0), Y_AXIS = new THREE.Vector3(0, 1, 0);
const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), vx = new THREE.Vector3(), vy = new THREE.Vector3(), vz = new THREE.Vector3(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), m0 = new THREE.Matrix4();
const wrap = (a) => Math.atan2(sin(a), cos(a));
const pulse = (x, a, b, c, d) => smooth(a, b, x) * (1 - smooth(c, d, x));
// Every joint is on a spring, so a pose lands with a little overshoot and then settles. Each part of the body keeps
// its own time, which is what reads as weight: the hips lead, the chest follows, the head and arms trail, the elbows
// trail further. For each joint: how quick it is against the pose's own pace, and how damped (1 would never overshoot).
const SPRING = JOINTS.map((q) => (q === 'hop' ? null : q === 'sq' ? [0, 0.42] : q.startsWith('hip') ? [1.15, 0.9] : q.startsWith('sp') ? [1, 0.74] : q.startsWith('hd') ? [0.85, 0.62] : q.endsWith('E') ? [0.72, 0.52] : [0.9, 0.62]));
/** One step of a damped spring, `x` and its speed `v` held in `s`. Solved exactly, so it holds at any frame rate. */
const spring = (s, to, w, z, dt) => {
  const x = s.x - to, wd = w * Math.sqrt(1 - z * z), e = Math.exp(-z * w * dt), c = cos(wd * dt), n = sin(wd * dt), b = (s.v + z * w * x) / wd;
  s.x = to + e * (x * c + b * n); s.v = e * (s.v * c - (z * w * b + wd * x) * n);
};
// What a change of mind does to the body before the new pose arrives: a start (up), a sag (down), a flinch (back).
// Shoulder and elbow angles that bring the hands together in front of the chest, and that hold them apart, for each build.
const CLAP = { slim: [[-0.58, 0.75, 0.16, -1.38], [-0.33, 0.17, 0.33, -1.65]], mid: [[-0.72, 0.95, 0.12, -1.27], [-0.36, 0.2, 0.17, -1.65]], big: [[-1.11, 1.23, 0.13, -1.1], [-0.64, 0.32, 0.17, -1.56]] };
const S = { x: 0, v: 0 }, WRISTS = [['L', 'lsX', 'lE'], ['R', 'rsX', 'rE']];
const KICK = { stare: { sq: 1.1, lurch: -1.3 }, yikes: { sq: 2 }, shame: { sq: -1.5, lurch: 1.2 }, facepalm: { sq: -1.1 }, cough: { sq: -1, lurch: 1.4 }, zip: { sq: -0.6 }, cheer: { sq: -0.8 } };

export class Character {
  constructor(look, { player = false, ghost = false } = {}) {
    this.look = look; this.player = player; this.ghost = ghost; this.wild = !!look?.wild; this.rage = 0;
    this.root = new THREE.Group(); this.mats = []; this.seed = look?.seed ?? 0;
    this.state = 'idle'; this.t = this.seed; this.stateT = 0; this.phase = 0; this.speed = 0;
    this.j = Object.fromEntries(JOINTS.map((k) => [k, 0])); this.v = { ...this.j }; this.lurch = { x: 0, v: 0 }; this.yawV = 0; this.f = [-1, 1].map((s) => ({ x: s * 0.105, z: 0, y: 0, p: 0, r: s * 0.12, k: s * 0.12 }));
    this.lookTarget = null; this.lookK = 0; this.mood = 'calm'; this.blink = 1 + Math.random() * 3; this.nodT = 9; this.dancePhase = 0;
    this.bob = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }; this.anchor = null; this.swings = [];
    this.rigUp(); if (player) this.buildPlayer(); else this.buildPerson(look);
    this.size = look?.height ?? 1; this.root.scale.setScalar(this.size);
    this.root.traverse((o) => { if (o.isMesh) { o.castShadow = !o.userData.noShadow && !ghost; o.receiveShadow = !o.userData.noShadow; if (o.isSkinnedMesh) o.frustumCulled = false; } });
  }

  /** Bones in the bind pose the garments were sculpted in. */
  rigUp() {
    const N = () => new THREE.Bone(), w = this.player ? PLAYER_W : shoulderX(this.look.untucked ? 'tee' : this.look.torso, this.look.build);
    this.hips = N(); this.spine = N(); this.head = N();
    this.hips.position.y = RIG.hip; this.spine.position.y = RIG.spine; this.head.position.y = RIG.head; this.root.add(this.hips); this.hips.add(this.spine); this.spine.add(this.head);
    const side = (s) => {
      const sh = N(), el = N(), hp = N(), kn = N(), ft = N();
      sh.position.set(s * w, RIG.shY, 0); sh.rotation.z = s * RIG.arm; el.position.y = -RIG.upper; sh.add(el); this.spine.add(sh);
      hp.position.set(s * RIG.hipX, RIG.hipY, 0); hp.rotation.z = s * RIG.leg; kn.position.y = -RIG.thigh; ft.position.y = -RIG.shin; hp.add(kn); kn.add(ft); this.hips.add(hp); ft.rotation.z = -s * RIG.leg;
      return { s, sh, el, hp, kn, ft, target: new THREE.Vector3() };
    };
    this.L = side(-1); this.R = side(1); this.root.updateMatrixWorld(true);
    const { L, R } = this; this.skeleton = new THREE.Skeleton([this.hips, this.spine, L.sh, L.el, R.sh, R.el, L.hp, L.kn, L.ft, R.hp, R.kn, R.ft]);
    L.ft.rotation.z = R.ft.rotation.z = 0;
  }
  mat(o) { const m = clothMaterial({ ...o, ghost: this.ghost }); this.mats.push(m); return m; }
  add(parent, geo, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; }
  wear(geo, mat) { const m = new THREE.SkinnedMesh(geo, mat); this.root.add(m); m.bind(this.skeleton, new THREE.Matrix4()); return m; }

  buildPerson(k) {
    // A broad face on the stockier builds and a longer one on the lanky ones.
    const width = 1.21 + (BUILD[k.build][0] - 1) * 0.48;
    this.head.scale.set(width, k.build === 'slim' ? 1.22 : 1.14, 1.15);
    const skin = this.mat({ color: k.skin, rough: 0.56, soft: SKIN_GLOW }); if (k.wild && !k.alien) { this.flush = skin.color; this.skinTone = skin.color.clone(); }
    const kind = k.untucked ? 'tee' : k.torso, map = k.torso === 'hoodie' ? fabric(`hoodie-${k.shirt}`, FABRIC.hoodie([hexs(k.shirt)])) : k.fabric ? fabric(`${k.fabric[0]}-${k.fabric[1].join()}`, FABRIC[k.fabric[0]](k.fabric[1])) : null;
    const top = this.mat({ color: map ? 0xffffff : k.shirt, rough: k.rough ?? 0.85, map, tint: true, weave: !k.rough && kind !== 'puffer' });
    const pants = this.mat({ color: k.pants, rough: 0.88, tint: true, map: fabric('trousers', trouserSeams), weave: !k.lifePack && !k.gloves }), shoe = this.mat({ color: k.shoes, rough: 0.4 }), sole = this.mat({ color: k.shoes === 0xf1f1ee ? 0xdedcd4 : k.shoes === 0xd4453a ? 0xf1f1ee : 0x0e0e10, rough: 0.8 });
    this.wear(topGeo(kind, k.build, !!k.short), top); this.wear(trousersGeo(k.build, !!k.shorts), pants);
    if (k.short) this.wear(bareArmsGeo(shoulderX(kind, k.build)), skin);
    if (k.shorts) {
      this.wear(bareLegsGeo(), skin);
      const sock = this.mat({ color: 0xfffaf2, tint: true });
      const knit = cached('sock', () => paint(new THREE.CylinderGeometry(0.052, 0.048, 0.163, 22, 32),
        (_, y) => abs(y - 0.056) < 0.008 ? [0.08, 0.14, 0.27] : [1, 1, 1]));
      for (const A of [this.L, this.R]) this.add(A.kn, knit, sock, 0, -0.264, 0);
    }
    if (k.tie) this.add(this.spine, tieGeo(k.build), this.mat({ color: k.tie, rough: 0.5 }));
    if (k.belt) this.add(this.hips, beltGeo(k.build), this.mat({ color: k.belt, rough: 0.4 }), 0, RIG.spine, 0);
    if (k.collar !== undefined || k.torso === 'shirt' && !k.lifePack && !k.gloves) this.add(this.spine, collarGeo(), k.collar === undefined ? this.mat({ color: k.trimColor ?? k.shirt ?? 0xffffff, rough: 0.8 }) : this.mat({ color: k.collar, rough: 0.7 })).scale.setScalar(k.torso === 'jacket' ? 1.06 : 1);
    const lace = k.shoes === 0xf1f1ee || k.shoes === 0xd4453a || k.shorts
      ? this.mat({ color: k.shoes === 0xf1f1ee ? 0x879bb6 : 0xfff4de, rough: 0.9 }) : null;
    for (const A of [this.L, this.R]) {
      A.hand = this.add(A.el, handGeo(), k.gloves ? this.mat({ color: k.gloves, rough: 0.6 }) : skin, 0, -0.205, 0); A.hand.scale.set(-A.s * 1.3, 1.22, 1.28); // thumbs forward, fingers curl inwards
      const ft = new THREE.Group(); ft.position.y = -RIG.ankle; ft.scale.set(1.17, 1.07, 1.05); A.ft.add(ft); this.add(ft, G.shoe(), shoe); this.add(ft, G.sole(), sole); if (lace) this.add(ft, G.lace(), lace);
    }
    const face = this.mat({ color: k.skin, rough: 0.56, tint: true, soft: SKIN_GLOW }); face.color = skin.color; // one colour between them, so a flush reaches both
    this.add(this.head, HEAD(), face); this.add(this.spine, neckGeo(), skin);
    if (k.hair) { const hair = k.hat && ['afro', 'mohawk', 'bun', 'curly', 'quiff'].includes(k.hair) ? 'short' : k.hair; const mane = this.mat({ color: k.hairColor, rough: 0.6, tint: true, hair: { curly: 0.05, afro: 0.04, wild: 0.07 }[hair] ?? 0.11, scalp: hair === 'long' ? new THREE.Color(k.hairColor).multiplyScalar(0.7) : skin.color });
      this.add(this.head, hairGeo(hair, k.hat), mane);
      if (hair === 'ponytail') {
        const n = new THREE.Group(); n.position.set(...TAIL); this.head.add(n); this.add(n, tailGeo(), mane).position.set(...TAIL).negate();
        this.add(n, cached('hair-band', () => new THREE.TorusGeometry(0.031, 0.0125, 10, 22).rotateX(-1.02)), this.mat({ color: 0xd4453a, rough: 0.7 }), 0, -0.022, -0.014);
        this.swings.push({ n, x: { x: 0, v: 0 }, z: { x: 0, v: 0 }, k: 7, turn: 0.13, w: 13, lo: -0.08, hi: 1.15, hang: 1 });
      }
      if (k.beard) this.add(this.head, beardGeo(k.beard), this.mat({ color: k.hairColor, tint: true, rough: 0.62 })); }
    if (k.hat) {
      const on = new THREE.Group(); on.position.set(0, 0.026, -0.004); on.rotation.x = -0.09; this.head.add(on);
      this.add(on, hatGeo(k.hat), this.mat({ color: k.hatColor, tint: true, rough: k.hat === 'tophat' || k.hat === 'hardhat' ? 0.35 : 0.85 }));
      if (k.hat === 'tophat' || k.hat === 'cowboy') {
        const topHat = k.hat === 'tophat';
        this.add(on, cached(`band${k.hat}`, () => new THREE.CylinderGeometry(topHat ? 0.168 : 0.195, topHat ? 0.165 : 0.198, 0.04, 40, 1, true)), this.mat({ color: 0xb3263a, rough: 0.5 }), 0, 0.297, -0.005);
      }
      if (k.hat === 'cap' || k.hat === 'capBack' || k.hat === 'pilot') {
        const peak = k.hat === 'capBack' ? -1 : 1, pilot = k.hat === 'pilot';
        const badge = this.add(on, cached('cap-badge', () => new THREE.SphereGeometry(1, 16, 12)),
          this.mat({ color: pilot ? 0xf5bc4f : 0xffedd1, rough: 0.58 }), 0, pilot ? 0.302 : 0.297, (pilot ? 0.189 : 0.169) * peak - 0.005);
        badge.scale.set(pilot ? 0.073 : 0.035, pilot ? 0.015 : 0.035, 0.008); badge.rotation.x = -0.59 * peak;
      }
    }
    if (k.glasses) {
      // Each rim sits square on its eye, close to the face and a little taller than wide, as the eyes are, so the whites stay inside it from any side.
      const gm = this.mat({ color: k.glasses, rough: 0.25 });
      for (const s of [-1, 1]) {
        const o = this.add(this.head, cached('lens', () => new THREE.TorusGeometry(0.048, 0.006, 10, 36)), gm, s * 0.073, 0.195, 0.159); o.rotation.y = s * 0.33; o.scale.y = 1.125;
        const a = this.add(this.head, cached('temple', () => new THREE.CylinderGeometry(0.0052, 0.0052, 0.142, 8).rotateX(PI / 2)), gm, s * 0.1455, 0.2, 0.0785); a.rotation.y = -s * 0.4;
      }
      this.add(this.head, cached('bridge', () => new THREE.TorusGeometry(0.027, 0.0055, 8, 16, PI)), gm, 0, 0.196, 0.175).scale.y = 0.5;
    }
    if (k.headphones) { const hm = this.mat({ color: 0x1d2126, rough: 0.35 }); const b = this.add(this.head, cached('hpband', () => new THREE.TorusGeometry(0.2, 0.014, 8, 32, PI)), hm, 0, 0.18, -0.01); b.scale.y = 1.08; for (const s of [-1, 1]) { const c = this.add(this.head, cached('hpcup', () => new THREE.CylinderGeometry(0.05, 0.05, 0.04, 20).rotateZ(PI / 2)), hm, s * 0.192, 0.16, -0.005); c.scale.z = 1.1; } }
    if (k.backpack) {
      const pack = this.pack = this.add(this.spine, backpackGeo(k.build, kind === 'puffer'), this.mat({ color: k.backpack, rough: 0.75 }));
      const trim = this.mat({ color: 0x283144 });
      box(pack, trim, 0.18, 0.015, 0.012, 0, 0.172, -0.334);
      box(pack, this.mat({ color: 0xd4d8e1, metal: 0.45 }), 0.017, 0.046, 0.014, -0.055, 0.154, -0.344).rotation.z = 0.21;
      box(pack, this.mat({ color: 0xeab36c }), 0.063, 0.063, 0.014, 0, 0.303, -0.301).rotation.z = PI / 4;
      for (const x of [-0.01, 0.01]) box(pack, trim, 0.007, 0.034, 0.009, x, 0.303, -0.308);
    }
    if (k.lifePack) {
      const pack = this.pack = this.add(this.spine, lifePackGeo(), this.mat({ color: 0xe9eef3, rough: 0.4 }));
      const trim = this.mat({ color: k.lifePack === 0xffffff ? 0x344260 : k.lifePack, rough: 0.48 });
      for (const x of [-0.075, 0.075]) this.add(pack, cached('tank-band', () => new THREE.CylinderGeometry(0.042, 0.042, 0.065, 16)), trim, x, 0.22, -0.25);
      box(pack, this.mat({ color: 0x1b2438 }), 0.056, 0.166, 0.028, 0, 0.236, -0.252);
      const light = glow(0x5ceaff, 2.1); this.mats.push(light);
      for (let i = 0; i < 3; i++) box(pack, light, 0.032, 0.012, 0.012, 0, 0.277 - i * 0.027, -0.268);
    }
    if (k.scarf) {
      const a = this.mat({ color: k.scarf[0], rough: 0.9 }), b = this.mat({ color: k.scarf[1], rough: 0.9 });
      this.add(this.spine, cached('scarf', () => new THREE.TorusGeometry(0.094, 0.037, 14, 30).rotateX(PI / 2)), a, 0, 0.478, -0.005).scale.y = 1.15;
      const n = new THREE.Group(); n.position.set(0.082, 0.475, -0.105); this.spine.add(n);
      for (let i = 0; i < 5; i++) box(n, i % 2 ? b : a, 0.08, 0.07, 0.034, 0, -0.03 - i * 0.056, -0.022 + (i > 2 ? (i - 2) * 0.003 : -(2 - i) * 0.004), { r: 0.014 });
      this.swings.push({ n, x: { x: 0, v: 0 }, z: { x: 0, v: 0 }, k: 5, turn: 0.05, w: 12, lo: -0.02, hi: 1.1, hang: 0.4, rest: 0.56 });
    }
    if (k.alien) { const g = this.mat({ color: 0xffe14f, rough: 0.3 }); this.ants = [-1, 1].map((s) => { const n = new THREE.Group(); n.position.set(s * 0.055, 0.33, 0); n.rotation.z = -s * 0.35; this.head.add(n); this.add(n, cached('ant', () => new THREE.CylinderGeometry(0.009, 0.014, 0.17, 10)), skin, 0, 0.085, 0); this.add(n, cached('antb', () => new THREE.SphereGeometry(0.03, 16, 12)), g, 0, 0.18, 0); return { n, s }; }); }

    // face
    const brow = this.mat({ color: new THREE.Color(k.hair && k.hair !== 'mohawk' ? k.hairColor : 0x392335).multiplyScalar(0.54) });
    this.eyes = []; this.brows = [];
    for (const s of [-1, 1]) {
      const e = new THREE.Group(); e.position.set(s * 0.063, 0.195, 0.131); e.rotation.y = s * 0.33; e.scale.set(1.11, 1.26, 0.72); this.head.add(e);
      const material = eyeMaterial(skin.color, s);
      this.mats.push(material);
      const eye = this.add(e, cached('eye', () => new THREE.SphereGeometry(0.04, 28, 20)), material);
      eye.userData.noShadow = true;
      this.eyes.push({ gaze: material.userData.gaze, s });
      if (k.wild) { const bag = this.add(e, cached('bag', () => new THREE.TorusGeometry(0.0385, 0.0065, 8, 22, PI * 0.62).rotateZ(PI * 1.19)), this.bags ??= this.mat({ color: new THREE.Color(k.skin).multiply(new THREE.Color(0xa07890)), rough: 0.7 }), 0, -0.004, 0.022); bag.userData.noShadow = true; } // hasn't slept
      const b = this.add(this.head, sculpt('brow', (x, y, z) =>
        capsule(x, y + 5 * x * x, z, -0.026, 0, 0, 0.026, 0, 0, 0.0115, 0.007),
      [-0.05, -0.025, -0.02, 0.05, 0.02, 0.02], 0.004), brow, s * 0.064, 0.26, 0.146);
      b.scale.x = s; b.rotation.y = s * 0.35; b.userData.noShadow = true; this.brows.push({ b, s });
    }
    this.mouth = this.add(this.head, patch('npc-mouth', headD, 0.061, 0.05, 0.078, 18, 14), npcMouth()); this.mouth.userData.noShadow = true; this.mats.push(this.mouth.material);
  }

  buildPlayer() {
    const y = this.mat({ color: PLAYER, rough: 0.43, coat: 0.38, tint: !this.ghost, soft: VINYL_GLOW }); this.skinMat = y;
    this.wear(playerGeo(), y);
    for (const A of [this.L, this.R]) { A.hand = new THREE.Group(); A.hand.position.y = -0.24; A.el.add(A.hand); }
    this.flushed = { value: 0 }; this.headMat = this.ghost ? y : this.mat({ color: PLAYER, rough: 0.4, coat: 0.48, soft: VINYL_GLOW, heat: this.flushed });
    this.ball = this.add(this.head, cached('p-head', () => new THREE.SphereGeometry(PLAYER_HEAD, 48, 32)), this.headMat, 0, PLAYER_HEAD + 0.005, 0);
    if (this.ghost) { // depth first, so you see one clean silhouette instead of its insides
      const pre = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true }); this.mats.push(pre); const a = this.wear(playerGeo(), pre), b = this.add(this.ball, this.ball.geometry, pre); a.renderOrder = b.renderOrder = 7; y.depthWrite = false;
      this.root.traverse((o) => { if (o.isMesh && o.material === y) o.renderOrder = 8; o.userData.noShadow = true; });
    }
    if (!this.ghost) { this.hero = this.add(this.ball, patch('hero-face', (x, yy, z) => hypot(x, yy, z) - PLAYER_HEAD, 0.178, 0.141, 0, 36, 30), heroFace()); this.hero.userData.noShadow = true; this.mats.push(this.hero.material); }
  }
  setGhost(k) { this.ghostK = k; this.skinMat.opacity = k; this.root.visible = k > 0.01; }

  /** Puts a prop in a hand. */
  hold(kind, side = 'R') {
    const h = this[side].hand, m = h.scale.x < 0 ? -1 : 1, g = new THREE.Group(); g.scale.x = m; h.add(g); // undo the hand's mirroring
    if (kind === 'cigar') {
      const b = std(0x5b3417, 0.8), e = glow(0xff5a1c, 4); const c = new THREE.Group(); g.add(c); c.position.set(0, -0.09, 0.05); c.rotation.x = 1.2;
      const q = new THREE.Mesh(cached('cigar', () => new THREE.CylinderGeometry(0.013, 0.015, 0.13, 12)), b); c.add(q); const t = new THREE.Mesh(cached('ember', () => new THREE.SphereGeometry(0.015, 12, 8)), e); t.position.y = 0.066; c.add(t); this.tip = t; this.mats.push(b, e);
    }
  }

  // ---------------------------------------------------------------- motion
  /** Leans the whole man in a swaying room, whichever way he faces. */
  leanBy(a) { this.root.rotation.order = 'ZYX'; this.root.rotation.z = a; }
  place(p, yaw = 0) { this.root.position.copy(p); this.root.position.y = 0; this.root.rotation.y = yaw; this.yawV = 0; this.anchor = null; return this; }
  set(state) { if (this.state !== state) { this.state = state; this.stateT = 0; if (state === 'dance') this.dancePhase = 0; if (state === 'clap') this.claps = 0; const k = KICK[state]; if (k) { this.v.sq += k.sq ?? 0; this.lurch.v += k.lurch ?? 0; } } return this; }
  nod() { this.nodT = 0; }

  /** Walks through points; resolves on arrival. */
  walk(points, speed = 1.6, endYaw = null) {
    this.path = new Walk(this.root, points, speed, endYaw, this.size, this.urgent);
    this.speed = speed;
    this.phase = -PI; this.stepN = -1;
    this.yawTarget = null;
    this.lurch.v -= 0.55 + 0.22 * speed;
    this.set('walk');
    return new Promise((resolve) => { this.onArrive = resolve; });
  }

  stop() {
    this.path = this.gait = this.onArrive = null;
    if (this.state === 'walk') this.set('idle');
  }

  update(dt) {
    this.t += dt; this.stateT += dt; this.nodT += dt;
    const r = this.root, yaw0 = r.rotation.y;
    if (this.path) {
      const gait = this.gait = this.path.update(dt);
      r.position.x = gait.root.x; r.position.z = gait.root.z;
      r.rotation.y += wrap(gait.root.yaw - yaw0);
      this.phase = gait.phase;
      if (gait.done) {
        const arrive = this.onArrive;
        this.lurch.v += 0.7 + 0.27 * this.speed;
        this.v.sq -= 0.5 + 0.16 * this.speed;
        this.stop();
        arrive?.();
      }
    } else if (this.yawTarget != null) r.rotation.y += wrap(this.yawTarget - yaw0) * (1 - Math.exp(-9 * dt));
    if (dt > 0) this.yawV = damp(this.yawV, wrap(r.rotation.y - yaw0) / dt, 12, dt);
    this.pose(dt); if (!this.ghost) this.face(dt);
  }

  pose(dt) {
    const p = Object.fromEntries(JOINTS.map((k) => [k, 0])), t = this.t, s = this.seed, st = this.stateT, F = [-1, 1].map((q) => ({ x: q * 0.105, z: 0, y: 0, p: 0, r: q * 0.14, k: q * 0.14 })), [lf, rf] = F;
    const breathe = sin(t * 1.7 + s), br = breathe * 0.014; // breathing in: the chest comes up and the shoulders with it, and the head stays level
    const add = { hipX: 0, spX: 0, spY: 0, hdX: 0, hdY: 0, hdZ: 0 }; // shivers and nods: too quick for a spring to carry, so they go straight on
    p.lsZ = -0.12 - br; p.rsZ = 0.12 + br; p.lE = p.rE = -0.22; p.spX = -breathe * 0.016; p.hdX = breathe * 0.01; p.hipY = -0.008; p.sq = breathe * 0.004;
    let k = 12, fk = 11;
    const hands = (a = 1) => {
      const reach = this.player ? 0.88 : 1.04;
      p.lsX = p.rsX = this.player ? -0.11 * a : -0.3 * a;
      p.lsY = reach; p.rsY = -reach;
      p.lsZ = -0.13 - br; p.rsZ = 0.13 + br;
      p.lE = p.rE = this.player ? -1.06 * a : -1.2 * a;
    };
    const wide = (w, out = 0.28) => { lf.x = -w; rf.x = w; lf.r = -out; rf.r = out; lf.k = -out; rf.k = out; };
    switch (this.state) {
      case 'walk': {
        if (!this.gait) break;
        const { phase, weight, lead } = this.gait, { run } = this.path;
        const cross = cos(phase), over = sin(phase - 0.16);
        // Catch the weight just after contact, then rise over the support
        // leg. In a run the low point comes later, underneath the body.
        const down = cos(2 * phase - lerp(0.18, 1.41, run));
        const bank = clamp(-this.yawV * 0.018, -0.18, 0.18);
        const shift = over * weight;
        p.hipX = -shift * lerp(0.032, 0.012, run);
        p.hipY = -0.009 - weight * (0.018 + 0.026 * run + (0.023 + 0.029 * run) * down);
        p.hipRZ = -shift * 0.047;
        p.hipRY = weight * cross * 0.15;
        p.spX = weight * (0.063 + 0.14 * run + 0.024 * down);
        p.spY = -0.31 * weight * cos(phase - 0.1);
        p.spZ = 0.081 * shift + bank;
        p.hdZ = -0.024 * shift - bank * 0.56;
        p.hdX = -p.spX * 0.78 + 0.032 * weight * sin(2 * phase - 0.42);
        p.hdY = -p.spY - p.hipRY + clamp(lead * 0.57, -0.65, 0.65);
        // The opposite arm swings through with a loose elbow. Give the
        // trailing arm a straighter line and let the wrist follow through.
        const swing = weight * cos(phase - 0.08), pump = 0.46 + 0.29 * run;
        p.lsX = pump * swing + 0.08 * weight;
        p.rsX = -pump * swing + 0.08 * weight;
        p.lE = -0.23 - weight * (0.12 + run * 0.73) + 0.2 * swing;
        p.rE = -0.23 - weight * (0.12 + run * 0.73) - 0.2 * swing;
        p.lsZ -= 0.066 * weight; p.rsZ += 0.066 * weight;
        if (this.urgent) {
          hands(0.98);
          p.spX += 0.12; p.hdX -= 0.09;
          p.spY *= 0.69; p.hdY += p.spY * 0.45;
          p.lsX += shift * 0.064; p.rsX -= shift * 0.064;
        }
        k = 32;
        break;
      }
      case 'pee': {
        // Stagger weight shifts, shoulder rolls and the occasional glance up.
        // Keep both feet in the wide stance that distinguishes an occupied spot.
        const cycle = (t * (0.13 + rnd(s) * 0.036) + s) % 1;
        const sway = pulse(cycle, 0.02, 0.16, 0.32, 0.55) - pulse(cycle, 0.55, 0.68, 0.81, 0.99);
        const stretch = pulse(cycle, 0.31, 0.39, 0.48, 0.56);
        hands(); wide(0.14 + rnd(s + 1) * 0.027);
        p.hipX = sway * 0.032; p.hipRZ = -sway * 0.043; p.hipY -= abs(sway) * 0.009;
        p.spZ = sway * 0.079; p.spY = -sway * 0.079; p.hdZ = -sway * 0.055;
        p.hdX = 0.18 + sin(t * 0.5 + s) * 0.09 - stretch * 0.54;
        p.hdY = sin(t * 0.51 + s * 2) * 0.18 + sway * 0.1; p.spX = -0.04 + breathe * 0.021 - stretch * 0.06;
        const shiver = pulse((t * 0.11 + s * 0.37) % 1, 0.935, 0.951, 0.97, 1);
        p.lsZ -= 0.16 * shiver; p.rsZ += 0.16 * shiver;
        add.hdZ = sin(t * 40) * 0.016 * shiver; add.spY = sin(t * 42) * 0.012 * shiver;
        k = 6;
        // Everyone has a way of passing the time, and comes back to it every so often. The hero is too tense for one.
        if (this.player) break;
        const habit = this.look.headphones ? 4 : Math.floor(rnd(s + 3) * 4), on = pulse((t * 0.085 + rnd(s + 4)) % 1, 0.06, 0.14, 0.62, 0.7) * (1 - this.lookK);
        if (habit === 0) { // a hand on the wall, and his weight on the hand
          const R = rnd(s + 6) < 0.5, q = R ? 1 : -1, a = R ? 'r' : 'l';
          p[`${a}sX`] = lerp(p[`${a}sX`], -1.78, on); p[`${a}sY`] = lerp(p[`${a}sY`], -q * 0.12, on); p[`${a}sZ`] = lerp(p[`${a}sZ`], q * 0.2, on); p[`${a}E`] = lerp(p[`${a}E`], -0.24, on);
          p.spX += 0.17 * on; p.spZ += q * 0.07 * on; p.hipX += q * 0.02 * on; p.hipZ = 0.05 * on; p.hdX += 0.14 * on; p.hdZ -= q * 0.05 * on;
        } else if (habit === 1) { // up on his toes and down again, looking anywhere but here
          const up = on * (0.5 - 0.5 * cos(t * 2.5));
          lf.p = rf.p = 0.3 * up; p.hipY += 0.056 * up; p.hipZ = 0.022 * up; p.spX -= 0.03 * on; p.hdX = lerp(p.hdX, -0.3 + 0.05 * sin(t * 1.25), on); p.hdY = lerp(p.hdY, sin(t * 0.7) * 0.3, on); fk = 14;
        } else if (habit === 2) { // works a crick out of his neck
          const a = t * 1.7; p.hdZ += 0.3 * sin(a) * on; p.hdX += (0.2 * cos(a) - 0.04) * on; p.hdY *= 1 - on; p.lsZ -= 0.1 * on * (1 + cos(a)); p.rsZ += 0.1 * on * (1 + cos(a)); k = lerp(6, 9, on);
        } else if (habit === 3) { // reads the ceiling from one end to the other
          p.hdX = lerp(p.hdX, -0.42, on); p.hdY = lerp(p.hdY, sin(t * 0.55) * 0.55, on); p.spX -= 0.05 * on;
        } else { // nods along to whatever is in the headphones
          const b = t * 5.4; p.hdX += 0.07 * sin(b); p.spZ += 0.03 * sin(b / 2); p.hipX += 0.012 * sin(b / 2); p.lsZ -= 0.05 * max(0, sin(b)); p.rsZ += 0.05 * max(0, sin(b)); k = 11;
        }
        break;
      }
      case 'relief': {
        const inhale = pulse(st, 0, 0.12, 0.16, 0.38), sigh = smooth(0.1, 0.58, st);
        const settle = pulse(st, 0.36, 0.6, 0.68, 1.09), shiver = pulse(st, 1.0, 1.06, 1.35, 1.55);
        hands(); wide(0.16);
        p.hdX = 0.13 * inhale - 0.42 * sigh + sin(t * 2.2) * 0.02; p.hdZ = 0.1 * sigh;
        p.spX = 0.12 * inhale - 0.13 * sigh; p.hipY = -0.014 - 0.045 * inhale - 0.031 * settle;
        p.hipZ = 0.02; p.lsZ -= 0.19 * sigh; p.rsZ += 0.19 * sigh;
        p.sq = 0.047 * pulse(st, 0.14, 0.29, 0.34, 0.64) - 0.024 * settle;
        add.spY = sin(t * 46) * 0.045 * shiver; add.hdY = -sin(t * 46) * 0.06 * shiver; add.hipX = sin(t * 46) * 0.005 * shiver; k = 7; break;
      }
      case 'stance': {
        // The loose cannon. Planted wide with his hands on his hips, he mutters at the wall and taps a foot, whips
        // round to glare over one shoulder, shakes a fist at nothing, then glares over the other.
        const at = this.lookK, c = (t * 0.17 + s) % 1, gl = pulse(c, 0.15, 0.175, 0.31, 0.35) * (1 - at), gr = pulse(c, 0.73, 0.755, 0.9, 0.94) * (1 - at), g = gl - gr, rant = max(pulse(c, 0.42, 0.45, 0.63, 0.67), at * 0.95), calm = 1 - max(gl, gr, rant);
        const shake = sin(t * 43) + 0.6 * sin(t * 71 + s), fist = sin(t * 23), hot = 0.35 + 0.65 * rant; this.rage = rant;
        wide(0.3, 0.5); p.hipY = -0.075 - 0.02 * rant; p.hipZ = 0.03; p.hipX = sin(t * 2.1 + s) * 0.018 * calm; p.hipRZ = -p.hipX; p.hipRY = g * 0.16;
        p.lsX = p.rsX = 1; p.lsY = 0.6; p.rsY = -0.6; p.lsZ = -0.9 - 0.1 * rant; p.rsZ = 0.9; p.lE = p.rE = -1.75;
        p.spX = 0.05 * calm - 0.06 * rant; p.spY = g * 0.5; p.hdY = g * 1.42 + sin(t * 1.3 + s) * 0.16 * calm; p.hdX = (0.16 + sin(t * 10.5) * 0.06) * calm - (0.2 + fist * 0.07) * rant; p.hdZ = -g * 0.1;
        add.spX = shake * 0.0025; add.spY = shake * 0.005 * hot; add.hdZ = shake * 0.008 * hot;
        p.rsX = lerp(1, -1.32 - fist * 0.26, rant); p.rsY = lerp(-0.6, -0.17, rant); p.rsZ = lerp(0.9, 1.24, rant); p.rE = lerp(-1.75, -1.5 + fist * 0.26, rant); // up beside his head, where it shows from behind
        rf.p = -0.34 * max(0, sin(t * 18)) * calm; lf.y = max(0, sin(t * 11.5)) * 0.05 * rant * (1 - at); k = 19; fk = 24; break;
      }
      case 'smoke': {
        hands(); wide(0.15); const q = this.smokeSide > 0 ? 1 : -1, R = q > 0 ? 'r' : 'l', cyc = (t * 0.16 + s) % 1, drag = pulse(cyc, 0.08, 0.2, 0.34, 0.46); this.drag = drag;
        p[`${R}sX`] = lerp(-0.5 + sin(t * 0.8) * 0.05, -1.05, drag); p[`${R}sY`] = q * lerp(0.9, -0.28, drag); p[`${R}sZ`] = q * lerp(0.34, 0.3, drag); p[`${R}E`] = lerp(-1.35, -2.2, drag); p.hdX = -0.12 + sin(t * 0.6) * 0.06 + drag * 0.14 - pulse(cyc, 0.46, 0.56, 0.7, 0.85) * 0.28; p.hdY = -q * 0.1; k = 8; break;
      }
      case 'zip': hands(1 + sin(min(1, st * 3) * PI) * 0.1); wide(0.14); p.hipY = -0.075 * sin(min(1, st * 2.2) * PI) - 0.008; p.spX = 0.2 * sin(min(1, st * 2.2) * PI); p.hdX = 0.4; k = 14; break;
      case 'dance': {
        // Integrate cadence. Multiplying elapsed game time by a changing
        // frequency would make the dance faster with every passing round.
        const u = clamp(this.urge ?? 0.5);
        this.dancePhase += dt * (4.8 + 7.6 * u);
        const beat = this.dancePhase, w = sin(beat), bounce = -cos(2 * beat);
        const cycle = (st / 5.7) % 1;
        const twist = pulse(cycle, 0.27, 0.34, 0.56, 0.63);
        const cross = pulse(cycle, 0.61, 0.69, 0.9, 1);
        const step = (1 - twist - cross) * (0.035 + 0.09 * u);
        hands(0.95 + 0.065 * u);
        p.hipX = -w * (0.018 + 0.029 * u) * (1 - 0.6 * cross);
        p.hipY = -0.028 - u * 0.041 + bounce * 0.014 * u - twist * 0.023 - 0.036 * cross;
        p.hipRZ = w * 0.064 * u; p.hipRY = w * twist * 0.26;
        p.spX = 0.075 + u * 0.19 + 0.03 * twist; p.spY = -w * (0.07 + 0.19 * twist);
        p.spZ = -w * 0.115 * u; p.hdX = -0.076 - u * 0.13 + 0.043 * bounce * u;
        p.hdZ = sin(beat - 0.53) * 0.087 * u + 0.15 * cross;
        p.hdY = 0.16 * sin(beat * 0.5) + 0.23 * cross; p.sq = 0.013 * bounce * u;
        p.lsX -= 0.05 * w; p.rsX += 0.05 * w;
        for (const [i, foot] of F.entries()) {
          const side = i ? 1 : -1, lift = max(0, side * w);
          foot.x = side * lerp(0.103, -0.03, cross); foot.z = -side * cross * 0.155;
          foot.r = -side * 0.08 * u; foot.k = -side * lerp(0.38 * u, 0.1, cross);
          foot.y = lift ** 1.5 * step;
          foot.p = lift * (step * 3.2 + twist * u * 0.36);
        }
        k = 17; fk = 26; break;
      }
      case 'stare': {
        const jolt = pulse(st, 0, 0.085, 0.14, 0.34), side = Math.sign(this.lookYaw ?? 0);
        const lean = side * smooth(0.09, 0.4, st) * (this.mood === 'shock' ? -0.65 : 1);
        hands(); wide(0.16);
        p.spX = -0.06 - jolt * 0.12; p.spZ = -lean * 0.14; p.hdZ = 0.13 * lean;
        p.hipX = lean * 0.032; p.hipY -= 0.021 * jolt;
        p.lsZ -= max(0, lean) * 0.22 + jolt * 0.18; p.rsZ += max(0, -lean) * 0.22 + jolt * 0.18;
        p.sq = 0.038 * jolt; k = 14; break;
      }
      case 'shame': {
        const no = pulse(st % 3.2, 0.6, 0.86, 1.63, 2.1), drop = smooth(0.14, 0.48, st);
        hands(0.87); p.hdX = -0.14 + drop * 0.58; p.hdZ = -0.115 * drop;
        p.spX = -0.07 + 0.31 * drop; p.spZ = 0.07 * drop; p.hipY = -0.009 - 0.047 * drop;
        p.hdY = sin(st * 9) * 0.2 * no; lf.r = 0.12; rf.r = -0.12; lf.k = 0.32; rf.k = -0.32;
        p.sq = 0.026 - 0.055 * drop; k = 11; break;
      }
      case 'facepalm': {
        const no = pulse(st % 3.4, 0.9, 1.2, 2.2, 2.6), palm = smooth(0.05, 0.33, st);
        p.rsX = -1.82 * palm; p.rsY = -0.53 * palm; p.rsZ = 0.49 - 0.59 * palm;
        p.rE = -1.49 + 0.5 * palm; p.lsX = 0.06; p.lsZ = -0.1; p.lE = -0.25;
        p.hdX = 0.41 * palm; p.spX = 0.19; p.hdY = sin(st * 7) * 0.11 * no;
        p.hipY = -0.036; lf.r = 0.12; rf.r = -0.12; k = 12; break;
      }
      case 'cough': {
        const beat = st % 1.32, c = pulse(beat, 0, 0.095, 0.12, 0.34) + 0.82 * pulse(beat, 0.36, 0.45, 0.5, 0.8);
        hands(); wide(0.14); p.spX = 0.1 + c * 0.27; p.hdX = 0.15 + c * 0.19;
        p.rsX = -1.49; p.rE = -1.3; p.rsY = -0.61; p.hipY = -0.02 - c * 0.042; k = 16; break;
      }
      case 'yikes': {
        const hopT = sin(st * 8), startle = pulse(st, 0, 0.12, 0.18, 0.47);
        wide(0.14, 0.4); p.lsX = p.rsX = -0.5; p.lsZ = -1.15 - startle * 0.67; p.rsZ = -p.lsZ;
        p.lE = p.rE = -1.3; p.hdX = 0.46 - startle * 0.78; p.spX = 0.12 - startle * 0.22;
        lf.y = max(0, hopT) * 0.16; rf.y = max(0, -hopT) * 0.16; p.hipX = hopT * 0.04;
        p.spZ = hopT * 0.12; p.hop = 0.099 * startle; k = 15; fk = 24; break;
      }
      case 'cheer': {
        const T = 0.92, q = (st % T) / T, air = clamp((q - 0.24) / 0.46), up = q > 0.24 && q < 0.7 ? 4 * air * (1 - air) : 0, crouch = q < 0.24 ? sin((q / 0.24) * PI) : 0, land = q > 0.7 ? sin(((q - 0.7) / 0.3) * PI) : 0, side = Math.floor(st / T) % 2 ? 1 : -1;
        p.hop = up * 0.24; p.hipY = -0.01 - crouch * 0.13 - land * 0.08; p.sq = up * 0.05 - land * 0.05 - crouch * 0.03; const a = 1 - crouch * 0.75; p.lsZ = -0.4 - 2.3 * a + sin(t * 16) * 0.12 * up; p.rsZ = 0.4 + 2.3 * a - sin(t * 16) * 0.12 * up; p.lE = p.rE = -0.3 - crouch * 0.8; p.hdX = -0.12 - up * 0.2 + crouch * 0.2; p.hdZ = side * 0.1 * up; p.spX = crouch * 0.25 - up * 0.08; p.hipRY = side * up * 0.25;
        lf.y = up * (side > 0 ? 0.16 : 0.05); rf.y = up * (side > 0 ? 0.05 : 0.16); lf.p = rf.p = up * 0.5 + (q > 0.2 && q < 0.26 ? 0.4 : 0); wide(0.12 + up * 0.04); k = 26; fk = 26; break;
      }
      case 'clap': {
        // `tempo` is claps a second, and `claps` counts them: his hands meet each time it passes a whole number.
        this.claps += dt * (this.tempo ?? 4); const q = this.claps % 1, apart = pulse(q, 0, 0.45, 0.6, 1), [shut, open] = CLAP[this.look?.build ?? 'mid'], at = (i) => lerp(shut[i], open[i], apart), slow = clamp(1.6 - (this.tempo ?? 4) * 0.3);
        p.lsX = p.rsX = at(0); p.lsY = at(1); p.rsY = -at(1); p.rsZ = at(2); p.lsZ = -at(2); p.lE = p.rE = at(3);
        const w = sin(this.claps * PI * (slow > 0.5 ? 1 : 0.5) + s); wide(0.12, 0.2); p.hipX = w * 0.016; p.hipRZ = -w * 0.02; p.spZ = w * 0.03; p.spX = -0.05 + 0.05 * apart * slow; p.hdX = -0.03 - 0.08 * apart * slow; p.hipY = -0.012 - 0.012 * (1 - apart); k = 34; break;
      }
      case 'wave': p.rsZ = 2.55 + sin(t * 9) * 0.22; p.rE = -0.5; p.hdZ = 0.06; p.hipRZ = 0.03; k = 10; break;
      default: { const w = sin(t * 0.6 + s); p.hipX = w * 0.02; p.hipRZ = -w * 0.02; p.spZ = w * 0.02; p.hdY = sin(t * 0.45 + s) * 0.2; }
    }
    if (this.nodT < 0.9) add.hdX += sin((this.nodT / 0.45) * PI * 2) * 0.12 * sin((this.nodT / 0.9) * PI) ** 0.7; // twice, the second smaller

    // attention
    const want = this.lookTarget ? 1 : 0; this.lookK = damp(this.lookK, want, 8, dt);
    if (this.lookTarget) {
      const a = this.root.position, b = this.lookTarget, d = hypot(b.x - a.x, b.z - a.z);
      const yaw = wrap(Math.atan2(b.x - a.x, b.z - a.z) - this.root.rotation.y);
      this.lookYaw = clamp(yaw, -2.12, 2.12);
      this.lookPitch = clamp(Math.atan2(1.58 * this.size - b.y, max(0.4, d)), -0.5, 0.45);
    }
    if (this.lookK > 0.01) {
      const y = this.lookYaw ?? 0, K = this.lookK, turn = clamp(y * 0.78, -1.24, 1.24);
      p.hdY = lerp(p.hdY, turn, K); p.spY += clamp(y - turn, -0.74, 0.74) * K;
      p.hdX = p.hdX * (1 - K * 0.8) + (this.lookPitch ?? 0) * 0.7 * K;
    }

    const j = this.j, jv = this.v, L = this.lurch;
    JOINTS.forEach((q, i) => {
      const T = SPRING[i]; if (!T) { j[q] = damp(j[q], p[q], 40, dt); return; } // a hop is where he is, not a pose
      S.x = j[q]; S.v = jv[q]; spring(S, p[q], T[0] ? k * 1.6 * T[0] : 40, T[1], dt); j[q] = S.x; jv[q] = S.v;
    });
    spring(L, 0, 16, 0.45, dt); // the pitch forward on stopping and back on setting off; the arms and head are a beat behind it
    this.root.position.y = j.hop * this.size; const w = 1 - j.sq * 0.5; this.root.scale.set(this.size * w, this.size * (1 + j.sq), this.size * w);
    this.hips.position.set(j.hipX + add.hipX, RIG.hip + j.hipY, j.hipZ); this.hips.rotation.set(j.hipRX, j.hipRY, j.hipRZ);
    this.spine.rotation.set(j.spX + add.spX + L.x, j.spY + add.spY, j.spZ); this.head.rotation.set(j.hdX + add.hdX - L.x * 0.4, j.hdY + add.hdY, j.hdZ + add.hdZ, 'YXZ');
    this.L.sh.rotation.set(j.lsX - L.x * 0.7, j.lsY, j.lsZ); this.R.sh.rotation.set(j.rsX - L.x * 0.7, j.rsY, j.rsZ); this.L.el.rotation.x = j.lE; this.R.el.rotation.x = j.rE;
    // wrists are loose: a hand trails whichever way its arm is swinging
    for (const [A, sh, el] of WRISTS) { const h = this[A].hand; if (!h.isMesh) continue; h.userData.wr = damp(h.userData.wr ?? 0, clamp(-(jv[sh] + jv[el]) * 0.045, -0.55, 0.55), 13, dt); h.rotation.x = h.userData.wr; }

    for (let i = 0; i < 2; i++) {
      const f = this.f[i], g = F[i];
      let lift = 0;
      if (this.gait) {
        // The path already eases into each footprint. Smoothing it again
        // here would drag the planted shoe along behind the body.
        const start = smooth(0, 0.085, this.stateT);
        for (const q of FOOT) f[q] = lerp(f[q], this.gait.feet[i][q], start);
      } else {
        lift = min(0.05, hypot(g.x - f.x, g.z - f.z) * 0.7);
        for (const q of FOOT) f[q] = damp(f[q], g[q], fk, dt);
      }
      this.ankle(i ? this.R : this.L, f, lift);
    }
    this.plant(this.L, this.f[0]); this.plant(this.R, this.f[1]);
    this.follow(dt);
  }

  /** Roll around the heel and the ball of the foot. Lower the pelvis
   * before solving either knee if a planted ankle would be out of reach. */
  ankle(leg, f, lift) {
    const c = cos(f.p), q = sin(f.p);
    // The shoes have flat outsoles. On the mascot the pivot moves
    // towards the tip as the foot rolls. Integrate that arc for travel.
    const pivot = this.player ? (q >= 0 ? 0.116 : -0.004) : (q >= 0 ? 0.221 : -0.094);
    const curve = this.player ? (q >= 0 ? 0.088 : 0.06) : 0;
    const sole = this.player ? 0.076 : RIG.ankle;
    const ay = f.y + lift + sole * c + (pivot + curve * q) * q;
    const roll = pivot * (1 - c) + sole * q + curve * (f.p - q * c) / 2;
    const target = leg.target;
    target.set(f.x + roll * sin(f.r), ay, f.z + roll * cos(f.r));
    if (this.gait) {
      v0.copy(leg.hp.position).applyQuaternion(this.hips.quaternion).add(this.hips.position);
      const horizontal = (target.x - v0.x) ** 2 + (target.z - v0.z) ** 2;
      const drop = v0.y - ay - Math.sqrt(max(0, (RIG.thigh + RIG.shin - 0.002) ** 2 - horizontal));
      // Ease into full extension instead of snapping to a straight knee.
      const excess = max(0, drop) + max(0, 0.014 - abs(drop)) ** 2 / 0.056;
      // A swinging leg can tuck higher without pulling down the whole body.
      const tuck = excess * smooth(0, 0.024, f.y);
      target.y += tuck;
      this.hips.position.y -= excess - tuck;
    }
  }

  /** Bends one leg so its foot lands exactly where it's told to. */
  plant(leg, f) {
    q0.copy(this.hips.quaternion).invert(); v0.copy(leg.hp.position).applyQuaternion(this.hips.quaternion).add(this.hips.position);
    v1.copy(leg.target).sub(v0).applyQuaternion(q0); const D = clamp(v1.length(), 0.22, RIG.thigh + RIG.shin - 0.0006);
    vy.copy(v1).normalize().negate(); vz.set(sin(f.k), 0, cos(f.k)); vx.crossVectors(vy, vz).normalize(); vz.crossVectors(vx, vy);
    const bend = Math.acos(clamp((RIG.thigh ** 2 + D * D - RIG.shin ** 2) / (2 * RIG.thigh * D), -1, 1)), knee = PI - Math.acos(clamp((RIG.thigh ** 2 + RIG.shin ** 2 - D * D) / (2 * RIG.thigh * RIG.shin), -1, 1));
    leg.hp.quaternion.setFromRotationMatrix(m0.makeBasis(vx, vy, vz)).multiply(q1.setFromAxisAngle(X_AXIS, -bend)); leg.kn.quaternion.setFromAxisAngle(X_AXIS, knee);
    q1.copy(this.hips.quaternion).multiply(leg.hp.quaternion).multiply(leg.kn.quaternion).invert(); leg.ft.quaternion.copy(q1).multiply(q0.setFromAxisAngle(Y_AXIS, f.r)).multiply(q1.setFromAxisAngle(X_AXIS, f.p));
  }

  /** Loose parts lag behind: the hero's floating head, antennae and scarves. */
  follow(dt) {
    if (!(this.player || this.ants || this.swings.length || this.pack) || dt <= 0) return;
    const j = this.j, r = this.root, b = this.bob, yaw = r.rotation.y;
    // Track the actual neck in world space so a lean still pulls the head
    // and loose accessories in the right direction after a turn.
    const neck = this.spine.localToWorld(v0.set(0, RIG.head, 0));
    const { x: ax, y: ay, z: az } = neck;
    if (!this.anchor) { this.anchor = true; Object.assign(b, { x: ax, y: ay, z: az, vx: 0, vy: 0, vz: 0 }); }
    for (let left = min(dt, 0.1); left > 1e-5; left -= 0.012) { const h = min(left, 0.012); for (const [q, vq, to] of [['x', 'vx', ax], ['y', 'vy', ay], ['z', 'vz', az]]) { b[vq] += ((to - b[q]) * 260 - b[vq] * 17) * h; b[q] += b[vq] * h; } }
    const lx = clamp(b.x - ax, -0.09, 0.09), ly = clamp(b.y - ay, -0.045, 0.06), lz = clamp(b.z - az, -0.09, 0.09), ox = lx * cos(yaw) - lz * sin(yaw), oz = lx * sin(yaw) + lz * cos(yaw);
    if (this.player) {
      const stride = this.gait?.weight ?? 0;
      this.head.position.set(ox * 0.75, RIG.head + max(-0.023, ly) * (1 - 0.44 * stride) + 0.008, oz * (0.75 - 0.48 * stride));
      this.ball.rotation.set(oz * (1.15 - 0.92 * stride), 0, -ox * 1.32);
      const q = clamp(b.vy * 0.035, -0.07, 0.07);
      this.ball.scale.set(1 - q * 0.5, 1 + q, 1 - q * 0.5);
    }
    this.ants?.forEach(({ n, s }) => { n.rotation.z = -s * (this.wild ? 0.75 : 0.35) - ox * 5 + sin(this.t * 2.1 + s) * 0.04 + (this.wild ? sin(this.t * 37 + s * 2) * 0.09 : 0); n.rotation.x = oz * 5 + j.hdX * -0.2 + sin(this.t * 1.7 + s * 2) * 0.05; });
    // What hangs off him trails behind when he sets off, flies out when he turns, and stays plumb when he tips his head.
    for (const q of this.swings) {
      const head = q.n.parent === this.head, tip = j.spX + j.hipRX + (head ? j.hdX : 0), turn = this.yawV + this.v.spY + (head ? this.v.hdY : 0);
      for (let left = min(dt, 0.1); left > 1e-5; left -= 0.02) { const h = min(left, 0.02); spring(q.x, -oz * q.k - tip * q.hang + abs(turn) * q.turn * 0.4, q.w, 0.3, h); spring(q.z, ox * q.k + turn * q.turn, q.w, 0.3, h); }
      q.n.rotation.set(clamp(q.x.x, q.lo, q.hi), 0, (q.rest ?? 0) + clamp(q.z.x, -0.9, 0.9));
    }
    if (this.pack) this.pack.position.y = clamp(ly * 0.5, -0.014, 0.014); // rides up as he drops
  }

  face(dt) {
    const looking = !!this.lookTarget; if (looking !== this.looking) { this.looking = looking; if (this.blink > 0.03) this.blink = 0.03; } // a blink covers the turn of the head
    this.blink -= dt; if (this.blink < -0.13) this.blink = Math.random() < 0.18 ? 0.16 : 1.6 + Math.random() * 3.2;
    const shut = pulse(-this.blink, 0, 0.045, 0.072, 0.13), m = this.mood, d = (a, b, k = 14) => damp(a, b, k, dt), u = this.urge ?? 0;
    // Account for the turn already contributed by the torso. Lead with
    // the eyes, then let them settle when the head catches up.
    const side = clamp((this.lookYaw ?? 0) * this.lookK - this.j.hdY - this.j.spY - this.j.hipRY, -0.6, 0.6);
    const rise = clamp(-(this.lookPitch ?? 0) * this.lookK + this.j.hdX * 0.4, -0.5, 0.5);
    // with nothing to look at, eyes don't rest: every second or so they flick somewhere else
    const beat = Math.floor(this.t * 0.9 + this.seed), idle = (1 - this.lookK) * (rnd(beat + 5) > 0.35 ? 1 : 0), dartX = (rnd(beat) - 0.5) * idle, dartY = (rnd(beat + 9) - 0.5) * idle;
    if (this.hero) {
      const q = this.hero.material.uniforms, grin = this.state === 'cheer', hot = m === 'strain', bad = this.state === 'shame' || this.state === 'facepalm' || this.state === 'yikes' || this.state === 'cough';
      const worried = this.state === 'dance' || this.urgent;
      const gasp = this.state === 'yikes' || this.state === 'cough';
      const beat = sin(this.stateT * 3.3);
      let F;
      if (grin) F = { open: 1, happy: 1, o: 0.96, c: 0.88, w: 0.049, by: 0.012, bt: -0.08, blush: 0.54 };
      else if (m === 'bliss') F = { open: 1, happy: 1, o: 0.42, c: 1, w: 0.045, by: 0.01, bt: -0.24, blush: 0.48 };
      else if (gasp) F = { open: 1.24, o: 1.32, c: -0.2, w: 0.027, by: 0.02, bt: -0.38, blush: 0.77 };
      else if (bad) F = { open: 0.75, o: 0.17, c: -0.86, w: 0.037, by: 0.004, bt: -0.62, q: 1, blush: 1 };
      else if (hot) F = { open: 1.12, tense: smooth(0.25, 0.55, beat), o: 0.48, c: -0.52, w: 0.041, by: 0.007, bt: -0.59, q: 1, blush: 0.93 };
      else if (worried) F = { open: 1 + 0.11 * u, o: 0.29 * smooth(0.2, 0.62, u), c: lerp(0.3, -0.8, clamp(u * 1.7)), w: 0.037, by: 0.007 * u, bt: -0.78 * u, q: 0.64 * u, blush: u };
      else F = { open: 1, o: 0, c: 0.66, w: 0.036, by: 0, bt: 0, blush: 0.18 };
      q.sweat.value = d(q.sweat.value, worried || bad ? smooth(0.15, 0.55, u) : 0, 9);
      this.heroOpen = d(this.heroOpen ?? 1, F.open, 18); q.open.value = this.heroOpen * (1 - shut);
      q.happy.value = d(q.happy.value, F.happy ?? 0, 22); q.tense.value = d(q.tense.value, F.tense ?? 0, 26);
      q.g.value = d(q.g.value, worried && !bad && m !== 'bliss' ? 0.85 : 0); q.o.value = d(q.o.value, F.o); q.c.value = d(q.c.value, F.c); q.w.value = d(q.w.value, F.w); q.q.value = d(q.q.value, F.q ?? 0); q.t.value = this.t; q.blush.value = d(q.blush.value, F.blush ?? 0, 5); q.browY.value = d(q.browY.value, F.by); q.browT.value = d(q.browT.value, F.bt);
      q.look.value.set(d(q.look.value.x, clamp(side * 0.05 + dartX * 0.014, -0.02, 0.02), 16), d(q.look.value.y, clamp(rise * 0.04 + dartY * 0.006, -0.012, 0.014), 16));
      this.heat = d(this.heat ?? 0, hot ? clamp((u - 0.55) * 1.7) : bad ? 0.55 : 0, 4); this.flushed.value = this.heat; return;
    }
    if (this.wild) { this.wildFace(dt, shut, side, rise); return; }
    const judge = m === 'judge', shock = m === 'shock', joy = m === 'joy';
    const glance = clamp(side * 0.7 + dartX * 0.36, -0.44, 0.44);
    for (const eye of this.eyes) {
      const { gaze, s } = eye;
      const opening = shock ? 1 : judge ? (s > 0 ? 0.59 : 0.37) : m === 'bliss' ? 0.05 : joy ? 0.7 : 0.84;
      eye.open = d(eye.open ?? 0.84, opening, 22);
      aimEye(gaze, dt, shut, eye.open, shock ? 0.39 : 0.55, glance, rise * 0.6 + dartY * 0.2 - (judge ? 0.1 : 0));
    }
    for (const { b, s } of this.brows) {
      const tilt = judge ? s * (s > 0 ? -0.2 : 0.42) : shock ? -s * 0.26 : joy ? -s * 0.13 : -s * 0.04;
      const y = judge ? (s > 0 ? 0.266 : 0.238) : shock ? 0.278 : joy ? 0.272 : 0.258;
      b.rotation.z = d(b.rotation.z, tilt); b.position.y = d(b.position.y, this.look.hat ? min(0.249, y) : y);
      b.position.z = 0.153 - (b.position.y - 0.24) * 0.62;
    }
    const q = this.mouth.material.uniforms, M = shock ? [1.24, 0, 0.021] : judge ? [0, -0.65, 0.031] : joy ? [0.82, 0.84, 0.036] : [0, 0.35, 0.028];
    q.o.value = d(q.o.value, M[0]); q.c.value = d(q.c.value, M[1]); q.w.value = d(q.w.value, M[2]);
  }

  /** Eyes wide and not quite matching, one lid twitching, teeth gritted until he starts shouting. */
  wildFace(dt, shut, side, rise) {
    const t = this.t, R = this.rage, d = (a, b, k = 16) => damp(a, b, k, dt), calm = 1 - this.lookK, twitch = (t * 0.62 + this.seed) % 1 < 0.2 ? 0.5 + 0.5 * sin(t * 52) : 0, beat = Math.floor(t * 2.6 + this.seed), dart = (rnd(beat) - 0.5) * 0.024 * calm;
    for (const { gaze, s } of this.eyes) {
      aimEye(gaze, dt, shut, s > 0 ? 1 : 0.97 - twitch * 0.45, s > 0 ? 0.32 : 0.48,
        side * 0.7 + dart * 27, rise * 0.6 + (rnd(beat + 9) - 0.5) * 0.28 * calm);
    }
    for (const { b, s } of this.brows) { const odd = s > 0 && R < 0.5; b.rotation.z = d(b.rotation.z, s * (odd ? -0.1 : 0.5) + twitch * 0.08); b.position.y = d(b.position.y, odd ? 0.277 : 0.246); }
    const q = this.mouth.material.uniforms, shout = R > 0.5 ? 0.45 + 0.35 * abs(sin(t * 12)) : 0.42 + 0.14 * sin(t * 15) * calm;
    q.o.value = d(q.o.value, shout, 30); q.c.value = d(q.c.value, R > 0.5 ? -0.5 : 0.12); q.w.value = d(q.w.value, 0.037); q.q.value = 0.6; q.g.value = d(q.g.value, R > 0.5 ? 0 : 1, 20); q.t.value = t;
    if (this.flush) this.flush.lerpColors(this.skinTone, FURY, 0.1 + 0.26 * (this.heat = d(this.heat ?? 0, R, 5)));
  }

  headWorld(out = new THREE.Vector3()) {
    return this.ball ? this.ball.getWorldPosition(out) : this.head.localToWorld(out.set(0, 0.19, 0));
  }
  dispose() { this.root.removeFromParent(); this.skeleton.dispose(); this.mats.forEach((m) => m.dispose()); }
}
