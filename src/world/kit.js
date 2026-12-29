// Shared building blocks: materials, primitive meshes, signs and decals.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { cachedCanvas } from '../core/textures.js';
import { cached } from '../core/sdf.js';
import { welded } from '../core/forge.js';

export const FONT = '"Overpass Variable", "Overpass", Arial, sans-serif';

/**
 * How light is added to the picture, and how something that hangs in the air goes over it: smoke, glass, a speech bubble. The picture's alpha says how much of what's solid still
 * shows there, for the contact shading to go by. Light leaves it as it is; the other kind takes from it. Anything flat on a floor or a wall needs neither: it's shaded like what it's on.
 */
const onto = (blendDst, blendDstAlpha) => ({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha });
export const ADD = onto(THREE.OneFactor, THREE.OneFactor), OVER = onto(THREE.OneMinusSrcAlphaFactor, THREE.OneMinusSrcAlphaFactor);

export const std = (color, roughness = 0.6, metalness = 0, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
export const glow = (color, k = 2) =>
  new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k) });

const shadows = (m, cast = true) => { m.castShadow = cast; m.receiveShadow = true; return m; };

export function box(parent, mat, w, h, d, x, y, z, { r = 0.012, cast = true } = {}) {
  const rr = Math.min(r, w / 2.01, h / 2.01, d / 2.01);
  const geo = cached(`box${w.toFixed(3)},${h.toFixed(3)},${d.toFixed(3)},${rr.toFixed(4)}`, () => new RoundedBoxGeometry(w, h, d, 2, rr));
  const m = shadows(new THREE.Mesh(geo, mat), cast);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
export function cyl(parent, mat, r0, r1, h, x, y, z, { seg = 24, cast = true, open = false } = {}) {
  const m = shadows(new THREE.Mesh(cached(`cyl${r0},${r1},${h},${seg},${open}`, () => new THREE.CylinderGeometry(r0, r1, h, seg, 1, open)), mat), cast);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
export function ball(parent, mat, r, x, y, z, { cast = true } = {}) {
  const m = shadows(new THREE.Mesh(cached(`ball${r}`, () => new THREE.SphereGeometry(r, 24, 16)), mat), cast);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
export function plane(parent, mat, w, h, x, y, z) {
  const m = new THREE.Mesh(cached(`plane${w.toFixed(3)},${h.toFixed(3)}`, () => new THREE.PlaneGeometry(w, h)), mat);
  m.position.set(x, y, z);
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
export function tube(parent, mat, pts, r, { closed = false, seg = 48, cast = true } = {}) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed, 'centripetal');
  const m = shadows(new THREE.Mesh(new THREE.TubeGeometry(curve, seg, r, 10, closed), mat), cast);
  parent.add(m);
  return m;
}

/**
 * A wall of slabs shows the same few over and over, as its picture repeats. So each is given some other place in the picture, and hung another way round each time that place comes up again: `slab` says
 * how big they are and how many there are each way. Cuts a rectangle [left, bottom, right, top] up into its slabs, and says of each which way the picture runs along it and up it, and how far to shift it.
 * Without a `slab` it's left whole.
 */
export function slabs([x0, y0, x1, y1], slab) {
  if (!slab) return [[x0, y0, x1, y1, 1, 0, 1, 0]];
  const { w, h, across, up } = slab, n = across * up, out = [];
  for (let i = Math.floor(x0 / w + 1e-6); i * w < x1 - 1e-6; i++) for (let j = Math.floor(y0 / h + 1e-6); j * h < y1 - 1e-6; j++) {
    const at = i * 7 + j * 10, round = Math.floor(at / n), k = at - round * n, a = k % across, b = Math.floor(k / across), [across_, up_] = [[1, 1], [-1, -1], [-1, 1], [1, -1]][((round % 4) + 4) % 4];
    out.push([Math.max(x0, i * w), Math.max(y0, j * h), Math.min(x1, (i + 1) * w), Math.min(y1, (j + 1) * h), across_, (across_ > 0 ? a - i : a + 1 + i) * w, up_, (up_ > 0 ? b - j : b + 1 + j) * h]);
  }
  return out;
}

// ------------------------------------------------------------- pictograms
/** The restroom man, drawn on a 2D canvas. (x, y) is the centre, h the height. */
export function drawMan(c, x, y, h, color) {
  const u = h / 100;
  c.save();
  c.translate(x, y - h / 2);
  c.scale(u, u);
  c.fillStyle = color;
  c.beginPath(); c.arc(0, 9, 9, 0, 7); c.fill();
  const rr = (a, b, w, hh, r) => { c.beginPath(); c.roundRect(a, b, w, hh, r); c.fill(); };
  rr(-20, 21, 40, 36, [10, 10, 0, 0]);
  c.globalCompositeOperation = 'source-over';
  rr(-20, 21, 8.5, 39, 4.2); rr(11.5, 21, 8.5, 39, 4.2);
  rr(-10.5, 30, 10, 70, 5); rr(0.5, 30, 10, 70, 5);
  rr(-10.5, 30, 21, 30, 0);
  c.restore();
}

export function signTexture(key, w, h, draw) { return cachedCanvas(key, w, h, draw); }

export function plateMaterial(texture, { rough = 0.35, metal = 0, emissive = 0 } = {}) {
  const m = new THREE.MeshStandardMaterial({ map: texture, roughness: rough, metalness: metal, transparent: true, alphaTest: 0.35 });
  if (emissive) { m.emissive = new THREE.Color(0xffffff); m.emissiveMap = texture; m.emissiveIntensity = emissive; }
  return m;
}

/** Enamel number plate for a urinal, in the venue's sign colours. */
export function numberPlate(n, sign, width, depth) {
  const geo = cached(`enamel-${width}-${depth}`, () => {
    const p = new THREE.Shape(), r = width * 0.16, a = width / 2 - r - 0.004;
    for (const [x, y, angle] of [[a, a, 0], [-a, a, 1], [-a, -a, 2], [a, -a, 3]]) p.absarc(x, y, r, angle * Math.PI / 2, (angle + 1) * Math.PI / 2, false);
    const g = new THREE.ExtrudeGeometry(p, { depth: 0.013, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 3, curveSegments: 5 });
    const { position, uv } = g.attributes;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i) / width + 0.5, position.getY(i) / width + 0.5);
    g.translate(0, 0, 0.004);
    if (!depth) return g;
    const back = new RoundedBoxGeometry(width * 0.76, width * 0.6, depth, 1, 0.006);
    back.attributes.uv.array.fill(0.018);
    return welded([[back, 0, 0, -depth / 2], [g]]);
  });
  const map = signTexture(`num${n}${sign.bg}${sign.fg}`, 256, 256, (c, w) => {
    c.fillStyle = sign.bg; c.fillRect(0, 0, w, w);
    c.lineWidth = 10; c.strokeStyle = sign.fg; c.beginPath(); c.roundRect(16, 16, w - 32, w - 32, 29); c.stroke();
    c.fillStyle = sign.fg; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `900 ${n > 9 ? 163 : 199}px ${FONT}`;
    c.fillText(n, w / 2, w / 2 + (n > 9 ? 15 : 18), 200);
  });
  const enamel = std(0xffffff, 0.44, 0.025, { map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.21 });
  return shadows(new THREE.Mesh(geo, enamel), false);
}

export const glowTexture = () => cachedCanvas('glow', 128, 128, (c, w) => {
  const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.45)'); g.addColorStop(0.6, 'rgba(255,255,255,.09)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, w, w);
});
/** The light round a glowing ring whose radius is 0.6 of the way to the edge, for the wall behind it. */
export const ringGlow = () => cachedCanvas('ring-glow', 256, 256, (c, w) => {
  const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); for (let i = 0; i <= 40; i++) { const r = i / 40, d = Math.abs(r - 0.6), v = (0.06 / (0.06 + d)) ** 1.5 * Math.min(1, (1 - r) / 0.22) * (r < 0.6 ? 0.75 : 1); g.addColorStop(r, `rgba(255,255,255,${v.toFixed(3)})`); }
  c.fillStyle = g; c.fillRect(0, 0, w, w);
});

/** Where to stand: a pair of soles, white with a dark edge, so that they show on any floor whatever colour they're given. `edge` is how broad that is, which has to be more where they're drawn small. */
export const footprints = (edge = 22) => cachedCanvas(`feet${edge}`, 256, 384, (c, w, h) => {
  for (const s of [-1, 1]) for (const [fat, ink] of [[edge, 'rgba(10,14,22,.8)'], [0, '#fff']]) {
    c.save(); c.translate(w / 2 + s * 55, h / 2); c.rotate(s * 0.1); c.scale(s * 1.02, 1.42); c.fillStyle = c.strokeStyle = ink; c.lineWidth = fat; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(-3, -108); c.bezierCurveTo(30, -110, 45, -72, 41, -30); c.quadraticCurveTo(39, -8, 33, 14); c.quadraticCurveTo(0, 24, -31, 12); c.bezierCurveTo(-37, -8, -41, -22, -40, -42); c.bezierCurveTo(-39, -84, -26, -107, -3, -108); c.closePath(); if (fat) c.stroke(); c.fill();
    c.beginPath(); c.moveTo(-28, 40); c.quadraticCurveTo(0, 48, 31, 41); c.bezierCurveTo(35, 74, 28, 106, 2, 107); c.bezierCurveTo(-25, 107, -32, 74, -28, 40); c.closePath(); if (fat) c.stroke(); c.fill(); c.restore();
  }
});

/** The mat they're on: dark, with a bright border. */
export const ringTexture = () => cachedCanvas('ring', 256, 320, (c, w, h) => {
  const r = (m, k) => { c.beginPath(); c.roundRect(m, m * 1.15, w - 2 * m, h - 2.3 * m, k); }; c.fillStyle = 'rgba(10,14,22,.86)'; r(10, 54); c.fill();
  c.strokeStyle = '#fff'; c.lineWidth = 13; r(23, 44); c.stroke();
});

/** An occupied destination. Keep the white bar readable on dark floors
 * and a dark keyline around the rim for polished or patterned tiles. */
export const reservedTexture = () => cachedCanvas('reserved', 256, 256, (c) => {
  c.translate(128, 128);
  const disc = (r, color) => {
    c.fillStyle = color; c.beginPath(); c.arc(0, 0, r, 0, 2 * Math.PI); c.fill();
  };
  disc(127, '#330d17'); disc(121, '#fffaf4'); disc(113, '#e83b26');
  c.beginPath(); c.roundRect(-69, -27, 138, 54, 8); c.fillStyle = '#fff'; c.fill();
});

/** Soft pool of colour on the floor under one slot. */
export const poolTexture = () => cachedCanvas('pool', 128, 256, (c, w, h) => {
  const im = c.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = Math.abs(x / (w - 1) - 0.5) * 2, v = y / (h - 1), q = (y * w + x) * 4, e = (1 - u ** 6) * Math.min(1, v * 6) * (1 - v) ** 1.2; im.data.set([255, 255, 255, 255 * Math.max(0, e)], q); } c.putImageData(im, 0, 0);
});
/** Light falling through an open door. */
export const spillTexture = () => cachedCanvas('spill', 256, 256, (c, w) => {
  const im = c.createImageData(w, w); for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const v = y / (w - 1), half = 0.25 + v * 0.17, u = Math.abs(x / (w - 1) - 0.5), soft = 0.015 + v * 0.09, e = Math.min(1, Math.max(0, (half - u) / soft)) * (1 - v) ** 1.6; im.data.set([255, 255, 255, 255 * e], (y * w + x) * 4); } c.putImageData(im, 0, 0);
});
export const waveTexture = () => cachedCanvas('wave', 256, 256, (c, w) => {
  const g = c.createRadialGradient(w / 2, w / 2, w * 0.36, w / 2, w / 2, w * 0.49); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,.12)'); g.addColorStop(0.76, 'rgba(255,255,255,.5)'); g.addColorStop(0.88, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w);
});
/** Beams of light, as they'd fan out from behind somebody's head, by turns long and short. Each blurs at the sides the further it goes, and has died away before it ends: light added to a dark
 *  wall shows down to a hundredth of its strength, so a fade that's even in numbers looks cut off with scissors. */
export const gloryTexture = () => cachedCanvas('glory', 512, 512, (c, w) => {
  const im = c.createImageData(w, w), r = w / 2, turn = Math.PI * 2, ease = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k)), fall = (d, far) => (d < far ? (1 - (d / far) ** 1.5) ** 2.4 : 0);
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
    const p = x + 0.5 - r, q = y + 0.5 - r, d = Math.hypot(p, q) / r; if (d >= 0.97) continue;
    const a = (Math.atan2(q, p) / turn + 1) * 18, i = Math.round(a), short = i % 2, off = (Math.abs(a - i) * turn) / 18, soft = 0.018 + 0.05 * d + 0.006 / (d + 0.01);
    const beam = 0.8 * fall(d, short ? 0.74 : 0.97) * ease(((short ? 0.075 : 0.12) - off) / soft / 2 + 0.5), glow = 0.8 * fall(d, 0.62) ** 1.3, much = 1 - (1 - beam) * (1 - glow); im.data.set([255, 255, 255, 255 * much], (y * w + x) * 4);
  } c.putImageData(im, 0, 0);
});
export const sparkTexture = () => cachedCanvas('spark', 128, 128, (c, w) => {
  c.fillStyle = '#fff'; c.translate(w / 2, w / 2); c.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, r = i % 2 ? 11 : 60; c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } c.fill();
});

/**
 * Lets a material go. three.js knows a hand-written shader by a number, which it gives out anew once the last material with that text has gone, and then
 * the shader is made again too. So the first with each text stays behind, emptied, to hold its number.
 */
export function drop(m) {
  if (m.isShaderMaterial) { const text = m.vertexShader + m.fragmentShader; if (!held.has(text)) { held.set(text, m); for (const k in m.uniforms) delete m.uniforms[k]; } if (held.get(text) === m) return; }
  m.dispose();
}
export const held = new Map();
/** Frees everything a stage created that isn't in a shared cache. */
export function disposeTree(root, keep = new Set()) {
  root.traverse((o) => {
    if (o.isInstancedMesh) o.dispose();
    if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
    for (const m of [].concat(o.material ?? [])) {
      if (keep.has(m) || m.userData.shared) continue;
      if (m.map && !m.map.userData.shared && !m.userData.keepMap) m.map.dispose();
      drop(m);
    }
  });
}
