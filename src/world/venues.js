// The venues: palette, surfaces, fixtures, dressing and lighting.
import * as THREE from 'three';
import { tiles, plaster, brick, block, panels, damask, concrete, shuttered, planks, veneer, canvasTexture, later } from '../core/textures.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { box, cyl, ball, plane, tube, std, glow, drawMan, FONT, signTexture, glowTexture, ringGlow, ADD, OVER } from './kit.js';
import { festoon, lettering, neon, pint } from './neon.js';
import { cached } from '../core/sdf.js';
import { adrift, ashStand, banner, basin, battens, bin, brushed, chandelier, coffer, cornice, cups, dryer, fit, keg, litter, painting, pendant, picture, plant, sconce, scrubbed, suitcase, towels } from './fittings.js';
import gent from '../assets/portraits/gent.webp';
import king from '../assets/portraits/king.webp';
import { EXPRESS } from './express.js';
import { orbit } from './scenery.js';
import { atlasSome } from './atlas.js';
import { pipe, sprinklers, stopcock, weathered } from './pipes.js';
import { hoses, overheads } from './station.js';

for (const who of [gent, king]) picture(who); // sent for now, so that they're on the wall before anyone gets as far as the casino

export const surf = (set, extra = {}) => {
  const m = new THREE.MeshStandardMaterial({ map: set.map, normalMap: set.normalMap, roughnessMap: set.roughnessMap, metalnessMap: set.roughnessMap, roughness: 1, metalness: 1, ...extra });
  m.userData.maps = [set.map, set.normalMap, set.roughnessMap];
  return m;
};
/** Slabs `w` by `h`, out of a picture `meters` across, each from some other place in it. See slabs() in kit.js. */
const shuffled = (m, w, h, meters) => { m.userData.slab = { w, h, across: Math.round(meters / w), up: Math.round(meters / h) }; return m; };
export const chrome = (c = 0xdfe6ea, r = 0.14) => std(c, r, 1, { envMapIntensity: 1.6 });
export const porcelain = (color = 0xf7f8f6, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 0.95, ...o });

/**
 * A ceiling, lit by what bounces up off the floor. The lamps are all fixed to it or hang from it, so on their own they
 * would leave it black, and it is a good part of the picture in the long rooms. `like` lends it a surface that the room
 * has already baked.
 */
export const overhead = (color, bounce, like = null, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, emissive: color, emissiveIntensity: bounce, ...(like && { map: like.map, emissiveMap: like.map, normalMap: like.normalMap }), ...o });
/** A box whose uv is in metres, u running the long way: for a beam with a surface of its own. */
const measured = (w, h, d, r) => cached(`measured${w.toFixed(3)},${h},${d}`, () => {
  const g = new RoundedBoxGeometry(w, h, d, 1, r), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, long = w > d ? 0 : 2;
  for (let i = 0; i < p.count; i++) { const P = [p.getX(i), p.getY(i), p.getZ(i)], N = [n.getX(i), n.getY(i), n.getZ(i)].map(Math.abs), face = N.indexOf(Math.max(...N)), [a, b] = [0, 1, 2].filter((k) => k !== face).sort((x, y) => (y === long) - (x === long)); uv.setXY(i, P[a], P[b] + face * 0.45); } return g;
});
/** The same box many times over, in one draw: beams, slats and strip lights. `at` is a list of centres. */
export function many(g, mat, w, h, d, at, { r = 0.01, geo = null } = {}) {
  const m = new THREE.InstancedMesh(geo ?? cached(`many${w.toFixed(3)},${h},${d}`, () => new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2.01, h / 2.01, d / 2.01))), mat, at.length), o = new THREE.Matrix4();
  at.forEach((p, i) => m.setMatrixAt(i, o.makeTranslation(...p))); m.computeBoundingSphere(); g.add(m); return m;
}
const REACH = 17.5; // how far out from the wall a ceiling is dressed: as much of it as any camera sees. An upright phone stands a long way back from a long row

// ----------------------------------------------------------------- dressing
// Ribbed privacy glass. The lights behind this row are outside the building.
function clerestory(g, c) {
  const glass = signTexture('ribbed', 1024, 256, (ctx, w, h) => {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#93c6ef'); sky.addColorStop(0.50, '#e6f2ff'); sky.addColorStop(0.89, '#ffefd9'); sky.addColorStop(1, '#becedf');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
    ctx.filter = 'blur(10px)';
    for (let j = 0; j < 12; j++) {
      ctx.fillStyle = 'rgba(52, 101, 123, .38)';
      ctx.fillRect(j * 91, h * (0.78 + 0.13 * Math.sin(j * 21.37)), 70, h);
    }
    ctx.filter = 'none';
    for (let i = 0; i < w; i += 6) {
      ctx.fillStyle = 'rgba(58,108,149,.16)'; ctx.fillRect(i, 0, 2, h);
      ctx.fillStyle = 'rgba(255,255,255,.52)'; ctx.fillRect(i + 2, 0, 1, h);
    }
  });
  const f = c.s.trim, x = c.left;
  box(g, std(0x647581, 0.3), 0.04, 1.046, 3.686, x + 0.017, 2.59, 2.34, { cast: false });
  plane(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.38, 2.53, 2.78), map: glass }), 3.6, 0.97, x + 0.039, 2.59, 2.34).rotation.y = Math.PI / 2;
  many(g, f, 0.075, 1.022, 0.046, [0, 1, 2, 3, 4].map(i => [x + 0.043, 2.59, 0.54 + 0.9 * i]));
  many(g, f, 0.079, 0.038, 3.67, [-1, 0, 1].map(i => [x + 0.044, 2.59 + i * 0.485, 2.34]));
  box(g, f, 0.15, 0.045, 3.77, x + 0.075, 2.075, 2.34, { cast: false, r: 0.007 });
}

function poster(g, draw, w, h, x, y, { frame = 0x1b1b1d, px = 512, z = 0.02, tilt = 0 } = {}) {
  g.shade?.wall(x, y, w + 0.045, h + 0.045, 0.014, 0.069);
  const tex = canvasTexture(px, Math.round(px * h / w), draw);
  const p = new THREE.Group();
  box(p, std(frame, 0.45), w + 0.06, h + 0.06, 0.03, 0, 0, 0, { r: 0.006 });
  plane(p, std(0xffffff, 0.5, 0, { map: tex }), w, h, 0, 0, 0.0165);
  p.position.set(x, y, z); p.rotation.z = tilt;
  g.add(p);
  return p;
}
/** The hero on a better day, as the firm's photographer caught him: tie straight, and in no hurry at all. */
function employee(c, w, h) {
  const disc = (x, y, rx, ry, fill, a = 0) => { c.fillStyle = fill; c.beginPath(); c.ellipse(x, y, rx, ry, a, 0, 7); c.fill(); }, shade = (x, y, r0, r1, ...stops) => { const g = c.createRadialGradient(x, y, r0, x, y, r1); stops.forEach(([at, col]) => g.addColorStop(at, col)); return g; }, shape = (fill, ...p) => { c.fillStyle = fill; c.beginPath(); p.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x, y)); c.closePath(); c.fill(); };
  c.fillStyle = '#f5f0e3'; c.fillRect(0, 0, w, h); c.fillStyle = '#173a6b'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `900 82px ${FONT}`; c.fillText('EMPLOYEE', w / 2, 66); c.font = `900 50px ${FONT}`; c.fillText('OF THE MONTH', w / 2, 124);
  const X = w / 2, Y = 300, R = 112, L = 44, T = 160, B = 556; c.save(); c.beginPath(); c.rect(L, T, w - 2 * L, B - T); c.clip(); c.fillStyle = shade(X - 30, Y - 10, 30, 330, [0, '#c4e0ee'], [0.5, '#7fb2d0'], [1, '#35658f']); c.fillRect(0, T, w, B - T);
  c.fillStyle = shade(X - 60, B - 80, 20, 250, [0, '#ffcf1f'], [0.6, '#f5ad06'], [1, '#cf7d02']); c.beginPath(); c.moveTo(X - 178, B); c.bezierCurveTo(X - 172, B - 78, X - 120, B - 96, X - 52, B - 106); c.lineTo(X + 52, B - 106); c.bezierCurveTo(X + 120, B - 96, X + 172, B - 78, X + 178, B); c.fill();
  shape('#e5ded2', [X - 38, B - 124], [X + 38, B - 124], [X + 38, B - 100], [X - 38, B - 100]);
  c.save(); c.beginPath(); c.moveTo(X - 15, B - 100); c.lineTo(X + 15, B - 100); c.lineTo(X + 34, B); c.lineTo(X - 34, B); c.clip(); c.fillStyle = '#1c3a86'; c.fillRect(X - 40, B - 110, 80, 120); for (let i = 0; i < 6; i++) { c.save(); c.translate(X, B - 104 + i * 25); c.rotate(-0.55); c.fillStyle = i % 2 ? '#e8b43a' : '#eef2f7'; c.fillRect(-60, 0, 120, 7); c.restore(); } c.restore();
  shape('#16306f', [X - 19, B - 122], [X + 19, B - 122], [X + 12, B - 94], [X - 12, B - 94]); shape('#fbfaf6', [X - 38, B - 124], [X - 3, B - 112], [X - 30, B - 78], [X - 64, B - 104]); shape('#ece9e0', [X + 38, B - 124], [X + 3, B - 112], [X + 30, B - 78], [X + 64, B - 104]);
  disc(X, Y, R, R, shade(X - 34, Y - 44, 6, R * 1.62, [0, '#ffe55c'], [0.42, '#ffcb14'], [0.78, '#f6a406'], [1, '#d97a02'])); for (const s of [-1, 1]) disc(X + s * 62, Y + 24, 30, 24, shade(X + s * 62, Y + 24, 0, 30, [0, 'rgba(245,86,20,.55)'], [1, 'rgba(245,86,20,0)'])); disc(X - 42, Y - 62, 24, 13, 'rgba(255,255,255,.85)', -0.6); disc(X - 2, Y - 84, 8, 5, 'rgba(255,255,255,.8)', -0.1);
  c.strokeStyle = c.fillStyle = '#140b08'; c.lineCap = 'round'; c.lineWidth = 8; for (const s of [-1, 1]) { disc(X + s * 34, Y - 8, 12, 18, '#140b08'); disc(X + s * 34 - 4, Y - 15, 5, 6, '#fff'); disc(X + s * 34 + 4, Y + 1, 2.4, 3, '#fff'); c.beginPath(); c.moveTo(X + s * 20, Y - 42); c.quadraticCurveTo(X + s * 36, Y - 56, X + s * 54, Y - 44); c.stroke(); }
  const grin = () => { c.beginPath(); c.moveTo(X - 36, Y + 34); c.quadraticCurveTo(X, Y + 48, X + 36, Y + 34); c.quadraticCurveTo(X + 26, Y + 76, X, Y + 76); c.quadraticCurveTo(X - 26, Y + 76, X - 36, Y + 34); c.closePath(); }; c.fillStyle = '#5a1212'; grin(); c.fill(); c.save(); c.clip(); c.fillStyle = '#fff'; c.fillRect(X - 40, Y + 30, 80, 22); disc(X, Y + 80, 22, 16, '#ec5a4c'); c.restore(); c.lineWidth = 6; c.lineJoin = 'round'; grin(); c.stroke(); c.restore();
  const brass = c.createLinearGradient(90, 0, w - 90, 0); [['#b98a35', 0], ['#f3dd9a', 0.3], ['#cfa24a', 0.55], ['#ecd18a', 0.8], ['#a97c2c', 1]].forEach(([col, at]) => brass.addColorStop(at, col)); c.fillStyle = brass; c.fillRect(82, h - 86, w - 164, 56); c.fillStyle = '#7a5518'; for (const x of [96, w - 96]) disc(x, h - 58, 5, 5, '#7a5518'); c.fillStyle = '#3d2a0c'; c.font = `800 31px ${FONT}`; c.fillText('HOLDS IT TOGETHER', w / 2, h - 56);
}
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
/** A screen of departures on two rods from the ceiling. All of them are real places. */
function departures(g, c, x, y) {
  const W = 1.7, H = 0.66, tex = canvasTexture(1280, 496, (k, w, h) => {
    k.fillStyle = '#070b12'; k.fillRect(0, 0, w, h); k.fillStyle = '#16284a'; k.fillRect(0, 0, w, 98); k.textBaseline = 'middle'; k.fillStyle = '#ffc800'; k.save(); k.translate(72, 50); k.rotate(0.9); k.scale(1.02, 1.02);
    k.beginPath(); k.moveTo(0, -36); k.bezierCurveTo(5, -36, 6, -24, 6, -14); for (const [a, b] of [[34, 8], [34, 16], [6, 8], [5, 23], [14, 30], [14, 35], [0, 31], [-14, 35], [-14, 30], [-5, 23], [-6, 8], [-34, 16], [-34, 8], [-6, -14]]) k.lineTo(a, b); k.bezierCurveTo(-6, -24, -5, -36, 0, -36); k.fill(); k.restore();
    k.font = `900 60px ${FONT}`; k.fillText('Departures', 130, 54); k.textAlign = 'right'; k.fillStyle = '#fff'; k.fillText('09:41', w - 36, 54); k.textAlign = 'left';
    [['09:45', 'Flushing', '18', 'Boarding', '#5fe08a'], ['09:50', 'Pisa', '24', 'On time', '#dfe7f2'], ['10:05', 'Wee Waa', '31', 'Delayed', '#ffa23b'], ['10:10', 'Bath', '42', 'Last call', '#ff5b4a']].forEach(([at, to, gate, how, ink], i) => { const q = 98 + i * 99.5; k.fillStyle = i % 2 ? '#0d1522' : '#070b12'; k.fillRect(0, q, w, 99.5); k.font = `700 56px ${FONT}`; [['#ffd84a', at, 36], ['#ffffff', to, 250], ['#ffd84a', gate, 710], [ink, how, 880]].forEach(([col, txt, px]) => { k.fillStyle = col; k.fillText(txt, px, q + 53); }); });
  });
  const m = std(0x05070b, 0.3, 0, { emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 1.05 }), black = std(0x14171c, 0.4), z = 0.17; c.emit(m); box(g, black, W + 0.07, H + 0.07, 0.055, x, y, z, { r: 0.014 }); plane(g, m, W, H, x, y, z + 0.0285);
  for (const s of [-1, 1]) cyl(g, black, 0.012, 0.012, c.H - y - H / 2, x + s * 0.52, (c.H + y + H / 2) / 2, z, { seg: 12 });
  const blank = std(0x05070b, 0.3, 0, { emissive: 0x0d1522, emissiveIntensity: 1.05 }), gone = plane(g, blank, 0.5, 0.115, x + W * 0.329, y - H * 0.4, z + 0.0292); c.emit(blank); gone.visible = false; if (!calm) c.tick((_, t) => { gone.visible = t % 1.5 > 1.05; }); // the last call blinks
}
function clock(g, x, y, c, rim = 0x22262c) {
  g.shade?.wall(x, y, 0.398, 0.398, 0.2, 0.059);
  cyl(g, std(rim, 0.4), 0.2, 0.2, 0.05, x, y, 0.03, { seg: 40 }).rotation.x = Math.PI / 2;
  const tex = canvasTexture(256, 256, (c) => {
    c.fillStyle = '#fbfaf5'; c.fillRect(0, 0, 256, 256); c.translate(128, 128); c.fillStyle = '#16191f';
    for (let i = 0; i < 12; i++) { c.save(); c.rotate(i * Math.PI / 6); c.fillRect(-4, -116, 8, i % 3 ? 16 : 30); c.restore(); }
    c.lineCap = 'round'; c.strokeStyle = '#16191f'; c.lineWidth = 11; c.beginPath(); c.moveTo(0, 0); c.lineTo(38, -46); c.stroke();
    c.lineWidth = 7; c.beginPath(); c.moveTo(0, 0); c.lineTo(-22, -92); c.stroke(); c.beginPath(); c.arc(0, 0, 9, 0, 7); c.fill();
  });
  const f = new THREE.Mesh(new THREE.CircleGeometry(0.178, 40), std(0xffffff, 0.4, 0, { map: tex })); f.position.set(x, y, 0.057); g.add(f);
  const hand = new THREE.Group(); hand.position.set(x, y, 0.064); g.add(hand); const red = std(0xd8322a, 0.4); box(hand, red, 0.007, 0.185, 0.004, 0, 0.052, 0, { r: 0.001 }); cyl(hand, red, 0.012, 0.012, 0.008, 0, 0, 0).rotation.x = Math.PI / 2;
  c.tick((_, t) => { const s = Math.floor(t), q = t - s; hand.rotation.z = -(s - Math.exp(-q * 16) * Math.cos(q * 42)) * Math.PI / 30; }); // jumps to each second, and quivers there
}
function halo(g, color, k, x, y, z, s, ctx) {
  const m = new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(color).multiplyScalar(k), ...ADD });
  const sp = new THREE.Sprite(m); sp.position.set(x, y, z); sp.scale.setScalar(s); g.add(sp); ctx.emit(m); ctx.noReflect(sp);
  return sp;
}
/** The air lit up under a lamp. It thins out as the camera nears it: from close to, it would be a bright wedge with an edge. */
function coneOfLight(g, color, k, x, y, z, r0, r1, h, ctx) {
  const mat = new THREE.ShaderMaterial({
    ...ADD, side: THREE.DoubleSide,
    uniforms: { c: { value: new THREE.Color(color) }, k: { value: k } },
    vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vD; void main(){ vUv=uv; vec4 p=modelViewMatrix*vec4(position,1.); vD=-p.z; vN=normalize(normalMatrix*normal); vV=normalize(-p.xyz); gl_Position=projectionMatrix*p; }',
    fragmentShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vD; uniform vec3 c; uniform float k; void main(){ float f=pow(min(abs(dot(vN,vV)),1.),2.2)*smoothstep(3.2,6.4,vD), h=clamp(vUv.y,0.,1.); gl_FragColor=vec4(c*k*f*h*h, 1.); }',
  });
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, 40, 1, true), mat);
  m.position.set(x, y - h / 2, z); g.add(m);
  ctx.onPower((p) => { mat.uniforms.k.value = k * p; }); ctx.noReflect(m);
}

/** The light a glowing strip along the foot of the wall throws up the wall and out over the floor, `y` up and `z` out from it. It is brightest beside the strip, and fades. Where the strip stops at a doorway, its `open` end (-1 the left, 1 the right), the light tails off along the floor as well. */
function spill(g, ctx, color, k, x0, x1, { y = 0.1, z = 0.03, up = 0.7, out = 1.1, open = 0 } = {}) {
  const pos = [], col = [], idx = [], N = 8, end = open > 0 ? x1 : x0, xs = open ? [...[-1.2, -0.7, -0.4, -0.2, -0.08, 0, 0.08, 0.2, 0.4, 0.7, 1.2].map((e) => end - open * e).filter((x) => (open > 0 ? x > x0 : x < x1)), open > 0 ? x0 : x1].sort((a, b) => a - b) : [x0, x1], M = xs.length;
  for (const wall of [0, 1]) for (let j = 0; j <= N; j++) for (const x of xs) { const t = (j / N) ** 1.8, d = 0.02 + t * (wall ? up : out), e = (end - x) * open, f = ((0.05 / (0.05 + d)) ** 1.15 - 0.03) * (1 - t) ** 0.7 * (open ? 0.5 + (0.5 * e) / Math.hypot(e, d) : 1); pos.push(wall ? Math.min(x1, Math.max(x0, x)) : x, wall ? y + d : 0.004, wall ? z : z + d); col.push(f, f, f); }
  for (const wall of [0, 1]) for (let j = 0; j < N; j++) for (let i = 0; i + 1 < M; i++) { const a = (wall * (N + 1) + j) * M + i, b = a + 1, c = a + M, d = c + 1; if (wall) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), vertexColors: true, ...ADD })); g.add(m); ctx.emitMesh(m); ctx.noReflect(m);
}

/** A frame for a row of round-cornered panes, or, with `seal`, the rubber lining around each of them. */
const porthole = (w, n, seal = false) => cached(`porthole${w.toFixed(3)},${n},${seal}`, () => {
  const round = (s, x, y, a, b, r) => { s.moveTo(x - a + r, y - b); s.lineTo(x + a - r, y - b); s.absarc(x + a - r, y - b + r, r, -Math.PI / 2, 0); s.lineTo(x + a, y + b - r); s.absarc(x + a - r, y + b - r, r, 0, Math.PI / 2); s.lineTo(x - a + r, y + b); s.absarc(x - a + r, y + b - r, r, Math.PI / 2, Math.PI); s.lineTo(x - a, y - b + r); s.absarc(x - a + r, y - b + r, r, Math.PI, Math.PI * 1.5); return s; };
  const p = w / n, at = Array.from({ length: n }, (_, i) => -w / 2 + p * (i + 0.5)); if (seal) return new THREE.ExtrudeGeometry(at.map((x) => { const s = round(new THREE.Shape(), x, 0, p / 2 - 0.012, 0.426, 0.115); s.holes.push(round(new THREE.Path(), x, 0, p / 2 - 0.052, 0.386, 0.09)); return s; }), { depth: 0.03, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2, curveSegments: 8 });
  const s = round(new THREE.Shape(), 0, 0, w / 2 + 0.11, 0.53, 0.16); s.holes = at.map((x) => round(new THREE.Path(), x, 0, p / 2 - 0.044, 0.394, 0.1)); return new THREE.ExtrudeGeometry(s, { depth: 0.052, bevelThickness: 0.018, bevelSize: 0.016, bevelSegments: 3, curveSegments: 10 });
});

/** Recessed fittings under the wall-washing downlights set in `light.down`. */
export function cans(g, c, v, color, k = 5, down = 0) {
  const d = v.light.down, y = c.H - down; for (const x of spread(c.left, c.right, d.every)) { cyl(g, c.s.trim, 0.075, 0.075, 0.03, x, y - 0.012, d.z, { cast: false }); c.emitMesh(cyl(g, glow(color, k), 0.052, 0.052, 0.01, x, y - 0.029, d.z, { cast: false })); }
}
export const spread = (a, b, every) => { const n = Math.max(1, Math.round((b - a) / every)); return Array.from({ length: n }, (_, i) => a + (b - a) * (i + 0.5) / n); };

// ------------------------------------------------------------------ venues
export const VENUES = {
  office: {
    sign: { bg: '#1c4fa1', fg: '#ffffff' }, accent: '#ffc400', model: 'classic', flush: 'valve', divider: 'porcelain', hall: 0xffe9c4,
    split: 2.0, bpm: 'office', doorStyle: 'flush',
    light: { hemi: [0xd9eaff, 0xf1d4b1, 0.64], key: [0xffe5bf, 4.0], keyFrom: [-5.5, 3.85, 4.3], window: 1, env: 0.47,
      points: [{ color: 0xe8f5ff, i: 2.45, x: 0.53, y: 2.84, z: 2.75 }, { color: 0xc4e3ff, i: 3.4, x: 0.055, y: 2.65, z: 1.65, dist: 5 }, { color: 0xffeedb, i: 3.9, x: 0.76, y: 2.35, z: 4.25 }, { color: 0xbfeaff, i: 1.7, x: 0.855, y: 2.94, z: 0.71, dist: 4.5 }],
      down: { color: 0xffefd9, i: 10.8, every: 1.2, z: 0.31, focus: 2.6, edge: 1 } },
    glaze: [0xd7edff, 0.118],
    env: { room: 0x95aab5, floor: 0xc3b9ae, panels: [[0xffffff, 8, 4, 1, 0, 2.8, 2], [0xe4f7ff, 8, 1.34, 2, -5, 1.35, 3], [0xfff0d6, 3.8, 2.4, 1.6, 5, 1, 3]] },
    grade: { sat: 1.12, contrast: 1.05, shadow: 0x03070c, high: 0xfffdf8, vignette: 0.2, expose: 0.8 },
    surfaces: () => ({
      low: surf(tiles({ w: 0.16, color: 0x2389a0, grout: 0xdfe9e8, gap: 0.0028, bevel: 0.01, depth: 0.0032, vary: 0.1, rough: 0.12, wobble: 0.0022, meters: 1.92 })),
      high: surf(plaster({ color: 0xf3ecdd })),
      floor: surf(tiles({ w: 0.6, color: 0xe6ded0, grout: 0xb3aa9b, gap: 0.0022, bevel: 0.003, depth: 0.0012, vary: 0.02, rough: 0.22, stone: [[0xd3c7b4, 0.34], [0xf3ede2, 0.2], [0xc4b49b, 0.19], [0xacbdba, 0.12], [0xd7b797, 0.09], [0x9a958c, 0.06]], meters: 2.4 })),
      ceil: surf(tiles({ w: 0.6, color: 0xf3f2ec, grout: 0xc9c9c2, gap: 0.006, bevel: 0.004, rough: 0.9, vary: 0.015, meters: 2.4, px: 512 }), { emissive: 0xf3efe2, emissiveIntensity: 0.16 }),
      trim: std(0xf7f5ee, 0.4), door: surf(veneer()), frame: std(0xf7f5ee, 0.4),
      porcelain: porcelain(), chrome: chrome(), cake: std(0x2f7fe0, 0.6), divider: std(0xd8a262, 0.45), dividerRail: std(0xf7f5ee, 0.3),
    }),
    dress(g, c) {
      cans(g, c, VENUES.office, 0xfff0d0);
      clerestory(g, c);
      for (const x of spread(c.left, c.right, 2.4)) {
        for (const z of [1.5, 3.9]) { box(g, c.s.trim, 1.26, 0.03, 0.66, x, c.H - 0.005, z, { cast: false }); c.emitMesh(box(g, glow(0xf4fbff, z < 2 ? 3.4 : 2.2), 1.18, 0.02, 0.58, x, c.H - 0.018, z, { cast: false })); }
      }
      basin(g, c, c.s, c.far(0.8), { split: 2.0, glass: { lamps: [2.4, 2.4, 0.6, 0.3], warm: 0xfff6e6 }, soap: porcelain(0xf3f5f5), frame: std(0x9aa3a9, 0.46, 0.9) });
      dryer(g, porcelain(0xf3f5f5), std(0x23272d, 0.5), c.far(0.29), 1.32); bin(g, brushed(), c.far(0.33), 0.32); litter(g, c.far(0.52), 0.62, 0.038); plant(g, c.far(-0.06), 0.42, 0.92, { beside: c.far(0.33) });
      poster(g, (x, w, h) => {
        x.fillStyle = '#f6b83c'; x.fillRect(0, 0, w, h); x.fillStyle = '#e8873a'; x.beginPath(); x.arc(w / 2, h * 0.62, w * 0.34, 0, 7); x.fill();
        drawMan(x, w * 0.2, h * 0.52, h * 0.42, '#173a6b'); drawMan(x, w * 0.8, h * 0.52, h * 0.42, '#173a6b');
        x.fillStyle = '#173a6b'; x.textAlign = 'center'; x.font = `900 ${w * 0.15}px ${FONT}`; x.fillText('TEAMWORK', w / 2, h * 0.17);
        x.font = `700 ${w * 0.066}px ${FONT}`; x.fillText('starts with personal space', w / 2, h * 0.9);
      }, 0.6, 0.76, c.mid(-0.17), 2.686, { frame: 0xf7f5ee });
      clock(g, c.mid(0.2), 2.67, c); poster(g, employee, 0.5, 0.65, -c.dir * c.mid(0.44), 2.68, { frame: 0x6a4327 });
    },
  },

  bar: {
    sign: { bg: '#9c1f1a', fg: '#ffe9c2' }, accent: '#ff4fa3', model: 'classic', flush: 'valve', divider: 'wood', hall: 0xff8a3c,
    split: 2.0, doorStyle: 'panel', metal: 0xb08d4c,
    light: { hemi: [0xc4b8d6, 0x66503c, 0.92], key: [0xffdcb4, 2.9], env: 0.56, keyFrom: [-1.6, 5, 4.4], points: [{ color: 0xff3d93, i: 6, mid: -0.12, y: 2.42, z: 1.5, dist: 5 }, { color: 0x18d8c4, i: 6.5, mid: 0.3, y: 2.42, z: 0.8, dist: 5 }, { color: 0xffb066, i: 7.5, x: 0.5, y: 2.75, z: 2.7, dist: 9 }, { color: 0xffb066, i: 5, x: 0.08, y: 2.8, z: 1.5, dist: 6 }], down: { color: 0xffa24e, i: 9, every: 2.1, z: 1.75, y: 2.85, focus: 2.4 } },
    env: { room: 0x2a2028, floor: 0x1b1512, panels: [[0xffa75a, 9, 2, 1, 0, 2.6, 2.5], [0xff3f97, 7, 3, 1.2, -5, 1, 1], [0x21e0cc, 6, 2.4, 1.2, 5, 1, 1]] },
    grade: { sat: 1.18, contrast: 1.08, shadow: 0x0a0312, high: 0xfff6ea, vignette: 0.32, expose: 0.92 },
    surfaces: () => ({
      low: surf(tiles({ w: 0.2, h: 0.1, offset: 0.5, color: 0x1d6b48, grout: 0x1d1a16, gap: 0.0032, bevel: 0.012, depth: 0.004, vary: 0.16, rough: 0.14, wobble: 0.0035, grime: 0.55, meters: 2 })),
      high: surf(brick({ color: 0x7d3a2a, color2: 0x4d241c, grout: 0x2a211c })),
      floor: surf(tiles({ w: 0.25, color: 0x2a282b, color2: 0xa0957f, pattern: 'checker', grout: 0x14110e, gap: 0.002, bevel: 0.004, depth: 0.0015, vary: 0.08, rough: 0.26, grime: 0.5, meters: 2 })),
      ceil: surf(planks({ color: 0x6b4528, color2: 0x4a2d1a }), { emissive: 0x6b3f22, emissiveIntensity: 0.16 }), joist: overhead(0x3a2314, 0.12), trim: std(0x3a2013, 0.5), door: std(0x5b1d16, 0.45), frame: std(0x2c180e, 0.5),
      porcelain: porcelain(0xf1ead6, { roughness: 0.3 }), chrome: chrome(0xcab892, 0.3), bagShine: 0.24, cake: std(0xff5fa2, 0.6), divider: std(0x9c5a2a, 0.42), dividerRail: std(0xe8b04a, 0.3, 0.7, { envMapIntensity: 1.6 }),
    }),
    dress(g, c) {
      // joists, and a string of bulbs somebody put up one Christmas
      const joists = spread(c.left, c.right, 1.05).map((x) => x + 0.52).filter((x) => x < c.right - 0.1); c.emit(c.s.joist); many(g, c.s.joist, 0.13, 0.17, REACH, joists.map((x) => [x, c.H - 0.08, REACH / 2]));
      const hang = (x) => { const u = (((x - c.left) / 1.9) % 1 + 1) % 1; return c.H - 0.2 - 0.17 * (1 - (2 * u - 1) ** 2); }, wire = [], bulbs = [];
      for (let x = c.left + 0.02; x < c.right; x += 0.095) wire.push([x, hang(x), 3.1]); for (let x = c.left + 0.24; x < c.right - 0.1; x += 0.317) bulbs.push([x, hang(x), 3.1]);
      tube(g, std(0x0e0d0c, 0.7), wire, 0.006, { seg: wire.length * 2, cast: false }); festoon(g, c, bulbs, { skin: c.s.ceil, over: c.H });
      const enamel = std(0x1f4a38, 0.3, 0.1); for (const x of spread(c.left, c.right, 2.1)) {
        const lamp = new THREE.Group(); lamp.position.set(x, c.H, 1.75); g.add(lamp); // hangs from the ceiling, and swings a little to the band next door
        pendant(g, lamp, c, joists.some((j) => Math.abs(j - x) < 0.09) ? 0.165 : 0, enamel); c.emitMesh(ball(lamp, glow(0xffb45c, 6), 0.05, 0, -0.366, 0, { cast: false }));
        halo(lamp, 0xff9b3d, 0.62, 0, -0.45, 0, 1.1, c).scale.y = 0.54; coneOfLight(lamp, 0xff9a48, 0.08, 0, -0.34, 0, 0.17, 1.15, 2.7, c);
        if (!calm) c.tick((_, t) => { lamp.rotation.z = Math.sin(t * 1.9 + x) * 0.035; lamp.rotation.x = Math.sin(t * 1.5 + x * 2) * 0.02; });
      }
      neon(g, c, 'last-call', [[0xff2a86, lettering('LAST CALL', 0.27)]], c.mid(-0.12), 2.5, { k: 0.21 });
      const [jar, beer, head] = pint(0.52); neon(g, c, 'pint', [[0x12e6cc, jar], [0xff8a12, beer], [0xbfe8ff, head]], c.mid(0.3), 2.52, { flicker: (f) => { const l = c.rig.points[1]; l.intensity = l.userData.base * (0.45 + 0.55 * f); }, k: 0.19 }); // and what it lights dims with it
      const psu = c.mid(-0.12) + 0.99; box(g, std(0x141416, 0.55), 0.2, 0.09, 0.055, psu, 2.42, 0.03, { r: 0.012 }); tube(g, std(0x0e0d0c, 0.7), [[psu, 2.46, 0.03], [psu + 0.02, 2.7, 0.018], [psu - 0.01, c.H - 0.3, 0.018], [psu, c.H - 0.01, 0.018]], 0.006, { cast: false }); tube(g, std(0x0e0d0c, 0.7), [[psu - 0.09, 2.42, 0.02], [psu - 0.13, 2.375, 0.01], [psu - 0.16, 2.366, 0.012]], 0.0045, { seg: 12, cast: false }); // its transformer
      const bill = (t1, t2, bg, fg) => (x, w, h) => { x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = fg; x.textAlign = 'center'; x.font = `900 ${w * 0.25}px ${FONT}`; x.fillText(t1, w / 2, h * 0.34); x.fillText(t2, w / 2, h * 0.54); x.fillRect(w * 0.12, h * 0.64, w * 0.76, 8); x.font = `700 ${w * 0.1}px ${FONT}`; x.fillText('FRI 9PM', w / 2, h * 0.8); };
      poster(g, bill('LOUD', 'BAND', '#e9c33b', '#1c1512'), 0.42, 0.58, c.far(0.72), 1.55, { tilt: 0.05, frame: 0x15100d }); poster(g, bill('OPEN', 'MIC', '#c4432f', '#f5e6c8'), 0.36, 0.5, c.far(0.16), 1.72, { tilt: -0.07, frame: 0x15100d });
      bin(g, std(0x3b3f3c, 0.5, 0.7), c.far(0.5), 0.4, { liner: 0x16181b }); litter(g, c.far(0.74), 0.6);
      keg(g, c.far(0.02), 0.42, 0.9);
      // hot and cold, in copper gone brown, clipped to the bricks side by side
      const copper = weathered(0xcf8a5c), brass = weathered(0xdba56a, 0.4, 0.65), wall = [c.left, c.right], clips = spread(c.left, c.right, 1.15), up = c.H - 0.2;
      pipe(g, copper, brass, wall, up, 0.074, 0.028, { joints: spread(c.left, c.right, 2.3), holds: clips }); pipe(g, copper, brass, wall, up - 0.095, 0.062, 0.017, { joints: spread(c.left, c.right, 2.3).map((x) => x + 0.72).filter((x) => x < c.right - 0.2), holds: clips }); stopcock(g, copper, weathered(0xb8322a, 0.5, 0.1), c.far(0.62), up, 0.074, 0.028);
    },
  },

  airport: {
    sign: { bg: '#ffc800', fg: '#14171c' }, accent: '#ffc800', model: 'modern', flush: 'sensor', divider: 'glass', hall: 0xf4fbff,
    split: 2.15, doorStyle: 'flush',
    light: { hemi: [0xf4faff, 0x9aa3ad, 0.66], key: [0xffffff, 3.0], env: 0.62, points: [{ color: 0xdff1ff, i: 4, x: 0.5, y: 2.6, z: 2.6 }], down: { color: 0xfff2d8, i: 11, every: 0.96, z: 0.42, y: 2.6, focus: 4 } },
    env: { room: 0x8a98a5, floor: 0x7d858c, panels: [[0xffffff, 10, 8, 0.5, 0, 2.7, 2], [0xffffff, 8, 8, 0.5, 0, 2.7, -2], [0xffffff, 4, 2, 4, -5, 1, 3]] },
    grade: { sat: 1.08, contrast: 1.07, shadow: 0x02060c, high: 0xfbfdff, vignette: 0.18, expose: 0.86 },
    surfaces: () => ({
      low: surf(tiles({ w: 0.8, h: 0.4, color: 0x323a45, grout: 0x14181d, gap: 0.002, bevel: 0.002, depth: 0.0015, vary: 0.07, rough: 0.3, marble: true, vein: 0x56616f, veinAmt: 0.35, veinSharp: 8, meters: 1.6 })),
      high: surf(panels({ w: 1.2, h: 0.6, color: 0xf1f3f5, color2: 0xe6eaee, seam: 0x9aa4ad, rough: 0.42, wear: 0.12, meters: 2.4 })),
      floor: surf(tiles({ w: 1, color: 0xaab2ba, grout: 0x7c848c, gap: 0.0014, bevel: 0.001, depth: 0.0006, vary: 0.03, rough: 0.14, stone: [[0x9ca6b0, 0.36], [0xbdc5cc, 0.27], [0x909ba5, 0.21], [0xd0d7dc, 0.11], [0x7a858f, 0.05]], meters: 2 })),
      ceil: overhead(0x8d99a4, 0.2), slat: overhead(0xf2f5f7, 0.3), trim: std(0xc3cbd2, 0.25, 1), skirt: std(0x8e979f, 0.5, 0.9), door: std(0xe7ebee, 0.35), frame: std(0xaab4bd, 0.28, 1),
      porcelain: porcelain(0xffffff, { roughness: 0.14 }), chrome: chrome(), cake: std(0x34c3a2, 0.6),
      divider: new THREE.MeshPhysicalMaterial({ color: 0xa8ecec, roughness: 0.28, transparent: true, opacity: 0.72, clearcoat: 1, metalness: 0, envMapIntensity: 1.4 }), dividerRail: glow(0x8ff3ea, 1.7), dividerChannel: std(0xb9c3cb, 0.34, 1, { envMapIntensity: 1.2 }),
    }),
    dress(g, c) {
      cans(g, c, VENUES.airport, 0xfff6e4); c.emit(c.s.dividerRail);
      c.emitMesh(box(g, glow(0xffe9bd, 3.2), c.right - c.left - 0.1, 0.03, 0.05, (c.left + c.right) / 2, 2.2, 0.07, { cast: false }));
      const shelf = c.s.trim.clone(); shelf.defines.GLINT = '1.1'; box(g, shelf, c.right - c.left, 0.1, 0.12, (c.left + c.right) / 2, 2.14, 0.06, { r: 0.004 }); // satin, or it mirrors a lamp that nobody can see
      for (const z of [1.2, 2.5]) { box(g, c.s.trim, c.right - c.left, 0.04, 0.22, (c.left + c.right) / 2, c.H - 0.01, z, { cast: false }); c.emitMesh(box(g, glow(0xf2faff, 3.6), c.right - c.left, 0.02, 0.13, (c.left + c.right) / 2, c.H - 0.034, z, { cast: false })); }
      c.emit(c.s.slat); many(g, c.s.slat, 0.05, 0.15, REACH - 2.75, spread(c.left, c.right, 0.3).map((x) => [x, c.H - 0.075, 2.75 + (REACH - 2.75) / 2]));
      // wayfinding board
      const tex = canvasTexture(1536, 256, (x, w, h) => {
        x.fillStyle = '#ffc800'; x.fillRect(0, 0, w, h); drawMan(x, 120, h / 2, 190, '#14171c'); x.fillStyle = '#14171c'; x.fillRect(222, 30, 8, h - 60);
        x.font = `900 118px ${FONT}`; x.textBaseline = 'middle'; x.fillText('Gates 18–42', 270, h / 2 + 10);
        x.lineWidth = 24; x.lineCap = 'square'; x.lineJoin = 'miter'; x.strokeStyle = '#14171c'; x.beginPath(); x.moveTo(1180, h / 2); x.lineTo(1400, h / 2); x.moveTo(1320, 52); x.lineTo(1400, h / 2); x.lineTo(1320, h - 52); x.stroke();
      });
      const sx = c.mid(0.02); const m = std(0xffffff, 0.5, 0, { map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.55 }); c.emit(m);
      box(g, std(0x14171c, 0.4), 2.5, 0.46, 0.1, sx, 2.78, 0.2); plane(g, m, 2.4, 0.4, sx, 2.78, 0.2515); departures(g, c, Math.max(c.left + 0.98, Math.min(c.right - 0.98, sx - c.dir * 2.56)), 2.77);
      dryer(g, std(0xa3acb4, 0.44, 0.5), std(0x1b1f25, 0.5), c.far(0.74), 1.32); bin(g, brushed(), c.far(0.74), 0.36); litter(g, c.far(0.5), 0.5);
      // a forgotten suitcase
      suitcase(g, 0xe2572b, c.far(0.1), 0.62, 0.5);
    },
  },

  stadium: {
    sign: { bg: '#0d6b3c', fg: '#ffffff' }, accent: '#ff5a36', model: 'modern', flush: 'valve', divider: 'steel', hall: 0xfff4c9,
    split: 1.7, doorStyle: 'louvre',
    light: { hemi: [0xe8f0e4, 0x6f6a5e, 0.64], key: [0xfff6d8, 3.2], env: 0.56, points: [{ color: 0xf2ffd8, i: 5, x: 0.18, y: 2.8, z: 1.4 }, { color: 0xf2ffd8, i: 5, x: 0.82, y: 2.8, z: 1.4 }], down: { color: 0xf4ffd6, i: 9, every: 1.3, z: 1.0, focus: 2.2 } },
    env: { room: 0x7c7f78, floor: 0x5b5a55, panels: [[0xf8ffe6, 9, 3, 0.5, -2, 2.7, 2], [0xf8ffe6, 9, 3, 0.5, 2, 2.7, 2], [0xffd9c0, 3, 2, 3, 5, 0, 3]] },
    grade: { sat: 1.12, contrast: 1.09, shadow: 0x040805, high: 0xfffef2, vignette: 0.26, expose: 0.86 },
    surfaces: () => { const floor = surf(concrete({ color: 0x9c9990, color2: 0x86837b, rough: 0.42, meters: 3 })), boards = shuttered({ color: 0xb3b1a3 }); return {
      low: surf(block({ color: 0xc02a30, color2: 0xa81f27, rough: 0.36 })), high: surf(block({ color: 0xeee8d8, color2: 0xe0d8c4, rough: 0.5 })),
      floor, ceil: overhead(0xb4b2a4, 0.13, floor), rib: surf(boards, { emissive: 0xffffff, emissiveMap: boards.map, emissiveIntensity: 0.16 }),
      trim: std(0x1c2b4a, 0.45), door: std(0x1c3f7c, 0.42), frame: std(0x1c2b4a, 0.4),
      porcelain: scrubbed(0xc6cdd8, 0.385, { anisotropy: 0.46, metalness: 0.87 }), chrome: chrome(0xcfd5d8, 0.22), cake: std(0xffd23b, 0.6), divider: std(0x1f4a94, 0.38), dividerRail: std(0xf4f1e6, 0.35),
    }; },
    dress(g, c) {
      const near = c.rig.points[1], falter = (f) => { near.intensity = near.userData.base * (0.02 + 0.98 * c.rig.power) * (0.45 + 0.55 * f); };
      battens(g, c, spread(c.left, c.right, 2.6).flatMap((x) => [[x, 1.35, 4, x > c.right - 2.4 && falter], [x, 4.5, 2.6]]), c.H - 0.185, weathered(0xdfe1d4, 0.46, 0, { emissive: 0xe8f0cc, emissiveIntensity: 0.2 }));
      // the underside of the stand: concrete ribs with a beam across them every few metres
      c.emit(c.s.rib); const bays = Math.max(1, Math.round((c.right - c.left) / 2.6)), W = c.right - c.left;
      const ribs = Array.from({ length: bays + 1 }, (_, i) => c.left + (W * i) / bays); many(g, c.s.rib, 0, 0, 0, ribs.map((x) => [x, c.H - 0.12, REACH / 2]), { geo: measured(0.24, 0.26, REACH, 0.012) }); many(g, c.s.rib, 0, 0, 0, [2.9, 6.1, 8.6, 11.8, 15].map((z) => [(c.left + c.right) / 2, c.H - 0.08, z]), { geo: measured(W, 0.17, 0.2, 0.012) });
      // conduit to the lights, clipped along the ribs, with a box where it branches
      const zinc = std(0x9aa09d, 0.45, 0.85); for (const x of ribs.slice(1, -1)) { tube(g, zinc, [[x + 0.128, c.H - 0.19, 0.02], [x + 0.128, c.H - 0.19, REACH - 1]], 0.0105, { seg: 1, cast: false }); box(g, zinc, 0.05, 0.085, 0.085, x + 0.142, c.H - 0.185, 1.35, { r: 0.008, cast: false }); tube(g, zinc, [[x + 0.15, c.H - 0.185, 1.35], [x + 0.24, c.H - 0.185, 1.35], [x + 0.27, c.H - 0.16, 1.35], [x + 0.27, c.H - 0.02, 1.35]], 0.0105, { seg: 14, cast: false }); }
      // the water main, slung from the ceiling, and the pipe that feeds the sprinklers
      const bay = W / bays, bracket = weathered(0xaab0ad, 0.5, 0.6), scarlet = weathered(0xd8402f, 0.42, 0.05), collar = weathered(0xc93a2c, 0.42, 0.05), wall = [c.left, c.right], from = (o, step = 1) => ribs.slice(0, -1).filter((_, i) => i % step === 0).map((x) => x + bay * o);
      pipe(g, weathered(0xa3aaa7, 0.46, 0.6), bracket, wall, c.H - 0.31, 0.2, 0.055, { joint: 'flange', joints: from(0.24, 2), hold: 'rod', holds: from(0.5), far: 0.31 }); pipe(g, scarlet, collar, wall, c.H - 0.47, 0.1, 0.032, { joint: 'clamp', joints: from(0.7), holds: from(0.36) }); sprinklers(g, collar, chrome(0xd9c08a, 0.3), from(0.04).slice(1), c.H - 0.47, 0.1, 0.032);
      const cloth = (txt, bg, fg, x, w) => banner(g, txt, (k, W, H) => { k.fillStyle = bg; k.fillRect(0, 0, W, H); k.fillStyle = fg; k.fillRect(0, 30, W, 11); k.fillRect(0, H - 41, W, 11); k.textAlign = 'center'; k.textBaseline = 'middle'; k.font = `italic 900 ${txt.length > 10 ? 108 : 132}px ${FONT}`; k.fillText(txt, W / 2, H / 2 + 11); }, w, x, 2.55, w > 2 ? 5 : 4);
      cloth('HOLD THE LINE', '#16315f', '#ffd23b', c.mid(-0.16), 2.2); cloth('HALF TIME', '#ffd23b', '#16315f', c.mid(0.26), 1.7);
      bin(g, std(0x2c5fae, 0.45), c.far(0.66), 0.42);
      cups(g, [[c.far(0.36), 0.3], [c.far(0.26), 0.78, 2.5], [c.far(0.0), 0.52, 0.55]]);
      towels(g, std(0x2c5fae, 0.42), c.far(0.1), 1.36);
    },
  },

  casino: {
    sign: { bg: '#15110c', fg: '#e9c46a' }, accent: '#f2c14e', model: 'classic', flush: 'sensor', divider: 'marble', hall: 0xffc873,
    split: 2.05, doorStyle: 'panel', metal: 0xe6b450,
    light: { hemi: [0xffeedd, 0x5c3a38, 0.7], key: [0xffeacb, 3.2], env: 0.66, points: [{ color: 0xffc78a, i: 5, x: 0.16, y: 2.68, z: 0.85, dist: 5 }, { color: 0xffc78a, i: 5, x: 0.84, y: 2.68, z: 0.85, dist: 5 }, { color: 0xffd9a6, i: 9, x: 0.5, y: 2.2, z: 3.5, dist: 9 }], down: { color: 0xffd8a6, i: 11, every: 1.05, z: 0.46, focus: 5 } },
    env: { room: 0x50301f, floor: 0x3b1a17, panels: [[0xffd591, 11, 1.4, 1.4, 0, 2.7, 2], [0xffc266, 8, 0.7, 1.6, -4, 0.8, 3], [0xffc266, 8, 0.7, 1.6, 4, 0.8, 3], [0xfff0d0, 3, 5, 1, 0, 1, 5]] },
    grade: { sat: 1.15, contrast: 1.08, shadow: 0x0b0304, high: 0xfff8ea, vignette: 0.3, expose: 0.92 },
    surfaces: () => { const high = surf(damask({ color: 0x4f0c19, color2: 0x7c2f27 })); return {
      low: shuffled(surf(tiles({ w: 0.8, h: 1.0, color: 0x201f20, grout: 0x795e36, gap: 0.0022, bevel: 0.002, depth: 0.001, vary: 0.12, rough: 0.16, marble: true, breccia: true, vein: 0xbc924e, meters: 4 })), 0.8, 1, 4),
      high,
      floor: surf(tiles({ w: 0.5, color: 0xdacdb5, color2: 0x561720, pattern: 'checker', grout: 0xb08a3e, gap: 0.0022, bevel: 0.001, depth: 0.0006, vary: 0.04, rough: 0.1, marble: true, vein: 0xb39b7c, veinAmt: 0.5, veinSharp: 22, meters: 2 })),
      ceil: overhead(0xc89a86, 0.24, high), beam: overhead(0x48200f, 0.15, null, { roughness: 0.5 }), gilt: std(0xc8953c, 0.46, 1, { envMapIntensity: 1.25, emissive: 0x6b4210, emissiveIntensity: 0.3 }), trim: std(0xe0b04c, 0.24, 1, { envMapIntensity: 1.5 }), skirt: std(0xb98a38, 0.5, 0.95, { envMapIntensity: 1.2 }), door: std(0x3a1710, 0.32), frame: std(0xe0b04c, 0.24, 1, { envMapIntensity: 1.5 }),
      porcelain: porcelain(0xfffaf0, { roughness: 0.1 }), chrome: chrome(0xf0bd55, 0.16), rim: std(0xf0bd55, 0.16, 1, { envMapIntensity: 1.8 }), cake: std(0xb3263a, 0.5), divider: porcelain(0x97162a, { roughness: 0.16 }), dividerRail: std(0xffca62, 0.22, 0.6, { envMapIntensity: 1.9 }),
    }; },
    dress(g, c) {
      const gold = c.s.trim, gilt = c.s.gilt, soft = gilt.clone(), beads = gilt.clone(), deep = 0.17, W = c.right - c.left, mid = (c.left + c.right) / 2;
      // A coffered ceiling, with a flat border along the wall for the downlights. An odd number of bays, so that none of the beams runs over the chandelier
      soft.defines.GLINT = '1.1'; for (const m of [c.s.beam, gilt, soft, beads]) c.emit(m); const lip = 0.92, wide = 0.22, span = 2.16, rows = 8, long = rows * span + wide / 2, bays = 2 * Math.round(W / 3.2) + 1, bay = W / bays, across = Array.from({ length: rows }, (_, i) => lip + span * (i + 0.5));
      cans(g, c, VENUES.casino, 0xffe0b0, 5, deep); many(g, c.s.beam, W, deep, lip + wide / 2, [[mid, c.H - deep / 2, (lip + wide / 2) / 2]], { r: 0.004 });
      many(g, c.s.beam, wide, deep, long, Array.from({ length: bays + 1 }, (_, i) => [c.left + bay * i, c.H - deep / 2 + 0.001, lip + long / 2]), { r: 0.006 }); many(g, c.s.beam, W, deep, wide, across.map((z) => [mid, c.H - deep / 2, z + span / 2]), { r: 0.006 });
      many(g, soft, 0, 0, 0, Array.from({ length: bays }, (_, i) => across.map((z) => [c.left + bay * (i + 0.5), c.H - 0.001, z])).flat(), { geo: coffer(bay - wide, span - wide, deep) });
      fit(g, cornice(W), gilt, mid, c.H - deep, 0, { cast: false }); for (const [x, q] of [[c.left, 1], [c.right, -1]]) fit(g, cornice(REACH), gilt, x, c.H - deep, REACH / 2, { cast: false }).rotation.y = (q * Math.PI) / 2;
      for (const x of [c.mid(-0.31), c.mid(0.31)]) { sconce(g, c, gold, x, 2.56); halo(g, 0xffb866, 0.34, x, 2.63, 0.22, 1.3, c); }
      // The founders. They sat for these in the game itself, and were painted over in strokes from broad to fine.
      for (const [who, x] of [[gent, -0.12], [king, 0.12]]) painting(g, gilt, beads, picture(who), 0.5, 0.654, c.mid(x), 2.65);
      const [, glass, low] = chandelier(g, c, gilt, c.mid(0), c.H, lip + span / 2); c.emit(glass.material); halo(g, 0xffc27a, 0.42, c.mid(0), c.H + low + 0.17, lip + span / 2, 1.5, c).material.depthTest = false; // it's in the eye, not in the air, so a beam doesn't cut it off
      const brass = brushed(0xe0b04c, 0.25); ashStand(g, brass, c.far(0.66), 0.44); plant(g, c.far(0.05), 0.5, 1.07, { kind: 'palm', pot: brass, metal: true, beside: c.far(0.66) });
    },
  },

  orbital: {
    sign: { bg: '#0f1c2e', fg: '#7ff3ff' }, accent: '#5ceaff', model: 'pod', flush: 'sensor', divider: 'holo', hall: 0x9fe9ff,
    split: 2.0, doorStyle: 'port',
    light: { hemi: [0xbfdcff, 0x26324a, 0.62], key: [0xe8f3ff, 2.8], env: 0.6, points: [{ color: 0x35d6ff, i: 4, x: -0.1, y: 1.3, z: 1.8, dist: 8 }, { color: 0x35d6ff, i: 4, x: 1.1, y: 1.3, z: 1.8, dist: 8 }, { color: 0xb06bff, i: 5, x: 0.5, y: 2.6, z: 1.4, dist: 7 }, { color: 0xcfe9ff, i: 6.4, x: 0.5, y: 2.6, z: 3 }], down: { color: 0xbfeaff, i: 8, every: 1.9, z: 0.7, focus: 3 } },
    env: { room: 0x2c3b55, floor: 0x1c2536, panels: [[0xe6f7ff, 9, 7, 0.4, 0, 2.7, 2], [0x38dcff, 7, 6, 0.4, 0, -1.6, 4], [0xb27bff, 5, 1.2, 3, -5, 1, 1]] },
    grade: { sat: 1.14, contrast: 1.07, shadow: 0x020818, high: 0xf6fbff, vignette: 0.28, expose: 0.94 },
    surfaces: () => { later(atlasSome); const high = surf(panels({ w: 1.6, h: 0.8, color: 0xd5dde6, color2: 0xc2ccd8, seam: 0x1a2436, rough: 0.4, vents: true, bolts: true, wear: 0.3, meters: 3.2 })); return {
      low: surf(panels({ w: 0.8, h: 0.65, color: 0x2c3d5c, color2: 0x35496c, seam: 0x0a101c, rough: 0.34, bolts: true, wear: 0.35, meters: 3.2, offset: 0 })),
      high,
      floor: surf(panels({ w: 1, h: 1, color: 0x475468, color2: 0x3f4b5e, seam: 0x0b111c, rough: 0.3, tread: true, wear: 0.4, metal: 0.4, meters: 2, bump: 0.7 })), ceil: overhead(0x5f7391, 0.26, high), rib: overhead(0x8ea2bd, 0.2, null, { roughness: 0.62 }),
      trim: std(0xe4ebf2, 0.35), door: std(0xd7dfe8, 0.3, 0.2), frame: std(0x26344d, 0.35, 0.5),
      porcelain: porcelain(0xffffff, { roughness: 0.1 }), chrome: chrome(0xcfe0ee, 0.15), halo: glow(0x4fe3ff, 2.6), haloSpill: new THREE.MeshBasicMaterial({ color: new THREE.Color(0x2fc4ff).multiplyScalar(0.42), map: ringGlow(), ...ADD }), cake: std(0x31bdde, 0.31, 0.08, { emissive: 0x1594b8, emissiveIntensity: 0.58 }),
      divider: new THREE.MeshPhysicalMaterial({ color: 0x54dcff, emissive: 0x1aa7d8, emissiveIntensity: 0.75, roughness: 0.15, opacity: 0.6, clearcoat: 1, ...OVER }), dividerRail: glow(0x7fefff, 2.2), dividerChannel: std(0xd3dde8, 0.35, 0.4),
    }; },
    dress(g, c) {
      c.emit(c.s.halo); c.emit(c.s.haloSpill); c.emit(c.s.divider); c.emit(c.s.dividerRail); c.emit(c.s.rib);
      overheads(g, c, [1.0, 3.2, 5.4, 7.6, 9.8, 12, 14.2, 16.4], spread(c.left, c.right, 1.9));
      // one long window, in a frame that has to hold the air in
      const w = Math.min(c.right - c.left - 1.2, 7.4), cx = c.mid(0.02), n = Math.round(w / 1.5), pane = w / n, sky = orbit(cx, 2.66, pane, cx - w / 2);
      const earthshine = new THREE.Color();
      c.tick((_, t) => {
        sky.uniforms.t.value = t % 7200;
        earthshine.set(0x8dcaff).multiplyScalar(calm ? 1.2 : 1.2 + 0.12 * Math.sin(t * 0.18));
        c.rig.throughGlass(cx - (w - pane) / 2, pane, n, 2.66, earthshine);
      });
      const win = plane(g, sky, w, 0.86, cx, 2.66, 0.034); win.receiveShadow = false; const shell = fit(g, porthole(w, n), std(0x39404d, 0.4, 0.3), cx, 2.66, 0.03), seal = fit(g, porthole(w, n, true), std(0x0a0d13, 0.75), cx, 2.66, 0.03, { cast: false }); shell.receiveShadow = seal.receiveShadow = true;
      many(g, std(0xb6c1cf, 0.42, 0.7), 0, 0, 0, Array.from({ length: n * 2 + 1 }, (_, i) => [-1, 1].map((q) => [cx - w / 2 + (pane * i) / 2, 2.66 + q * 0.47, 0.1])).flat(), { geo: cached('bolt', () => new THREE.SphereGeometry(0.015, 14, 8, 0, Math.PI * 2, 0, 1.15).rotateX(Math.PI / 2).translate(0, 0, -0.006)) });
      for (const [a, b] of c.runs) { c.emitMesh(box(g, glow(0x56e2ff, 2.6), b - a, 0.02, 0.03, (a + b) / 2, 0.1, 0.035, { cast: false })); spill(g, c, 0x2fd0ff, 0.62, a, b, { open: a > c.left ? -1 : 1 }); }
      hoses(g, c);
      adrift(g, c, (i) => c.far([0.2, 0.52, 0.76][i]));
    },
  },
  express: EXPRESS,
};
