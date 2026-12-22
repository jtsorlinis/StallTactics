// Shared building blocks: materials, primitive meshes, signs and decals.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { canvasTexture, cachedCanvas } from '../core/textures.js';
import { cached } from '../core/sdf.js';

export const FONT = '"Overpass Variable", "Overpass", Arial, sans-serif';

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
export function numberPlate(n, sign) {
  return signTexture(`num${n}${sign.bg}${sign.fg}`, 256, 256, (c, w) => {
    c.fillStyle = sign.bg; c.beginPath(); c.roundRect(8, 8, w - 16, w - 16, 46); c.fill();
    c.lineWidth = 9; c.strokeStyle = sign.fg; c.beginPath(); c.roundRect(24, 24, w - 48, w - 48, 32); c.stroke();
    c.fillStyle = sign.fg; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `900 ${n > 9 ? 128 : 154}px ${FONT}`;
    c.fillText(n, w / 2, w / 2 + 14);
  });
}

export function neonSign(text, color, { w = 512, h = 192, size = 120, font = FONT, weight = 700, k = 3.2, draw } = {}) {
  const tex = canvasTexture(w, h, (c) => {
    c.lineJoin = c.lineCap = 'round';
    const go = () => {
      if (draw) draw(c, w, h);
      else { c.font = `${weight} ${size}px ${font}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.strokeText(text, w / 2, h / 2 + size * 0.06); }
    };
    c.strokeStyle = 'rgba(255,255,255,.10)'; c.lineWidth = 26; go();
    c.strokeStyle = 'rgba(255,255,255,.16)'; c.lineWidth = 15; go();
    c.strokeStyle = '#fff'; c.lineWidth = 6.5; go();
  });
  const mat = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(color).multiplyScalar(k), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  return mat;
}

export const glowTexture = () => cachedCanvas('glow', 128, 128, (c, w) => {
  const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.45)'); g.addColorStop(0.6, 'rgba(255,255,255,.09)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, w, w);
});
export const puffTexture = () => cachedCanvas('puff', 256, 256, (c, w) => {
  // overlapping soft blobs read as smoke rather than a round dot
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 46; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * w * 0.27, rad = w * (0.07 + r() * 0.13);
    const x = w / 2 + Math.cos(a) * d, y = w / 2 + Math.sin(a) * d;
    const g = c.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, 'rgba(255,255,255,.2)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, w, w);
  }
});

export const footprints = () => cachedCanvas('feet', 256, 256, (c, w) => {
  c.fillStyle = '#fff';
  for (const s of [-1, 1]) {
    c.save(); c.translate(w / 2 + s * 46, w / 2); c.rotate(s * 0.1);
    c.beginPath(); c.ellipse(0, -34, 30, 52, 0, 0, 7); c.fill();
    c.beginPath(); c.roundRect(-24, 34, 48, 46, [6, 6, 22, 22]); c.fill();
    c.restore();
  }
});

export const ringTexture = () => cachedCanvas('ring', 256, 256, (c, w) => {
  c.strokeStyle = '#fff'; c.lineWidth = 9;
  c.beginPath(); c.roundRect(22, 22, w - 44, w - 44, 52); c.stroke();
  const g = c.createRadialGradient(w / 2, w / 2, w * 0.1, w / 2, w / 2, w * 0.5);
  g.addColorStop(0, 'rgba(255,255,255,.06)'); g.addColorStop(0.8, 'rgba(255,255,255,.26)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.beginPath(); c.roundRect(22, 22, w - 44, w - 44, 52); c.fill();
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
  const g = c.createRadialGradient(w / 2, w / 2, w * 0.28, w / 2, w / 2, w * 0.49); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.72, 'rgba(255,255,255,.55)'); g.addColorStop(0.86, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w);
});
export const sparkTexture = () => cachedCanvas('spark', 128, 128, (c, w) => {
  c.fillStyle = '#fff'; c.translate(w / 2, w / 2); c.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, r = i % 2 ? 11 : 60; c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } c.fill();
});

/** Frees everything a stage created that isn't in a shared cache. */
export function disposeTree(root, keep = new Set()) {
  root.traverse((o) => {
    if (o.isInstancedMesh) o.dispose();
    if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
    for (const m of [].concat(o.material ?? [])) {
      if (keep.has(m) || m.userData.shared) continue;
      if (m.map && !m.map.userData.shared && !m.userData.keepMap) m.map.dispose();
      m.dispose();
    }
  });
}
