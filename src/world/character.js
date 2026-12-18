// People: sculpted heads on seamless bodies, animated by blending target poses
// with feet that stay planted (two-bone leg solver).
import * as THREE from 'three';
import { meshSDF, cached, ellipsoid, capsule, sphere, box as sBox, cylinder, smin, smax } from '../core/sdf.js';
import { cachedCanvas } from '../core/textures.js';
import { clamp, damp, lerp, smooth } from '../core/tween.js';
import { drawMan, FONT, glow, std, box } from './kit.js';
import { hookLights } from './lights.js';
import { RIG, BUILD, PLAYER_W, shoulderX, topGeo, collarGeo, trousersGeo, beltGeo, bareArmsGeo, bareLegsGeo, handGeo, playerGeo, tieGeo, neckGeo, torsoD } from './body.js';

const { sin, cos, max, min, abs, hypot, PI } = Math;
/** Colours a sculpt point by point; `f` gives what the material's colour is multiplied by there. */
const paint = (geo, f) => { const p = geo.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) c.set(f(p.getX(i), p.getY(i), p.getZ(i)), i * 3); geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); return geo; };
const sculpt = (key, f, b, cell = 0.014, tint = null) => cached(`c-${key}`, () => (tint ? paint(meshSDF(f, b, cell), tint) : meshSDF(f, b, cell)));
const puff = (x, y, z, cx, cy, cz, r) => Math.exp(-((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) / (r * r));
// Warmth where the blood is near the skin: the cheeks, the end of the nose, the ears.
const BLUSH = (x, y, z) => { const ax = abs(x), k = min(1, 0.9 * puff(ax, y, z, 0.092, 0.112, 0.125, 0.052) + 0.5 * puff(ax, y, z, 0, 0.134, 0.19, 0.034) + 0.6 * puff(ax, y, z, 0.18, 0.155, 0, 0.045)); return [1 + 0.08 * k, 1 - 0.26 * k, 1 - 0.22 * k]; };
// Hair is lighter where the room's light lands on it and darker where it is cut close.
const SHEEN = (x, y, z) => { const v = 0.8 + 0.3 * smooth(0.05, 0.34, y + z * 0.15); return [v, v, v]; };

// -------------------------------------------------------------------- head
const headD = (x, y, z, k = 0) => smin(
  ellipsoid(x, y, z, 0, 0.185, -0.005, 0.158 + k, 0.172 + k, 0.166 + k),
  ellipsoid(x, y, z, 0, 0.105, 0.022, 0.125 + k, 0.11 + k, 0.13 + k), 0.06);

const HEAD = () => sculpt('head', (x, y, z) => {
  let d = headD(x, y, z);
  d = smin(d, capsule(x, y, z, 0, -0.015, -0.01, 0, 0.06, -0.01, 0.056, 0.06), 0.05);
  const ax = abs(x);
  const ear = smax(ellipsoid(ax, y, z, 0.166, 0.155, -0.006, 0.02, 0.044, 0.032), -ellipsoid(ax, y, z, 0.186, 0.157, 0.004, 0.012, 0.026, 0.018), 0.008);
  d = smin(d, ear, 0.014);
  d = smax(d, -ellipsoid(ax, y, z, 0.066, 0.196, 0.178, 0.045, 0.04, 0.03), 0.03); // shallow sockets
  return smin(d, ellipsoid(x, y, z, 0, 0.138, 0.164, 0.026, 0.029, 0.033), 0.028);
}, [-0.22, -0.17, -0.21, 0.22, 0.4, 0.24], 0.0125, BLUSH);

const G = {
  shoe: () => sculpt('shoe', (x, y, z) => {
    let d = smin(ellipsoid(x, y, z, 0, 0.045, 0.1, 0.058, 0.05, 0.104), ellipsoid(x, y, z, 0, 0.06, -0.01, 0.052, 0.07, 0.076), 0.06);
    d = smin(d, capsule(x, y, z, 0, 0.1, -0.012, 0, 0.12, -0.014, 0.046, 0.046), 0.03);
    d -= 0.004 * smooth(0.12, 0.15, z) * smooth(0.02, 0.05, y); // toe cap
    return smax(smax(d, -(y - 0.022), 0.008), y - 0.125, 0.008);
  }, [-0.09, 0, -0.12, 0.09, 0.16, 0.24], 0.0105),
  sole: () => sculpt('sole', (x, y, z) => smax(min(ellipsoid(x, y * 0.4, z, 0, 0, 0.1, 0.064, 0.06, 0.112), ellipsoid(x, y * 0.4, z, 0, 0, -0.008, 0.057, 0.06, 0.082)), abs(y - 0.013) - 0.013, 0.006), [-0.09, -0.02, -0.12, 0.09, 0.05, 0.24], 0.0105),
  lace: () => sculpt('lace', (x, y, z) => { let d = 1; for (let i = 0; i < 3; i++) d = min(d, capsule(x, y, z, -0.022, 0.1 - i * 0.011, 0.056 + i * 0.023, 0.022, 0.1 - i * 0.011, 0.056 + i * 0.023, 0.006)); return d; }, [-0.04, 0.05, 0.03, 0.04, 0.12, 0.13], 0.005),
};

// ------------------------------------------------------------- hair & hats
const hairline = (y, z, a = 0.055, s = 0.85) => z - a - (y - 0.2) * s;
const nape = (y, z, n = 0.07, x = 0) => n + max(0, abs(x) - 0.04) * 0.5 - y - max(0, z) * 0.9;
const taper = (x, y, n) => smooth(n - 0.005, n + 0.1, y - max(0, abs(x) - 0.04) * 0.5); // clipped short towards the neck
// combed strands running down from the crown
const strands = (x, y, z, k) => k * (sin(Math.atan2(x, z + 0.04) * 26 + y * 9) + 0.6 * sin(Math.atan2(x, z + 0.04) * 47));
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
const lockField = (L, x, y, z, k) => { let d = 1; for (const [a, b, c, r] of L) { const e = hypot(x - a, y - b, z - c) - r; d = e < d + k ? smin(d, e, k) : d; } return d; };
// hair that has been pulled at all day: tapering spikes, every one a different length and lean
const SPIKES = (n) => LOCKS(n, -0.006, 0, 1, 0.075, 0.8, 0.06).map(([x, y, z, r], i) => {
  const dx = x + (rnd(i * 3 + 1) - 0.5) * 0.13, dy = y - 0.15 + 0.04 + (rnd(i * 3 + 2) - 0.5) * 0.1, dz = z + (rnd(i * 3 + 5) - 0.5) * 0.13, l = hypot(dx, dy, dz), k = (0.05 + r * 0.1) / l; return [x, y, z, x + dx * k, y + dy * k, z + dz * k];
});
let curls, puffs, spikes;
const HAIR = {
  short: (x, y, z) => { const t = taper(x, y, 0.05); return smax(smax(headD(x, y, z, 0.002 + t * 0.018 + 0.014 * max(0, (y - 0.15) * 5)) - strands(x, y, z, 0.0034) * t * min(1, max(0, (0.36 - y) * 12)), hairline(y, z), 0.02), nape(y, z, 0.05, x), 0.008); },
  buzz: (x, y, z) => smax(smax(headD(x, y, z, -0.003 + 0.011 * taper(x, y, 0.065)), hairline(y, z, 0.07), 0.008), nape(y, z, 0.06, x), 0.005),
  slick: (x, y, z) => smax(smax(headD(x, y, z, 0.026) - 0.004 * sin(x * 90), hairline(y, z, 0.09, 0.6), 0.02), nape(y, z, 0.035, x), 0.014),
  quiff: (x, y, z) => smin(HAIR.short(x, y, z), smax(ellipsoid(x, y - z * 0.5, z, 0, 0.3, 0.07, 0.115, 0.06, 0.09) - 0.004 * sin(x * 95 + z * 30), 0.25 - y, 0.02), 0.05),
  curly: (x, y, z) => { curls ??= LOCKS(120, 0.022, 0.027, 0.04, 0.085, 0.8, 0.05); return smin(lockField(curls, x, y, z, 0.013), smax(smax(headD(x, y, z, 0.012), hairline(y, z, 0.07), 0.02), nape(y, z, 0.06), 0.02), 0.015); },
  afro: (x, y, z) => { puffs ??= LOCKS(170, 0.085, 0.036, 0.048, 0.1, 0.6, 0.06); return smin(lockField(puffs, x, y, z, 0.03), smax(smax(smin(sphere(x, y, z, 0, 0.25, -0.03, 0.225), headD(x, y, z, 0.03), 0.05), hairline(y, z, 0.075, 0.5), 0.03), nape(y, z, 0.05), 0.02), 0.03); },
  wild: (x, y, z) => { spikes ??= SPIKES(95); let d = smax(smax(headD(x, y, z, 0.014), hairline(y, z, 0.07), 0.02), nape(y, z, 0.06), 0.015); for (const [a, b, c, e, f, g] of spikes) if (hypot(x - (a + e) / 2, y - (b + f) / 2, z - (c + g) / 2) < 0.15) d = smin(d, capsule(x, y, z, a, b, c, e, f, g, 0.03, 0.005), 0.012); return d; },
  // what is left when the top has gone: fades into the scalp above, hugs the ears
  ring: (x, y, z) => { const t = smooth(0.275, 0.185, y + 0.018 * sin(x * 30)) * smooth(0.075, -0.015, z); return smax(headD(x, y, z, -0.006 + 0.026 * t) - strands(x, y, z, 0.0022) * t, nape(y, z, 0.07), 0.015); },
  long: (x, y, z) => smax(smin(headD(x, y, z, 0.026), smax(ellipsoid(x, y, z, 0, 0.02, -0.07, 0.155, 0.24, 0.105), -(y + 0.16), 0.03), 0.06) - 0.0032 * sin(x * 80 + sin(y * 20)), hairline(y, z, 0.03, 0.75), 0.03),
  bun: (x, y, z) => smin(HAIR.short(x, y, z), sphere(x, y, z, 0, 0.37, -0.1, 0.066) - 0.003 * sin(Math.atan2(x, y - 0.37) * 14), 0.016),
  ponytail: (x, y, z) => smin(HAIR.short(x, y, z), smin(capsule(x, y, z, 0, 0.25, -0.19, 0, 0.16, -0.235, 0.036, 0.046), capsule(x, y, z, 0, 0.16, -0.235, 0, 0.0, -0.225, 0.046, 0.012), 0.03) - 0.003 * sin(x * 130), 0.02),
  mohawk: (x, y, z) => min(smax(smax(headD(x, y, z, 0.006), hairline(y, z, 0.07), 0.01), nape(y, z, 0.1), 0.01), smax(smin(headD(x, y, z, 0.085 + 0.022 * sin(Math.atan2(y - 0.18, z) * 22)), headD(x, y, z, 0.02), 0.02), max(abs(x) - 0.026, hairline(y, z, 0.11, 0.5), 0.1 - y), 0.02)),
};
// Below each hat's rim only; nothing may poke through the crown.
const UNDER = { cap: 0.246, capBack: 0.246, beanie: 0.212, cowboy: 0.258, hardhat: 0.232, tophat: 0.268, pilot: 0.238, bucket: 0.236 };
const hairGeo = (k, hat) => {
  const cut = UNDER[hat], f = HAIR[k];
  return sculpt(`hair-${k}-${cut ?? ''}`, cut ? (x, y, z) => smax(smin(f(x, y, z), 1, 0.001), max(y - cut, headD(x, y, z, 0.034)), 0.006) : f, [-0.34, -0.22, -0.36, 0.34, 0.56, 0.3], k === 'curly' || k === 'afro' || k === 'wild' ? 0.0125 : 0.0145, SHEEN);
};

const dome = (x, y, z, k, cut) => smax(headD(x, y, z, k), cut - y, 0.012);
const HATS = {
  cap: (x, y, z) => min(smin(dome(x, y, z, 0.034, 0.222), sphere(x, y, z, 0, 0.393, -0.005, 0.014), 0.008), smax(abs(cylinder(x, y + z * 0.12 + x * x * 0.9, z, 0, 0.245, 0.15, 0.135, 0.008, 0.006)), -z + 0.08, 0.01)),
  capBack: (x, y, z) => min(dome(x, y, z, 0.034, 0.222), smax(cylinder(x, y - z * 0.12 + x * x * 0.9, z, 0, 0.245, -0.16, 0.13, 0.009, 0.006), z + 0.08, 0.01)),
  beanie: (x, y, z) => min(smin(smax(headD(x, y, z, 0.037 + 0.02 * max(0, y - 0.25)) - 0.0035 * sin(Math.atan2(x, z) * 34), 0.21 - y, 0.01), sphere(x, y, z, 0, 0.44, -0.02, 0.046) - 0.004 * sin(x * 150) * sin(y * 150) * sin(z * 150), 0.01), smax(headD(x, y, z, 0.053) - 0.0038 * sin(Math.atan2(x, z) * 34), abs(y - 0.214) - 0.036, 0.02)),
  cowboy: (x, y, z) => {
    const lift = x * x * 1.35 - z * z * 0.45;
    const brim = smax(hypot(x / 1.02, z / 1.15) - 0.28, abs(y - 0.255 - lift) - 0.0165, 0.012);
    let crown = smax(ellipsoid(x, y, z, 0, 0.28, -0.005, 0.18, 0.21, 0.195), 0.25 - y, 0.02);
    crown = smax(crown, -capsule(x, y, z, 0, 0.5, -0.14, 0, 0.5, 0.14, 0.045), 0.04);
    return smin(brim, crown, 0.02);
  },
  hardhat: (x, y, z) => min(smin(dome(x, y, z, 0.042, 0.225), smax(headD(x, y, z, 0.058), abs(x) - 0.022, 0.01), 0.015), smax(headD(x, 0.22 + (y - 0.22) * 0.2, z - 0.01, 0.075), abs(y - 0.222) - 0.008, 0.008)),
  tophat: (x, y, z) => min(smax(hypot(x / 1.04, z) - 0.25, abs(y - 0.258 - x * x * 0.7) - 0.0095, 0.008), cylinder(x, y, z, 0, 0.4, -0.005, 0.162 + (y - 0.27) * 0.07, 0.142, 0.012)),
  pilot: (x, y, z) => min(smin(smax(headD(x, y, z, 0.034), abs(y - 0.242) - 0.03, 0.008), smax(ellipsoid(x, y - z * 0.12, z, 0, 0.315, 0, 0.232, 0.064, 0.232), 0.262 - y, 0.02), 0.025), smax(cylinder(x, y + z * 0.35, z, 0, 0.27, 0.13, 0.125, 0.008, 0.006), -z + 0.1, 0.01)),
  bucket: (x, y, z) => min(dome(x, y, z, 0.036, 0.226), smax(abs(hypot(x, z) - 0.197 - (0.25 - y) * 0.8) - 0.0135, max(y - 0.262, 0.172 - y), 0.011)),
};
const hatGeo = (k) => sculpt(`hat-${k}`, HATS[k], [-0.34, 0.1, -0.36, 0.34, 0.62, 0.36], 0.0135);

const BEARDS = {
  full: (x, y, z) => { const t = smooth(0.1 + max(0, abs(x) - 0.07) * 1.1, 0.07 + max(0, abs(x) - 0.07) * 1.1, y) * smooth(-0.03, 0.02, z) * smooth(-0.06, -0.01, y); return smax(headD(x, y, z, -0.007 + 0.034 * t) - 0.002 * sin(x * 120 + y * 40), -ellipsoid(x, y, z, 0, 0.083, 0.165, 0.036, 0.017, 0.05), 0.012); },
  goatee: (x, y, z) => smax(headD(x, y, z, 0.017) - 0.0015 * sin(x * 160), ellipsoid(x, y, z, 0, 0.008, 0.125, 0.048, 0.04, 0.095), 0.014),
  tash: (x, y, z) => smin(capsule(abs(x), y, z, 0.008, 0.11, 0.152, 0.05, 0.1, 0.138, 0.0135, 0.007), capsule(abs(x), y, z, 0.05, 0.1, 0.138, 0.068, 0.114, 0.128, 0.007, 0.004), 0.008),
};
const beardGeo = (k) => sculpt(`beard-${k}`, BEARDS[k], [-0.2, -0.08, -0.08, 0.2, 0.2, 0.24], k === 'tash' ? 0.0065 : 0.0115);

const backpackGeo = (build) => sculpt(`backpack-${build}`, (x, y, z) => {
  let d = sBox(x, y, z, 0, 0.2, -0.215, 0.14, 0.2, 0.085, 0.06);
  d = smin(d, sBox(x, y, z, 0, 0.12, -0.305, 0.1, 0.09, 0.03, 0.03), 0.015);
  d = smin(d, capsule(x, y, z, -0.03, 0.42, -0.2, 0.03, 0.42, -0.2, 0.012), 0.01);
  // straps lie on the body, over the shoulder and down to the ribs
  return min(d, smax(abs(torsoD(x, y, z, BUILD[build], 0.014)) - 0.0085, max(abs(abs(x) - 0.108 - max(0, 0.36 - y) * 0.12) - 0.021, 0.17 - y, -0.17 - z), 0.006));
}, [-0.24, -0.05, -0.38, 0.24, 0.54, 0.3], 0.0125);
const lifePackGeo = () => sculpt('lifepack', (x, y, z) => min(sBox(x, y, z, 0, 0.22, -0.19, 0.13, 0.17, 0.06, 0.03), capsule(abs(x), y, z, 0.075, 0.12, -0.25, 0.075, 0.33, -0.25, 0.04)), [-0.2, 0, -0.34, 0.2, 0.46, -0.06], 0.0135);

// ---------------------------------------------------------------- fabrics
// Front of the body uses the left half of the texture, the back uses the right.
const fabric = (key, draw) => cachedCanvas(`fab-${key}`, 1024, 512, (c) => { for (const [x, back] of [[0, false], [512, true]]) { c.save(); c.beginPath(); c.rect(x, 0, 512, 512); c.clip(); c.translate(x, 0); draw(c, back); c.restore(); } });
const placket = (c, back, ink = 'rgba(20,30,50,.16)') => {
  c.strokeStyle = ink; c.lineWidth = 3; c.beginPath();
  if (back) { c.moveTo(90, 166); c.quadraticCurveTo(256, 190, 422, 166); c.moveTo(256, 180); c.lineTo(256, 512); } else { c.moveTo(243, 0); c.lineTo(243, 512); c.moveTo(269, 0); c.lineTo(269, 512); }
  c.stroke(); if (back) return; c.fillStyle = 'rgba(255,255,255,.95)'; for (let y = 70; y < 500; y += 62) { c.beginPath(); c.arc(256, y, 6.5, 0, 7); c.fill(); c.stroke(); } c.strokeRect(318, 176, 66, 74);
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
  jersey: ([a, b, num, name]) => (c, back) => {
    c.fillStyle = a; c.fillRect(0, 0, 512, 512); c.fillStyle = b; c.fillRect(0, 352, 512, 18); c.fillRect(0, 378, 512, 8);
    c.textAlign = 'center'; if (back) { c.font = `900 178px ${FONT}`; c.fillText(num, 256, 300); c.font = `900 46px ${FONT}`; c.fillText(name, 256, 146); } else { c.font = `900 90px ${FONT}`; c.fillText(num, 256, 260); }
  },
  hawaii: ([a, b, d]) => (c) => {
    c.fillStyle = a; c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 46; i++) { const x = (i * 197) % 512, y = (i * 131 + (i % 7) * 23) % 512; c.save(); c.translate(x, y); c.rotate(i); c.fillStyle = i % 3 ? b : d; for (let k = 0; k < 5; k++) { c.rotate(1.2566); c.beginPath(); c.ellipse(0, -15, 8, 15, 0, 0, 7); c.fill(); } c.fillStyle = a; c.beginPath(); c.arc(0, 0, 5, 0, 7); c.fill(); c.restore(); }
  },
  hivis: ([a]) => (c) => { c.fillStyle = a; c.fillRect(0, 0, 512, 512); c.fillStyle = '#eef1ea'; c.fillRect(0, 300, 512, 34); c.fillRect(0, 370, 512, 34); c.fillRect(150, 0, 30, 310); c.fillRect(332, 0, 30, 310); },
  braces: ([a, b]) => (c, back) => { c.fillStyle = a; c.fillRect(0, 0, 512, 512); c.strokeStyle = b; c.lineWidth = 20; c.beginPath(); if (back) { c.moveTo(150, 60); c.lineTo(256, 250); c.lineTo(362, 60); c.moveTo(256, 250); c.lineTo(256, 512); } else { c.moveTo(160, 60); c.lineTo(170, 512); c.moveTo(352, 60); c.lineTo(342, 512); } c.stroke(); placket(c, back); },
  leather: ([a, b]) => (c, back) => { c.fillStyle = a; c.fillRect(0, 0, 512, 512); c.strokeStyle = 'rgba(255,255,255,.12)'; c.lineWidth = 3; c.strokeRect(96, 120, 320, 500); if (back) { c.fillStyle = b; c.beginPath(); c.arc(256, 262, 74, 0, 7); c.fill(); c.fillStyle = a; c.beginPath(); c.arc(256, 262, 62, 0, 7); c.fill(); drawMan(c, 256, 262, 92, b); c.fillStyle = b; c.textAlign = 'center'; c.font = `900 44px ${FONT}`; c.fillText('NO.1 CLUB', 256, 172); } },
  crew: ([a, b, num]) => (c, back) => { c.fillStyle = a; c.fillRect(0, 0, 512, 512); c.fillStyle = b; c.fillRect(0, 92, 512, 44); c.fillRect(0, 340, 512, 14); c.strokeStyle = 'rgba(0,0,0,.18)'; c.lineWidth = 4; c.strokeRect(130, 136, 252, 204); if (back) { c.fillStyle = b; c.textAlign = 'center'; c.font = `900 76px ${FONT}`; c.fillText(num, 256, 440); } },
};
const rim = { uRim: { value: new THREE.Color() } }, faceLight = { value: 1 }, rimBase = new THREE.Color(0.5, 0.6, 0.75);
export const setRim = (color, k) => { rimBase.set(color).multiplyScalar(k); dimRim(1); };
export const dimRim = (p) => { faceLight.value = p; rim.uRim.value.copy(rimBase).multiplyScalar(0.1 + 0.9 * p); };

function clothMaterial({ color = 0xffffff, rough = 0.82, map = null, metal = 0, coat = 0, ghost = false, tint = false }) {
  const m = coat ? new THREE.MeshPhysicalMaterial({ color, roughness: rough, metalness: metal, clearcoat: coat, clearcoatRoughness: 0.2 }) : new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  if (map) m.map = map;
  if (tint) m.vertexColors = true; // for sculpts that were painted
  if (ghost) { m.transparent = true; m.opacity = 0; }
  m.onBeforeCompile = (s) => {
    hookLights(s); s.uniforms.uRim = rim.uRim;
    if (map) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFab; attribute vec3 fab;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFab = fab;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec3 uRim;${map ? ' varying vec3 vFab;' : ''}`)
      .replace('#include <map_fragment>', map ? `vec2 q = vec2(clamp(vFab.x / 0.56, -0.496, 0.496), (vFab.y + 0.25) / 0.78);
        vec2 cuv = vec2(vFab.z < 0.0 ? 0.75 - q.x * 0.5 : 0.25 + q.x * 0.5, q.y);
        diffuseColor *= textureGrad(map, cuv, dFdx(q) * 0.5, dFdy(q) * 0.5);` : '')
      .replace('#include <opaque_fragment>', `float facing = saturate(dot(normal, normalize(vViewPosition))), rimF = pow(1.0 - facing, 3.0);
        outgoingLight += uRim * rimF * (0.25 + diffuseColor.rgb);
        ${ghost ? 'diffuseColor.a *= 0.5 + 0.5 * pow(1.0 - facing, 1.6); outgoingLight = mix(outgoingLight, diffuseColor.rgb * 1.5, 0.6);' : ''}
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `cloth${map ? 1 : 0}${coat ? 1 : 0}${ghost ? 1 : 0}`;
  return m;
}

// ------------------------------------------------------------------- faces
/** A small patch that hugs the front of a head, so faces can be drawn on it. `p` is metres from its centre. */
const patch = (key, f, w, h, y0, nx, ny) => cached(key, () => {
  const g = new THREE.PlaneGeometry(w * 2, h * 2, nx, ny), p = g.attributes.position, n = g.attributes.normal, at = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i) + y0; at[i * 2] = x; at[i * 2 + 1] = y - y0; let z = 0.3; for (let k = 0; k < 24; k++) z -= f(x, y, z) * 0.9;
    p.setXYZ(i, x, y, z + 0.0016); const e = 0.004, gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e), l = hypot(gx, gy, gz) || 1; n.setXYZ(i, gx / l, gy / l, gz / l);
  }
  g.setAttribute('at', new THREE.BufferAttribute(at, 2)); return g;
});
const FACE_VERT = 'attribute vec2 at; varying vec2 p; void main(){ p = at; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
// o: how open, c: smile (+) or frown (-), w: half width, q: wobble, g: gritted teeth
const MOUTH = `uniform float o, c, w, q, g, t, lit; varying vec2 p;
  float aa(float d){ float f = fwidth(d) * 0.75; return 1.0 - smoothstep(-f, f, d); }
  vec4 mouth(vec2 p, float line){
    float k = p.x / w, e = 1.0 - k * k, mid = -c * w * 0.55 * e + sin(p.x * 260.0 + t * 22.0) * q * 0.0035;
    float up = mid + o * w * 0.28 * e, dn = mid - o * w * 1.15 * e * (0.75 + 0.25 * e);
    float edge = max(abs(p.x) - w, 0.0), gap = max(p.y - up, dn - p.y);
    float shape = max(edge, gap) - line;
    vec3 ink = vec3(0.018, 0.008, 0.008), col = ink;
    float inside = aa(max(gap, abs(p.x) - w) + line * 0.35) * step(0.12, o);
    vec3 mth = mix(vec3(0.16, 0.012, 0.015), vec3(0.75, 0.13, 0.12), smoothstep(0.15, 0.6, (up - p.y) / max(up - dn, 1e-4)) * aa(length((p - vec2(0.0, dn)) / vec2(0.75, 1.0)) - w * 0.62));
    float seam = min(abs(p.y - (up + dn) * 0.5), abs(fract(p.x / 0.0125) - 0.5) * 0.0125); // between gritted teeth
    mth = mix(mth, vec3(0.9, 0.88, 0.82) * (1.0 - 0.85 * g * aa(seam - 0.0007)), max(aa(up - w * 0.3 * e - p.y) * step(0.3, o), g));
    col = mix(ink, mth, inside);
    return vec4(col * lit, aa(shape));
  }`;
const faceMaterial = (frag, uniforms) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { o: { value: 0 }, c: { value: 0.2 }, w: { value: 0.026 }, q: { value: 0 }, g: { value: 0 }, t: { value: 0 }, lit: faceLight, ...uniforms }, vertexShader: FACE_VERT, fragmentShader: MOUTH + frag });
// The light in an eye. One material for every eye in the room; it goes out with the lights.
let glintMat; const glint = () => (glintMat ??= new THREE.ShaderMaterial({ uniforms: { lit: faceLight }, vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform float lit; void main(){ gl_FragColor = vec4(vec3(1.6 * lit), 1.0); }' }));
const npcMouth = () => faceMaterial('void main(){ vec4 m = mouth(p, 0.0052); if (m.a < 0.01) discard; gl_FragColor = m; }', {});
const PLAYER_HEAD = 0.2;
// The hero's face is drawn like the sign he stepped out of: flat black shapes.
const heroFace = () => faceMaterial(`
  uniform float open, happy, tense, blush, browY, browT; uniform vec2 look;
  float seg(vec2 p, vec2 a, vec2 b){ vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0)); }
  void main(){
    float s = p.x < 0.0 ? -1.0 : 1.0; vec2 e = vec2(abs(p.x) - 0.063, p.y - 0.022);
    vec2 r = vec2(0.0215, 0.0355 * max(open, 0.05)), v = e - look * vec2(s, 1.0); float k = length(v / r), oval = (k - 1.0) * min(r.x, r.y) * 1.1;
    float arc = max(abs(e.y - 0.014 + e.x * e.x * 26.0) - 0.0068, abs(e.x) - 0.031);
    float chev = min(seg(e, vec2(0.021, 0.021), vec2(-0.018, 0.0)), seg(e, vec2(-0.018, 0.0), vec2(0.021, -0.021))) - 0.0066;
    float H = step(0.5, happy), T = step(0.5, tense) * (1.0 - H), plain = (1.0 - H) * (1.0 - T), eye = max(max(aa(oval) * plain, aa(arc) * H), aa(chev) * T);
    float glint = aa(length(v - vec2(-0.006 * s, 0.013)) - 0.0068) * plain * step(0.45, open);
    vec2 b = vec2(abs(p.x) - 0.064, p.y - 0.083 - browY); b.y -= b.x * browT; float brow = aa(max(abs(b.y + b.x * b.x * 5.0) - 0.0062, abs(b.x) - 0.028));
    vec4 m = mouth(p - vec2(0.0, -0.052), 0.0062);
    float ck = exp(-dot((vec2(abs(p.x) - 0.108, p.y + 0.036)) / vec2(0.03, 0.02), (vec2(abs(p.x) - 0.108, p.y + 0.036)) / vec2(0.03, 0.02))) * blush;
    vec4 col = vec4(vec3(0.95, 0.12, 0.05) * lit, ck * 0.62); vec3 ink = vec3(0.012, 0.012, 0.016);
    float bk = max(eye, brow); col = vec4(mix(col.rgb, ink, bk), max(col.a, bk)); col.rgb = mix(col.rgb, vec3(1.0) * lit, glint);
    col = vec4(mix(col.rgb, m.rgb, m.a), max(col.a, m.a)); if (col.a < 0.01) discard; gl_FragColor = col;
  }`, { open: { value: 1 }, happy: { value: 0 }, tense: { value: 0 }, blush: { value: 0 }, browY: { value: 0 }, browT: { value: 0 }, look: { value: new THREE.Vector2() } });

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
const PLAYER = 0xffc400, FLUSHED = new THREE.Color(0xff5a1f), FRESH = new THREE.Color(PLAYER);

// --------------------------------------------------------------------- rig
const JOINTS = ['hipX', 'hipY', 'hipZ', 'hipRX', 'hipRY', 'hipRZ', 'spX', 'spY', 'spZ', 'hdX', 'hdY', 'hdZ', 'lsX', 'lsY', 'lsZ', 'lE', 'rsX', 'rsY', 'rsZ', 'rE', 'hop', 'sq'];
// feet: x, z on the floor, lift, pitch (heel up +), yaw (toes out), knee splay
const FOOT = ['x', 'z', 'y', 'p', 'r', 'k'];
const X_AXIS = new THREE.Vector3(1, 0, 0), Y_AXIS = new THREE.Vector3(0, 1, 0), BALL = 0.105, HEEL = 0.055, SOLE = RIG.ankle - 0.012;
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
const S = { x: 0, v: 0 }, WRISTS = [['L', 'lsX', 'lE'], ['R', 'rsX', 'rE']];
const KICK = { stare: { sq: 1.1, lurch: -1.3 }, yikes: { sq: 2 }, shame: { sq: -1.5, lurch: 1.2 }, facepalm: { sq: -1.1 }, cough: { sq: -1, lurch: 1.4 }, zip: { sq: -0.6 }, cheer: { sq: -0.8 } };

export class Character {
  constructor(look, { player = false, ghost = false } = {}) {
    this.look = look; this.player = player; this.ghost = ghost; this.wild = !!look?.wild; this.rage = 0;
    this.root = new THREE.Group(); this.mats = []; this.seed = look?.seed ?? 0;
    this.state = 'idle'; this.t = this.seed; this.stateT = 0; this.phase = 0; this.speed = 0; this.walkK = 0; this.turn = 0; this.turnT = 0;
    this.j = Object.fromEntries(JOINTS.map((k) => [k, 0])); this.v = { ...this.j }; this.lurch = { x: 0, v: 0 }; this.yawV = 0; this.f = [-1, 1].map((s) => ({ x: s * 0.105, z: 0, y: 0, p: 0, r: s * 0.12, k: s * 0.12 }));
    this.lookTarget = null; this.lookK = 0; this.mood = 'calm'; this.blink = 1 + Math.random() * 3; this.nodT = 9; this.lean = 0;
    this.bob = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }; this.anchor = null;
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
      return { s, sh, el, hp, kn, ft };
    };
    this.L = side(-1); this.R = side(1); this.root.updateMatrixWorld(true);
    const { L, R } = this; this.skeleton = new THREE.Skeleton([this.hips, this.spine, L.sh, L.el, R.sh, R.el, L.hp, L.kn, L.ft, R.hp, R.kn, R.ft]);
    L.ft.rotation.z = R.ft.rotation.z = 0;
  }
  mat(o) { const m = clothMaterial({ ...o, ghost: this.ghost }); this.mats.push(m); return m; }
  add(parent, geo, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; }
  wear(geo, mat) { const m = new THREE.SkinnedMesh(geo, mat); this.root.add(m); m.bind(this.skeleton, new THREE.Matrix4()); return m; }

  buildPerson(k) {
    const skin = this.mat({ color: k.skin, rough: 0.56 }); if (k.wild && !k.alien) { this.flush = skin.color; this.skinTone = skin.color.clone(); }
    const map = k.fabric ? fabric(`${k.fabric[0]}-${k.fabric[1].join()}`, FABRIC[k.fabric[0]](k.fabric[1])) : null;
    const top = this.mat({ color: map ? 0xffffff : k.shirt, rough: k.rough ?? 0.85, map });
    const pants = this.mat({ color: k.pants, rough: 0.88 }), shoe = this.mat({ color: k.shoes, rough: 0.4 }), sole = this.mat({ color: k.shoes === 0xf1f1ee ? 0xdedcd4 : k.shoes === 0xd4453a ? 0xf1f1ee : 0x0e0e10, rough: 0.8 });
    const kind = k.untucked ? 'tee' : k.torso;
    this.wear(topGeo(kind, k.build, !!k.short), top); this.wear(trousersGeo(k.build, !!k.shorts), pants);
    if (k.short) this.wear(bareArmsGeo(shoulderX(kind, k.build)), skin);
    if (k.shorts) { this.wear(bareLegsGeo(), skin); const sock = this.mat({ color: 0xf4f4f0 }); for (const A of [this.L, this.R]) this.add(A.kn, cached('sock', () => new THREE.CylinderGeometry(0.05, 0.047, 0.11, 20)), sock, 0, -0.29, 0); }
    if (k.tie) this.add(this.spine, tieGeo(k.build), this.mat({ color: k.tie, rough: 0.5 }));
    if (k.belt) this.add(this.hips, beltGeo(k.build), this.mat({ color: k.belt, rough: 0.4 }), 0, RIG.spine, 0);
    if (k.collar !== undefined || k.torso === 'shirt' && !k.lifePack && !k.gloves) this.add(this.spine, collarGeo(), k.collar === undefined ? this.mat({ color: k.trimColor ?? k.shirt ?? 0xffffff, rough: 0.8 }) : this.mat({ color: k.collar, rough: 0.7 })).scale.setScalar(k.torso === 'jacket' ? 1.06 : 1);
    const lace = k.shoes === 0xf1f1ee || k.shoes === 0xd4453a ? this.mat({ color: k.shoes === 0xf1f1ee ? 0xc2c6cc : 0xffffff, rough: 0.9 }) : null;
    for (const A of [this.L, this.R]) {
      A.hand = this.add(A.el, handGeo(), k.gloves ? this.mat({ color: k.gloves, rough: 0.6 }) : skin, 0, -0.205, 0); A.hand.scale.set(-A.s * 1.14, 1.14, 1.14); // thumbs forward, fingers curl inwards
      const ft = new THREE.Group(); ft.position.y = -RIG.ankle; A.ft.add(ft); this.add(ft, G.shoe(), shoe); this.add(ft, G.sole(), sole); if (lace) this.add(ft, G.lace(), lace);
    }
    const face = this.mat({ color: k.skin, rough: 0.56, tint: true }); face.color = skin.color; // one colour between them, so a flush reaches both
    this.add(this.head, HEAD(), face); this.add(this.spine, neckGeo(), skin);
    const hc = k.hair ? this.mat({ color: k.hairColor, rough: 0.62 }) : null;
    if (k.hair) { const hair = k.hat && ['afro', 'mohawk', 'bun', 'curly', 'quiff'].includes(k.hair) ? 'short' : k.hair; this.add(this.head, hairGeo(hair, k.hat), this.mat({ color: k.hairColor, rough: 0.56, tint: true })); if (k.beard) this.add(this.head, beardGeo(k.beard), hc); }
    if (k.hat) { const on = new THREE.Group(); on.position.set(0, 0.026, -0.004); on.rotation.x = -0.09; this.head.add(on); this.add(on, hatGeo(k.hat), this.mat({ color: k.hatColor, rough: k.hat === 'tophat' || k.hat === 'hardhat' ? 0.35 : 0.85 })); if (k.hat === 'tophat' || k.hat === 'cowboy') this.add(on, cached(`band${k.hat}`, () => new THREE.CylinderGeometry(k.hat === 'tophat' ? 0.166 : 0.183, k.hat === 'tophat' ? 0.164 : 0.188, 0.04, 40, 1, true)), this.mat({ color: 0xb3263a, rough: 0.5 }), 0, 0.297, -0.005); }
    if (k.glasses) { const gm = this.mat({ color: k.glasses, rough: 0.25 }); for (const s of [-1, 1]) { const o = this.add(this.head, cached('lens', () => new THREE.TorusGeometry(0.044, 0.0062, 10, 30)), gm, s * 0.064, 0.194, 0.172); o.rotation.y = s * 0.26; const a = this.add(this.head, cached('temple', () => new THREE.CylinderGeometry(0.0052, 0.0052, 0.155, 8).rotateX(PI / 2)), gm, s * 0.141, 0.2, 0.084); a.rotation.y = -s * 0.42; } this.add(this.head, cached('bridge', () => new THREE.TorusGeometry(0.016, 0.0055, 8, 14, PI)), gm, 0, 0.196, 0.185); }
    if (k.headphones) { const hm = this.mat({ color: 0x1d2126, rough: 0.35 }); const b = this.add(this.head, cached('hpband', () => new THREE.TorusGeometry(0.2, 0.014, 8, 32, PI)), hm, 0, 0.18, -0.01); b.scale.y = 1.08; for (const s of [-1, 1]) { const c = this.add(this.head, cached('hpcup', () => new THREE.CylinderGeometry(0.05, 0.05, 0.04, 20).rotateZ(PI / 2)), hm, s * 0.192, 0.16, -0.005); c.scale.z = 1.1; } }
    if (k.backpack) this.add(this.spine, backpackGeo(k.build), this.mat({ color: k.backpack, rough: 0.75 }));
    if (k.lifePack) { this.add(this.spine, lifePackGeo(), this.mat({ color: 0xe9eef3, rough: 0.4 })); const l = this.add(this.spine, cached('lp', () => new THREE.SphereGeometry(0.014, 10, 8)), glow(k.lifePack === 0xffffff ? 0x5ceaff : k.lifePack, 2.5), 0, 0.33, -0.253); this.mats.push(l.material); }
    if (k.scarf) { const a = this.mat({ color: k.scarf[0] }), b = this.mat({ color: k.scarf[1] }); this.add(this.spine, cached('scarf', () => new THREE.TorusGeometry(0.094, 0.037, 14, 30).rotateX(PI / 2)), a, 0, 0.478, -0.005).scale.y = 1.15; this.tail = new THREE.Group(); this.tail.position.set(0.07, 0.46, -0.125); this.spine.add(this.tail); for (let i = 0; i < 5; i++) this.add(this.tail, cached('scarfbit', () => new THREE.BoxGeometry(0.088, 0.064, 0.02)), i % 2 ? b : a, 0, -0.03 - i * 0.062, -0.018 - i * 0.002); }
    if (k.alien) { const g = this.mat({ color: 0xffe14f, rough: 0.3 }); this.ants = [-1, 1].map((s) => { const n = new THREE.Group(); n.position.set(s * 0.055, 0.33, 0); n.rotation.z = -s * 0.35; this.head.add(n); this.add(n, cached('ant', () => new THREE.CylinderGeometry(0.009, 0.014, 0.17, 10)), skin, 0, 0.085, 0); this.add(n, cached('antb', () => new THREE.SphereGeometry(0.03, 16, 12)), g, 0, 0.18, 0); return { n, s }; }); }

    // face
    const white = this.mat({ color: 0xffffff, rough: 0.2 }), dark = this.mat({ color: 0x16110f, rough: 0.15 }), brow = hc && k.hair !== 'mohawk' ? hc : this.mat({ color: 0x2a1c14, rough: 0.8 });
    this.eyes = []; this.brows = [];
    for (const s of [-1, 1]) {
      const e = new THREE.Group(); e.position.set(s * 0.063, 0.196, 0.133); e.rotation.y = s * 0.26; e.scale.set(1.06, 1.24, 0.66); this.head.add(e);
      const w = this.add(e, cached('eye', () => new THREE.SphereGeometry(0.037, 22, 16)), white), p = this.add(e, cached('pupil', () => new THREE.SphereGeometry(0.0205, 18, 12)), dark, 0, 0, 0.024); p.scale.set(1, 1, 0.75);
      const l = this.add(e, cached('lid', () => new THREE.SphereGeometry(0.0395, 22, 10, 0, PI * 2, 0, PI / 2)), skin);
      const lash = this.add(l, cached('lash', () => new THREE.TorusGeometry(0.0393, 0.003, 6, 22, PI).rotateX(PI / 2)), this.lashes ??= this.mat({ color: new THREE.Color(k.skin).multiplyScalar(0.3), rough: 0.6 })); // the edge of the lid, which is all a shut eye shows
      const g = this.add(p, cached('glint', () => new THREE.SphereGeometry(0.0064, 10, 8)), glint(), 0.0075, 0.0085, 0.0165);
      for (const q of [w, p, l, lash, g]) q.userData.noShadow = true; this.eyes.push({ p, l, s });
      if (k.wild) { const bag = this.add(e, cached('bag', () => new THREE.TorusGeometry(0.0385, 0.0065, 8, 22, PI * 0.62).rotateZ(PI * 1.19)), this.bags ??= this.mat({ color: new THREE.Color(k.skin).multiply(new THREE.Color(0xa07890)), rough: 0.7 }), 0, -0.004, 0.022); bag.userData.noShadow = true; } // hasn't slept
      const b = this.add(this.head, cached('brow', () => new THREE.CapsuleGeometry(0.0095, 0.052, 4, 10).rotateZ(PI / 2)), brow, s * 0.064, 0.266, 0.154); b.rotation.y = s * 0.3; b.userData.noShadow = true; this.brows.push({ b, s });
    }
    this.mouth = this.add(this.head, patch('npc-mouth', headD, 0.058, 0.04, 0.082, 14, 10), npcMouth()); this.mouth.userData.noShadow = true; this.mats.push(this.mouth.material);
  }

  buildPlayer() {
    const y = this.mat({ color: PLAYER, rough: 0.36, coat: 0.6 }); this.skinMat = y;
    this.wear(playerGeo(), y);
    for (const A of [this.L, this.R]) { A.hand = new THREE.Group(); A.hand.position.y = -0.24; A.el.add(A.hand); }
    this.headMat = this.ghost ? y : this.mat({ color: PLAYER, rough: 0.34, coat: 0.7 });
    this.ball = this.add(this.head, cached('p-head', () => new THREE.SphereGeometry(PLAYER_HEAD, 48, 32)), this.headMat, 0, 0.205, 0);
    if (this.ghost) { // depth first, so you see one clean silhouette instead of its insides
      const pre = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true }); this.mats.push(pre); const a = this.wear(playerGeo(), pre), b = this.add(this.ball, this.ball.geometry, pre); a.renderOrder = b.renderOrder = 7; y.depthWrite = false;
      this.root.traverse((o) => { if (o.isMesh && o.material === y) o.renderOrder = 8; o.userData.noShadow = true; });
    }
    if (!this.ghost) { this.hero = this.add(this.ball, patch('hero-face', (x, yy, z) => hypot(x, yy, z) - PLAYER_HEAD, 0.168, 0.135, 0, 30, 24), heroFace()); this.hero.userData.noShadow = true; this.mats.push(this.hero.material); }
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
  place(p, yaw = 0) { this.root.position.copy(p); this.root.position.y = 0; this.root.rotation.y = yaw; this.turn = 0; this.anchor = null; return this; }
  set(state) { if (this.state !== state) { this.state = state; this.stateT = 0; const k = KICK[state]; if (k) { this.v.sq += k.sq ?? 0; this.lurch.v += k.lurch ?? 0; } } return this; }
  nod() { this.nodT = 0; }

  /** Walks through points; resolves on arrival. */
  walk(points, speed = 1.6, endYaw = null) {
    this.path = points.map((p) => p.clone()); this.speed = speed; this.endYaw = endYaw; this.phase = 0; this.stepN = undefined;
    if (this.state !== 'walk') this.lurch.v -= 0.5 + 0.3 * speed; // left behind for a moment as he sets off
    this.set('walk');
    return new Promise((r) => { this.onArrive = r; });
  }
  stop() { this.path = null; this.onArrive = null; this.walkK = 0; }

  update(dt) {
    this.t += dt; this.stateT += dt; this.nodT += dt;
    const r = this.root, yaw0 = r.rotation.y;
    if (this.path) {
      const goal = this.path[0], dx = goal.x - r.position.x, dz = goal.z - r.position.z, d = hypot(dx, dz), step = this.speed * dt, dy = wrap(Math.atan2(dx, dz) - r.rotation.y);
      if (d > 0.02) r.rotation.y += dy * (1 - Math.exp(-11 * dt));
      if (d <= step + 0.01) {
        r.position.x = goal.x; r.position.z = goal.z; this.path.shift();
        if (!this.path.length) { this.path = null; if (this.endYaw !== null) this.yawTarget = this.endYaw; this.lurch.v += 0.9 + 0.5 * this.speed; this.v.sq -= 0.5 + 0.35 * this.speed; this.set('idle'); const f = this.onArrive; this.onArrive = null; f?.(); }
      } else { const k = cos(min(1.2, abs(dy))); r.position.x += (dx / d) * step * k; r.position.z += (dz / d) * step * k; }
    } else if (this.yawTarget !== undefined && this.yawTarget !== null) r.rotation.y += wrap(this.yawTarget - r.rotation.y) * (1 - Math.exp(-9 * dt));
    if (dt > 0) { const w = wrap(r.rotation.y - yaw0) / dt; this.turn = damp(this.turn, abs(w), 14, dt); this.yawV = damp(this.yawV, w, 10, dt); }
    this.pose(dt); if (!this.ghost) this.face(dt);
  }

  /** Where one foot is in the stride. Planted feet slide back at exactly walking speed, so they never skate. */
  stride(u, s, run, S, st, out) {
    const toe = 0.72 + 0.35 * run, narrow = this.urgent ? 0.06 : 0.075; u -= Math.floor(u); out.x = s * narrow; out.r = s * 0.06; out.k = this.urgent ? -s * 0.25 : s * 0.04;
    if (u < st) { const q = u / st; out.z = S * (0.5 - q); out.y = 0; out.p = q < 0.16 ? -0.32 * (1 - q / 0.16) : q > 0.52 ? toe * ((q - 0.52) / 0.48) ** 1.6 : 0; } else {
      const q = (u - st) / (1 - st); out.z = S * (smooth(-0.12, 1.02, q) - 0.5); out.y = (0.05 + 0.13 * run) * sin(PI * min(1, q * 1.04)) ** 1.1; out.p = lerp(toe, -0.32, smooth(0.05, 0.85, q));
    }
    return out;
  }

  pose(dt) {
    const p = Object.fromEntries(JOINTS.map((k) => [k, 0])), t = this.t, s = this.seed, st = this.stateT, F = [-1, 1].map((q) => ({ x: q * 0.105, z: 0, y: 0, p: 0, r: q * 0.14, k: q * 0.14 })), [lf, rf] = F;
    const breathe = sin(t * 1.7 + s), br = breathe * 0.014; // breathing in: the chest comes up and the shoulders with it, and the head stays level
    const add = { hipX: 0, spX: 0, spY: 0, hdX: 0, hdY: 0, hdZ: 0 }; // shivers and nods: too quick for a spring to carry, so they go straight on
    p.lsZ = -0.12 - br; p.rsZ = 0.12 + br; p.lE = p.rE = -0.22; p.spX = -breathe * 0.016; p.hdX = breathe * 0.01; p.hipY = -0.008; p.sq = breathe * 0.004;
    let k = 12, fk = 11;
    const hands = (a = 1) => { p.lsX = p.rsX = -0.3 * a; p.lsY = 1.08 * a; p.rsY = -1.08 * a; p.lsZ = -0.12 - br; p.rsZ = 0.12 + br; p.lE = p.rE = -1.2 * a; };
    const wide = (w, out = 0.28) => { lf.x = -w; rf.x = w; lf.r = -out; rf.r = out; lf.k = -out; rf.k = out; };
    const walking = this.state === 'walk'; this.walkK = damp(this.walkK, walking ? 1 : 0, walking ? 16 : 13, dt); if (!walking && this.walkK < 0.02) this.walkK = 0;
    switch (this.state) {
      case 'walk': {
        const v = this.speed / (this.size ?? 1), run = clamp((v - 1.9) / 2.6), stance = lerp(0.61, 0.38, run), S = lerp(0.46, 0.6, clamp((v - 1) / 3)) * (this.urgent ? 0.86 : 1);
        this.phase += (dt * v * stance) / S * PI * 2; const u = this.phase / (PI * 2), c = cos(u * PI * 2), c2 = cos(4 * PI * (u - stance / 2)), a = 0.7 + run * 0.45;
        this.gait = { u, run, S, stance };
        // up over each planted foot and down between them, the shoulders tipping against the hips, and a lean into every corner
        const sway = cos(PI * 2 * (u - stance / 2)), bank = clamp(-this.yawV * 0.012 * v, -0.24, 0.24);
        p.hipY = lerp(-0.04 + 0.022 * c2, -0.075 - 0.026 * c2, run); p.sq = 0.008 * c2 * (1 - run); p.hop = run * max(0, -c2) * 0.035; p.hipX = -0.018 * sway * (1 - run); p.hipRZ = 0.035 * sway + bank * 0.5; p.spZ = -0.06 * sway * (1 - run * 0.5) + bank;
        p.hipRY = 0.13 * c; p.spY = -0.26 * c; p.hdY = 0.13 * c; p.spX = 0.05 + run * 0.1 - 0.02 * c2; p.hdX = -0.03 - run * 0.06 + 0.025 * c2;
        p.lsX = 0.58 * a * c; p.rsX = -0.58 * a * c; p.lE = -0.35 - run * 0.75 - 0.25 * max(0, -c); p.rE = -0.35 - run * 0.75 - 0.25 * max(0, c); k = 30;
        if (this.urgent) { hands(0.95); p.spX = 0.2 + run * 0.06; p.spY = -0.12 * c; p.hipRY = 0.08 * c; p.hdX = -0.12; }
        break;
      }
      case 'pee': {
        const sway = sin(t * 0.42 + s); hands(); wide(0.15); p.hipX = sway * 0.018; p.hipRZ = -sway * 0.02; p.spZ = sway * 0.025; p.hdX = 0.2 + sin(t * 0.5 + s) * 0.1; p.hdY = sin(t * 0.33 + s * 2) * 0.18; p.spX = -0.05 + breathe * 0.018;
        const up = sin(t * 0.27 + s * 3); if (up > 0.72) p.hdX = -0.34; // studies the ceiling
        const sh = (t * 0.11 + s * 0.37) % 1, shiver = sh > 0.94 ? sin(((sh - 0.94) / 0.06) * PI) : 0; if (shiver) { p.lsZ -= 0.16; p.rsZ += 0.16; add.hdZ = sin(t * 40) * 0.016 * shiver; add.spY = sin(t * 42) * 0.012 * shiver; } // the shiver
        k = 6; break;
      }
      case 'relief': {
        const sigh = 1 - Math.exp(-st * 2.2), shiver = pulse(st, 1.0, 1.06, 1.35, 1.55); hands(); wide(0.16); p.hdX = -0.46 * sigh + sin(t * 2.2) * 0.02; p.hdZ = sin(t * 1.6) * 0.07 * sigh; p.spX = -0.13 * sigh; p.hipY = -0.014; p.hipZ = 0.02; p.lsZ = -0.3; p.rsZ = 0.3; p.sq = 0.03 * pulse(st, 0, 0.18, 0.2, 0.7);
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
        // three ways of holding it in, swapped every couple of seconds, all faster and lower as it gets urgent
        const u = this.urge ?? 0.5, f = 4.4 + u * 8.5, w = sin(t * f), move = Math.floor(t / 1.9) % 3, b = abs(w); hands(0.88 + u * 0.18); p.hipY = -0.022 - u * 0.05 + b * 0.02 * u; p.spX = 0.07 + u * 0.22; p.hdX = -0.08 - u * 0.14; p.hdZ = w * 0.06 * u; k = 17; fk = 17;
        lf.x = -0.095; rf.x = 0.095; lf.r = 0.1 * u; rf.r = -0.1 * u; lf.k = 0.5 * u; rf.k = -0.5 * u;
        if (move === 0) { p.hipX = -w * 0.03 * (0.4 + u); p.hipRZ = w * 0.07 * u; p.spZ = -w * 0.07 * u; lf.y = max(0, -w) * 0.1 * u; rf.y = max(0, w) * 0.1 * u; lf.p = max(0, -w) * 0.5 * u; rf.p = max(0, w) * 0.5 * u; } // hop foot to foot
        else if (move === 1) { p.hipRY = w * 0.22 * u; p.spY = -w * 0.2 * u; p.hipY -= 0.03 * u; lf.x = -0.06; rf.x = 0.06; lf.p = rf.p = 0.25 * u * (0.5 + 0.5 * sin(t * f * 0.5)); } // knees-together wiggle
        else { lf.x = 0.035; rf.x = -0.035; lf.z = 0.07; rf.z = -0.07; lf.k = 0.15; rf.k = -0.15; p.hipY = -0.05 - u * 0.04 - b * 0.02 * u; p.spZ = w * 0.05 * u; p.hipX = w * 0.012; p.hdY = sin(t * 2.2) * 0.25; } // legs crossed
        break;
      }
      case 'stare': hands(); wide(0.16); p.spX = -0.06; p.spZ = -this.lean * 0.16; p.hipX = this.lean * 0.03; p.lsZ -= max(0, this.lean) * 0.2; p.rsZ += max(0, -this.lean) * 0.2; k = 13; break;
      case 'shame': { const no = pulse(st % 3.2, 0.5, 0.8, 1.7, 2.1); hands(0.8); p.hdX = 0.5; p.spX = 0.2; p.lsZ = -0.02; p.rsZ = 0.02; p.hipY = -0.035; p.hdY = sin(t * 8) * 0.16 * no; lf.r = 0.22; rf.r = -0.22; lf.k = 0.25; rf.k = -0.25; p.sq = -0.015; k = 8; break; }
      case 'facepalm': { const no = pulse(st % 3.4, 0.9, 1.2, 2.2, 2.6); p.rsX = -1.3; p.rsY = -0.62; p.rsZ = 0.3; p.rE = -2.12; p.lsX = 0.06; p.lsZ = -0.1; p.lE = -0.25; p.hdX = 0.44; p.spX = 0.2; p.hdY = sin(t * 7) * 0.14 * no; p.hipY = -0.03; lf.r = 0.15; rf.r = -0.15; k = 8; break; }
      case 'cough': { const c = max(0, sin(t * 8)); hands(); wide(0.14); p.spX = 0.18 + c * 0.2; p.hdX = 0.26 + c * 0.14; p.rsX = -1.0; p.rE = -2.2; p.rsY = -0.75; p.hipY = -0.02 - c * 0.02; k = 16; break; }
      case 'yikes': { const hopT = sin(t * 7); wide(0.14, 0.4); p.lsX = p.rsX = -0.5; p.lsZ = -1.15 + sin(t * 14) * 0.1; p.rsZ = 1.15 - sin(t * 14) * 0.1; p.lE = p.rE = -1.3; p.hdX = 0.5; p.spX = 0.12; lf.y = max(0, hopT) * 0.12; rf.y = max(0, -hopT) * 0.12; p.hipX = -hopT * 0.03; k = 14; fk = 18; break; } // lifts each foot out of it
      case 'cheer': {
        const T = 0.92, q = (st % T) / T, air = clamp((q - 0.24) / 0.46), up = q > 0.24 && q < 0.7 ? 4 * air * (1 - air) : 0, crouch = q < 0.24 ? sin((q / 0.24) * PI) : 0, land = q > 0.7 ? sin(((q - 0.7) / 0.3) * PI) : 0, side = Math.floor(st / T) % 2 ? 1 : -1;
        p.hop = up * 0.24; p.hipY = -0.01 - crouch * 0.13 - land * 0.08; p.sq = up * 0.05 - land * 0.05 - crouch * 0.03; const a = 1 - crouch * 0.75; p.lsZ = -0.4 - 2.3 * a + sin(t * 16) * 0.12 * up; p.rsZ = 0.4 + 2.3 * a - sin(t * 16) * 0.12 * up; p.lE = p.rE = -0.3 - crouch * 0.8; p.hdX = -0.12 - up * 0.2 + crouch * 0.2; p.hdZ = side * 0.1 * up; p.spX = crouch * 0.25 - up * 0.08; p.hipRY = side * up * 0.25;
        lf.y = up * (side > 0 ? 0.16 : 0.05); rf.y = up * (side > 0 ? 0.05 : 0.16); lf.p = rf.p = up * 0.5 + (q > 0.2 && q < 0.26 ? 0.4 : 0); wide(0.12 + up * 0.04); k = 26; fk = 26; break;
      }
      case 'wave': p.rsZ = 2.55 + sin(t * 9) * 0.22; p.rE = -0.5; p.hdZ = 0.06; p.hipRZ = 0.03; k = 10; break;
      default: { const w = sin(t * 0.6 + s); p.hipX = w * 0.02; p.hipRZ = -w * 0.02; p.spZ = w * 0.02; p.hdY = sin(t * 0.45 + s) * 0.2; }
    }
    if (this.nodT < 0.9) add.hdX += sin((this.nodT / 0.45) * PI * 2) * 0.12 * sin((this.nodT / 0.9) * PI) ** 0.7; // twice, the second smaller

    // attention
    const want = this.lookTarget ? 1 : 0; this.lookK = damp(this.lookK, want, 8, dt);
    if (this.lookTarget) { const a = this.root.position, b = this.lookTarget, d = hypot(b.x - a.x, b.z - a.z); this.lookYaw = clamp(wrap(Math.atan2(b.x - a.x, b.z - a.z) - this.root.rotation.y), -1.75, 1.75); this.lookPitch = clamp(Math.atan2(1.52 * this.size - b.y, max(0.4, d)), -0.5, 0.45); }
    if (this.lookK > 0.01) { const y = this.lookYaw ?? 0, K = this.lookK; p.hdY = p.hdY * (1 - K) + clamp(y, -1.28, 1.28) * K; p.spY += clamp(y - clamp(y, -1.1, 1.1), -0.5, 0.5) * K + y * 0.12 * K; p.hdX = p.hdX * (1 - K * 0.8) + (this.lookPitch ?? 0) * 0.7 * K; }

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

    // feet: shuffle round when turning on the spot, pick up when the stance changes
    this.turnT += this.turn * dt * 2.6; const shuffle = clamp(this.turn / 4) * (1 - this.walkK);
    [this.L, this.R].forEach((leg, i) => {
      const f = this.f[i], g = F[i], moved = hypot(g.x - f.x, g.z - f.z); for (const q of FOOT) f[q] = damp(f[q], g[q], fk, dt);
      const o = { ...f }; o.y += min(0.05, moved * 0.7) + max(0, sin(this.turnT * PI + i * PI)) * 0.055 * shuffle;
      if (this.walkK > 0 && this.gait) { const { u, run, S, stance } = this.gait, b = this.stride(u + i * 0.5, i ? 1 : -1, run, S, stance, {}); for (const q of FOOT) o[q] = lerp(o[q], b[q], this.walkK); }
      this.plant(leg, o);
    });
    this.follow(dt);
  }

  /** Bends one leg so its foot lands exactly where it's told to. */
  plant(leg, f) {
    const c = cos(f.p), q = sin(f.p); // pitching pivots on the ball of the foot going up, the heel coming down
    const ay = f.y + 0.012 + SOLE * c + (f.p >= 0 ? BALL : -HEEL) * q, az = f.z + (f.p >= 0 ? BALL * (1 - c) : HEEL * (c - 1)) + SOLE * q;
    q0.copy(this.hips.quaternion).invert(); v0.copy(leg.hp.position).applyQuaternion(this.hips.quaternion).add(this.hips.position);
    v1.set(f.x, ay, az).sub(v0).applyQuaternion(q0); const D = clamp(v1.length(), 0.22, RIG.thigh + RIG.shin - 0.0006);
    vy.copy(v1).normalize().negate(); vz.set(sin(f.k), 0, cos(f.k)); vx.crossVectors(vy, vz).normalize(); vz.crossVectors(vx, vy);
    const bend = Math.acos(clamp((RIG.thigh ** 2 + D * D - RIG.shin ** 2) / (2 * RIG.thigh * D), -1, 1)), knee = PI - Math.acos(clamp((RIG.thigh ** 2 + RIG.shin ** 2 - D * D) / (2 * RIG.thigh * RIG.shin), -1, 1));
    leg.hp.quaternion.setFromRotationMatrix(m0.makeBasis(vx, vy, vz)).multiply(q1.setFromAxisAngle(X_AXIS, -bend)); leg.kn.quaternion.setFromAxisAngle(X_AXIS, knee);
    q1.copy(this.hips.quaternion).multiply(leg.hp.quaternion).multiply(leg.kn.quaternion).invert(); leg.ft.quaternion.copy(q1).multiply(q0.setFromAxisAngle(Y_AXIS, f.r)).multiply(q1.setFromAxisAngle(X_AXIS, f.p));
  }

  /** Loose parts lag behind: the hero's floating head, antennae and scarves. */
  follow(dt) {
    if (!(this.player || this.ants || this.tail) || dt <= 0) return;
    const j = this.j, r = this.root, b = this.bob, yaw = r.rotation.y, ax = r.position.x + j.hipX + j.spZ * -0.5, ay = j.hop + j.hipY, az = r.position.z + j.spX * 0.5;
    if (!this.anchor) { this.anchor = { x: ax, y: ay, z: az }; Object.assign(b, { x: ax, y: ay, z: az, vx: 0, vy: 0, vz: 0 }); }
    for (let left = min(dt, 0.1); left > 1e-5; left -= 0.012) { const h = min(left, 0.012); for (const [q, vq, to] of [['x', 'vx', ax], ['y', 'vy', ay], ['z', 'vz', az]]) { b[vq] += ((to - b[q]) * 260 - b[vq] * 17) * h; b[q] += b[vq] * h; } }
    const lx = clamp(b.x - ax, -0.09, 0.09), ly = clamp(b.y - ay, -0.045, 0.06), lz = clamp(b.z - az, -0.09, 0.09), ox = lx * cos(yaw) - lz * sin(yaw), oz = lx * sin(yaw) + lz * cos(yaw);
    if (this.player) { this.head.position.set(ox * 0.75, RIG.head + ly + 0.004, oz * 0.75); this.ball.rotation.set(oz * 1.6, 0, -ox * 1.6); const q = clamp(b.vy * 0.035, -0.07, 0.07); this.ball.scale.set(1 - q * 0.5, 1 + q, 1 - q * 0.5); }
    this.ants?.forEach(({ n, s }) => { n.rotation.z = -s * (this.wild ? 0.75 : 0.35) - ox * 5 + sin(this.t * 2.1 + s) * 0.04 + (this.wild ? sin(this.t * 37 + s * 2) * 0.09 : 0); n.rotation.x = oz * 5 + j.hdX * -0.2 + sin(this.t * 1.7 + s * 2) * 0.05; });
    if (this.tail) { this.tail.rotation.x = clamp(-oz * 4 + j.spX, -0.05, 1.1); this.tail.rotation.z = -ox * 4; }
  }

  face(dt) {
    const looking = !!this.lookTarget; if (looking !== this.looking) { this.looking = looking; if (this.blink > 0.03) this.blink = 0.03; } // a blink covers the turn of the head
    this.blink -= dt; if (this.blink < -0.13) this.blink = Math.random() < 0.18 ? 0.16 : 1.6 + Math.random() * 3.2;
    const shut = this.blink < 0 ? sin((this.blink / -0.13) * PI) : 0, m = this.mood, d = (a, b, k = 14) => damp(a, b, k, dt), u = this.urge ?? 0;
    const side = clamp((this.lookYaw ?? 0) * this.lookK - this.j.hdY, -0.6, 0.6), rise = clamp(-(this.lookPitch ?? 0) * this.lookK + this.j.hdX * 0.4, -0.5, 0.5);
    // with nothing to look at, eyes don't rest: every second or so they flick somewhere else
    const beat = Math.floor(this.t * 0.9 + this.seed), idle = (1 - this.lookK) * (rnd(beat + 5) > 0.35 ? 1 : 0), dartX = (rnd(beat) - 0.5) * idle, dartY = (rnd(beat + 9) - 0.5) * idle;
    if (this.hero) {
      const q = this.hero.material.uniforms, grin = this.state === 'cheer', hot = m === 'strain', bad = this.state === 'shame' || this.state === 'facepalm' || this.state === 'yikes' || this.state === 'cough';
      const F = grin ? { open: 1, happy: 1, o: 1, c: 0.9, w: 0.045, by: 0.016, bt: -0.1 } : m === 'bliss' ? { open: 1, happy: 1, o: 0.34, c: 1, w: 0.036, by: 0.01, bt: -0.35 } : bad ? { open: 0.8, o: 0.22, c: -0.9, w: 0.032, by: 0.004, bt: -0.75, q: 1, blush: 1 } : hot ? { open: 1.1, tense: sin(this.t * 2.3) > 0.1 + (1 - u) * 1.4 ? 1 : 0, o: 0.5, c: -0.55, w: 0.034, by: 0.006, bt: -0.6, q: 1, blush: 0.7 } : { open: 1, o: 0, c: lerp(0.55, -0.35, clamp(u * 1.5)), w: 0.028, by: lerp(0, 0.01, u), bt: -0.5 * u };
      q.open.value = d(q.open.value, F.open, 18) * 1; this.heroOpen = d(this.heroOpen ?? 1, F.open, 18); q.open.value = this.heroOpen * (1 - shut); q.happy.value = d(q.happy.value, F.happy ?? 0, 22); q.tense.value = d(q.tense.value, F.tense ?? 0, 26);
      q.o.value = d(q.o.value, F.o); q.c.value = d(q.c.value, F.c); q.w.value = d(q.w.value, F.w); q.q.value = d(q.q.value, F.q ?? 0); q.t.value = this.t; q.blush.value = d(q.blush.value, F.blush ?? 0, 5); q.browY.value = d(q.browY.value, F.by); q.browT.value = d(q.browT.value, F.bt);
      q.look.value.set(d(q.look.value.x, clamp(side * 0.05 + dartX * 0.014, -0.02, 0.02), 16), d(q.look.value.y, clamp(rise * 0.04 + dartY * 0.006, -0.012, 0.014), 16));
      this.heat = d(this.heat ?? 0, hot ? clamp((u - 0.55) * 1.7) : bad ? 0.55 : 0, 4); this.headMat.color.lerpColors(FRESH, FLUSHED, this.heat * 0.8); return;
    }
    if (this.wild) { this.wildFace(dt, shut, side, rise); return; }
    const lid = m === 'shock' ? -1.35 : m === 'judge' ? -0.1 : m === 'bliss' ? 1.2 : -0.62; this.lid = d(this.lid ?? lid, lid);
    for (const { p, l } of this.eyes) { l.rotation.x = lerp(this.lid, 1.3, shut); const z = m === 'shock' ? 0.8 : 1; p.scale.set(d(p.scale.x, z), d(p.scale.y, z), 0.75); p.position.x = d(p.position.x, clamp(side * 0.034 + dartX * 0.011, -0.015, 0.015), 22); p.position.y = d(p.position.y, clamp(rise * 0.03 + dartY * 0.005 - (m === 'judge' ? 0.003 : 0), -0.012, 0.012), 22); }
    for (const { b, s } of this.brows) { const tilt = m === 'judge' ? s * 0.34 : m === 'shock' ? -s * 0.22 : 0, y = m === 'judge' ? 0.247 : m === 'shock' && !this.look.hat ? 0.28 : this.look.hat ? 0.254 : 0.266; b.rotation.z = d(b.rotation.z, tilt); b.position.y = d(b.position.y, y); }
    const q = this.mouth.material.uniforms, M = m === 'shock' ? [1.25, 0, 0.017] : m === 'judge' ? [0, -0.8, 0.025] : [0, 0.28, 0.024];
    q.o.value = d(q.o.value, M[0]); q.c.value = d(q.c.value, M[1]); q.w.value = d(q.w.value, M[2]);
  }

  /** Eyes wide and not quite matching, one lid twitching, teeth gritted until he starts shouting. */
  wildFace(dt, shut, side, rise) {
    const t = this.t, R = this.rage, d = (a, b, k = 16) => damp(a, b, k, dt), calm = 1 - this.lookK, twitch = (t * 0.62 + this.seed) % 1 < 0.2 ? 0.5 + 0.5 * sin(t * 52) : 0, beat = Math.floor(t * 2.6 + this.seed), dart = (rnd(beat) - 0.5) * 0.024 * calm;
    for (const { p, l, s } of this.eyes) {
      const odd = s > 0; l.rotation.x = lerp(odd ? -1.4 : -1.15 + twitch * 1.1, 1.3, shut); const z = odd ? 0.58 : 0.8; p.scale.set(z, z, 0.8);
      p.position.x = d(p.position.x, clamp(side * 0.034 + dart, -0.015, 0.015), 34); p.position.y = d(p.position.y, clamp(rise * 0.03 + (rnd(beat + 9) - 0.5) * 0.01 * calm, -0.012, 0.012), 34);
    }
    for (const { b, s } of this.brows) { const odd = s > 0 && R < 0.5; b.rotation.z = d(b.rotation.z, s * (odd ? -0.1 : 0.5) + twitch * 0.08); b.position.y = d(b.position.y, odd ? 0.288 : 0.25); }
    const q = this.mouth.material.uniforms, shout = R > 0.5 ? 0.45 + 0.35 * abs(sin(t * 12)) : 0.42 + 0.14 * sin(t * 15) * calm;
    q.o.value = d(q.o.value, shout, 30); q.c.value = d(q.c.value, R > 0.5 ? -0.5 : 0.12); q.w.value = d(q.w.value, 0.037); q.q.value = 0.6; q.g.value = d(q.g.value, R > 0.5 ? 0 : 1, 20); q.t.value = t;
    if (this.flush) this.flush.lerpColors(this.skinTone, FURY, 0.1 + 0.26 * (this.heat = d(this.heat ?? 0, R, 5)));
  }

  headWorld(out = new THREE.Vector3()) { return this.head.getWorldPosition(out).add(v0.set(0, 0.2, 0)); }
  dispose() { this.root.removeFromParent(); this.skeleton.dispose(); this.mats.forEach((m) => m.dispose()); }
}
