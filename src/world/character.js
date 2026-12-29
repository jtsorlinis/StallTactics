// People: sculpted heads on seamless bodies, animated by blending target poses
// with feet that stay planted (two-bone leg solver).
import * as THREE from 'three';
import { cached } from '../core/sdf.js';
import { fewer } from '../core/device.js';
import { canvasTexture } from '../core/textures.js';
import { clamp, damp, lerp, smooth } from '../core/tween.js';
import { drawMan, drop, FONT, glow, std, ADD, OVER } from './kit.js';
import { hookLights } from './lights.js';
import { Walk } from './walk.js';
import { faceLight, patch, eyeMaterial, aimEye, npcMouth, heroFace, PLAYER_HEAD } from './faces.js';
import { faceOf, headGeo, mouthGeo, onJaw, YEARS } from './heads.js';
import { hairGeo, beardGeo, browGeo, sitBrow, tailGeo, tieAt } from './hair.js';
import { hatGeo, trimGeo, capBadge, badgeTexture, UNDER } from './hats.js';
import { RIG, BUILD, shoulderX, topGeo, trousersGeo, beltGeo, buckleGeo, bareArmsGeo, bareLegsGeo, sockGeo, handGeo, tieGeo, neckGeo } from './body.js';
import { BALL, bend, pairGeo, rollOf } from './shoes.js';
import { HERO_W, TIE, FOLDS, CUFFS, heroGeo, heroArms, heroHand, heroCollar, heroTie, MELT } from './hero.js';
import { packGeo, FAST } from './packs.js';
import { specsGeo, phonesGeo, scarfGeo, scarfEnd, HANG, OUT, cigarGeo, emberGeo } from './wear.js';
import { LAPEL, SWATCH, swatchAt, topFolds, legFolds } from './tailor.js';

const { sin, cos, max, min, abs, hypot, PI } = Math;
// ------------------------------------------------------------- hair & hats
const rnd = (i) => { const q = sin(i * 127.1) * 43758.5453; return q - Math.floor(q); };

// ---------------------------------------------------------------- fabrics
// Front of the body uses the left half of the texture, the back uses the right. There are hundreds of tops to wear and each takes up
// two megabytes, more than a phone has to spare, so only the last few worn are kept. Drawing one again takes next to no time. What has no
// pattern to speak of is drawn smaller by `k`.
const wardrobe = new Map();
const fabric = (key, draw, k = 1) => {
  const t = wardrobe.get(key) ?? canvasTexture(1024 * k, 512 * k, (c) => { c.scale(k, k); for (const [x, back] of [[0, false], [512, true]]) { c.save(); c.beginPath(); c.rect(x, 0, 512, 512); c.clip(); c.translate(x, 0); draw(c, back); c.restore(); } });
  wardrobe.delete(key); wardrobe.set(key, t); return t; // what was worn last is at the end
};
/** Throws out what hasn't been worn lately. Only between crowds, when nobody has any of it on. */
export function tidyWardrobe(keep = 16) { for (const [key, t] of wardrobe) { if (wardrobe.size <= keep) return; t.dispose(); wardrobe.delete(key); } }
// Where a place on the body, in metres round from the middle and up from the hips, comes on the drawing.
const X = (x) => 256 + x * 914.3, Y = (y) => (0.53 - y) * 656.4, ROUND = 488; // from one side seam to the other, which is how often a print has to repeat to meet itself there. Along the top of a sleeve (12 and 500 across) and under it (134 and 378) the drawing is stretched, so no thin line should run just there
/** Scraps of the other things a garment is made of, along its bottom edge: buttons, a zip, a tie. See SWATCH in tailor.js. */
const scraps = (c, list) => { for (const [k, color] of Object.entries(list)) { c.fillStyle = color; c.fillRect(X(swatchAt(SWATCH[k])) - 34, 488, 68, 24); } };
const flood = (c, color) => { c.fillStyle = color; c.fillRect(0, 0, 512, 512); };
const line = (c, ink, width, ...pts) => { c.strokeStyle = ink; c.lineWidth = width; c.lineJoin = c.lineCap = 'round'; c.beginPath(); pts.forEach((p, i) => (i === 0 ? c.moveTo(X(p[0]), Y(p[1])) : p.length === 4 ? c.quadraticCurveTo(X(p[0]), Y(p[1]), X(p[2]), Y(p[3])) : c.lineTo(X(p[0]), Y(p[1])))); c.stroke(); };
/** The back of a shirt: a yoke across the shoulders, and the pleat that hangs from the middle of it. */
const yoke = (c, back, ink = 'rgba(20,30,50,.2)') => { if (!back) return; line(c, ink, 2.6, [-0.146, 0.292], [0, 0.272, 0.146, 0.292]); line(c, ink.replace(/[\d.]+\)$/, '.08)'), 7, [-0.146, 0.284], [0, 0.264, 0.146, 0.284]); for (const x of [-0.016, 0.016]) line(c, ink, 2.2, [x, 0.284], [x * 1.1, 0.05]); };
const at = (f, n = 24) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
const TROUSER = (y) => y - 0.415; // trousers are measured from the floor
// Monochrome, for the whole wardrobe: the trousers' own colour goes over it. Slacks are pressed.
const trouserSeams = (pressed) => (c, back) => {
  const spot = (x, y, r, ink) => { c.fillStyle = ink; c.beginPath(); c.ellipse(x, y, r * 1.39, r, 0, 0, 7); c.fill(); }; // round once it's on him: the drawing is finer from side to side than up and down
  flood(c, '#fff'); const T = (...p) => p.map((q) => (q.length === 4 ? [q[0], TROUSER(q[1]), q[2], TROUSER(q[3])] : [q[0], TROUSER(q[1])]));
  for (const s of [-1, 1]) {
    if (back) { line(c, '#a9a9a9', 3, ...T([s * 0.042, 0.768], [s * 0.118, 0.762])); line(c, '#c9c9c9', 2.4, ...T([s * 0.042, 0.768], [s * 0.043, 0.754], [s * 0.117, 0.748], [s * 0.118, 0.762])); line(c, '#c4c4c4', 2.4, ...T([s * 0.08, 0.765], [s * 0.078, 0.83])); const x = X(s * 0.08), y = Y(TROUSER(0.738)); spot(x, y + 0.7, 4.4, '#a6a6a6'); spot(x, y, 3.8, '#e4e4e4'); for (const d of [-1.7, 1.7]) spot(x + d, y, 0.75, '#8c8c8c'); }
    else { line(c, '#a4a4a4', 3.4, ...T([s * 0.098, 0.85], [s * 0.146, 0.735])); line(c, '#d6d6d6', 2, ...T([s * 0.092, 0.848], [s * 0.139, 0.733])); }
    if (pressed) { const leg = (o) => at((t) => [s * (mix2(0.086, 0.137, t) + o), TROUSER(mix2(0.72, 0.12, t))], 6); line(c, '#e2e2e2', 5, ...leg(0.0035)); line(c, '#ffffff', 2.4, ...leg(-0.001)); }
  }
};
const mix2 = (a, b, t) => a + (b - a) * t;
/** Flight-suit legs, to go with the crew's tops: a stripe down the side seam, a pocket with a flap on each thigh, padded knees and a band round each shin. */
const crewLegs = ([a, b]) => (c, back) => {
  flood(c, a); const T = (...p) => p.map(([x, y, u, v]) => (v === undefined ? [x, TROUSER(y)] : [x, TROUSER(y), u, TROUSER(v)])), seam = 'rgba(20,30,50,.3)', soft = 'rgba(20,30,50,.12)';
  const patch = (x0, x1, y0, y1, r, fill, ink) => { const l = X(min(x0, x1)), t = Y(TROUSER(max(y0, y1))); c.beginPath(); c.roundRect(l, t, abs(x1 - x0) * 914.3, abs(y1 - y0) * 656.4, r); if (fill) { c.fillStyle = fill; c.fill(); } if (ink) { c.strokeStyle = ink; c.lineWidth = 2.6; c.stroke(); } };
  line(c, seam, 2.8, ...T([0, 0.87], [0, 0.77]));
  for (const s of [-1, 1]) {
    line(c, seam, 38, ...T([s * 0.178, 0.87], [s * 0.18, 0.5], [s * 0.206, 0.1])); line(c, b, 32, ...T([s * 0.179, 0.87], [s * 0.181, 0.5], [s * 0.207, 0.1]));
    patch(s * 0.098, s * 0.196, 0.652, 0.53, 7, a, seam); patch(s * 0.098, s * 0.196, 0.655, 0.622, 5, a, seam); patch(s * 0.135, s * 0.15, 0.634, 0.612, 2, b); // the thigh pocket, its flap and the tab that opens it
    if (!back) { patch(s * 0.076, s * 0.158, 0.487, 0.367, 16, 'rgba(20,30,50,.05)', seam); for (const y of [0.457, 0.427, 0.397]) line(c, soft, 5, ...T([s * 0.082, y], [s * 0.152, y])); } else line(c, seam, 2.4, ...T([s * 0.082, 0.437], [s * 0.118, 0.425, s * 0.16, 0.437]));
    c.fillStyle = seam; c.fillRect(X(s * 0.15) - 100, Y(TROUSER(0.247)), 200, 25); c.fillStyle = b; c.fillRect(X(s * 0.15) - 100, Y(TROUSER(0.2435)), 200, 20.5); c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(X(s * 0.15) - 100, Y(TROUSER(0.2435)) + 8, 200, 4);
  }
};
// Denim, worn pale where it rubs, sewn with orange thread.
const jeans = (color) => (c, back) => {
  const base = new THREE.Color(color), css = (k, a = 1) => { const q = base.clone().multiplyScalar(k); return `rgba(${[q.r, q.g, q.b].map((v) => Math.round(255 * min(1, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055))).join()},${a})`; }, T = (...p) => p.map((q) => (q.length === 4 ? [q[0], TROUSER(q[1]), q[2], TROUSER(q[3])] : [q[0], TROUSER(q[1])]));
  flood(c, css(1)); for (let i = 0; i < 420; i++) { c.fillStyle = css(i % 2 ? 1.35 : 0.72, 0.16); c.fillRect(rnd(i) * 512, rnd(i + 0.5) * 512, 1.1, 40 + 150 * rnd(i + 0.7)); } // slubs in the yarn
  const worn = (x, y, w, h, k) => { c.save(); c.translate(X(x), Y(TROUSER(y))); c.scale(w * 914, h * 656); const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, css(2.4, k)); g.addColorStop(1, css(2.4, 0)); c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore(); };
  const thread = '#c88a3c', twice = (o, ...p) => { line(c, css(0.45, 0.8), 2, ...T(...p)); c.setLineDash([5, 3.4]); line(c, thread, 1.5, ...T(...p.map((q) => q.map((v, i) => (i % 2 ? v : v + o))))); c.setLineDash([]); };
  for (const s of [-1, 1]) {
    if (back) {
      worn(s * 0.08, 0.72, 0.075, 0.09, 0.4); worn(s * 0.11, 0.43, 0.05, 0.1, 0.22); const P = [[s * 0.034, 0.778], [s * 0.125, 0.772], [s * 0.118, 0.688], [s * 0.078, 0.662], [s * 0.04, 0.69], [s * 0.034, 0.778]]; c.fillStyle = css(1.12, 0.6); c.beginPath(); T(...P).forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](X(x), Y(y))); c.fill(); twice(0, ...P); twice(0, [s * 0.036, 0.765], [s * 0.124, 0.759]); twice(0, [s * 0.04, 0.74], [s * 0.06, 0.7, s * 0.079, 0.73], [s * 0.098, 0.698, s * 0.12, 0.734]); twice(0, [0, 0.815], [s * 0.17, 0.842]);
    } else {
      worn(s * 0.092, 0.62, 0.06, 0.15, 0.5); worn(s * 0.108, 0.43, 0.052, 0.08, 0.42); twice(-s * 0.004, [s * 0.078, 0.848], [s * 0.084, 0.79, s * 0.16, 0.785]); for (let i = 0; i < 4; i++) line(c, css(2, 0.16), 4, ...T([s * 0.02, 0.75 - i * 0.018], [s * 0.07, 0.752 - i * 0.02, s * 0.13, 0.785 - i * 0.03]));
      c.fillStyle = '#b8713a'; for (const [x, y] of [[0.08, 0.838], [0.152, 0.79]]) { c.beginPath(); c.arc(X(s * x), Y(TROUSER(y)), 3.6, 0, 7); c.fill(); }
    }
  }
  if (back) { twice(0, [0, 0.815], [0, 0.72]); c.fillStyle = '#9a6a3f'; c.fillRect(X(0.07), Y(TROUSER(0.852)), 46, 19); } else twice(0, [0.028, 0.84], [0.028, 0.76], [0.024, 0.742, 0.002, 0.735]);
};
const DENIM = new Set([0x2f4567, 0x1e2a3f, 0x50607a, 0x5a6b84]);
const FABRIC = {
  plain: ([a, metal = '#c9cdd3']) => (c, back) => { flood(c, a); if (!back) scraps(c, { metal, button: '#f4efe2', cord: '#f8efd9', cloth: a }); },
  suit: ([a, lapel, shirt, tie, square]) => (c, back) => {
    const seam = 'rgba(0,0,0,.36)'; flood(c, a); if (back) { line(c, seam, 3, [0, 0.45], [0, -0.05]); for (const s of [-1, 1]) line(c, 'rgba(0,0,0,.2)', 2.4, [s * 0.15, 0.24], [s * 0.112, 0.08, s * 0.128, -0.2]); return; }
    const fill = (color, pts) => { c.fillStyle = color; c.beginPath(); pts.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](X(x), Y(y))); c.closePath(); c.fill(); }, roll = at(LAPEL.roll), edge = at(LAPEL.edge), flip = (L, s, o = 0) => L.map(([x, y]) => [s * max(0, x + o), y]);
    const under = roll.map(([x, y], i) => [x + min(0.012, (edge[i][0] - x) * 0.5), y]); fill(shirt, [[0.095, 0.53], ...flip(under, 1), ...flip(under, -1).reverse(), [-0.095, 0.53]]); line(c, 'rgba(30,40,60,.18)', 2, [0.015, 0.45], [0.015, 0.1]); // the shirt goes on a little way beneath the lapels
    for (const s of [-1, 1]) line(c, 'rgba(0,0,0,.18)', 2.2, [s * 0.108, 0.17], [s * 0.112, -0.055]);
    scraps(c, { shirt, tie: tie === 'bow' ? '#0c0c10' : tie, button: new THREE.Color(a).getHSL({}).l > 0.35 ? '#54402c' : '#0b0b0d', metal: '#d9c9a0', cord: square || shirt, cloth: a, lapel });
  },
  oxford: ([a]) => (c, back) => { flood(c, a); yoke(c, back); if (!back) { pocket(c); scraps(c, { button: '#fdfbf4', cloth: a }); } },
  pin: ([a, b]) => (c, back) => { flood(c, a); c.fillStyle = b; for (let x = 22.75 - ROUND / 20; x < 512; x += ROUND / 20) c.fillRect(x, 0, 2.5, 512); yoke(c, back); if (!back) { pocket(c); scraps(c, { button: '#fdfbf4', cloth: a }); } },
  plaid: ([a, b, d]) => (c, back) => {
    const T = ROUND / 6; flood(c, a); c.globalAlpha = 0.5; c.fillStyle = b; for (let i = -1; i < 7; i++) { c.fillRect(i * T + 20, 0, 39, 512); c.fillRect(0, i * T, 512, 39); }
    c.globalAlpha = 0.85; c.fillStyle = d; for (let i = -1; i < 7; i++) { c.fillRect(37 + i * T, 0, 4, 512); c.fillRect(0, 17 + i * T, 512, 4); }
    c.globalAlpha = 1; yoke(c, back, 'rgba(0,0,0,.4)'); if (!back) scraps(c, { button: '#f3e8cf', cloth: a });
  },
  hoodie: ([a]) => (c, back) => { flood(c, a); if (!back) scraps(c, { cord: '#f8efd9', metal: '#4a4d58', cloth: a }); },
  jersey: ([a, b, num, name]) => (c, back) => {
    flood(c, a); c.fillStyle = b; c.fillRect(0, 352, 512, 18); c.fillRect(0, 378, 512, 8);
    for (const s of [-1, 1]) { c.globalAlpha = 0.9; line(c, b, 9, [s * 0.146, 0.2], [s * 0.128, 0.08, s * 0.14, -0.12]); c.globalAlpha = 1; } // piping down the sides
    c.fillStyle = b; c.textAlign = 'center'; if (back) { c.font = `900 178px ${FONT}`; c.fillText(num, 256, 300); c.font = `900 46px ${FONT}`; c.fillText(name, 256, 146); } else { c.font = `900 96px ${FONT}`; c.fillText(num, 256, 272); drawMan(c, X(0.082), Y(0.302), 44, b); scraps(c, { cord: b, cloth: a }); }
  },
  hawaii: ([a, b, d]) => (c, back) => {
    flood(c, a); const dark = new THREE.Color(a).multiplyScalar(0.55).getStyle(), mid = new THREE.Color(a).lerp(new THREE.Color('#ffffff'), 0.22).getStyle(), put = (x, y, r, k, draw) => { for (const dx of [-ROUND, 0, ROUND]) for (const dy of [-512, 0, 512]) if (abs(x + dx - 256) < 256 + 60 && abs(y + dy - 256) < 256 + 60) { c.save(); c.translate(x + dx, y + dy); c.rotate(r); c.scale(k, k); draw(); c.restore(); } };
    const frond = (color) => () => { c.strokeStyle = c.fillStyle = color; c.lineWidth = 2.4; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(8, -30, 0, -62); c.stroke(); for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const y = -8 - i * 6, l = 23 * sin((PI * (i + 1.6)) / 11.5) + 4; c.beginPath(); c.moveTo(3.5, y); c.quadraticCurveTo(3.5 + s * l * 0.55, y - 9, 3.5 + s * l, y + 2); c.quadraticCurveTo(3.5 + s * l * 0.5, y - 1, 3.5, y + 5); c.fill(); } };
    for (let i = 0; i < 26; i++) put(rnd(i + 3) * ROUND, rnd(i + 61) * 512, rnd(i + 7) * 6.3, 0.9 + 0.5 * rnd(i + 11), frond(i % 2 ? dark : mid));
    for (let i = 0; i < 24; i++) { const x = ((i * 0.618034 + 0.13 * rnd(i)) % 1) * ROUND, y = ((i + 0.5) / 24) * 512, color = new THREE.Color(i % 3 ? b : d); put(x, y, rnd(i + 21) * 6.3, 0.85 + 0.5 * rnd(i + 31), () => { // hibiscus
      for (let k = 0; k < 5; k++) { c.rotate(PI * 0.4); c.fillStyle = color.clone().multiplyScalar(k % 2 ? 0.86 : 1).getStyle(); c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(-19, -10, -17, -31, -5, -31); c.quadraticCurveTo(0, -27, 5, -32); c.bezierCurveTo(18, -31, 19, -10, 0, 0); c.fill(); c.strokeStyle = color.clone().multiplyScalar(0.62).getStyle(); c.lineWidth = 1.1; for (const q of [-0.3, 0, 0.3]) { c.beginPath(); c.moveTo(0, -4); c.lineTo(sin(q) * 20, -cos(q) * 20); c.stroke(); } }
      c.fillStyle = color.clone().multiplyScalar(0.5).getStyle(); c.beginPath(); c.arc(0, 0, 4.6, 0, 7); c.fill(); c.strokeStyle = '#fff3c4'; c.lineWidth = 2.6; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(4, -10, 12, -15); c.stroke(); }); }
    if (!back) scraps(c, { button: '#7a5436', cloth: a });
  },
  braces: ([a, b]) => (c, back) => { flood(c, a); yoke(c, back); if (!back) { pocket(c); scraps(c, { button: '#fdfbf4', tie: b, metal: '#c9b27a', cord: '#6b4226', cloth: a }); } },
  leather: ([a, b]) => (c, back) => {
    flood(c, a); const g = c.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, 'rgba(255,255,255,.07)'); g.addColorStop(0.4, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 512, 512); const seam = (...p) => { line(c, 'rgba(0,0,0,.6)', 4, ...p); line(c, 'rgba(255,255,255,.13)', 1.6, ...p.map((q) => q.map((v, i) => (i % 2 ? v - 0.006 : v)))); };
    if (!back) { for (const s of [-1, 1]) { seam([s * 0.2, 0.3], [s * 0.1, 0.285, s * 0.012, 0.3]); seam([s * 0.1, 0.29], [s * 0.1, -0.1]); } scraps(c, { metal: '#d4d8dd', button: '#d4d8dd', cloth: a }); return; }
    seam([-0.2, 0.33], [0, 0.31, 0.2, 0.33]); for (const s of [-1, 1]) seam([s * 0.126, 0.32], [s * 0.112, 0.1, s * 0.118, -0.12]);
    c.fillStyle = b; c.beginPath(); c.arc(256, 252, 70, 0, 7); c.fill(); c.fillStyle = a; c.beginPath(); c.arc(256, 252, 60, 0, 7); c.fill(); drawMan(c, 256, 252, 90, b); c.fillStyle = b; c.textAlign = 'center'; c.font = `900 40px ${FONT}`; c.fillText('NO.1 CLUB', 256, 170); c.globalCompositeOperation = 'source-atop'; c.strokeStyle = 'rgba(0,0,0,.07)'; c.lineWidth = 1.2; for (let i = 150; i < 340; i += 4) { c.beginPath(); c.moveTo(150, i); c.lineTo(362, i - 14); c.stroke(); } c.globalCompositeOperation = 'source-over'; // embroidered
  },
  crew: ([a, b, num]) => (c, back) => {
    flood(c, a); c.fillStyle = b; c.fillRect(0, 92, 512, 40); c.fillRect(0, 340, 512, 14); const seam = 'rgba(20,30,50,.2)';
    for (const s of [-1, 1]) { line(c, seam, 3, [s * 0.13, 0.32], [s * 0.115, 0.1, s * 0.125, -0.12]); line(c, b, 6, [s * 0.2, 0.31], [s * 0.2, -0.06]); }
    c.textAlign = 'center'; if (back) { line(c, seam, 3, [-0.13, 0.12], [0.13, 0.12]); c.fillStyle = '#273450'; c.font = `900 104px ${FONT}`; c.fillText(num, 256, 250); return; }
    c.fillStyle = '#273450'; c.beginPath(); c.roundRect(284, 150, 82, 54, 10); c.fill(); c.fillStyle = '#fff'; c.font = `900 44px ${FONT}`; c.fillText(num, 325, 194); c.fillStyle = '#273450'; c.beginPath(); c.arc(X(-0.088), Y(0.262), 25, 0, 7); c.fill(); c.fillStyle = b; c.beginPath(); c.arc(X(-0.088), Y(0.262), 20, 0, 7); c.fill(); drawMan(c, X(-0.088), Y(0.262), 32, '#273450'); // a mission patch
    scraps(c, { metal: '#c3ccd6', button: '#c3ccd6', cloth: a });
  },
};
const pocket = (c, ink = 'rgba(20,30,50,.22)') => { c.fillStyle = 'rgba(20,30,50,.035)'; c.beginPath(); for (const [i, [x, y]] of [[0.07, 0.262], [0.146, 0.262], [0.146, 0.172], [0.108, 0.155], [0.07, 0.172]].entries()) c[i ? 'lineTo' : 'moveTo'](X(x), Y(y)); c.closePath(); c.fill(); c.strokeStyle = ink; c.lineWidth = 2.2; c.stroke(); line(c, ink, 2, [0.07, 0.246], [0.146, 0.246]); };
/** Which pattern his top is cut from, and what goes with it. */
const cutOf = (k) => {
  const [f, args] = k.fabric ?? [], on = (...q) => q.filter(Boolean).join('+'); if (k.torso === 'jacket') return f === 'suit' ? on('suit', args[3] === 'bow' && 'bow', args[4] && 'square') : 'bomber'; if (k.torso === 'hoodie' || k.torso === 'puffer') return k.torso;
  if (k.gloves) return 'crew'; if (k.torso === 'shirt') return k.untucked ? 'overshirt' : on('shirt', f === 'braces' && 'braces'); return f === 'hawaii' ? 'hawaii' : f === 'jersey' ? 'tee+trim' : k.short ? 'tee' : 'jumper';
};
/** What's on his feet goes with the rest of him. */
const TRAINERS = new Set([0xf1f1ee, 0xd4453a, 0xc9c3b5]), BOOTS = new Set([0x6b4325, 0x18181a]);
const shoesOf = (k) => { const [f] = k.fabric ?? []; return k.gloves ? 'moon' : f === 'hawaii' ? 'sandal' : k.hat === 'cowboy' ? 'western' : TRAINERS.has(k.shoes) ? 'sneaker' : BOOTS.has(k.shoes) ? 'boot' : f === 'suit' || (k.torso === 'shirt' && !k.untucked) ? 'oxford' : 'sneaker'; };
/** The colours of the leather, the laces and trim, and the sole. */
const shoeColors = (kind, k) => ({
  sneaker: [k.shoes, k.shoes === 0xf1f1ee ? [0x3f7fbf, 0x2f8f6b, 0xd4453a, 0x1f2a44][Math.floor(k.seed ?? 0) % 4] : k.shoes === 0xc9c3b5 ? 0x9c4a32 : 0xfaf6ea, k.shoes === 0xc9c3b5 ? 0xd9b98a : 0xf3f0e8],
  oxford: [k.shoes, new THREE.Color(k.shoes).multiplyScalar(0.5).getHex(), 0x17110f], western: [k.shoes, 0xe9c48a, 0x2a1a10], boot: [k.shoes, k.shoes === 0x18181a ? 0xd9a83a : 0xd8a868, 0x1c1816],
  moon: [0xdde4ec, k.fabric?.[1][1] === '#ffffff' ? k.pants : k.fabric?.[1][1] ?? 0xf0662c, 0x2a3140], sandal: [0xfffaf2, 0x7a4a2a, 0xc79a63],
})[kind];

/** How deep each kind of cloth folds. Half the people wear theirs the other way round. */
const FOLD = { tee: 0.85, jumper: 0.75, shirt: 1.1, overshirt: 1.05, hawaii: 0.9, suit: 0.6, bomber: 0.95, hoodie: 0.8, puffer: 1, crew: 0.75 };
const rim = { uRim: { value: new THREE.Color() } }, rimBase = new THREE.Color(0.5, 0.6, 0.75), up_ = { uBounce: { value: new THREE.Color() } }, bounceBase = new THREE.Color(0.2, 0.2, 0.2);
export const setRim = (color, k) => { rimBase.set(color).multiplyScalar(k); dimRim(1); };
/** What the floor sends back up, on to chins, the undersides of sleeves and the insides of legs. */
export const setBounce = (color, k) => { bounceBase.set(color).multiplyScalar(k); dimRim(1); };
export const dimRim = (p) => { faceLight.value = p; rim.uRim.value.copy(rimBase).multiplyScalar(0.1 + 0.9 * p); up_.uBounce.value.copy(bounceBase).multiplyScalar(0.06 + 0.94 * p); };

// What each kind of surface does with the room's main lamp, on top of the ordinary shading.
const SURFACE = {
  // Light gets a little way into skin and comes out red, so the edge of a shadow on it is warm and soft. The hero's vinyl does the same in amber.
  soft: `outgoingLight += diffuseColor.rgb * uTint * lamp * exp(-pow2((nl - 0.04) / 0.34)) * 0.2;`,
  // The darker the skin, the more of its shape is told by what it reflects and the less by its shading: a broad sheen on the forehead, the nose and the cheek. And in the shade it goes to a warm brown, not to black.
  skin: `float deep = 1.0 - smoothstep(0.03, 0.34, diffuseColor.g); outgoingLight += diffuseColor.rgb * uTint * lamp * exp(-pow2((nl - 0.04) / 0.34)) * 0.2 * mix(vec3(1.0), vec3(0.8, 1.5, 1.5), deep) + deep * ((reflectedLight.directSpecular * 0.7 + reflectedLight.indirectSpecular * 1.25) * mix(vec3(1.0), diffuseColor.rgb / max(diffuseColor.r, 0.02), 0.42) + diffuseColor.rgb * vec3(1.0, 0.86, 0.8) * lamp * 0.17 * (1.0 - smoothstep(-0.3, 0.6, nl)));`,
  // Hair shines in a band round the head, broken up strand by strand, wherever its fall turns the light towards you.
  hair: `vec3 fall = normalize(grain - normal * dot(grain, normal) + normal * (strand * 0.14 - 0.05));
        float th = dot(fall, normalize(directionalLights[0].direction + toEye)), band = pow(max(0.0, 1.0 - th * th), 70.0) + 0.35 * pow(max(0.0, 1.0 - th * th), 14.0);
        outgoingLight += lamp * band * smoothstep(-0.25, 0.5, nl) * mix(diffuseColor.rgb, vec3(1.0), 0.16) * uShine * cover + diffuseColor.rgb * uTint * lamp * exp(-pow2((nl - 0.04) / 0.34)) * 0.2 * (1.0 - cover); // where there is no hair, it is skin`,
  // The nap of a cloth catches light at its edges, and has next to no shine of its own, which is what tells wool from plastic. What faces away from the lamp is lit by the rest of
  // the garment, in its own colour: without that, the pit of a pale sleeve has only the walls to light it, and looks like a stain.
  nap: `outgoingLight -= reflectedLight.directSpecular * 0.88; outgoingLight += diffuseColor.rgb * lamp * pow(1.0 - facing, 2.0) * saturate(nl * 0.6 + 0.4) * 0.3 * (1.0 - 0.8 * diffuseColor.g) + diffuseColor.rgb * diffuseColor.rgb * lamp * 0.15 * (1.0 - smoothstep(-0.4, 0.5, nl)); // white has no edge light to spare`,
  // Velvet is all nap: dark where you look down into the pile and bright where you look across it, in streaks where a hand has brushed it.
  pile: `float brushed = sin(vFab.x * 31.0 + 2.2 * sin(vFab.y * 17.0 + vFab.z * 3.0)) * sin(vFab.y * 23.0 + 1.7 * sin(vFab.x * 19.0)); outgoingLight = outgoingLight * (0.7 + 0.09 * brushed) + diffuseColor.rgb * lamp * pow(1.0 - facing, 1.6) * saturate(nl * 0.55 + 0.45) * (0.95 + 0.25 * brushed);`,
};
// The hollows of a garment were darkened when it was made. The paler the cloth, the more of the light they lose is given back by the cloth round about, or a white shirt looks grubby under the arms. After Jimenez and others, 2016.
const HOLLOWS = 'vec3 deep = clamp(vColor.rgb, 0.0, 2.0), own = min(diffuseColor.rgb, vec3(0.95)); diffuseColor.rgb *= mix(deep, max(deep, ((deep * (2.0404 * own - 0.3324) + 0.6417 - 4.7951 * own) * deep + 2.7552 * own + 0.6903) * deep), smoothstep(0.4, 0.65, deep.g));';
// Yellow with less light on it turns olive, and looks dirty. Soft yellow vinyl doesn't: light goes in, and what comes out again where none falls is orange. So the less of the lamp he gets, the oranger he is, and he's never as dark as that would make anything else.
// He also keeps half of his own colour in a room full of somebody else's: green under a blue lamp or red under a pink one, he wouldn't be him.
// His shins lean away from the lamps whenever his knees give, and went orange all at once from there down, as if he had shorts on. But they're next to a lit floor, which lights them from in front, and they shine down their length as the rest of him does.
SURFACE.dusk = `float low = 1.0 - smoothstep(0.34, 0.86, cameraPosition.y - dot(vViewPosition, up) - vLift); vec3 sent = diffuseColor.rgb * lamp * 0.3183 * 0.5 * low * facing; totalDiffuse += sent; outgoingLight += sent;
        vec3 key = directionalLights[0].direction, flat_ = normal - up * dot(normal, up); float along = saturate(dot(normalize(flat_ + 1e-4), normalize(normalize(toEye - up * dot(toEye, up)) + normalize(key - up * dot(key, up) + 1e-4)))); outgoingLight += lamp * low * (0.022 * pow(along, 18.0) + 0.03 * pow(along, 120.0)) * smoothstep(0.6, 0.95, length(flat_));
        vec2 light = totalDiffuse.rg / max(diffuseColor.rg, vec2(0.02)); float got = dot(light, vec2(0.5)) / max(0.02, 0.1592 * (lamp.r + lamp.g)), shade = 1.0 - smoothstep(0.12, 0.95, got), mine = sqrt(clamp((light.r + 1e-3) / (light.g + 1e-3), 0.55, 1.9));
        outgoingLight += totalDiffuse * (vec3(1.0, mine * (1.0 - 0.58 * shade), 1.0 - shade) * (1.0 + 0.95 * shade) - 1.0) + diffuseColor.rgb * vec3(1.0, 0.36, 0.0) * lamp * (0.075 * pow2(1.0 - smoothstep(0.0, 0.42, got)) + 0.1 * smoothstep(0.1, 0.55, nl) * (1.0 - smoothstep(0.3, 0.9, got)));`; // the last of it is what's still in him where nothing falls at all, as on the underside of his head, and where something stands in the lamp's way, as his hands do for his thighs
const SKIN_GLOW = new THREE.Color(0.62, 0.21, 0.13), VINYL_GLOW = new THREE.Color(1.4, 0.94, 0.15);

function clothMaterial({ color = 0xffffff, rough = 0.82, map = null, metal = 0, coat = 0, ghost = false, tint = false, weave = false, pile = false, soft = null, hair = 0, scalp = null, most = 1, frizz = false, heat = null, folds = null, sleeves = false, years = null, join = null, dusk = false }) {
  const m = coat ? new THREE.MeshPhysicalMaterial({ color, roughness: rough, metalness: metal, clearcoat: coat, clearcoatRoughness: 0.2 }) : new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  if (map) m.map = map;
  if (tint) m.vertexColors = true; // for sculpts that were painted
  if (ghost) m.setValues({ ...OVER, opacity: 0 });
  m.userData.join = join; const fab = map || weave || folds, at = heat || frizz || years || hair, own = ghost ? '' : (dusk ? SURFACE.dusk : '') + (soft ? (soft === SKIN_GLOW ? SURFACE.skin : SURFACE.soft) : '') + (hair ? SURFACE.hair : '') + (weave ? SURFACE.nap : '') + (pile ? SURFACE.pile : '');
  m.onBeforeCompile = (s) => {
    hookLights(s); s.uniforms.uRim = rim.uRim; s.uniforms.uBounce = up_.uBounce; if (soft || hair) s.uniforms.uTint = { value: soft ?? SKIN_GLOW }; if (hair) { s.uniforms.uShine = { value: hair }; s.uniforms.uScalp = { value: scalp }; s.uniforms.uMost = { value: most }; } if (heat) s.uniforms.uHeat = heat; if (years) { s.uniforms.uYears = { value: years.much }; s.uniforms.uStubble = { value: years.stubble }; } if (folds) { s.uniforms.uFolds = { value: folds.map }; s.uniforms.uFold = { value: new THREE.Vector4(...folds.at) }; }
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>${fab ? '\nvarying vec4 vFab; attribute vec4 fab;' : ''}${sleeves ? '\nvarying vec2 vArm; attribute vec2 arm;' : ''}${at ? '\nvarying vec3 vAt;' : ''}${hair ? '\nattribute vec4 flow; varying vec4 vFlow; varying vec2 vLock; varying vec3 vOut;' : ''}${frizz ? '\nvarying mat3 vTurn;' : ''}${dusk ? '\nvarying float vLift;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>${dusk ? '\nvLift = 0.0;\n#ifdef USE_SKINNING\nvLift = modelMatrix[3].y; // how high he has jumped\n#endif' : ''}${fab ? '\nvFab = fab;' : ''}${sleeves ? '\nvArm = arm;' : ''}${at ? '\nvAt = position;' : ''}${hair ? '\nvFlow = vec4((modelViewMatrix * vec4(flow.xyz, 0.0)).xyz, flow.w); vLock = uv; vOut = normalMatrix * (position - vec3(0.0, min(position.y, 0.18), -0.005));' : ''}${frizz ? '\nvTurn = normalMatrix;' : ''}`); if (join) melt(s, join);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec3 uRim, uBounce;${dusk ? ' varying float vLift;' : ''}${fab ? ' varying vec4 vFab;' : ''}${sleeves ? ' varying vec2 vArm;' : ''}${folds ? ' uniform sampler2D uFolds; uniform vec4 uFold;' : ''}${at ? ' varying vec3 vAt;' : ''}${soft || hair ? ' uniform vec3 uTint;' : ''}${hair ? ' varying vec4 vFlow; varying vec2 vLock; varying vec3 vOut; uniform float uShine, uMost; uniform vec3 uScalp;' : ''}${frizz ? ' varying mat3 vTurn;' : ''}${heat ? ' uniform float uHeat;' : ''}${years ? ' uniform vec4 uYears; uniform vec3 uStubble;' : ''}`)
      .replace('#include <map_fragment>', `${fab ? `vec2 cut = vFab.xy, cutX = dFdx(vFab.xy), cutY = dFdy(vFab.xy); // where on the cloth we are, and how that changes from one pixel to the next` : ''}${sleeves ? `
        vec2 armX = dFdx(vArm), armY = dFdy(vArm); if (vFab.w > 0.5) { cut = vArm; cutX = armX; cutY = armY; } // the sleeve is its own piece, and nothing on it lines up with the rest` : ''}${map ? `
        vec2 q = vec2(clamp(cut.x / 0.56, -0.496, 0.496), (cut.y + 0.25) / 0.78);
        vec2 cuv = vec2(vFab.z < 0.0 ? 0.75 - q.x * 0.5 : 0.25 + q.x * 0.5, q.y);
        diffuseColor *= textureGrad(map, cuv, cutX / vec2(1.12, 1.56), cutY / vec2(1.12, 1.56));` : ''}`)
      .replace('#include <color_fragment>', `${hair ? '' : folds ? HOLLOWS : '#include <color_fragment>'}
        ${weave ? `vec2 yarn = vec2(vFab.w > 1.2 ? vFab.w : cut.x, cut.y) * 820.0; float warp = yarn.x + yarn.y, weft = yarn.x - yarn.y; float stitch = sin(weft * 0.5 + 2.4 * floor(warp / 6.2832 + 0.25)); diffuseColor.rgb *= 1.0 + (0.036 * sin(warp) * (1.0 + 0.7 * stitch) + 0.012 * stitch) * (1.0 - smoothstep(0.55, 1.5, max(fwidth(warp), fwidth(weft)))) * (1.0 - 0.85 * smoothstep(0.3, 0.6, diffuseColor.g)); // a twill, close up. Pale threads light the gaps between them, and shirting is too fine to see: drawn as strongly as on wool, it made rings round an elbow` : ''}${folds ? `
        vec2 fq = vec2(uFold.w * clamp(cut.x / 0.56, -0.496, 0.496), (cut.y + uFold.x) / uFold.y), fine2 = 0.5 / vec2(0.56 * uFold.w, uFold.y); vec3 crease = textureGrad(uFolds, vec2(vFab.z < 0.0 ? 0.75 - fq.x * 0.5 : 0.25 + fq.x * 0.5, fq.y), cutX * fine2, cutY * fine2).xyz; diffuseColor.rgb *= 1.0 - 0.42 * uFold.z * crease.z;
        vec2 grow = vec2(dFdx(vFab.w), dFdy(vFab.w)); float px = max(length(dFdx(vViewPosition)), length(dFdy(vViewPosition))), off = abs(vFab.w - 0.5) / max(length(grow), 1e-5) * px, armhole = exp(-pow(off / max(0.0024, px * 0.8), 2.0)) * min(1.0, 0.0034 / px); diffuseColor.rgb *= 1.0 - 0.42 * armhole; // where the sleeve is set in` : ''}
        ${hair ? `vec3 grain = normalize(vFlow.xyz); float comb = vLock.x * 760.0 + 1.9 * sin(vLock.x * 291.0 + 1.0) + 1.3 * sin(vLock.x * 133.0) + vLock.y * 0.8, perPx = fwidth(comb), fine = 1.0 - smoothstep(0.6, 1.9, perPx); float strand = 0.55 * sin(comb) * fine + 0.45 * sin(comb * 2.37 + 0.7) * (1.0 - smoothstep(0.6, 1.9, perPx * 2.37));
        float cover = vFlow.w > 1.5 ? 1.0 : uMost * smoothstep(0.0, 1.0, vFlow.w);
        if (vFlow.w < 1.5 && vLock.y > 0.9 && vLock.y < 1.5) { float hx = vLock.x / 0.0023 + 0.5 * sin(vAt.y * 170.0 + vLock.x * 90.0), sparse = fract(sin(floor(hx) * 12.9898 + 4.1) * 43758.5453), bare = 1.0 - smoothstep(0.35, 0.9, fwidth(vLock.x) / 0.0023); cover = mix(cover, uMost * smoothstep(0.0, 0.5, vFlow.w * 1.5 - 0.95 * sparse - 0.5 * abs(fract(hx) - 0.5)), bare); } // at the edge of a beard some hairs start sooner than others
        float shorn = step(1.5, vLock.y) * step(vFlow.w, 1.5), strip = max(1.0 - shorn, 1.0 - smoothstep(0.0195, 0.0235, abs(vAt.x))); vec3 cell = vAt / 0.0014; float grit = (fract(sin(dot(floor(cell), vec3(12.99, 78.23, 37.72))) * 43758.5453) - 0.5) * (1.0 - smoothstep(0.35, 0.9, 0.6 * length(fwidth(cell)))); cover += 0.87 * grit * cover * (1.0 - cover); cover *= mix(0.46 + 0.6 * grit, 1.0, strip); diffuseColor.rgb *= mix(0.07, 1.0, strip); // see cap()
        ${frizz ? `vec3 fz = vAt * 430.0; fz += 1.5 * sin(fz.yzx * 0.31 + 2.0) + 0.8 * sin(fz.zxy * 0.73); float close = 1.0 - smoothstep(0.8, 2.6, length(fwidth(fz))), knot = dot(sin(fz), cos(fz.yzx)); vec3 tilt = cos(fz) * cos(fz.yzx) - sin(fz.zxy) * sin(fz); diffuseColor.rgb *= mix(0.86, 0.72 + 0.34 * smoothstep(-1.0, 1.0, knot), close);
        vec3 fc = vAt * 165.0; fc += 1.3 * sin(fc.zxy * 0.41 + 1.0); float far = 1.0 - smoothstep(0.9, 2.4, length(fwidth(fc))); vec3 clump = cos(fc) * cos(fc.yzx) - sin(fc.zxy) * sin(fc); diffuseColor.rgb *= 1.0 + 0.13 * far * dot(sin(fc), cos(fc.yzx)); float busy = fwidth(vColor.g); diffuseColor.rgb *= mix(1.0, 0.86 / max(vColor.g, 0.3), smoothstep(0.08, 0.4, busy) * 0.75);` : ''} float afar = ${frizz ? '0.0' : 'smoothstep(0.12, 0.4, max(length(dFdx(vViewPosition)), length(dFdy(vViewPosition))) * 10.0 / clamp(vColor.r, 0.04, 1.0))'}; diffuseColor.rgb *= mix(vColor.g, vColor.b, 0.85 * afar); // see evenOut()
        diffuseColor.rgb = mix(uScalp * (1.0 - 0.25 * smoothstep(0.0, 0.3, cover)), diffuseColor.rgb * (1.0 + 0.15 * strand), cover); // clipped short towards the neck, where the skin shows through` : ''}
        ${years ? YEARS : ''}${heat ? 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.075, 0.012), 0.88 * smoothstep(-0.42, 0.42, uHeat * 2.5 - 1.45 - vAt.y / 0.242) * smoothstep(0.0, 0.15, uHeat)); // fills up like a thermometer' : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${folds ? `
        vec3 e0 = dFdx(-vViewPosition), e1 = dFdy(-vViewPosition), a0 = cross(e1, normal), a1 = cross(normal, e0); vec3 across = a0 * cutX.x + a1 * cutY.x, along = a0 * cutX.y + a1 * cutY.y; float size = max(dot(across, across), dot(along, along)); if (size > 0.0) { vec2 tilt2 = (crease.xy - 0.498) * 2.0 * uFold.z * vec2(uFold.w, 1.0); normal = normalize(normal - (across * tilt2.x + along * tilt2.y) * inversesqrt(size) * faceDirection); }` : ''}${hair ? '\nnormal = normalize(normal + normalize(cross(normal, grain)) * cos(comb) * 0.13 * fine * cover); // combed' : ''}${hair && !frizz ? '\nvec3 over = normalize(vOut); over -= grain * dot(over, grain); float lies = length(over), g = dot(normal, grain); normal = normalize(mix(normal, over / max(lies, 0.001) * sqrt(max(0.0, 1.0 - g * g)) + grain * g, 0.85 * afar * step(1.5, vFlow.w) * smoothstep(0.3, 0.7, lies))); // from far enough off, a lock is too narrow for its sides to be told apart, so it faces the way the head does' : ''}${frizz ? '\nnormal = normalize(normal - normalize(vTurn * tilt + 1e-5) * min(1.0, length(tilt)) * 0.42 * close * cover); normal = normalize(normal - normalize(vTurn * clump + 1e-5) * min(1.0, length(clump)) * 0.34 * far * cover); vec3 whole = normalize(vTurn * (vAt - vec3(0.0, 0.29, -0.01))); normal = normalize(mix(normal, whole, 0.8 * smoothstep(0.3, 1.3, length(fwidth(normal))) * cover)); // tight curls, too many to make, and the clumps they come in; and from far enough off, one soft mass' : ''}`)
      .replace('#include <opaque_fragment>', `vec3 toEye = normalize(vViewPosition), up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), lamp = directionalLights[0].color; float facing = saturate(dot(normal, toEye)), rimF = pow(1.0 - facing, 3.0), nl = dot(normal, directionalLights[0].direction);${hair ? ' rimF *= smoothstep(0.3, 0.85, 1.0 - saturate(dot(normalize(vOut), toEye))); // round the outline of the head, and not down the side of every lock' : ''}
        outgoingLight += uRim * rimF * (0.25 + diffuseColor.rgb * (1.0 - 0.4 * diffuseColor.g)) * smoothstep(-0.7, 0.15, dot(normal, up)); // it comes from overhead, so not on the underside of a hem${dusk || ghost ? '' : '\n        outgoingLight += diffuseColor.rgb * uBounce * pow2(saturate(0.5 - 0.5 * dot(normal, up)));'}
        ${own}
        ${ghost ? `
          // A transparent centre so the fixture still reads, edged in gold.
          // Let the rim keep its width as the row recedes.
          float edge = facing * facing, px = clamp(fwidth(edge), .007, .25);
          float hem = 1. - smoothstep(.045 + .5 * px, .072 + 1.4 * px, edge);
          diffuseColor.a *= .52 + .32 * (1. - facing) + .72 * hem;
          outgoingLight = mix(vec3(1.22,.46,.015) + .14 * outgoingLight, vec3(3.1,1.85,.24), hem);
        ` : ''}
        #include <opaque_fragment>${dusk && !ghost ? '\ngl_FragColor.a = 0.6; // how much of the contact shading he takes' : soft && !ghost ? '\ngl_FragColor.a = 0.74;' : ''}`);
  };
  if (join) { const make = m.onBeforeCompile; m.onBeforeCompile = (s) => { make(s); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>${MELT[2]}`).replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>${MELT[3]}`); }; }
  m.customProgramCacheKey = () => `cloth${map ? 1 : 0}${coat ? 1 : 0}${ghost ? 1 : 0}${weave ? 1 : 0}${pile ? 1 : 0}${soft ? 1 : 0}${hair ? 1 : 0}${heat ? 1 : 0}${frizz ? 1 : 0}${folds ? 1 : 0}${sleeves ? 1 : 0}${years ? 1 : 0}${join ? 1 : 0}${dusk ? 1 : 0}${soft === SKIN_GLOW ? 1 : 0}`;
  return m;
}
/** Runs the hero's arms into his chest. See MELT. */
function melt(shader, join) { Object.assign(shader.uniforms, join); shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>${MELT[0]}`).replace('#include <skinning_vertex>', `#include <skinning_vertex>${MELT[1]}`); }

// ------------------------------------------------------------------- crowd
const SKIN = [0xf6d3bd, 0xeab996, 0xd29a6f, 0xb07a4f, 0x8a5a38, 0x5f3c27];
const BLACK = 0x1a1411, DARK = 0x3a2417, MID = 0x6d4526, SANDY = 0xa8702f, FAIR = 0xc2a36f, GREY = 0x8d8f92, RED = 0xa8521f;
/** The hair that goes with each skin, the commonest most often. Bleach turns up on anybody, but not often. */
const HAIRC = [[DARK, MID, SANDY, FAIR, FAIR, RED, GREY, BLACK], [BLACK, DARK, DARK, MID, MID, SANDY, FAIR, GREY], [BLACK, BLACK, BLACK, DARK, DARK, MID, GREY], [BLACK, BLACK, BLACK, DARK, DARK, GREY], [BLACK, BLACK, BLACK, DARK, GREY], [BLACK, BLACK, BLACK, BLACK, GREY]];
const PRESS = { buzz: 0.945, ring: 0.93, ponytail: 0.965, bun: 0.965, slick: 0.985 }; // how far down the band comes on each head of hair
const PHONES = [[0x1d2126, 0x2b2f36], [0xe9e4da, 0xb08a5e], [0x1d2126, 0x7a4a2e], [0xb8322c, 0x24262b], [0x35506b, 0xc9b79c]]; // the shells and the cushions
const hexs = (n) => `#${n.toString(16).padStart(6, '0')}`;

export function randomLook(venue, rng) {
  const p = rng.pick, tone = rng.int(SKIN.length), look = { skin: SKIN[tone], hairColor: rng() < 0.03 ? FAIR : p(HAIRC[tone]), build: p(['slim', 'mid', 'mid', 'big']), height: rng.range(0.95, 1.06), hair: p(['short', 'short', 'quiff', 'buzz', 'buzz', 'slick', 'curly', 'ring', 'ring', 'afro', 'ponytail', 'bun']), seed: rng() * 100, shoes: 0x1c1a1a, pants: 0x2b3038 };
  if (rng() < 0.4) look.beard = p(['full', 'full', 'goatee', 'tash']);
  if (rng() < 0.22) look.glasses = p([0x17181b, 0x5a3420, 0xb08a3e]);
  const fab = (kind, args) => { look.fabric = [kind, args]; };
  if (venue === 'office') {
    look.torso = p(['shirt', 'shirt', 'shirt', 'jacket']); look.pants = p([0x2b303a, 0x4a4038, 0x1f2a44, 0x6b6250, 0x3d3f45]); look.shoes = p([0x2a1a12, 0x141416, 0x5b3520]);
    if (look.torso === 'jacket') { look.shirt = p([0x27324a, 0x3a3d42, 0x5a4a3c]); const t = p(['#a3212d', '#d08a2a', '#2f6b4f']); fab('suit', [hexs(look.shirt), hexs(look.shirt), '#f6f6f2', t, t]); } else {
      look.shirt = p([0xffffff, 0xbfd8f2, 0xf2c4cf, 0xd8ecd2, 0xf3e2b0]); look.belt = look.shoes; const r = rng();
      if (r < 0.3) fab('pin', [hexs(look.shirt), '#5a82b8']); else if (r < 0.55) fab('braces', [hexs(look.shirt), p(['#a3212d', '#1c2f55', '#2c2c2c'])]); else fab('oxford', [hexs(look.shirt)]);
      if (r < 0.3 || r > 0.5) look.tie = p([0xa3212d, 0x1c2f55, 0x2f6b4f, 0xd08a2a, 0x5a3a78]);
    }
  } else if (venue === 'bar') {
    look.torso = p(['tee', 'jacket', 'hoodie', 'tee', 'shirt']); look.pants = p([0x2f4567, 0x1e2a3f, 0x23262b, 0x50607a]); look.shoes = p([0x6b4325, 0x18181a, 0xc9c3b5]); look.hair = p(['short', 'long', 'mohawk', 'curly', 'ponytail', 'ring', 'afro', 'buzz']);
    if (look.torso === 'jacket') { look.shirt = 0x1b1a1c; look.rough = 0.36; fab('leather', ['#1d1b1e', p(['#e8d9b0', '#d84a3a', '#8fd0c8'])]); } else if (look.torso === 'tee' || look.torso === 'shirt') { look.torso = 'shirt'; look.untucked = true; const k = p([['#a92b2b', '#191919', '#f1d9a0'], ['#2f5d87', '#16243a', '#e9e2cf'], ['#4b7a3d', '#1d2b1a', '#f0d36b'], ['#c77a2a', '#3a2114', '#fff1cf']]); fab('plaid', k); } else look.shirt = p([0x4b4f57, 0x7a2f3a, 0x2e4c48, 0x8a93a8]);
    look.hat = rng() < 0.4 ? p(['beanie', 'capBack', 'cap']) : null; look.hatColor = p([0x28303a, 0xb0392e, 0xb9a98a, 0x3c5a4a]); if (look.hair === 'mohawk') { look.hat = null; look.hairColor = p([0xff3d8b, 0x37e07c, 0x3cb7ff]); }
  } else if (venue === 'airport') {
    look.torso = p(['hoodie', 'tee', 'puffer', 'jacket', 'shirt']); look.pants = p([0x3b4252, 0x8a7d66, 0x23272f, 0x5a6b84]); look.shoes = p([0xf1f1ee, 0x22252a, 0xd4453a]); look.shirt = p([0x3f7fbf, 0xe2703a, 0x4aa37a, 0xd94f5c, 0x6a5aa8, 0xd9cdb8, 0x8b959f]); const r = rng();
    if (r < 0.2) { look.torso = 'jacket'; look.shirt = 0x18223c; look.hat = 'pilot'; look.hatColor = 0x18223c; look.hair = 'short'; look.pants = 0x18223c; look.shoes = 0x111114; fab('suit', ['#18223c', '#18223c', '#f6f6f2', '#11151f', '#e0b04c']); } else if (r < 0.42) { look.torso = 'tee'; look.short = true; look.shorts = true; look.pants = 0xcdb78d; fab('hawaii', p([['#1f9c94', '#ffd36e', '#ff7a59'], ['#e4572e', '#ffe2b0', '#2aa39a'], ['#2d5fa8', '#ffffff', '#ffcf4d']])); look.hat = 'bucket'; look.hatColor = 0xe8dcc0; } else { look.backpack = rng() < 0.6 ? p([0xd6482f, 0x2b6cb0, 0x6c5a9c, 0x2f8f6b]) : null; look.headphones = rng() < 0.45; }
  } else if (venue === 'stadium') {
    const home = rng() < 0.58; look.torso = 'tee'; look.short = true; look.shorts = rng() < 0.35; look.pants = look.shorts ? 0xe8e4d8 : p([0x2f4567, 0x23262b, 0x8a7d66]); look.shoes = p([0xf1f1ee, 0x22252a, 0xd4453a]);
    const [n, name] = p([[7, 'FLUSH'], [10, 'WIZZ'], [31, 'STREAM'], [9, 'TINKLE'], [46, 'GAPSON'], [12, 'DRIPP'], [88, 'LEEKS'], [23, 'STALL'], [19, 'ZIPP'], [4, 'PORCEL'], [66, 'PUDDLE'], [1, 'BOWLES']]); // a fixed squad, so textures stay bounded
    look.shirt = home ? 0x1b3168 : 0xf1ede2; fab('jersey', home ? ['#1b3168', '#ffd23b', n, name] : ['#f1ede2', '#2a57b8', n, name]);
    if (rng() < 0.45) { look.hat = p(['cap', 'capBack', 'beanie']); look.hatColor = home ? 0x15284f : 0xe4e2da; } look.scarf = !look.hat && rng() < 0.5 ? (home ? [0x15284f, 0xf2b81f] : [0xffffff, 0x2a57b8]) : null;
  } else if (venue === 'casino') {
    look.torso = 'jacket'; look.shoes = 0x0e0e10; const r = rng(); look.hair = p(['slick', 'slick', 'short', 'ring', 'curly', 'ponytail']);
    if (r < 0.4) { look.shirt = 0x1a1a20; look.pants = 0x1a1a20; } else if (r < 0.65) { look.shirt = p([0x7b1f3a, 0x1f5a4f, 0x3d2f6b, 0xd8cdb4]); look.velvet = look.shirt !== 0xd8cdb4; look.pants = look.velvet ? 0x1a1a20 : 0xd8cdb4; } else if (r < 0.85) { look.shirt = 0xcdb88e; look.pants = 0x4a3826; look.hat = 'cowboy'; look.hatColor = p([0xe9dfc8, 0x6b4325, 0x1d1a1a]); look.shoes = 0x6b3a1c; } else { look.shirt = 0x1a1a20; look.pants = 0x1a1a20; look.hat = 'tophat'; look.hatColor = 0x151518; }
    const dark = look.shirt === 0x1a1a20, west = look.hat === 'cowboy'; fab('suit', [hexs(look.shirt), west ? '#4a3826' : dark ? '#0b0b0e' : '#141418', west ? '#7a2f2a' : '#f6f2ea', west ? '#e9c46a' : 'bow', west ? null : dark ? '#b3263a' : '#f6f2ea']);
  } else {
    look.torso = p(['puffer', 'tee', 'shirt']); const c = p([[0xf2f4f6, 0xf0662c], [0xe8762e, 0xffffff], [0x3f6fd1, 0xffffff], [0xf2f4f6, 0x2fb8c9]]); look.shirt = c[0]; look.pants = c[0]; look.shoes = 0x2a3140; look.gloves = 0x2a3140; fab('crew', [hexs(c[0]), hexs(c[1]), p(['07', '12', '31', '88', '42'])]); look.lifePack = rng() < 0.55 ? c[1] : null; look.rough = 0.55;
    if (rng() < 0.45) { look.skin = p([0x62c47a, 0x8f7fe0, 0x5bc0c9]); look.alien = true; look.hair = null; look.beard = null; look.glasses = null; }
  }
  return look;
}

/** The loose cannon: whoever he was, but with his hair on end, nothing covering it, and never so dark that it's lost against the wall. */
const BRIGHT = { [BLACK]: 0xd8d4cc, [DARK]: RED, [MID]: 0xc9893a };
export const agitate = (look) => ({ ...look, hairColor: BRIGHT[look.hairColor] ?? look.hairColor, wild: true, hat: null, headphones: false, glasses: null, hair: look.alien ? null : 'wild' });

/** The silk of the hero's tie: navy, with a broad pale stripe and a fine gold one, running down from his left. It repeats every 13 cm. The right half is its lining, plain navy: with stripes on both sides, the loop under the knot is a tangle from the side. */
let silkTie = null; const club = () => {
  if (silkTie) return silkTie; const K = 3, W = 256 * K, H = 128 * K, px = new Uint8Array(W * H * 4), inks = [[34, 63, 128], [247, 238, 216], [242, 182, 50]]; // navy, with a broad cream stripe and a thin gold one beside it
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = (((127 - (y - 0.638 * (K - 1)) / K - (0.638 * x) / K + 192 + 5.5) % 64) - 5.5) * 0.843, a = clamp((5.5 - Math.abs(v)) * K * 0.8 + 0.5), b = clamp((1.7 - Math.abs(v - 12.6)) * K * 0.8 + 0.5), lined = x >= W / 2; for (let c = 0; c < 3; c++) px[(y * W + x) * 4 + c] = lined ? inks[0][c] * 0.86 : lerp(lerp(inks[0][c], inks[1][c], a), inks[2][c], b); px[(y * W + x) * 4 + 3] = 255; }
  silkTie = new THREE.DataTexture(px, W, H); Object.assign(silkTie, { colorSpace: THREE.SRGBColorSpace, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true }); silkTie.userData.shared = true; return silkTie;
};

const FURY = new THREE.Color(0xe0371c);
const PLAYER = 0xffca10; // comes out as the sign's yellow under these lamps

// --------------------------------------------------------------------- rig
const JOINTS = ['hipX', 'hipY', 'hipZ', 'hipRX', 'hipRY', 'hipRZ', 'spX', 'spY', 'spZ', 'hdX', 'hdY', 'hdZ', 'lsX', 'lsY', 'lsZ', 'lE', 'rsX', 'rsY', 'rsZ', 'rE', 'lwX', 'lwY', 'lwZ', 'rwX', 'rwY', 'rwZ', 'hop', 'sq'];
// feet: x, z on the floor, lift, pitch (heel up +), yaw (toes out), knee splay
const FOOT = ['x', 'z', 'y', 'p', 'r', 'k'];
const STILL = new THREE.Quaternion(), X_AXIS = new THREE.Vector3(1, 0, 0), Y_AXIS = new THREE.Vector3(0, 1, 0);
const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), vx = new THREE.Vector3(), vy = new THREE.Vector3(), vz = new THREE.Vector3(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), palmTilt = new THREE.Euler(), m0 = new THREE.Matrix4();
const wrap = (a) => Math.atan2(sin(a), cos(a));
const pulse = (x, a, b, c, d) => smooth(a, b, x) * (1 - smooth(c, d, x));
// Every joint is on a spring, so a pose lands with a little overshoot and then settles. Each part of the body keeps
// its own time, which is what reads as weight: the hips lead, the chest follows, the head and arms trail, the elbows
// trail further. For each joint: how quick it is against the pose's own pace, and how damped (1 would never overshoot).
const SPRING = JOINTS.map((q) => (q === 'hop' ? null : q === 'sq' ? [0, 0.42] : q.startsWith('hip') ? [1.15, 0.9] : q.startsWith('sp') ? [1, 0.74] : q.startsWith('hd') ? [0.85, 0.62] : q.endsWith('E') ? [0.72, 0.52] : q[1] === 'w' ? [0.8, 0.6] : [0.9, 0.62]));
/** One step of a damped spring, `x` and its speed `v` held in `s`. Solved exactly, so it holds at any frame rate. */
const spring = (s, to, w, z, dt) => {
  const x = s.x - to, wd = w * Math.sqrt(1 - z * z), e = Math.exp(-z * w * dt), c = cos(wd * dt), n = sin(wd * dt), b = (s.v + z * w * x) / wd;
  s.x = to + e * (x * c + b * n); s.v = e * (s.v * c - (z * w * b + wd * x) * n);
};
// Keep the palms parallel at impact. Solve the last shoulder angle for
// the distance left to cover, including the extra width of a padded coat.
function clap(p, width, left, right, lift) {
  const size = (width - 0.174) / 0.098, fore = 0.205;
  for (const a of ['l', 'r']) {
    const s = a === 'l' ? -1 : 1, apart = s < 0 ? left : right;
    const bend = -1.45 + 0.29 * size - 0.16 * apart, yaw = -0.91 + 0.66 * apart;
    const dx = 0.0434 + 0.155 * apart - width + fore * sin(bend) * sin(yaw);
    p[a + 'E'] = bend;
    p[a + 'sX'] = -0.77 - 0.49 * size + (0.17 + 0.19 * size) * apart + lift;
    p[a + 'sY'] = s * yaw;
    p[a + 'sZ'] = s * Math.asin(clamp(dx / ((RIG.upper + fore * cos(bend)) * cos(yaw)), -1, 1));
  }
}

// A loose fold. Put one forearm under the other, with the wrists turned
// towards the opposite sleeve. A broad chest pushes the elbows out.
function fold(p, width) {
  const b = clamp((width - 0.174) / 0.083);
  p.rsX = -1.26 - 0.51 * b; p.rsY = -1.25 + 0.08 * b; p.rsZ = -0.60 - 0.35 * b; p.rE = -1.17 + 0.18 * b;
  p.rwX = -0.51 - 0.04 * b; p.rwY = 0.42 + 0.13 * b; p.rwZ = -0.31 + 0.09 * b;
  p.lsX = -2.54 - 0.03 * b; p.lsY = 1.425 + 0.03 * b; p.lsZ = 1.31 - 0.12 * b; p.lE = -1.48 - 0.02 * b;
  p.lwX = 1.37 + 0.61 * b; p.lwY = -1.33 + 0.02 * b; p.lwZ = 1.61 + 0.63 * b;
}
// The same for a smoker's arm: shoulder, elbow and wrist while he holds it by his side, clear of any divider there, and with the end of it between his lips.
const SMOKE = { slim: [[-0.09, 0.56, 0.61, -1.91, 0.12, 0.33, 0], [-1.43, -0.79, 0.65, -1.71, -0.08, 1.38, 0.06]], mid: [[-0.02, 0.55, 0.52, -1.99, 0.12, 0.31, 0], [-1.49, -0.83, 0.52, -1.67, -0.09, 1.37, 0.07]], big: [[0.08, 0.5, 0.36, -2.11, 0.13, 0.26, 0], [-1.71, -0.86, 0.22, -1.56, -0.1, 1.37, 0.06]] };
// And for somebody scratching the back of his head, or his seat.
const ITCH = { slim: [[-2.33, -0.69, 1.28, -1.77, -0.06, 0.57, -0.13], [1.1, -0.83, 0.51, -0.98, 0.02, 1.4, -0.06]], mid: [[-2.38, -0.78, 1.23, -1.73, -0.04, 0.56, -0.12], [1.03, -0.86, 0.42, -0.94, 0, 1.39, -0.04]], big: [[-2.43, -0.91, 1.16, -1.69, -0.03, 0.54, -0.08], [0.85, -0.82, 0.17, -0.8, 0.04, 1.37, -0.1]] };
const ARM = ['sX', 'sY', 'sZ', 'E', 'wX', 'wY', 'wZ'], CROPPED = ['short', 'quiff', 'buzz', 'slick', 'curly', 'ring'];
/** Moves arm `a` ('l' or 'r') of pose `p` a part `k` of the way to `to`, which is written for the right one. */
const reach = (p, a, to, k) => ARM.forEach((n, i) => { p[a + n] = lerp(p[a + n], to[i] * (a === 'l' && (i === 1 || i === 2 || i > 4) ? -1 : 1), k); });
/** The hero at a urinal: one hand over the other, low in front of him. And one of them with its thumb up, where you can see it past his elbow. */
const HOLD = [[0.158, -1.283, 0.574, -0.791, 0.039, 0.182, -0.278], [-0.183, -1.296, 0.268, -0.65, 0.062, 0.184, -0.245]], THUMBS_UP = [-0.195, 0.12, 0.205, -1.874, 0.138, 0.115, -0.073];
/** His other hand on his hip, and an arm that hangs, with the back of its hand to the front. */
const AKIMBO = [1.148, -0.563, 1.026, -1.59, -0.427, -0.736, -0.64], LOOSE = [0.06, 0, 0.16, -0.28, 0, -0.9, 0];
const plus = (a, b, k = 1) => a.map((q, i) => q + b[i] * k), dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], norm = (a) => { const l = Math.sqrt(dot3(a, a)) || 1; return a.map((q) => q / l); }, cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** The right arm that has his fist just off his head, which is around `C`, where it hides his `lips` from an `eye`, with its thumb towards them. All as his chest sees it. His elbow goes out in front, and his shoulder up with his arm. */
const fistTo = (C, lips, eye) => {
  const A = RIG.upper, B = 0.205 + 0.072, OFF = 0.047, out = norm(plus(lips, C, -1)); let to = norm(plus(eye, lips, -1)); to = norm(plus(to, out, max(0, 0.3 - dot3(to, out)))); // from behind him there's nothing to hide, and it stays in front
  const b = dot3(to, out) * PLAYER_HEAD, T = plus(lips, to, Math.sqrt(b * b + OFF * (2 * PLAYER_HEAD + OFF)) - b); let S = [0.2, 0.385, 0], X, Y, Z, E, el;
  for (let n = 0; n < 5; n++) {
    const to = plus(T, S, -1), D = min(Math.sqrt(dot3(to, to)), A + B - 0.004), u = norm(to), a = (A * A + D * D - B * B) / (2 * D), p = norm(plus([0, 0, 1], u, -u[2])); el = plus(plus(S, u, a), p, Math.sqrt(max(0, A * A - a * a)));
    const U = norm(plus(el, S, -1)), F = norm(plus(T, el, -1)); E = -Math.acos(clamp(dot3(U, F), -1, 1)); X = norm(cross3(F, U)); Y = U.map((q) => -q); Z = cross3(X, Y); const k = smooth(-0.15, 0.95, U[1]); S = [HERO_W - 0.034 * k, RIG.shY + 0.042 * k, 0];
  }
  const t = plus(lips, T, -1), down = norm(plus(el, T, -1)); return [Math.atan2(-Z[1], Z[2]), Math.asin(clamp(Z[0], -1, 1)), Math.atan2(-Y[0], X[0]), E, 0, Math.atan2(dot3(t, X), dot3(t, cross3(X, down))), 0];
};
const HERO_GAIT = { bounce: 1, roll: 1, swing: 1, loose: 0, wide: 0, stoop: 0 }, HERO_STAND = { wide: 0.155, out: 0.28, hip: 0, slouch: 0, chin: 0 };
const S = { x: 0, v: 0 }, WRISTS = [['L', 'lsX', 'lE', 'lwX', 'lwY', 'lwZ'], ['R', 'rsX', 'rE', 'rwX', 'rwY', 'rwZ']], OPEN = ['cheer', 'facepalm', 'yikes'];
const KICK = { stare: { sq: 1.1, lurch: -1.3 }, sorry: { sq: 1, lurch: -1.1 }, yikes: { sq: 2 }, shame: { sq: -1.5, lurch: 1.2 }, facepalm: { sq: -1.1 }, cough: { sq: 0.9, lurch: -0.8 }, zip: { sq: -0.6 }, cheer: { sq: -0.8 } };

// Roughly where a man's clothes are. three.js would work it out from every point of them, and only to decide what to draw first.
const ABOUT = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.35);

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
    const N = () => new THREE.Bone(), w = this.player ? HERO_W : shoulderX(this.look.torso, this.look.build);
    this.hips = N(); this.spine = N(); this.head = N();
    this.hips.position.y = RIG.hip; this.spine.position.y = RIG.spine; this.head.position.y = RIG.head; this.root.add(this.hips); this.hips.add(this.spine); this.spine.add(this.head);
    const side = (s) => {
      const sh = N(), el = N(), hp = N(), kn = N(), ft = N(), toe = N();
      sh.position.set(s * w, RIG.shY, 0); sh.rotation.z = s * RIG.arm; el.position.y = -RIG.upper; sh.add(el); this.spine.add(sh);
      hp.position.set(s * RIG.hipX, RIG.hipY, 0); hp.rotation.z = s * RIG.leg; kn.position.y = -RIG.thigh; ft.position.y = -RIG.shin; hp.add(kn); kn.add(ft); this.hips.add(hp); ft.rotation.z = -s * RIG.leg; toe.position.set(0, -RIG.ankle, BALL); ft.add(toe);
      return { s, sh, el, hp, kn, ft, toe, target: new THREE.Vector3() };
    };
    this.L = side(-1); this.R = side(1); const { L, R } = this;
    this.folds = []; if (this.player) for (const A of [L, R]) for (let i = 1; i <= FOLDS; i++) { const n = N(); n.position.copy(A.el.position); A.sh.add(n); this.folds.push({ n, el: A.el, k: i / (FOLDS + 1) }); }
    this.cuffs = []; if (this.player) for (const A of [L, R]) for (const [k, up] of CUFFS) { const n = N(); n.position.y = up - 0.205; A.el.add(n); this.cuffs.push({ n, A, k }); }
    this.root.updateMatrixWorld(true); this.skeleton = new THREE.Skeleton([this.hips, this.spine, L.sh, L.el, R.sh, R.el, L.hp, L.kn, L.ft, R.hp, R.kn, R.ft, L.toe, R.toe, ...this.folds.map((f) => f.n), ...this.cuffs.map((c) => c.n)]);
    L.ft.rotation.z = R.ft.rotation.z = 0;
  }
  mat(o) { const m = clothMaterial({ ...o, ghost: this.ghost }); this.mats.push(m); return m; }
  add(parent, geo, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; }
  wear(geo, mat, bones = this.skeleton) { const m = new THREE.SkinnedMesh(geo, mat); if (!this.ghost) m.boundingSphere = ABOUT; this.root.add(m); m.bind(bones, new THREE.Matrix4()); return m; }

  buildPerson(k) {
    // A broad face on the stockier builds and a longer one on the lanky ones.
    const one = this.one = k.face ? { ...faceOf(k), ...k.face } : faceOf(k), [w, h] = one.size, width = (1.21 + (BUILD[k.build][0] - 1) * 0.48) * w;
    this.spine.scale.set(one.girth, 1, one.girth); this.head.scale.set(width / one.girth, (k.build === 'slim' ? 1.22 : 1.14) * h, 1.15 / one.girth); // some are broader in the chest than others
    const skin = this.mat({ color: k.skin, rough: 0.56, soft: SKIN_GLOW }); if (k.wild && !k.alien) { this.flush = skin.color; this.skinTone = skin.color.clone(); }
    const cut = cutOf(k), [kind] = cut.split('+'), css = hexs(k.shirt ?? 0xffffff), [f, args] = k.fabric ?? [k.torso === 'hoodie' ? 'hoodie' : 'plain', [css]], map = kind === 'jumper' || (kind === 'tee' && !k.fabric) ? null : fabric(`${f}-${args.join()}`, FABRIC[f](args), f === 'plain' || f === 'hoodie' ? 0.25 : 1);
    const top = this.mat({ color: map ? 0xffffff : k.shirt, rough: k.rough ?? 0.85, map, tint: true, weave: !k.rough && kind !== 'puffer', pile: !!k.velvet, sleeves: true, folds: { map: topFolds(kind === 'shirt' || kind === 'puffer' ? kind : 'loose'), at: [0.25, 0.78, FOLD[kind], Math.floor(this.seed / 5) % 2 ? 1 : -1] } });
    const denim = DENIM.has(k.pants) && !k.shorts && kind !== 'suit' && kind !== 'shirt', pressed = kind === 'suit' || kind === 'shirt', crew = !!k.gloves, cloth = crew ? fabric(`legs-${args.slice(0, 2).join()}`, crewLegs(args), 0.75) : denim ? fabric(`jeans-${k.pants}`, jeans(k.pants), 0.75) : fabric(pressed ? 'slacks' : 'chinos', trouserSeams(pressed), 0.75);
    const pants = this.mat({ color: denim || crew ? 0xffffff : k.pants, rough: crew ? 0.7 : 0.88, tint: true, map: cloth, weave: !crew, folds: { map: legFolds(pressed ? 'pressed' : denim ? 'jeans' : 'loose', Math.floor(this.seed) % 3), at: [0.365, 0.87, denim ? 1.05 : crew ? 0.75 : 0.95, Math.floor(this.seed / 3) % 2 ? 1 : -1] } });
    this.wear(topGeo(cut, k.build), top); this.wear(trousersGeo(k.build, !!k.shorts, kind === 'shirt', kind !== 'shirt' && kind !== 'suit'), pants);
    if (k.short) this.wear(bareArmsGeo(shoulderX(k.torso, k.build)), skin);
    if (k.shorts) {
      this.wear(bareLegsGeo(), skin);
      const sock = this.mat({ color: 0xfffaf2, tint: true }); for (const A of [this.L, this.R]) this.add(A.kn, sockGeo(), sock);
    }
    if (k.tie) this.add(this.spine, tieGeo(k.build), this.mat({ color: k.tie, rough: 0.5, tint: true }));
    if (kind === 'shirt') { this.add(this.hips, beltGeo(k.build), this.mat({ color: k.belt ?? 0x3a2417, rough: 0.42, tint: true }), 0, RIG.spine, 0); this.add(this.hips, buckleGeo(k.build), this.mat({ color: 0xd9b25a, rough: 0.28, metal: 0.85 }), 0, RIG.spine, 0); }
    const shod = shoesOf(k), [leather, trim, rubber] = shoeColors(shod, k); this.roll = rollOf(shod, RIG.ankle); const polish = { oxford: 0.27, western: 0.34, boot: 0.44, moon: 0.5 }[shod] ?? 0.72;
    const shoes = [['upper', { color: leather, rough: polish }], ['trim', { color: trim, rough: shod === 'moon' || shod === 'sandal' ? 0.55 : 0.85 }], ['sole', { color: rubber, rough: 0.72 }], ...(shod === 'sandal' ? [['buckle', { color: 0xd9b25a, rough: 0.3, metal: 0.8 }]] : [])].map(([part, o]) => [pairGeo(shod, part), this.mat({ ...o, tint: true })]); for (const [geo, mat] of shoes) this.wear(geo, mat);
    for (const A of [this.L, this.R]) {
      A.hand = this.add(A.el, handGeo(k.applaud), k.gloves ? this.mat({ color: k.gloves, rough: 0.6 }) : skin, 0, -0.205, 0); A.hand.scale.set(-A.s * 1.3, 1.22, 1.28); // thumbs forward, fingers curl inwards
    }
    const inHair = new THREE.Color(k.hair && k.hair !== 'mohawk' ? k.hairColor : 0x3a2417).multiplyScalar(0.62), face = this.mat({ color: k.skin, rough: 0.56, tint: true, soft: SKIN_GLOW, years: { much: new THREE.Vector4(one.old, one.freckles, one.shave * (k.skin >> 16 > 0x80 ? 1 : 0.6), 0), stubble: inHair.lerp(skin.color, 0.12) } }); face.color = skin.color; // one colour between them, so a flush reaches both
    this.add(this.head, headGeo(one), face); this.add(this.spine, neckGeo(k.build), skin);
    if (k.hair) { const hair = k.hat && ['afro', 'mohawk', 'bun', 'quiff'].includes(k.hair) ? 'short' : k.hair; const mane = this.mat({ color: k.hairColor, rough: 0.6, tint: true, hair: { curly: 0.07, afro: 0.04, wild: 0.08, slick: 0.2 }[hair] ?? 0.12, scalp: skin.color, most: 1, frizz: hair === 'afro' });
      const at = tieAt(k.hat, UNDER[k.hat]); this.add(this.head, hairGeo(hair, UNDER[k.hat], at), mane);
      if (hair === 'ponytail') {
        const n = new THREE.Group(); n.position.set(...at); this.head.add(n); this.add(n, tailGeo(at), mane).position.set(...at).negate();
        const band = this.mat({ color: [0xb5392f, 0x1d2126, 0x2f5fa8, 0x23262b][Math.floor(this.seed) % 4], rough: 0.8 }); for (const [y, z, tip] of [[-0.0085, -0.0165, -0.78], [-0.0145, -0.021, -0.98]]) this.add(n, cached('hair-band', () => new THREE.TorusGeometry(0.0205, 0.0052, 8, 22)), band, 0, y, z).rotation.x = tip; // twice round and tight
        this.swings.push({ n, x: { x: 0, v: 0 }, z: { x: 0, v: 0 }, k: 7, turn: 0.13, w: 13, lo: -0.08, hi: 1.15, hang: 1 });
      }
      if (k.beard) this.add(this.head, onJaw(`beard-${k.beard}`, beardGeo(k.beard), one), hair === 'long' ? this.mat({ color: k.hairColor, rough: 0.6, tint: true, hair: 0.09, scalp: skin.color }) : mane); }
    if (k.hat) {
      const on = new THREE.Group(); on.position.set(0, 0.026, -0.004); on.rotation.x = -0.09; this.head.add(on);
      const silk = k.hat === 'tophat', soft = k.hat !== 'tophat' && k.hat !== 'cowboy'; this.add(on, hatGeo(k.hat), this.mat({ color: k.hat === 'pilot' ? 0xd2d1cc : k.hatColor, tint: true, rough: silk ? 0.3 : 0.9, weave: soft }));
      if (silk) this.add(on, trimGeo('tophat'), this.mat({ color: 0xb3263a, rough: 0.42, tint: true })); if (k.hat === 'cowboy') this.add(on, trimGeo('cowboy'), this.mat({ color: 0xffffff, rough: 0.45, tint: true }));
      if (k.hat === 'pilot') { this.add(on, trimGeo('pilot'), this.mat({ color: 0x15171f, rough: 0.2, tint: true })); this.add(on, trimGeo('gold'), this.mat({ color: 0xe8b040, rough: 0.3, metal: 0.7 })); }
      if (k.hat === 'cap' || k.hat === 'capBack') { const lum = new THREE.Color(k.hatColor).getHSL({}).l, badge = std(0xffffff, 0.85, 0, { map: badgeTexture(lum > 0.45 ? '#1c2a4a' : hexs(k.hatColor), lum > 0.45 ? '#ffffff' : '#fff1d6'), transparent: true, alphaTest: 0.4 }); this.mats.push(badge); this.add(on, capBadge(k.hat === 'capBack'), badge).userData.noShadow = true; }
    }
    if (k.glasses) {
      const kind = k.glasses === 0xb08a3e ? 'wire' : 'thick', lens = new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 0.05, envMapIntensity: 1.6, ...ADD }); this.mats.push(lens); // glass this thin is nothing but what it reflects
      this.add(this.head, specsGeo(kind, 'frame'), this.mat({ color: k.glasses, rough: kind === 'wire' ? 0.3 : 0.22, metal: kind === 'wire' ? 0.75 : 0, tint: true })); this.add(this.head, specsGeo(kind, 'lens'), lens).userData.noShadow = true;
    }
    if (k.headphones) { const k0 = k.hair, [shell, pad] = PHONES[Math.floor((k.seed ?? 0) * 7) % PHONES.length]; for (const [part, o] of [['shell', { color: shell, rough: 0.42 }], ['pad', { color: pad, rough: 0.68 }], ['metal', { color: 0xc4cad2, rough: 0.28, metal: 0.85 }]]) { const on = this.add(this.head, phonesGeo(part), this.mat({ ...o, tint: true })), k = PRESS[k0] ?? 1; on.scale.y = k; on.position.y = 0.153 * (1 - k); } }
    // The straps are fast to him, but the pack itself rides up and down a little.
    const pack = k.backpack ? ['backpack', { body: { color: k.backpack, rough: 0.8, weave: true }, trim: { color: 0x283144, rough: 0.8 }, metal: { color: 0xc9ced8, rough: 0.32, metal: 0.8 }, patch: { color: 0xd9a05a, rough: 0.7 }, tag: { color: 0xfaf8f2, rough: 0.6 } }]
      : k.lifePack ? ['lifePack', { body: { color: 0xe9eef3, rough: 0.36 }, accent: { color: k.lifePack === 0xffffff ? 0x344260 : k.lifePack, rough: 0.42 }, dark: { color: 0x232b3d, rough: 0.6 }, metal: { color: 0xc4cad4, rough: 0.3, metal: 0.8 } }] : null;
    if (pack) {
      const on = this.pack = new THREE.Group(), [name, colors] = pack, mats = {}; this.spine.add(on); for (const [part, o] of Object.entries(colors)) this.add(on, packGeo(name, part, cut, k.build), mats[part] = this.mat({ ...o, tint: true })); mats.trim ??= mats.dark;
      for (const [part, as] of Object.entries(FAST)) if (mats[as] && (part !== 'rings' || k.lifePack) && (part !== 'pads' || k.backpack)) this.add(this.spine, packGeo(name, part, cut, k.build), mats[as]);
      if (k.lifePack) { const lamp = glow(0x5ceaff, 2.1); this.mats.push(lamp); this.add(on, packGeo('lifePack', 'lamp', cut, k.build), lamp); }
    }
    if (k.scarf) { // both ends down his front: behind, one would hang over his name and number
      const wool = this.mat({ color: 0xffffff, rough: 0.95, tint: true, weave: true }); this.add(this.spine, scarfGeo(...k.scarf), wool, 0, k.hair === 'afro' ? -0.012 : 0); // lower under a big head of hair, or white wool shows between the curls
      for (const [x, n, way] of [[0.063, 5, 1], [-0.061, 4, 1]]) { const top = new THREE.Group(); top.position.set(x, HANG, way * OUT - 0.005); this.spine.add(top); this.add(top, scarfEnd(...k.scarf, n, way, x, cut, k.build), wool); this.swings.push({ n: top, x: { x: 0, v: 0 }, z: { x: 0, v: 0 }, k: 5, turn: 0.05, w: 12, lo: way > 0 ? -1.1 : -0.02, hi: way > 0 ? 0.02 : 1.1, hang: 0.4 }); }
    }
    if (k.alien) { const g = this.mat({ color: 0xffe14f, rough: 0.3 }); this.ants = [-1, 1].map((s) => { const n = new THREE.Group(); n.position.set(s * 0.055, 0.33, 0); n.rotation.z = -s * 0.35; this.head.add(n); this.add(n, cached('ant', () => new THREE.CylinderGeometry(0.009, 0.014, 0.17, 10)), skin, 0, 0.085, 0); this.add(n, cached('antb', () => new THREE.SphereGeometry(0.03, 16, 12)), g, 0, 0.18, 0); return { n, s }; }); }

    // face
    const brow = this.mat({ color: new THREE.Color(k.hair && k.hair !== 'mohawk' ? k.hairColor : 0x392335).multiplyScalar(0.58), rough: 0.6, tint: true, hair: 0.08, scalp: skin.color });
    this.eyes = []; this.brows = [];
    for (const s of [-1, 1]) {
      const e = new THREE.Group(), E = one.eye; e.position.set(s * (0.063 + E.gap), 0.195 + E.up, 0.131); e.rotation.set(0, s * 0.33, s * E.tilt, 'YXZ'); e.scale.set(1.11 * E.size, 1.26 * E.size * E.tall, 0.72); this.head.add(e);
      const material = eyeMaterial(skin.color, s, E.iris);
      this.mats.push(material);
      const eye = this.add(e, cached('eye', () => new THREE.SphereGeometry(0.04, fewer(28), fewer(20))), material);
      eye.userData.noShadow = true;
      this.eyes.push({ gaze: material.userData.gaze, s });
      const b = this.add(this.head, browGeo(), brow, s * 0.064); sitBrow(b, 0.258);
      b.scale.set(s * one.brow.long, one.brow.thick, 0.6 + 0.4 * one.brow.thick); b.rotation.y = s * 0.48; b.userData.noShadow = true; this.brows.push({ b, s });
    }
    this.mouth = this.add(this.head, mouthGeo(one), npcMouth()); this.mouth.userData.noShadow = true; this.mats.push(this.mouth.material);
  }

  buildPlayer() {
    this.headLift = 0; const pair = () => ({ value: [new THREE.Vector3(), new THREE.Vector3()] }); this.join = { uSpine: { value: new THREE.Matrix4() }, uChest: { value: new THREE.Matrix4() }, uJoint: pair(), uLimb: pair() };
    this.roll = rollOf('hero', RIG.ankle); const y = this.mat({ color: PLAYER, rough: 0.43, coat: 0.38, tint: !this.ghost, soft: VINYL_GLOW, join: this.join, dusk: true }); this.skinMat = y;
    const of = (o) => (this.ghost ? y : this.mat({ tint: true, ...o })), leather = of({ color: 0x24407a, rough: 0.3 }), rubber = of({ color: 0xf3ead6, rough: 0.7 });
    const parts = [this.wear(heroGeo(), y), this.wear(heroArms(), y)];
    if (!this.ghost) { const shape = new THREE.MeshBasicMaterial({ colorWrite: false }); shape.onBeforeCompile = (s) => melt(s, this.join); this.mats.push(shape); this.root.userData.melted = { parts, shape }; } // for when he's drawn only for how far off he is
    for (const [part, mat] of [['upper', leather], ['trim', rubber], ['sole', rubber]]) this.wear(pairGeo('hero', part), mat);
    for (const A of [this.L, this.R]) { A.hand = this.add(A.el, heroHand(), y, 0, -0.205, 0); A.hand.scale.x = A.s; }
    if (!this.ghost) {
      this.add(this.spine, heroCollar(), this.mat({ color: 0xfbf8f0, rough: 0.7, tint: true }));
      const links = [this.spine]; for (const [i, at] of TIE.entries()) { const n = new THREE.Bone(); n.position.set(...at); links[i].add(n); links.push(n); this.swings.push({ n, x: { x: 0, v: 0 }, z: { x: 0, v: 0 }, k: [4, 2.6, 2.2][i], turn: [0.08, 0.05, 0.05][i], w: [11, 9.5, 8.5][i], lo: [0.006, -0.01, -0.015][i], hi: [1, 0.5, 0.45][i], hang: i ? 0.05 : 0.6, twist: [[0, 0.55], [0.55, 0.85], [0.85, 1]][i], clear: [0.24, -0.1, -0.06][i], reach: [0.4, 0.2, 0.16][i] }); }
      this.root.updateMatrixWorld(true); this.tie = this.wear(heroTie(), this.mat({ map: club(), rough: 0.46, tint: true }), new THREE.Skeleton(links));
    }
    this.flushed = { value: 0 }; this.headMat = this.ghost ? y : this.mat({ color: PLAYER, rough: 0.4, coat: 0.48, soft: VINYL_GLOW, heat: this.flushed, dusk: true });
    this.ball = this.add(this.head, cached('p-head', () => new THREE.SphereGeometry(PLAYER_HEAD, 48, 32)), this.headMat, 0, PLAYER_HEAD + 0.005, 0);
    if (this.ghost) { // depth first, so you see one clean silhouette instead of its insides, and no contact shading, as he isn't there
      const pre = new THREE.MeshBasicMaterial({ ...OVER, depthWrite: true, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor }); pre.onBeforeCompile = (s) => melt(s, this.join); this.mats.push(pre); const own = []; this.root.traverse((o) => { if (o.isMesh) own.push(o); }); for (const o of own) { const c = o.isSkinnedMesh ? this.wear(o.geometry, pre) : this.add(o === this.ball ? o : o.parent, o.geometry, pre); if (!o.isSkinnedMesh && o !== this.ball) { c.position.copy(o.position); c.scale.copy(o.scale); } c.renderOrder = 7; }
      this.root.traverse((o) => { if (o.isMesh && o.material === y) o.renderOrder = 8; o.userData.noShadow = true; });
    }
    if (!this.ghost) { this.hero = this.add(this.ball, patch('hero-face', (x, yy, z) => hypot(x, yy, z) - PLAYER_HEAD, 0.178, 0.141, 0, 36, 30), heroFace()); this.hero.userData.noShadow = true; this.mats.push(this.hero.material); }
  }
  setGhost(k) { this.ghostK = k; this.skinMat.opacity = k; this.root.visible = k > 0.01; }

  /** Puts a prop in a hand. */
  hold(kind, side = 'R') {
    const h = this[side].hand, m = h.scale.x < 0 ? -1 : 1, g = new THREE.Group(); g.scale.x = m; h.add(g); // undo the hand's mirroring
    if (kind === 'cigar') {
      const b = std(0xffffff, 0.75), e = glow(0xff5a1c, 4), c = new THREE.Group(); b.vertexColors = true; g.add(c); c.add(new THREE.Mesh(cigarGeo(), b), this.tip = new THREE.Mesh(emberGeo(), e)); this.mats.push(b, e);
      const G = this.mouth.geometry; G.computeBoundingBox(); const { min: a, max: z } = G.boundingBox; this.cigar = { c, ember: e, lips: new THREE.Vector3((side === 'R' ? 1 : -1) * 0.02, (a.y + z.y) / 2, z.z - 0.004) }; this.aim();
    }
  }
  /** Stood up in his fist while he holds it by his side. On its way to his mouth it slides through his fingers, to run from the corner of his lips out between them. */
  aim() {
    const { c, ember, lips } = this.cigar, drag = this.drag ?? 0, K = smooth(0.3, 0.92, drag); let far = 0.048; c.quaternion.setFromAxisAngle(X_AXIS, 1.2); ember.color.setHex(0xff5a1c).multiplyScalar(3.2 + 5 * drag * drag); // it burns brighter as he draws on it
    if (K > 0) { this.head.updateWorldMatrix(true, false); c.parent.updateWorldMatrix(true, false); this.head.localToWorld(v0.copy(lips)); c.parent.worldToLocal(v0); v1.set(0.006, -0.088, 0.006).sub(v0); far = lerp(far, 0.062 - v1.length(), K); c.quaternion.slerp(q1.setFromUnitVectors(Y_AXIS, v1.normalize()), K); }
    c.position.set(0.006 * K, lerp(-0.1075, -0.088, K), 0.006).addScaledVector(v1.copy(Y_AXIS).applyQuaternion(c.quaternion), far); // whichever way it points, it goes through his fingers
  }

  // ---------------------------------------------------------------- motion
  /** Leans the whole man in a swaying room, whichever way he faces. */
  leanBy(a) { this.root.rotation.order = 'ZYX'; this.root.rotation.z = a; }
  place(p, yaw = 0) { this.root.position.copy(p); this.root.position.y = 0; this.root.rotation.y = yaw; this.yawV = 0; this.anchor = null; return this; }
  set(state) { if (this.state !== state) { this.state = state; this.stateT = 0; if (state === 'dance') this.dancePhase = 0; if (state === 'clap') this.claps = 0; const k = KICK[state]; if (k) { this.v.sq += k.sq ?? 0; this.lurch.v += k.lurch ?? 0; } } return this; }
  nod() { this.nodT = 0; }

  /** A walk he could take from here. `due` is one he'll set off on in `wait` seconds, for anybody who needs to know where he'll be. */
  way(points, speed = 1.6, endYaw = null) { return new Walk(this.root, points, speed, endYaw, this.size, this.urgent); }
  expect(wait, ...way) { this.due = { at: this.t + wait, path: this.way(...way) }; }
  /** Where he'll be `t` seconds from now. */
  ahead(t) { const { path, due } = this; return path ? path.ahead(t) : due && this.t + t > due.at ? due.path.ahead(this.t + t - due.at) : this.root.position; }
  /** Walks through points; resolves on arrival. */
  walk(points, speed = 1.6, endYaw = null) {
    this.path = this.way(points, speed, endYaw);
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
        const hard = this.path.skid * 3.7; // how hard he braked: he rocks forward on his toes as it lets go of him
        this.lurch.v += (0.7 + 0.27 * this.speed) * (1 + 0.9 * hard);
        this.v.sq -= (0.5 + 0.16 * this.speed) * (1 - 0.5 * hard);
        this.stop();
        arrive?.();
      }
    } else if (this.yawTarget != null) r.rotation.y += wrap(this.yawTarget - yaw0) * (1 - Math.exp(-9 * dt));
    if (dt > 0) this.yawV = damp(this.yawV, wrap(r.rotation.y - yaw0) / dt, 12, dt);
    this.pose(dt); if (!this.ghost) this.face(dt);
  }

  pose(dt) {
    const p = Object.fromEntries(JOINTS.map((k) => [k, 0])), t = this.t, s = this.seed, st = this.stateT, F = [-1, 1].map((q) => ({ x: q * 0.105, z: 0, y: 0, p: 0, r: q * 0.14, k: q * 0.14 })), [lf, rf] = F;
    let striking = 0, fanL = 0, fanR = 0; const flat = OPEN.includes(this.state) ? 1 : 0, grip = { L: [flat, 0], R: [flat, 0] }; // how open each of the hero's hands is, and how much of a thumb is up
    const breathe = sin(t * 1.7 + s), br = breathe * 0.014; // breathing in: the chest comes up and the shoulders with it, and the head stays level
    const add = { hipX: 0, spX: 0, spY: 0, hdX: 0, hdY: 0, hdZ: 0, lE: 0, rE: 0 }; // shivers and nods: too quick for a spring to carry, so they go straight on
    p.lsZ = -0.12 - br; p.rsZ = 0.12 + br; p.lE = p.rE = -0.22; if (this.player) { p.lwY = 0.85; p.rwY = -0.85; } p.spX = -breathe * 0.016; p.hdX = breathe * 0.01; p.hipY = -0.008; p.sq = breathe * 0.004;
    let k = 12, fk = 11;
    const hands = (a = 1) => {
      if (this.player) {
        // One palm wraps over the knuckles of the other. Pitch both shoulders
        // together so the fingers stay in contact as he raises his hands.
        const lift = (1 - a) * 0.24 + br;
        p.lsX = -0.159 + lift; p.lsY = 0.953; p.lsZ = -0.155; p.lE = -0.986;
        p.rsX = -0.217 + lift; p.rsY = -0.939; p.rsZ = 0.101; p.rE = -0.925;
        p.lwX = -0.33; p.lwY = -0.135; p.lwZ = 0.482;
        p.rwX = -0.218; p.rwY = 0.141; p.rwZ = -0.118;
      } else {
        p.lsX = p.rsX = -0.3 * a; p.lsY = 1.04; p.rsY = -1.04;
        p.lsZ = -0.13 - br; p.rsZ = 0.13 + br; p.lE = p.rE = -1.2 * a;
      }
    };
    const wide = (w, out = 0.28) => { lf.x = -w; rf.x = w; lf.r = -out; rf.r = out; lf.k = -out; rf.k = out; };
    // How this one stands: feet close or planted, square on or with his weight on one hip and the other foot let out in front.
    const stood = () => { const P = this.one?.stand ?? HERO_STAND, h = P.hip, a = abs(h), free = h > 0 ? lf : rf, q = h > 0 ? -1 : 1; wide(P.wide, P.out); if (a) { free.z = 0.05 * a; free.r += q * 0.26 * a; free.k += q * 0.2 * a; } p.hipX += 0.034 * h; p.hipRZ -= 0.055 * h; p.hipY -= 0.006 * a; p.spZ += 0.085 * h; p.hdZ -= 0.04 * h; p.spX += P.slouch; p.hdX -= 0.7 * P.slouch - P.chin; };
    switch (this.state) {
      case 'walk': {
        if (!this.gait) break;
        const { phase, weight, lead } = this.gait, { run } = this.path, G = this.one?.gait ?? HERO_GAIT;
        const cross = cos(phase), over = sin(phase - 0.16);
        // Catch the weight just after contact, then rise over the support
        // leg. In a run the low point comes later, underneath the body.
        const down = cos(2 * phase - lerp(0.18, 1.41, run));
        const bank = clamp(-this.yawV * 0.018, -0.18, 0.18);
        const shift = over * weight;
        p.hipX = -shift * lerp(0.032, 0.012, run) * G.roll;
        p.hipY = -0.009 - (this.gait.dip ?? 0) * 0.013 - weight * (0.012 + 0.006 * G.bounce + 0.026 * run + (0.023 * G.bounce + 0.029 * run) * down);
        p.hipRZ = -shift * 0.047 * G.roll;
        p.hipRY = weight * cross * 0.15;
        p.spX = weight * (0.063 + 0.14 * run + 0.024 * down) + G.stoop;
        p.spY = -0.31 * weight * cos(phase - 0.1) * (0.4 + 0.6 * G.swing);
        p.spZ = 0.081 * shift * G.roll + bank;
        p.hdZ = -0.024 * shift * G.roll - bank * 0.56;
        p.hdX = -p.spX * 0.78 + 0.032 * G.bounce * weight * sin(2 * phase - 0.42);
        p.hdY = -p.spY - p.hipRY + clamp(lead * 0.57, -0.65, 0.65);
        // The opposite arm swings through with a loose elbow. Give the
        // trailing arm a straighter line and let the wrist follow through.
        const swing = weight * cos(phase - 0.08), pump = 0.46 * G.swing + 0.29 * run, give = (0.2 + G.loose) * swing;
        p.lsX = pump * swing + 0.08 * weight;
        p.rsX = -pump * swing + 0.08 * weight;
        p.lE = min(-0.05, -0.23 - weight * (0.12 + G.loose + run * 0.73) + give);
        p.rE = min(-0.05, -0.23 - weight * (0.12 + G.loose + run * 0.73) - give);
        p.lsZ -= (0.066 + G.wide) * weight; p.rsZ += (0.066 + G.wide) * weight; p.lsY = G.wide * weight; p.rsY = -G.wide * weight;
        if (this.urgent) {
          hands(0.98 + 0.085 * shift);
          p.spX += 0.12; p.hdX -= 0.09;
          p.spY *= 0.69; p.hdY += p.spY * 0.45;
          const q = this.gait.skid ?? 0; // braking: he sits back over his heels, elbows out, chin down
          if (q) { p.spX -= 0.6 * q; p.hdX += 0.36 * q; p.hipY -= 0.03 * q; p.hipZ -= 0.08 * q; p.hipRX -= 0.1 * q; p.lsZ -= 0.2 * q; p.rsZ += 0.2 * q; }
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
        hands(); if (this.player) { reach(p, 'r', HOLD[0], 1); reach(p, 'l', HOLD[1], 1); grip.L[0] = grip.R[0] = 0.3; }
        p.hipX = sway * 0.032; p.hipRZ = -sway * 0.043; p.hipY -= abs(sway) * 0.009;
        p.spZ = sway * 0.079; p.spY = -sway * 0.079; p.hdZ = -sway * 0.055;
        p.hdX = 0.18 + sin(t * 0.5 + s) * 0.09 - stretch * 0.54;
        p.hdY = sin(t * 0.51 + s * 2) * 0.18 + sway * 0.1; p.spX = -0.04 + breathe * 0.021 - stretch * 0.06; stood();
        const shiver = pulse((t * 0.11 + s * 0.37) % 1, 0.935, 0.951, 0.97, 1);
        p.lsZ -= 0.16 * shiver; p.rsZ += 0.16 * shiver;
        add.hdZ = sin(t * 40) * 0.016 * shiver; add.spY = sin(t * 42) * 0.012 * shiver;
        k = 6;
        // Everyone has a way of passing the time, and comes back to it every so often. The hero is too tense for one.
        if (this.player) break;
        const pick = Math.floor(rnd(s + 3) * 4), habit = this.look.headphones ? 4 : pick || !this.pack ? pick : 3, on = pulse((t * 0.085 + rnd(s + 4)) % 1, 0.06, 0.14, 0.62, 0.7) * (1 - this.lookK);
        if (habit === 0) { // scratches the back of his head, or his seat if there's something on his head
          const R = rnd(s + 6) < 0.5, q = R ? 1 : -1, a = R ? 'r' : 'l', L = this.look, up = !L.hat && (!L.hair || CROPPED.includes(L.hair)), itch = smooth(0.96, 1, on) * pulse((t * 0.62) % 1, 0, 0.05, 0.5, 0.58), rub = sin(t * 27) * itch;
          reach(p, a, ITCH[L.build][up ? 0 : 1], on); p[`${a}sZ`] += q * (up ? 0.12 : 0.34) * sin(on * PI); add[`${a}E`] = 0.075 * rub; // out round his hip on the way
          p.hdY *= 1 - on; p.hipX *= 1 - 0.7 * on; p.spZ *= 1 - 0.6 * on; if (up) { p.hdX = lerp(p.hdX, 0.21, on); p.hdZ += q * 0.1 * on; add.hdX = 0.012 * rub; } else { p.hdX = lerp(p.hdX, -0.12, on); p.hipRZ += q * 0.05 * on; add.hipX = 0.0035 * rub; }
        } else if (habit === 1) { // up on his toes and down again, looking anywhere but here
          const up = on * (0.5 - 0.5 * cos(t * 2.5));
          const [rise, along] = this.tilted(0.46 * up); lf.p = rf.p = 0.46 * up; p.hipY += rise - this.tilted(0)[0]; p.hipZ = 0.7 * along; p.spX -= 0.03 * on; p.hdX = lerp(p.hdX, -0.3 + 0.05 * sin(t * 1.25), on); p.hdY = lerp(p.hdY, sin(t * 0.7) * 0.3, on); fk = 14;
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
        const settle = pulse(st, 0.36, 0.6, 0.68, 1.09), proud = this.proud ? smooth(0.5, 0.72, st) * (1 - smooth(2.5, 2.9, st)) : 0, shiver = this.proud ? 0 : pulse(st, 1.0, 1.06, 1.35, 1.55);
        // When it went perfectly he tells you so, over his shoulder: thumb up, and up on his toes with it, twice.
        const q = (this.lookYaw ?? 0) < 0 ? -1 : 1, [near, off] = q > 0 ? ['r', 'l'] : ['l', 'r'], bob = proud * (pulse(st, 0.74, 0.88, 0.92, 1.08) + 0.75 * pulse(st, 1.08, 1.21, 1.25, 1.42)), [rise, along] = this.tilted(0.4 * bob);
        reach(p, near, HOLD[0], 1); reach(p, off, HOLD[1], 1); reach(p, near, THUMBS_UP, proud); reach(p, off, AKIMBO, proud); p[`${off}sZ`] -= q * 0.6 * sin(proud * PI); // round the outside of his hip, not through it
        p[`${near}sX`] -= 0.16 * bob; p[`${near}E`] += 0.12 * bob; grip[q > 0 ? 'R' : 'L'] = [0.3 * (1 - proud), proud]; grip[q > 0 ? 'L' : 'R'] = [0.3, 0]; wide(0.16);
        p.hdX = 0.13 * inhale - 0.42 * sigh * (1 - 0.6 * proud) + sin(t * 2.2) * 0.02; p.hdZ = 0.1 * sigh - 0.2 * q * proud * (1 - 0.3 * bob);
        p.spX = 0.12 * inhale - 0.13 * sigh; p.hipY = -0.014 - 0.045 * inhale - 0.031 * settle + rise - this.tilted(0)[0]; lf.p = rf.p = 0.4 * bob;
        p.hipZ = 0.02 + 0.7 * along; p.spZ = -0.05 * q * proud;
        p.sq = 0.047 * pulse(st, 0.14, 0.29, 0.34, 0.64) - 0.024 * settle + 0.02 * bob;
        add.spY = sin(t * 46) * 0.045 * shiver; add.hdY = -sin(t * 46) * 0.06 * shiver; add.hipX = sin(t * 46) * 0.005 * shiver; k = lerp(7, 15, proud); fk = 20; break;
      }
      case 'stance': {
        // The loose cannon. Planted wide with his hands on his hips, he mutters at the wall and taps a foot, whips
        // round to glare over one shoulder, shakes a fist at nothing, then glares over the other. At somebody, he
        // shakes the one on their side: turning to them would swing the other into the porcelain.
        const at = this.lookK, c = (t * 0.17 + s) % 1, gl = pulse(c, 0.15, 0.175, 0.31, 0.35) * (1 - at), gr = pulse(c, 0.73, 0.755, 0.9, 0.94) * (1 - at), g = gl - gr, own = pulse(c, 0.42, 0.45, 0.63, 0.67), rant = max(own, at * 0.95), calm = 1 - max(gl, gr, rant);
        const shake = sin(t * 43) + 0.6 * sin(t * 71 + s), fist = sin(t * 23), hot = 0.35 + 0.65 * rant; this.rage = rant;
        const snug = this.snug ?? 0; wide(0.3 - 0.08 * snug, 0.5 - 0.2 * snug); /* in a tight row he has to draw his feet and elbows in, or they'd go through whoever's next to him */ p.hipY = -0.075 - 0.02 * rant; p.hipZ = 0.03 - 0.045 * rant; p.hipX = sin(t * 2.1 + s) * 0.018 * calm; p.hipRZ = -p.hipX; p.hipRY = g * 0.16;
        const other = (this.lookYaw ?? 0) < 0 ? at * 0.95 : 0; for (const [a, q, on] of [['r', 1, other ? own * (1 - at) : rant], ['l', -1, other]]) { // up beside his head, where it shows from behind
          p[a + 'sX'] = lerp(1, -1.32 - fist * 0.26, on); p[a + 'sY'] = -q * lerp(0.6, 0.17, on); p[a + 'sZ'] = q * lerp(0.9 - 0.2 * snug + 0.1 * (rant - on), 1.24, on); p[a + 'E'] = lerp(-1.75, -1.5 + fist * 0.26, on);
        }
        p.spX = 0.05 * calm - 0.06 * rant; p.spY = g * 0.5; p.hdY = g * 1.42 + sin(t * 1.3 + s) * 0.16 * calm; p.hdX = (0.16 + sin(t * 10.5) * 0.06) * calm - (0.2 + fist * 0.07) * rant; p.hdZ = -g * 0.1;
        add.spX = shake * 0.0025; add.spY = shake * 0.005 * hot; add.hdZ = shake * 0.008 * hot;
        rf.p = -0.34 * max(0, sin(t * 18)) * calm; lf.y = max(0, sin(t * 11.5)) * 0.05 * rant * (1 - at); k = 19; fk = 24; break;
      }
      case 'smoke': {
        hands(); wide(0.15); const q = this.smokeSide > 0 ? 1 : -1, R = q > 0 ? 'r' : 'l', cyc = (t * 0.16 + s) % 1, drag = pulse(cyc, 0.08, 0.2, 0.34, 0.46) * (1 - this.lookK); this.drag = drag; // not while he's glaring at somebody
        const [A, B] = SMOKE[this.look?.build ?? 'mid']; const shy = max(this.lookK, this.tucked ? 0.6 : 0); reach(p, R, A, 1); p[`${R}sY`] -= q * 0.6 * shy; p[`${R}sZ`] -= q * 0.18 * shy; reach(p, R, B, drag); p[`${R}sX`] += sin(t * 0.8) * 0.05 * (1 - drag); p.hdX = -0.12 + sin(t * 0.6) * 0.06 + drag * 0.14 - pulse(cyc, 0.46, 0.56, 0.7, 0.85) * 0.28; p.hdY = -q * 0.1; k = 8; break;
      }
      case 'zip': hands(1 + sin(min(1, st * 3) * PI) * 0.1); stood(); p.hipY = -0.075 * sin(min(1, st * 2.2) * PI) - 0.008; p.spX = 0.2 * sin(min(1, st * 2.2) * PI); p.hdX = 0.4; k = 14; break;
      case 'dance': {
        // Integrate cadence. Multiplying elapsed game time by a changing
        // frequency would make the dance faster with every passing round.
        const u = clamp(this.urge ?? 0.5);
        this.dancePhase += dt * (4.8 + 7.6 * u);
        const beat = this.dancePhase, w = sin(beat), bounce = -cos(2 * beat);
        const cycle = (st / 5.7) % 1;
        const twist = pulse(cycle, 0.27, 0.34, 0.56, 0.63);
        const cross = pulse(cycle, 0.61, 0.69, 0.9, 1), fore = pulse(cycle, 0.6, 0.655, 0.935, 0.99), over = pulse(cycle, 0.63, 0.7, 0.88, 0.95), hump = 4 * over * (1 - over); // one foot goes forward and then across the other, over the floor, and comes back round the same way
        const step = (1 - twist - cross) * (0.035 + 0.09 * u);
        hands(0.95 + 0.065 * u - 0.068 * w);
        p.hipX = -w * (0.018 + 0.029 * u) * (1 - 0.6 * cross) + 0.07 * cross; // crossed, he stands on the leg behind, and that's straight: bent, its knee would be in the way of the other
        p.hipY = -0.028 - u * 0.041 * (1 - cross) + bounce * 0.014 * u * (1 - 0.5 * cross) - twist * 0.023 + 0.012 * cross;
        p.hipRZ = w * 0.064 * u; p.hipRY = w * twist * 0.26 + 0.4 * cross;
        p.spX = 0.075 + u * 0.19 + 0.03 * twist; p.spY = -w * (0.07 + 0.19 * twist) - 0.34 * cross;
        p.spZ = -w * 0.115 * u; p.hdX = -0.076 - u * 0.13 + 0.043 * bounce * u;
        p.hdZ = sin(beat - 0.53) * 0.087 * u + 0.15 * cross;
        p.hdY = 0.16 * sin(beat * 0.5) + 0.23 * cross; p.sq = 0.013 * bounce * u;

        for (const [i, foot] of F.entries()) {
          const side = i ? 1 : -1, lift = max(0, side * w);
          foot.x = i ? lerp(0.103, 0.035, cross) : lerp(-0.103, 0.185, over); foot.z = i ? -0.03 * cross : 0.1 * fore + 0.08 * hump;
          foot.r = -side * 0.08 * u + (i ? 0 : 0.1 * over); foot.k = -side * 0.17 * u * (1 - (i ? cross : over));
          foot.y = lift ** 1.5 * step + (i ? 0 : 0.055 * hump);
          foot.p = lift * (step * 3.2 + twist * u * 0.5) + (i ? 0 : fore * (0.55 + 0.09 * bounce * u)); // only the toe of the one in front is down
        }
        k = 17; fk = 26; break;
      }
      case 'stare': {
        const jolt = pulse(st, 0, 0.085, 0.14, 0.34), side = Math.sign(this.lookYaw ?? 0);
        const lean = side * smooth(0.09, 0.4, st) * (this.mood === 'shock' ? -0.65 : 1);
        hands();
        p.spX = -0.06 - jolt * 0.12; p.spZ = -lean * 0.14; p.hdZ = 0.13 * lean;
        p.hipX = lean * 0.032; p.hipY -= 0.021 * jolt; stood();
        p.lsZ -= max(0, lean) * 0.22 + jolt * 0.18; p.rsZ += max(0, -lean) * 0.22 + jolt * 0.18;
        p.sq = 0.038 * jolt; k = 14; break;
      }
      case 'sorry': { // walked in on somebody: he pulls up short with both palms out, and pats the air with them
        const jolt = pulse(st, 0, 0.09, 0.15, 0.42), up = smooth(0.04, 0.24, st), pat = sin(max(0, st - 0.34) * 15) * (1 - smooth(0.7, 1.05, st)); stood();
        for (const [a, q] of [['l', -1], ['r', 1]]) { p[a + 'sX'] = (-0.52 - 0.07 * pat) * up; p[a + 'sY'] = q * 0.1 * up; p[a + 'sZ'] = q * (0.12 + 0.26 * up + 0.2 * jolt); p[a + 'E'] = lerp(-0.25, -1.9 - 0.1 * pat, up); p[a + 'wY'] = -q * 1.3 * up; }
        p.spX = -0.07 - 0.14 * jolt; p.hdX = 0.04 - 0.1 * jolt; p.hipZ = -0.03 * up; p.hipY -= 0.02 * jolt; p.sq = 0.036 * jolt; k = 16; break;
      }
      case 'shame': {
        const no = pulse(st % 3.2, 0.6, 0.86, 1.63, 2.1), drop = smooth(0.14, 0.48, st);
        hands(0.87); p.hdX = -0.14 + drop * 0.58; p.hdZ = -0.115 * drop;
        p.spX = -0.07 + 0.31 * drop; p.spZ = 0.07 * drop; p.hipY = -0.009 - 0.047 * drop;
        p.hdY = sin(st * 9) * 0.2 * no; lf.r = 0.12; rf.r = -0.12; lf.k = 0.2; rf.k = -0.2;
        p.sq = 0.026 - 0.055 * drop; k = 11; break;
      }
      case 'facepalm': {
        const no = pulse(st % 3.4, 0.9, 1.2, 2.2, 2.6), palm = smooth(0.05, 0.33, st);
        p.rsX = -1.695 * palm; p.rsY = -0.1 * palm; p.rsZ = 0.2 - 0.418 * palm; p.rE = -1.4 + 0.3 * palm; p.rwX = 0.397 * palm; p.rwY = 0.889 * palm; p.rwZ = -0.369 * palm; // his hand lies over one eye, and the other looks out past it
        reach(p, 'l', LOOSE, 1);
        p.hdX = 0.41 * palm; p.spX = 0.19; p.hdY = sin(st * 7) * 0.11 * no;
        p.hipY = -0.036; lf.r = 0.12; rf.r = -0.12; k = 12; break;
      }
      case 'cough': {
        // In time with the sound, which game.js starts at 0.3 and at 1.1: a breath in as the hand comes up, then two and two. After that he tries to hold it in
        const c = pulse(st, 0.22, 0.31, 0.34, 0.44) + 0.8 * pulse(st, 0.4, 0.49, 0.53, 0.78) + 0.9 * pulse(st, 1.02, 1.11, 1.14, 1.24) + 0.72 * pulse(st, 1.21, 1.3, 1.34, 1.7) + 0.2 * pulse((st - 2.2) % 1.7, 0, 0.12, 0.2, 0.7);
        const gulp = pulse(st, 0, 0.1, 0.14, 0.3), up = smooth(0.03, 0.17, st); hands(); wide(0.14); p.spX = 0.1 + c * 0.27 - gulp * 0.12; p.hdX = 0.15 + c * 0.2 - gulp * 0.16;
        // He looks round over one shoulder, so the arm on that side only has to fold for his fist to be at his mouth, thumb towards his lips
        const q = (this.lookYaw ?? 0) < 0 ? -1 : 1, near = q > 0 ? 'r' : 'l'; this.hack = c; p[`${near}E`] = -1.42;
        const seen = (x, y, z, of) => { const v = this.spine.worldToLocal(of ? of.localToWorld(v0.set(x, y, z)) : v0.copy(this.watched)); return [v.x * q, v.y, v.z]; }, C = seen(0, 0, 0, this.ball), lips = seen(0, -0.07, 0.232, this.ball);
        reach(p, near, fistTo(C, lips, this.watched ? seen() : plus(lips, plus(lips, C, -1))), up); reach(p, q > 0 ? 'l' : 'r', LOOSE, up); grip[q > 0 ? 'R' : 'L'] = [0, up];
        p.hipY = -0.02 - c * 0.042; p.hipZ = -0.09 - c * 0.045; k = 16; break; // he doubles up, seat out, so as not to put his face in it, and bends his elbow before he lifts it, so as not to knock his hand on the rim
      }
      case 'yikes': {
        const hopT = sin(st * 8), startle = pulse(st, 0, 0.12, 0.18, 0.47);
        wide(0.14, 0.4);
        // Flinch away from the splash. The far palm stays lower so it
        // doesn't bridge the gap under the head as he looks down.
        for (const a of ['l', 'r']) {
          const side = a === 'r' ? 1 : -1, far = side * (this.lookYaw ?? 0) < 0;
          p[a + 'sX'] = far ? -0.16 - startle * 0.18 : -0.43 - startle * 0.5;
          p[a + 'sY'] = side * (far ? 0.53 : 0.38);
          p[a + 'sZ'] = side * (far ? 0.53 + startle * 0.17 : 0.71 + startle * 0.32);
          p[a + 'E'] = far ? -1.73 : -2.36;
          p[a + 'wY'] = -side * 0.41; p[a + 'wZ'] = side * 0.17;
        }
        p.hdX = 0.46 - startle * 0.78; p.spX = 0.12 - startle * 0.22;
        lf.y = max(0, hopT) * 0.16; rf.y = max(0, -hopT) * 0.16; lf.p = 0.5 * max(0, hopT); rf.p = 0.5 * max(0, -hopT); p.hipX = hopT * 0.04; // a wet foot droops from the ankle
        p.spZ = hopT * 0.12; p.hipZ = -0.052; p.hop = 0.099 * startle; k = 15; fk = 24; break;
      }
      case 'cheer': {
        const T = 0.92, q = (st % T) / T, air = clamp((q - 0.24) / 0.46), up = 4 * air * (1 - air);
        const crouch = pulse(q, 0, 0.113, 0.13, 0.24), land = pulse(q, 0.7, 0.805, 0.82, 1);
        const side = Math.floor(st / T) % 2 ? 1 : -1;
        p.hop = up * 0.23; p.hipY = -0.013 - crouch * 0.13 - land * 0.08;
        p.sq = up * 0.05 - land * 0.05 - crouch * 0.03;
        // Gather before the first jump. On the following bounces the
        // arms stay up, bending at the elbow as he takes the weight.
        const lift = smooth(0.035, 0.232, st), fan = this.role === 'stadium';
        // Elbows lead the hands up and forward. Let one hand trail on
        // takeoff. The supporter pumps one arm, the others raise both.
        for (const a of ['l', 'r']) {
          const s = a === 'r' ? 1 : -1;
          const rise = smooth(0.033, 0.244, st - (s < 0 ? 0.038 : 0));
          const gather = sin(rise * PI), bob = crouch + land * 0.74;
          p[a + 'sZ'] = s * (0.32 + rise * (2.35 - 0.39 * bob - (0.012 + s * side * 0.028) * up));
          p[a + 'sY'] = -s * (0.64 * gather + rise * (0.085 + 0.6 * bob));
          p[a + 'E'] = -0.32 - 0.68 * gather - bob * (0.79 + 0.13 * s * side);
          p[a + 'wY'] = s * rise * (1.28 - 0.16 * bob);
          p[a + 'wZ'] = s * sin(t * 16 - 0.8) * 0.22 * up;
        }
        if (fan) {
          p.lsX = -0.24; p.lsY = 0.56; p.lsZ = -0.18; p.lE = -1.21 - 0.55 * up;
          p.lwY = -0.67; p.hop *= 0.76;
        }
        p.hdX = -0.12 - up * 0.2 + crouch * 0.2; p.hdZ = side * 0.1 * up;
        p.spX = crouch * 0.25 - up * 0.08; p.hipRY = side * up * 0.25;
        lf.y = up * (side > 0 ? 0.16 : 0.05); rf.y = up * (side > 0 ? 0.05 : 0.16);
        lf.p = rf.p = up * 0.5 + 0.39 * pulse(q, 0.142, 0.24, 0.26, 0.345);
        wide(0.12 + up * 0.04); k = lerp(12, 24, lift); fk = 26; break;
      }
      case 'clap': {
        // Unlink the pilot's hands behind his back before bringing
        // them forward. A straight swing would cut through his coat.
        const start = st - (this.role === 'airport' ? 0.23 : 0);
        if (start < 0) {
          const forward = smooth(0.07, 0.22, st);
          wide(0.1, 0.22); k = 14;
          p.lsX = p.rsX = 0.89 - forward * 1.18;
          p.rsZ = 0.39 - forward * 0.1; p.lsZ = -p.rsZ;
          p.lE = p.rE = -0.21 - forward * 0.16;
          break;
        }
        // `tempo` is claps a second, and `claps` counts them: his hands meet each time it passes a whole number.
        this.claps += dt * (this.tempo ?? 4); const q = this.claps % 1, slow = clamp(1.6 - (this.tempo ?? 4) * 0.3);
        // His left hand does most of the travelling. The other palm
        // takes the blow and gives a little as they spring apart.
        const solo = this.tempo < 2, apart = this.claps < 0.5 ? 1
          : q > 0.64 ? 1 - clamp((q - 0.64) / 0.34) ** 1.65 : 1 - (1 - clamp((q - 0.048) / 0.54)) ** 2;
        const bias = solo ? 0.73 : sin(3 * s) * 0.24, amplitude = solo ? 0.82 : 0.84 + 0.16 * sin(s);
        const l = apart * (1 + bias) * amplitude;
        const r = apart * (1 - bias) * amplitude + (solo && this.claps >= 1 ? 0.15 * pulse(q, 0.04, 0.14, 0.17, 0.44) : 0);
        clap(p, this.R.sh.position.x, l, r, solo ? 0 : sin(s * 2) * 0.11);
        striking = smooth(0.1, 0.22, start); fanL = lerp(-0.116, 0.18, l); fanR = lerp(-0.116, 0.18, r);
        // Let the first raise settle, then keep the hands exactly on the beat.
        const w = sin(this.claps * PI * (slow > 0.5 ? 1 : 0.5) + s); wide(0.12, 0.2); p.hipX = w * 0.016; p.hipRZ = -w * 0.02; p.spZ = w * 0.03; p.spX = -0.05 + 0.05 * apart * slow; p.hdX = -0.03 - 0.08 * apart * slow; p.hipY = -0.012 - 0.012 * (1 - apart); k = start < 0.19 ? 13 : 27; break;
      }
      case 'wave': p.rsZ = 2.55 + sin(t * 9) * 0.22; p.rE = -0.5; p.hdZ = 0.06; p.hipRZ = 0.03; k = 10; break;
      default: {
        const w = sin(t * 0.6 + s);
        p.hipX = w * 0.02; p.hipRZ = -w * 0.02; p.spZ = w * 0.02; p.hdY = sin(t * 0.45 + s) * 0.2;
        if (!this.role) break;
        // A beat of silence before the first clap. Give everyone a
        // different way of sizing the new arrival up.
        stood();
        switch (this.role) {
          case 'bar':
            fold(p, this.R.sh.position.x);
            p.hipX += 0.035; p.spX -= 0.08; p.hdZ -= 0.11; wide(0.17, 0.31); break;
          case 'office':
            p.spX += 0.13; p.hipZ -= 0.055; p.hdZ += 0.05; p.lsX = -0.13; p.rE = -0.46; break;
          case 'airport':
            wide(0.086, 0.22); p.spX -= 0.04;
            reach(p, 'r', [0.81, -1.1, 0.15, -0.88, -1.1, -0.59, -0.67], 1);
            reach(p, 'l', [1, -1.4, 0.31, -1.12, -0.8, -0.57, -0.42], 1); break;
          case 'stadium':
            wide(0.18, 0.3); p.hipX -= 0.057; p.hipRZ += 0.06; p.spZ -= 0.13;
            reach(p, 'r', [0.97, -0.66, 0.94, -1.69, 0.02, 0.41, 0.28], 1);
            p.hdZ += 0.14; break;
          case 'casino':
            wide(0.145, 0.29); p.hipX -= 0.035; p.spX -= 0.095; p.hdZ += 0.14; p.lsZ -= 0.095; break;
          case 'orbital':
            p.spX += 0.14; p.spZ += 0.09; p.hdZ += 0.27; p.hipZ -= 0.04; p.lE = p.rE = -0.55; break;
        }
      }
    }
    if (this.cigar && this.state !== 'smoke') { const q = this.smokeSide > 0 ? 1 : -1, R = q > 0 ? 'r' : 'l'; reach(p, R, SMOKE[this.look.build][0], 1); p[`${R}sY`] -= q * 0.6; p[`${R}sZ`] -= q * 0.18; this.drag = damp(this.drag ?? 0, 0, 7, dt); } // whatever else he does, he doesn't let go of it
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
    if (striking) for (const arm of ['l', 'r']) for (const joint of ['sX', 'sY', 'sZ', 'E']) {
      const q = arm + joint;
      j[q] = lerp(j[q], p[q], striking); jv[q] *= 1 - striking;
    }
    spring(L, 0, 16, 0.45, dt); // the pitch forward on stopping and back on setting off; the arms and head are a beat behind it
    this.root.position.y = j.hop * this.size; const w = 1 - j.sq * 0.5; this.root.scale.set(this.size * w, this.size * (1 + j.sq), this.size * w);
    this.hips.position.set(j.hipX + add.hipX, RIG.hip + j.hipY, j.hipZ); this.hips.rotation.set(j.hipRX, j.hipRY, j.hipRZ);
    this.spine.rotation.set(j.spX + add.spX + L.x, j.spY + add.spY, j.spZ); this.head.rotation.set(j.hdX + add.hdX - L.x * 0.4, j.hdY + add.hdY, j.hdZ + add.hdZ, 'YXZ');
    this.L.sh.rotation.set(j.lsX - L.x * 0.7, j.lsY, j.lsZ); this.R.sh.rotation.set(j.rsX - L.x * 0.7, j.rsY, j.rsZ); this.L.el.rotation.x = j.lE + add.lE; this.R.el.rotation.x = j.rE + add.rE; for (const { n, el, k } of this.folds) n.rotation.x = el.rotation.x * k;
    if (this.join) { // his shoulders go up and in with his arms, and the shader is told where they are
      const { uSpine, uChest, uJoint, uLimb } = this.join; for (const [i, { sh, s }] of [this.L, this.R].entries()) { const d = uLimb.value[i].set(0, -1, 0).applyQuaternion(sh.quaternion), up = smooth(-0.15, 0.95, d.y); uJoint.value[i].copy(sh.position.set(s * (HERO_W - 0.034 * up), RIG.shY + 0.042 * up, 0)); }
      this.hips.updateMatrix(); this.spine.updateMatrix(); uChest.value.copy(uSpine.value.multiplyMatrices(this.hips.matrix, this.spine.matrix)).invert();
    }
    // wrists are loose: a hand trails whichever way its arm is swinging
    for (const [A, sh, el, x, y, z] of WRISTS) {
      const arm = this[A], h = arm.hand;
      if (!h.isMesh) continue;
      h.userData.wr = damp(h.userData.wr ?? 0, clamp(-(jv[sh] + jv[el]) * 0.045, -0.55, 0.55), 13, dt);
      h.rotation.set(h.userData.wr + j[x], j[y], j[z]);
      if (striking) {
        const wrist = q0.copy(arm.sh.quaternion).multiply(arm.el.quaternion).invert();
        wrist.multiply(q1.setFromEuler(palmTilt.set(-2.43, 0, arm.s < 0 ? -fanL : fanR)));
        h.quaternion.slerp(wrist, striking);
        (h.userData.clap ??= new THREE.Quaternion()).copy(h.quaternion);
      } else if (h.userData.clap && this.state === 'cheer' && st < 0.16) {
        h.quaternion.slerp(h.userData.clap, 1 - smooth(0, 0.16, st));
      }
      if (this.player && !this.ghost) {
        grip[A].forEach((to, i) => { h.morphTargetInfluences[i] = damp(h.morphTargetInfluences[i], to, 26 * smooth(0, 0.082, st), dt); });
      }
    }
    for (const { n, A, k } of this.cuffs) { const h = A.hand.quaternion, l = hypot(h.y, h.w) || 1; n.quaternion.slerpQuaternions(STILL, q1.set(0, -h.y / l, 0, h.w / l).premultiply(h), k); } // only the way it bends: his arm is round, so a hand that turns about it needn't turn it too, and flat triangles that are wrung come out pinched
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
    this.follow(dt); if (this.cigar) this.aim();
  }

  /** How high his ankle is over the floor and how far it has come forward, with the heel tipped up by `p`. */
  tilted(p) { const R = this.roll, k = clamp((p - R.from) / R.step, 0, R.last), n = Math.floor(k); return [lerp(R.high[n], R.high[n + 1], k - n), lerp(R.along[n], R.along[n + 1], k - n)]; }

  /** Roll around the heel and the ball of the foot. Lower the pelvis
   * before solving either knee if a planted ankle would be out of reach. */
  ankle(leg, f, lift) {
    const [high, roll] = this.tilted(f.p), up = f.y + lift, ay = up + high;
    leg.toe.rotation.x = -bend(f.p) * (1 - smooth(0, 0.08, up)); // the toe springs straight as it leaves the floor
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
    // Track the pivot in world space so a lean still pulls the head
    // and loose accessories in the right direction after a turn.
    const { x: ax, y: ay, z: az } = this.spine.localToWorld(v0.set(0, RIG.head, 0));
    if (!this.anchor) { this.anchor = true; Object.assign(b, { x: ax, y: ay, z: az, vx: 0, vy: 0, vz: 0 }); }
    for (let left = min(dt, 0.1); left > 1e-5; left -= 0.012) { const h = min(left, 0.012); for (const [q, vq, to] of [['x', 'vx', ax], ['y', 'vy', ay], ['z', 'vz', az]]) { b[vq] += ((to - b[q]) * 260 - b[vq] * 17) * h; b[q] += b[vq] * h; } }
    const lx = 0.09 * Math.tanh((b.x - ax) / 0.09), ly = clamp(b.y - ay, -0.045, 0.06), lz = 0.09 * Math.tanh((b.z - az) / 0.09), ox = lx * cos(yaw) - lz * sin(yaw), oz = lx * sin(yaw) + lz * cos(yaw);
    if (this.player) {
      const stride = this.gait?.weight ?? 0, q = clamp(b.vy * 0.035, -0.07, 0.07);
      this.ball.rotation.set(oz * (1.15 - 0.92 * stride), 0, -ox * 1.32);
      this.ball.scale.set(1 - q * 0.5, 1 + q, 1 - q * 0.5);
      this.ball.position.y = PLAYER_HEAD * (1 + q) + 0.005;
      // Float just above the collar. A shorter downstroke keeps the
      // head clear of the knot even when a foot lands hard.
      const range = ly > 0 ? 0.024 : 0.009;
      const bob = range * Math.tanh(ly / range) * (1 - 0.44 * stride);
      // He turns about the base of the head. Restore the height lost to
      // that arc and leave room for the far shoulder on a deep twist.
      const drop = this.ball.position.y - v0.copy(this.ball.position).applyQuaternion(this.head.quaternion).y;
      const turn = 0.012 * smooth(0.6, 1, abs(j.spY));
      // In the steep portrait shot let him dip under his head a little.
      // At the top of the bounce this keeps the floor markers in view.
      const lift = max(turn, this.headLift * (0.94 - 4 * (j.hipY + bob)));
      this.head.position.set(ox * 0.75, RIG.head + lift + bob + drop, oz * (0.75 - 0.48 * stride + 0.5 * (this.gait?.skid ?? 0)));
    }
    this.ants?.forEach(({ n, s }) => { n.rotation.z = -s * (this.wild ? 0.75 : 0.35) - ox * 5 + sin(this.t * 2.1 + s) * 0.04 + (this.wild ? sin(this.t * 37 + s * 2) * 0.09 : 0); n.rotation.x = oz * 5 + j.hdX * -0.2 + sin(this.t * 1.7 + s * 2) * 0.05; });
    // From the side a ribbon is a piece of string. So his tie turns a little as it hangs, its face towards whoever is looking, and stands off his back when that would dig an edge into it.
    // To someone well round to the front of him it can only show its lining, when it flies out from behind him: then it's that side which turns to them.
    if (this.tie) { let to = 0; if (this.watched) { const { x, z } = this.spine.worldToLocal(v0.copy(this.watched)), far = max(0.01, hypot(x, z)); this.lining = z / far > (this.lining ? 0.34 : 0.57); to = lerp(1.1, -0.62, smooth(-0.55, 0.35, (this.lining ? -x : x) / far)); } this.twist = damp(this.twist ?? to, to, 4 + abs(this.yawV), dt); }
    // What hangs off him trails behind when he sets off, flies out when he turns, and stays plumb when he tips his head.
    for (const q of this.swings) {
      const head = q.n.parent === this.head, tip = j.spX + j.hipRX + (head ? j.hdX : 0), turn = this.yawV + this.v.spY + (head ? this.v.hdY : 0);
      for (let left = min(dt, 0.1); left > 1e-5; left -= 0.02) { const h = min(left, 0.02); spring(q.x, -oz * q.k - tip * q.hang + abs(turn) * q.turn * (q.reach ? 0.75 : 0.4), q.w, 0.3, h); spring(q.z, ox * q.k + turn * q.turn, q.w, 0.3, h); }
      const up = clamp(q.x.x, q.lo, q.hi); if (!q.reach) { q.n.rotation.set(up, 0, (q.rest ?? 0) + clamp(q.z.x, -0.9, 0.9)); continue; }
      // However fast he spins, his tie mostly lifts off his back and only trails a little to the side. Standing straight out from behind him it would be a black wire to anyone in front, who sees no more than the
      // lining, and that at a slant. It goes straight to where the two swings lead between them, as one after the other they'd roll it over too, and all it turns about its own length is what it's told to: each
      // part swings the way it would untwisted, or a swing to the side would go into his back.
      const back = up + q.clear * max(0, this.twist), aside = q.reach * Math.tanh(q.z.x / q.reach), far = hypot(back, aside); q.n.quaternion.setFromAxisAngle(v0.set(back, 0, aside).divideScalar(far || 1), far).premultiply(q0.setFromAxisAngle(Y_AXIS, -q.twist[0] * this.twist)).multiply(q0.setFromAxisAngle(Y_AXIS, q.twist[1] * this.twist));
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
      const asking = this.state === 'dance' && this.lookK > 0.02 && this.lookPitch < 0 && !hot;
      const gasp = this.state === 'yikes' || this.state === 'cough';
      const beat = sin(this.stateT * 3.3);
      let F;
      if (grin) F = { open: 1, happy: 1, o: 0.96, c: 0.88, w: 0.049, by: 0.012, bt: -0.08, blush: 0.54 };
      else if (m === 'bliss') F = { open: 1, happy: 1, o: 0.42, c: 1, w: 0.045, by: 0.01, bt: -0.24, blush: 0.48 };
      else if (this.state === 'cough') { const c = smooth(0.25, 0.55, this.hack ?? 0); F = { open: 1.12, tense: c, o: 0.5 + 0.7 * c, c: -0.4, w: 0.026, by: 0.012 - 0.014 * c, bt: -0.5, q: 0.4, blush: 0.85 }; }
      else if (gasp) F = { open: 1.24, o: 1.32, c: -0.2, w: 0.027, by: 0.02, bt: -0.38, blush: 0.77 };
      else if (bad) F = { open: 0.75, o: 0.17, c: -0.86, w: 0.037, by: 0.004, bt: -0.62, q: 1, blush: 1 };
      else if (hot) F = { open: 1.12, tense: smooth(0.25, 0.55, beat), o: 0.48, c: -0.52, w: 0.041, by: 0.007, bt: -0.59, q: 1, blush: 0.93 };
      else if (asking)
        F = { open: 1.15, o: 0.45 + 0.1 * beat, c: -0.42, w: 0.03, by: 0.012, bt: -0.52, blush: 0.62 };
      else if (worried) F = { open: 1 + 0.11 * u, o: (0.46 + 0.05 * beat) * smooth(0.2, 0.60, u), c: lerp(0.32, -0.83, clamp(u * 1.7)), w: 0.041, by: (0.008 + 0.004 * beat) * u, bt: -0.83 * u, q: 0.55 * u, blush: u };
      else F = { open: 1, o: 0, c: 0.66, w: 0.036, by: 0, bt: 0, blush: 0.18 };
      q.sweat.value = d(q.sweat.value, worried || bad ? smooth(0.15, 0.55, u) : 0, 9);
      this.heroOpen = d(this.heroOpen ?? 1, F.open, 18); q.open.value = this.heroOpen * (1 - shut);
      q.happy.value = d(q.happy.value, F.happy ?? 0, 22); q.tense.value = d(q.tense.value, F.tense ?? 0, 26);
      q.g.value = d(q.g.value, worried && !asking && !bad && m !== 'bliss' ? 0.99 : 0); q.o.value = d(q.o.value, F.o); q.c.value = d(q.c.value, F.c); q.w.value = d(q.w.value, F.w); q.q.value = d(q.q.value, F.q ?? 0); q.t.value = this.t; q.blush.value = d(q.blush.value, F.blush ?? 0, 5); q.browY.value = d(q.browY.value, F.by); q.browT.value = d(q.browT.value, F.bt);
      q.look.value.set(d(q.look.value.x, clamp(side * 0.05 + dartX * 0.014, -0.02, 0.02), 16), d(q.look.value.y, clamp(rise * 0.04 + dartY * 0.006, -0.012, 0.014), 16));
      this.heat = d(this.heat ?? 0, hot ? clamp((u - 0.55) * 1.7) : bad ? 0.55 : 0, 4); this.flushed.value = this.heat; return;
    }
    if (this.wild) { this.wildFace(dt, shut, side, rise); return; }
    const judge = m === 'judge', shock = m === 'shock', joy = m === 'joy', { eye: E, brow: B, mouth: O } = this.one, calm = judge || shock || joy ? 0.35 : 1; // at rest his face falls back into its own ways
    const glance = clamp(side * 0.7 + dartX * 0.36, -0.44, 0.44);
    for (const eye of this.eyes) {
      const { gaze, s } = eye;
      const opening = shock ? 1 : judge ? (s > 0 ? 0.59 : 0.37) : m === 'bliss' ? 0.05 : joy ? 0.7 : min(1, 0.84 * E.rest);
      eye.open = d(eye.open ?? 0.84, opening, 22);
      aimEye(gaze, dt, shut, eye.open, (shock ? 0.39 : 0.55) * E.pupil, glance, rise * 0.6 + dartY * 0.2 - (judge ? 0.1 : 0));
    }
    for (const { b, s } of this.brows) {
      const tilt = judge ? s * (s > 0 ? -0.2 : 0.42) : shock ? -s * 0.26 : joy ? -s * 0.13 : -s * 0.04, at = B.up * calm + 0.0035 * (B.thick - 1);
      const y = judge ? (s > 0 ? 0.266 : 0.238) : shock ? 0.278 : joy ? 0.272 : 0.258;
      b.rotation.z = d(b.rotation.z, tilt + s * B.tilt * calm); sitBrow(b, d(b.position.y, this.look.hat ? min(0.249, y + at) : y + at));
    }
    const q = this.mouth.material.uniforms, M = shock ? [1.24, 0, 0.021] : judge ? [0, -0.65, 0.031] : joy ? [0.82, 0.84, 0.036] : [0, O.curl, 0.028];
    q.o.value = d(q.o.value, M[0]); q.c.value = d(q.c.value, M[1]); q.w.value = d(q.w.value, M[2] * O.wide);
  }

  /** Eyes wide and not quite matching, one lid twitching, teeth gritted until he starts shouting. */
  wildFace(dt, shut, side, rise) {
    const t = this.t, R = this.rage, d = (a, b, k = 16) => damp(a, b, k, dt), calm = 1 - this.lookK, twitch = (t * 0.62 + this.seed) % 1 < 0.2 ? 0.5 + 0.5 * sin(t * 52) : 0, beat = Math.floor(t * 2.6 + this.seed), dart = (rnd(beat) - 0.5) * 0.024 * calm;
    for (const { gaze, s } of this.eyes) {
      aimEye(gaze, dt, shut, s > 0 ? 1 : 0.97 - twitch * 0.45, s > 0 ? 0.32 : 0.48,
        side * 0.7 + dart * 27, rise * 0.6 + (rnd(beat + 9) - 0.5) * 0.28 * calm);
    }
    for (const { b, s } of this.brows) { const odd = s > 0 && R < 0.5; b.rotation.z = d(b.rotation.z, s * (odd ? -0.1 : 0.5) + twitch * 0.08); sitBrow(b, d(b.position.y, odd ? 0.277 : 0.246)); }
    const q = this.mouth.material.uniforms, shout = R > 0.5 ? 0.45 + 0.35 * abs(sin(t * 12)) : 0.42 + 0.14 * sin(t * 15) * calm;
    q.o.value = d(q.o.value, shout, 30); q.c.value = d(q.c.value, R > 0.5 ? -0.5 : 0.12); q.w.value = d(q.w.value, 0.037); q.q.value = 0.6; q.g.value = d(q.g.value, R > 0.5 ? 0 : 1, 20); q.t.value = t;
    if (this.flush) this.flush.lerpColors(this.skinTone, FURY, 0.1 + 0.26 * (this.heat = d(this.heat ?? 0, R, 5)));
  }

  /** Keep even the tallest hat out of the numbers, measured at rest so
   * looking up and down never changes a character's stature. */
  fitUnder(clearance) {
    const height = RIG.hip + RIG.spine + RIG.head + (this.crown + 0.19) * this.head.scale.y;
    this.size = Math.min(this.size, clearance / height);
    this.root.scale.setScalar(this.size);
  }
  /** How far the top of his hat, or his hair, is above the middle of his head. */
  get crown() {
    if (this.tall == null) { const b = new THREE.Box3(), to = new THREE.Matrix4(); this.tall = 0.2; this.head.updateWorldMatrix(true, true); const back = this.head.matrixWorld.clone().invert(); this.head.traverse((o) => { if (!o.isMesh) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); this.tall = max(this.tall, b.copy(o.geometry.boundingBox).applyMatrix4(to.multiplyMatrices(back, o.matrixWorld)).max.y - 0.19); }); }
    return this.tall;
  }
  headWorld(out = new THREE.Vector3()) {
    return this.ball ? this.ball.getWorldPosition(out) : this.head.localToWorld(out.set(0, 0.19, 0));
  }
  dispose() { this.root.removeFromParent(); this.skeleton.dispose(); this.tie?.skeleton.dispose(); this.mats.forEach(drop); }
}
