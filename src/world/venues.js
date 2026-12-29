// The venues: palette, surfaces, fixtures, dressing and lighting.
import * as THREE from 'three';
import { tiles, lino, plaster, brick, block, panels, damask, concrete, shuttered, planks, suspended, veneer, canvasTexture, later } from '../core/textures.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { box, cyl, ball, plane, tube, std, glow, drawMan, FONT, signTexture, glowTexture, ringGlow, ADD, OVER } from './kit.js';
import { festoon, lettering, neon, pint } from './neon.js';
import { cached } from '../core/sdf.js';
import { adrift, airVents, ashStand, banner, basin, battens, bin, brushed, carving, chandelier, coffer, cornice, cups, detectors, dryer, fit, keg, litEdge, litGlass, litter, painting, pendant, picture, plant, sconce, scrubbed, suitcase, towels, troffers } from './fittings.js';
import gent from '../assets/portraits/gent.webp';
import king from '../assets/portraits/king.webp';
import { EXPRESS } from './express.js';
import { orbit } from './scenery.js';
import { atlasSome } from './atlas.js';
import { pipe, sprinklers, stopcock, weathered } from './pipes.js';
import { bill, employee, floorLine, loudBand, openMic, poster, stencil, stubs, teamwork } from './prints.js';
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
  const hand = c.live(new THREE.Group()); hand.position.set(x, y, 0.064); g.add(hand); const red = std(0xd8322a, 0.4); box(hand, red, 0.007, 0.185, 0.004, 0, 0.052, 0, { r: 0.001 }); cyl(hand, red, 0.012, 0.012, 0.008, 0, 0, 0).rotation.x = Math.PI / 2;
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
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), vertexColors: true, ...ADD })); m.userData.live = false; g.add(m); ctx.emitMesh(m); ctx.noReflect(m);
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
      ceil: surf(suspended({ color: 0xeeece4, strip: 0xfbfbf8 }), { emissive: 0xf3efe2, emissiveIntensity: 0.24, userData: { even: true } }),
      trim: std(0xf7f5ee, 0.4), door: surf(veneer()), frame: std(0xf7f5ee, 0.4),
      porcelain: porcelain(0xfbfcfa, { roughness: 0.12 }), chrome: chrome(), cake: std(0x2f7fe0, 0.6), divider: std(0xd8a262, 0.45), dividerRail: std(0xf7f5ee, 0.3),
    }),
    dress(g, c) {
      cans(g, c, VENUES.office, 0xfff0d0);
      clerestory(g, c);
      // Each lamp takes the place of two tiles, and everything else up there of one
      const mid = Math.round(c.mid(0) / 0.6) * 0.6, inside = (x, w) => x - w > c.left + 0.05 && x + w < c.right - 0.05, lamps = Array.from({ length: 13 }, (_, i) => mid + (i - 6) * 2.4 + 1.2).filter((x) => inside(x, 0.6));
      for (const z of [1.5, 3.9, 6.3, 8.7, 11.1]) { troffers(g, c, lamps, z, z < 2 ? 3.4 : 2.5); if (z < 5) for (const x of lamps) c.streak(x, c.H, z, 0.5, 0xf4fbff, 1.6); }
      const spare = (i) => mid + i * 2.4 + 0.3; airVents(g, c, [[spare(-1), 2.7], [spare(1), 2.7], [spare(0), 7.5]].filter(([x]) => inside(x, 0.3))); detectors(g, c, [[spare(0), 2.1], [spare(1), 5.1]].filter(([x]) => inside(x, 0.3)));
      basin(g, c, c.s, c.far(0.8), { split: 2.0, glass: { lamps: [2.4, 2.4, 0.6, 0.3], warm: 0xfff6e6 }, soap: porcelain(0xf3f5f5), frame: std(0x9aa3a9, 0.46, 0.9) });
      dryer(g, porcelain(0xf3f5f5), std(0x23272d, 0.5), c.far(0.29), 1.32); bin(g, brushed(), c.far(0.33), 0.32); litter(g, c.far(0.52), 0.62, 0.038); plant(g, c.far(-0.06), 0.42, 0.92, { beside: c.far(0.33) });
      if (c.clear) { poster(g, teamwork, 0.6, 0.76, c.mid(-0.17), 2.686, { frame: 0xf7f5ee }); clock(g, c.mid(0.2), 2.67, c); poster(g, employee, 0.5, 0.65, -c.dir * Math.min(c.mid(0.44), c.end - 0.36), 2.68, { frame: 0x6a4327 }); }
    },
  },

  bar: {
    sign: { bg: '#9c1f1a', fg: '#ffe9c2' }, accent: '#ff4fa3', model: 'classic', flush: 'valve', divider: 'wood', hall: 0xff8a3c,
    split: 2.0, doorStyle: 'panel', metal: 0xb08d4c, murk: 1, // or its puddles are lost among the dark tiles
    light: { hemi: [0xc8c0dc, 0x665a50, 0.92], key: [0xffe8ce, 2.9], env: 0.56, keyFrom: [-1.6, 5, 4.4], points: [{ color: 0xff3d93, i: 6, mid: -0.12, y: 2.42, z: 1.5, dist: 5 }, { color: 0x18d8c4, i: 6.5, mid: 0.3, y: 2.42, z: 0.8, dist: 5 }, { color: 0xffcfa0, i: 7.2, x: 0.5, y: 2.75, z: 2.7, dist: 9 }, { color: 0xffc48c, i: 5, x: 0.08, y: 2.8, z: 1.5, dist: 6 }], down: { color: 0xffbc80, i: 8.6, every: 2.1, z: 1.75, y: 2.85, focus: 2.4 } }, // any more amber than this and everybody in it turns orange, him first
    env: { room: 0x2a2028, floor: 0x1b1512, panels: [[0xffa75a, 9, 2, 1, 0, 2.6, 2.5], [0xff3f97, 7, 3, 1.2, -5, 1, 1], [0x21e0cc, 6, 2.4, 1.2, 5, 1, 1]] },
    grade: { sat: 1.18, contrast: 1.08, shadow: 0x0a0312, high: 0xfff6ea, vignette: 0.32, expose: 0.92 },
    surfaces: () => ({
      low: surf(tiles({ w: 0.2, h: 0.1, offset: 0.5, color: 0x1d6b48, grout: 0x1d1a16, gap: 0.0032, bevel: 0.012, depth: 0.004, vary: 0.16, rough: 0.14, wobble: 0.0035, grime: 0.55, meters: 2 })),
      high: surf(brick({ color: 0x7d3a2a, color2: 0x4d241c, grout: 0x2a211c })),
      floor: surf(lino({ color: 0x29272a, color2: 0xab9f87, grout: 0x120f0c })),
      ceil: surf(planks({ color: 0x6b4528, color2: 0x4a2d1a }), { emissive: 0x6b3f22, emissiveIntensity: 0.16 }), joist: overhead(0x3a2314, 0.12), trim: std(0x3a2013, 0.5), door: std(0x5b1d16, 0.45), frame: std(0x2c180e, 0.5),
      porcelain: porcelain(0xfffaf0, { roughness: 0.12 }), chrome: chrome(0xcab892, 0.3), bagShine: 0.2, bagLight: [0xd99468, 0x3a2622], cake: std(0xff5fa2, 0.6), divider: std(0x9c5a2a, 0.42), dividerRail: std(0xe8b04a, 0.3, 0.7, { envMapIntensity: 1.6 }),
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
      neon(g, c, 'last-call', [[0xff2a86, lettering('LAST CALL', 0.27)]], c.mid(-0.12), 2.64, { k: 0.21 }); c.streak(c.mid(-0.12), 2.64, 0.1, 0.8, 0xff2a86, 7); const foam = c.streak(c.mid(0.3), 2.71, 0.1, 0.14, 0x12e6cc, 8); c.streak(c.exitX, 2.44, 0.1, 0.2, 0x18e078, 2); for (const x of spread(c.left, c.right, 2.1)) c.streak(x, c.H - 0.4, 1.75, 0.09, 0xffa04a, 9); // over the numbers, which are bigger on a phone
      const [jar, beer, head] = pint(0.47); neon(g, c, 'pint', [[0x12e6cc, jar], [0xff8a12, beer], [0xbfe8ff, head]], c.mid(0.3), 2.71, { flicker: (f) => { const l = c.rig.points[1]; l.intensity = l.userData.base * (0.45 + 0.55 * f); foam(f); }, k: 0.19 }); // and what it lights dims with it
      const psu = c.mid(-0.12) + 0.99; box(g, std(0x141416, 0.55), 0.2, 0.09, 0.055, psu, 2.56, 0.03, { r: 0.012 }); tube(g, std(0x0e0d0c, 0.7), [[psu, 2.6, 0.03], [psu + 0.02, 2.76, 0.018], [psu - 0.01, c.H - 0.3, 0.018], [psu, c.H - 0.01, 0.018]], 0.006, { cast: false }); tube(g, std(0x0e0d0c, 0.7), [[psu - 0.09, 2.56, 0.02], [psu - 0.13, 2.515, 0.01], [psu - 0.16, 2.506, 0.012]], 0.0045, { seg: 12, cast: false }); // its transformer
      bill(g, loudBand, 0.44, 0.61, c.far(0.72), 1.55, { tilt: 0.05 }); poster(g, openMic, 0.36, 0.5, c.far(0.16), 1.72, { tilt: -0.07, frame: 0x15100d });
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
    light: { hemi: [0xe2efff, 0x7a8794, 0.46], key: [0xf2f8ff, 4.4], keyFrom: [4.8, 4.4, 4.4], env: 0.5, points: [{ color: 0xdff1ff, i: 4, x: 0.5, y: 2.6, z: 2.6 }], down: { color: 0xfff2d8, i: 11, every: 0.96, z: 0.42, y: 2.6, focus: 4 } },
    env: { room: 0x8a98a5, floor: 0x7d858c, panels: [[0xffffff, 10, 8, 0.5, 0, 2.7, 2], [0xffffff, 8, 8, 0.5, 0, 2.7, -2], [0xffffff, 4, 2, 4, -5, 1, 3]] },
    grade: { sat: 1.08, contrast: 1.07, shadow: 0x02060c, high: 0xfbfdff, vignette: 0.28, expose: 0.86 },
    surfaces: () => ({
      low: shuffled(surf(tiles({ w: 0.8, h: 0.8, color: 0x2e353f, grout: 0x14181d, gap: 0.002, bevel: 0.002, depth: 0.0015, vary: 0.07, rough: 0.16, marble: 'veined', vein: 0xc3ccd5, veinAmt: 0.72, meters: 2.4 })), 0.8, 0.8, 2.4),
      high: surf(panels({ w: 1.2, h: 0.6, color: 0xf1f3f5, color2: 0xe6eaee, seam: 0x9aa4ad, rough: 0.42, wear: 0.12, meters: 2.4 })),
      floor: surf(tiles({ w: 1, color: 0xaab2ba, grout: 0x7c848c, gap: 0.0014, bevel: 0.001, depth: 0.0006, vary: 0.03, rough: 0.14, stone: [[0x9ca6b0, 0.36], [0xbdc5cc, 0.27], [0x909ba5, 0.21], [0xd0d7dc, 0.11], [0x7a858f, 0.05]], meters: 2 })),
      ceil: overhead(0x8d99a4, 0.2), slat: overhead(0xf2f5f7, 0.3), trim: std(0xc3cbd2, 0.25, 1), skirt: std(0x8e979f, 0.5, 0.9), door: std(0xe7ebee, 0.35), frame: std(0xaab4bd, 0.28, 1),
      porcelain: porcelain(0xffffff, { roughness: 0.14 }), chrome: chrome(), bagLight: [0xe9f3ff, 0x8f99a4], cake: std(0x34c3a2, 0.6),
      divider: litGlass({ tint: 0xd6f1ec, edge: 0x4fe6c6, etched: 0.5, strength: 1.1 }), dividerRail: litEdge('#f2fffb', '#1fb795'), dividerChannel: std(0xb9c3cb, 0.34, 1, { envMapIntensity: 1.2 }),
    }),
    dress(g, c) {
      cans(g, c, VENUES.airport, 0xfff6e4); c.emit(c.s.dividerRail);
      c.emitMesh(box(g, glow(0xffe9bd, 3.2), c.right - c.left - 0.1, 0.03, 0.05, (c.left + c.right) / 2, 2.2, 0.07, { cast: false }));
      const shelf = c.s.trim.clone(); shelf.defines.GLINT = '1.1'; box(g, shelf, c.right - c.left, 0.1, 0.12, (c.left + c.right) / 2, 2.14, 0.06, { r: 0.004 }); // satin, or it mirrors a lamp that nobody can see
      for (const z of [1.2, 2.5]) { box(g, c.s.trim, c.right - c.left, 0.04, 0.22, (c.left + c.right) / 2, c.H - 0.01, z, { cast: false }); c.emitMesh(box(g, glow(0xf2faff, 3.6), c.right - c.left, 0.02, 0.13, (c.left + c.right) / 2, c.H - 0.034, z, { cast: false })); c.streak((c.left + c.right) / 2, c.H - 0.04, z, (c.right - c.left) / 2, 0xf2faff, 1.2); }
      c.emit(c.s.slat); many(g, c.s.slat, 0.05, 0.15, REACH - 2.75, spread(c.left, c.right, 0.3).map((x) => [x, c.H - 0.075, 2.75 + (REACH - 2.75) / 2]));
      // wayfinding board
      const tex = canvasTexture(1536, 256, (x, w, h) => {
        x.fillStyle = '#ffc800'; x.fillRect(0, 0, w, h); drawMan(x, 120, h / 2, 190, '#14171c'); x.fillStyle = '#14171c'; x.fillRect(222, 30, 8, h - 60);
        x.font = `900 118px ${FONT}`; x.textBaseline = 'middle'; x.fillText('Gates 18–42', 270, h / 2 + 10);
        x.lineWidth = 24; x.lineCap = 'square'; x.lineJoin = 'miter'; x.strokeStyle = '#14171c'; x.beginPath(); x.moveTo(1180, h / 2); x.lineTo(1400, h / 2); x.moveTo(1320, 52); x.lineTo(1400, h / 2); x.lineTo(1320, h - 52); x.stroke();
      });
      const both = c.near + c.end > 4.75, sx = c.upright && both ? c.dir * 1.11 : c.mid(0.02); const m = std(0xffffff, 0.5, 0, { map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.55 }); c.emit(m); // side by side if there's room for the two of them
      box(g, std(0x14171c, 0.4), 2.5, 0.46, 0.1, sx, 2.73, 0.2); plane(g, m, 2.4, 0.4, sx, 2.73, 0.2515); if (both) departures(g, c, c.upright ? sx - c.dir * 2.43 : Math.max(c.left + 0.98, Math.min(c.right - 0.98, sx - c.dir * 2.56)), 2.77);
      dryer(g, std(0xa3acb4, 0.44, 0.5), std(0x1b1f25, 0.5), c.far(0.74), 1.32); bin(g, brushed(), c.far(0.74), 0.36); litter(g, c.far(0.5), 0.5);
      // a forgotten suitcase
      suitcase(g, 0xe2572b, c.far(0.1), 0.62, 0.5);
    },
  },

  stadium: {
    sign: { bg: '#0d6b3c', fg: '#ffffff' }, accent: '#ff5a36', model: 'modern', flush: 'valve', divider: 'steel', hall: 0xfff4c9,
    split: 1.7, doorStyle: 'louvre',
    light: { hemi: [0xe8f0e4, 0x6f6a5e, 0.64], key: [0xfff6d8, 3.2], env: 0.56, points: [{ color: 0xf2ffd8, i: 5, x: 0.18, y: 2.8, z: 1.4 }, { color: 0xf2ffd8, i: 5, x: 0.82, y: 2.8, z: 1.4 }], down: { color: 0xf4ffd6, i: 17, every: 2.6, z: 1.3, focus: 3.2 } },
    env: { room: 0x7c7f78, floor: 0x5b5a55, panels: [[0xf8ffe6, 9, 3, 0.5, -2, 2.7, 2], [0xf8ffe6, 9, 3, 0.5, 2, 2.7, 2], [0xffd9c0, 3, 2, 3, 5, 0, 3]] },
    grade: { sat: 1.12, contrast: 1.09, shadow: 0x040805, high: 0xfffef2, vignette: 0.26, expose: 0.86 },
    surfaces: () => { const floor = surf(concrete({ color: 0x9c9990, color2: 0x86837b, rough: 0.42, meters: 3 })), boards = shuttered({ color: 0xb3b1a3 }); return {
      low: surf(block({ color: 0xc02a30, color2: 0xa81f27, rough: 0.36 })), high: surf(block({ color: 0xeee8d8, color2: 0xe0d8c4, rough: 0.5 })),
      floor, ceil: overhead(0xb4b2a4, 0.2, floor), rib: surf(boards, { emissive: 0xffffff, emissiveMap: boards.map, emissiveIntensity: 0.16 }),
      trim: std(0x1c2b4a, 0.45), door: std(0x1c3f7c, 0.42), frame: std(0x1c2b4a, 0.4),
      porcelain: scrubbed(0xe1e6ea, 0.36, { anisotropy: 0.5, wall: 0xb5272c }), chrome: chrome(0xcfd5d8, 0.22), bagLight: [0xf6fff0, 0x83867c], cake: std(0xffd23b, 0.6), divider: std(0x1f4a94, 0.38), dividerRail: std(0xf4f1e6, 0.35),
    }; },
    dress(g, c) {
      const near = c.rig.points[1], tubes = spread(c.left, c.right, 2.6), dims = tubes.flatMap((x) => [[1.35, 2.6], [4.5, 2]].map(([z, k]) => c.streak(x, c.H - 0.185, z, 0.6, 0xf6ffe2, k))), falter = (f) => { near.intensity = near.userData.base * (0.02 + 0.98 * c.rig.power) * (0.45 + 0.55 * f); dims.at(-2)(f); };
      battens(g, c, tubes.flatMap((x) => [[x, 1.35, 4, x > c.right - 2.4 && falter], [x, 4.5, 2.6], [x, 7.35, 1.9]]), c.H - 0.185, weathered(0xdfe1d4, 0.46, 0, { emissive: 0xe8f0cc, emissiveIntensity: 0.2 }));
      // the underside of the stand: concrete ribs with a beam across them every few metres
      c.emit(c.s.rib); const bays = Math.max(1, Math.round((c.right - c.left) / 2.6)), W = c.right - c.left;
      const ribs = Array.from({ length: bays + 1 }, (_, i) => c.left + (W * i) / bays); many(g, c.s.rib, 0, 0, 0, ribs.map((x) => [x, c.H - 0.12, REACH / 2]), { geo: measured(0.24, 0.26, REACH, 0.012) }); many(g, c.s.rib, 0, 0, 0, [2.9, 6.1, 8.6, 11.8, 15].map((z) => [(c.left + c.right) / 2, c.H - 0.08, z]), { geo: measured(W, 0.17, 0.2, 0.012) });
      // conduit to the lights, clipped along the ribs, with a box where it branches
      const zinc = std(0x9aa09d, 0.45, 0.85); for (const x of ribs.slice(1, -1)) { tube(g, zinc, [[x + 0.128, c.H - 0.19, 0.02], [x + 0.128, c.H - 0.19, REACH - 1]], 0.0105, { seg: 1, cast: false }); box(g, zinc, 0.05, 0.085, 0.085, x + 0.142, c.H - 0.185, 1.35, { r: 0.008, cast: false }); tube(g, zinc, [[x + 0.15, c.H - 0.185, 1.35], [x + 0.24, c.H - 0.185, 1.35], [x + 0.27, c.H - 0.16, 1.35], [x + 0.27, c.H - 0.02, 1.35]], 0.0105, { seg: 14, cast: false }); }
      // the water main, slung from the ceiling, and the pipe that feeds the sprinklers
      const bay = W / bays, bracket = weathered(0xaab0ad, 0.5, 0.6), scarlet = weathered(0xd8402f, 0.42, 0.05), collar = weathered(0xc93a2c, 0.42, 0.05), wall = [c.left, c.right], from = (o, step = 1) => ribs.slice(0, -1).filter((_, i) => i % step === 0).map((x) => x + bay * o);
      pipe(g, weathered(0xa3aaa7, 0.46, 0.6), bracket, wall, c.H - 0.31, 0.2, 0.055, { joint: 'flange', joints: from(0.24, 2), hold: 'rod', holds: from(0.5), far: 0.31 }); pipe(g, scarlet, collar, wall, c.H - 0.47, 0.1, 0.032, { joint: 'clamp', joints: from(0.7), holds: from(0.36) });
      const cloth = (txt, bg, fg, x, w) => banner(g, txt, (k, W, H) => { k.fillStyle = bg; k.fillRect(0, 0, W, H); k.fillStyle = fg; k.fillRect(0, 27, W, 10); k.fillRect(0, H - 37, W, 10); k.textAlign = 'center'; k.textBaseline = 'middle'; k.font = `italic 900 ${txt.length > 10 ? 104 : 124}px ${FONT}`; k.fillText(txt, W / 2, H / 2 + 10); }, w, x, 2.768 - w * 0.11, { deep: 0.22, ties: w > 2 ? 5 : 4, over: { y: c.H - 0.47, z: 0.1, r: 0.032 } }), hung = [[c.legible(c.mid(-0.16), 2.2), 2.2], [c.legible(c.mid(0.26), 1.7), 1.7]];
      cloth('HOLD THE LINE', '#16315f', '#ffd23b', ...hung[0]); cloth('HALF TIME', '#ffd23b', '#16315f', ...hung[1]);
      sprinklers(g, collar, chrome(0xd9c08a, 0.3), from(0.04).slice(1).map((x) => { const [at, wide] = hung.find(([at, wide]) => Math.abs(x - at) < wide / 2 + 0.12) ?? [x, 0]; return wide ? at + (x < at ? -1 : 1) * (wide / 2 + 0.16) : x; }).filter((x) => !hung.some(([at, wide]) => Math.abs(x - at) < wide / 2 + 0.1)), c.H - 0.47, 0.1, 0.032); // one over a banner has been moved along
      bin(g, std(0x2c5fae, 0.45), c.far(0.66), 0.42);
      cups(g, [[c.far(0.36), 0.3], [c.far(0.26), 0.78, 2.5], [c.far(0.0), 0.52, 0.55], [c.mid((c.upright ? 0.3 : 0.17) * c.dir), 3.42, 2.1]]); stubs(g, [[c.mid(-0.13 * c.dir), 2.62, 0.5], [c.mid(-0.44 * c.dir), 2.95, 2.3], [c.mid(0.24 * c.dir), 4.3, 4.1], [c.mid(-0.36 * c.dir), 4.15, 5.6], [c.mid(0.4 * c.dir), 2.75, 3.3]]);
      floorLine(g, c, c.left + 0.3, c.right - 0.3, 2.5); stencil(g, c, 'WAY OUT', c.upright ? c.dir * (1.95 - c.row / 2) : c.mid(-0.247 * c.dir), 3.5, 2.4, { dir: c.dir }); // well away from where he waits, and from the row of rules in a low window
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
      low: shuffled(surf(tiles({ w: 0.8, h: 1.2, color: 0x201f20, grout: 0x795e36, gap: 0.0022, bevel: 0.002, depth: 0.001, vary: 0.12, rough: 0.16, marble: true, breccia: true, vein: 0xbc924e, meters: 2.4 })), 0.8, 1.2, 2.4),
      high,
      floor: surf(tiles({ w: 0.5, color: 0xdacdb5, color2: 0x561720, pattern: 'checker', grout: 0xb08a3e, gap: 0.0022, bevel: 0.001, depth: 0.0006, vary: 0.04, rough: 0.1, marble: true, vein: 0xb39b7c, veinAmt: 0.5, veinSharp: 22, meters: 2 })),
      ceil: overhead(0xc89a86, 0.24, high), beam: overhead(0x48200f, 0.15, null, { roughness: 0.5 }), gilt: std(0xc8953c, 0.46, 1, { envMapIntensity: 1.25, emissive: 0x6b4210, emissiveIntensity: 0.3 }), trim: std(0xe0b04c, 0.24, 1, { envMapIntensity: 1.5 }), skirt: std(0xb98a38, 0.5, 0.95, { envMapIntensity: 1.2 }), door: std(0x3a1710, 0.32), frame: std(0xe0b04c, 0.24, 1, { envMapIntensity: 1.5 }),
      porcelain: porcelain(0xfffaf0, { roughness: 0.1 }), chrome: chrome(0xf0bd55, 0.16), bag: 0x940f1d, bagShine: 0.5, bagLight: [0xff9474, 0xa9805a], rim: std(0xf0bd55, 0.16, 1, { envMapIntensity: 1.8 }), cake: std(0xb3263a, 0.5), divider: porcelain(0x97162a, { roughness: 0.16 }), dividerRail: std(0xffca62, 0.22, 0.6, { envMapIntensity: 1.9 }),
    }; },
    dress(g, c) {
      const gold = c.s.trim, gilt = c.s.gilt, carved = carving(), soft = std(0xffffff, 0.55, 0, { map: carved, emissive: 0xffffff, emissiveMap: carved, emissiveIntensity: 0.3, envMapIntensity: 0.4 }), beads = gilt.clone(), deep = 0.17, W = c.right - c.left, mid = (c.left + c.right) / 2;
      // A coffered ceiling, with a flat border along the wall for the downlights. An odd number of bays, so that none of the beams runs over the chandelier
      c.s.beam.defines.GLINT = '0.3'; soft.defines.GLINT = '1.1'; Object.assign(c.s.frame.defines, { GLINT: '0.9', MOULD: 'vec3( 0.0, 0.0, 1.0 )', MOULDED: '0.4' }); for (const m of [c.s.beam, gilt, soft, beads]) c.emit(m); const lip = 0.92, wide = 0.22, span = 2.16, rows = 8, long = rows * span + wide / 2, bays = 2 * Math.round(W / 3.2) + 1, bay = W / bays, across = Array.from({ length: rows }, (_, i) => lip + span * (i + 0.5));
      cans(g, c, VENUES.casino, 0xffe0b0, 5, deep); many(g, c.s.beam, W, deep, lip + wide / 2, [[mid, c.H - deep / 2, (lip + wide / 2) / 2]], { r: 0.004 });
      many(g, c.s.beam, wide, deep, long, Array.from({ length: bays + 1 }, (_, i) => [c.left + bay * i, c.H - deep / 2 + 0.001, lip + long / 2]), { r: 0.006 }); many(g, c.s.beam, W, deep, wide, across.map((z) => [mid, c.H - deep / 2, z + span / 2]), { r: 0.006 });
      const plain = c.upright ? 4 : rows, bayed = (some) => some.flatMap((z) => Array.from({ length: bays }, (_, i) => [c.left + bay * (i + 0.5), c.H - 0.001, z])); many(g, soft, 0, 0, 0, bayed(across.slice(0, plain)), { geo: coffer(bay - wide, span - wide, deep) });
      if (plain < rows) many(g, soft, 0, 0, 0, bayed(across.slice(plain)), { geo: coffer(bay - wide, span - wide, deep, false) }); // an upright screen looks up from right under these, and a carved leaf a hand's breadth from the lens is only a crumple
      fit(g, cornice(W), gilt, mid, c.H - deep, 0, { cast: false }); for (const [x, q] of [[c.left, 1], [c.right, -1]]) fit(g, cornice(REACH), gilt, x, c.H - deep, REACH / 2, { cast: false }).rotation.y = (q * Math.PI) / 2;
      for (const x of [c.mid(-0.31), c.mid(0.31)]) { sconce(g, c, gold, x, 2.56); c.streak(x, 2.62, 0.14, 0.05, 0xffb866, 4); halo(g, 0xffb866, 0.34, x, 2.63, 0.22, 1.3, c); }
      // The founders. They sat for these in the game itself, and were painted over in strokes from broad to fine.
      for (const [who, x] of [[gent, -0.12], [king, 0.12]]) painting(g, gilt, beads, picture(who), 0.5, 0.654, c.mid(x), 2.65);
      const [, glass, low] = chandelier(g, c, gilt, c.mid(0), c.H, lip + span / 2); c.emit(glass.material); c.streak(c.mid(0), c.H + low + 0.2, lip + span / 2, 0.32, 0xffc27a, 6); halo(g, 0xffc27a, 0.42, c.mid(0), c.H + low + 0.17, lip + span / 2, 1.5, c).material.depthTest = false; // it's in the eye, not in the air, so a beam doesn't cut it off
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
      porcelain: porcelain(0xffffff, { roughness: 0.1 }), chrome: chrome(0xcfe0ee, 0.15), bagLight: [0xdbe8ff, 0x3c5478], halo: glow(0x4fe3ff, 2.6), haloSpill: new THREE.MeshBasicMaterial({ color: new THREE.Color(0x2fc4ff).multiplyScalar(0.42), map: ringGlow(), ...ADD }), cake: std(0x31bdde, 0.31, 0.08, { emissive: 0x1594b8, emissiveIntensity: 0.58 }),
      divider: litGlass({ tint: 0xbfeaff, edge: 0x2fc6ff, body: 0.1, strength: 1.5 }), dividerRail: litEdge('#ecfdff', '#2ab4ff', 2.1), dividerChannel: std(0xd3dde8, 0.35, 0.4),
    }; },
    dress(g, c) {
      c.emit(c.s.halo); c.emit(c.s.haloSpill); c.emit(c.s.divider); c.emit(c.s.dividerRail); c.emit(c.s.rib);
      overheads(g, c, [1.0, 3.2, 5.4, 7.6, 9.8, 12, 14.2, 16.4], spread(c.left, c.right, 1.9));
      // one long window, in a frame that has to hold the air in
      const w = Math.min(c.row + 1.32, 7.4), cx = c.dir * Math.min(c.dir * c.mid(0.02), c.near - 0.35 - w / 2), n = 5, pane = w / n, sky = orbit(cx, 2.66, pane, cx - w / 2);
      const earthshine = new THREE.Color();
      c.tick((_, t) => {
        sky.uniforms.t.value = t % 7200;
        earthshine.set(0x8dcaff).multiplyScalar(calm ? 1.2 : 1.2 + 0.12 * Math.sin(t * 0.18));
        c.rig.throughGlass(cx - (w - pane) / 2, pane, n, 2.66, earthshine);
      });
      c.streak(cx, 2.66, 0.05, w / 2, 0x8dcaff, 1.2); const win = plane(g, sky, w, 0.86, cx, 2.66, 0.034); win.receiveShadow = false; const shell = fit(g, porthole(w, n), std(0x39404d, 0.4, 0.3), cx, 2.66, 0.03), seal = fit(g, porthole(w, n, true), std(0x0a0d13, 0.75), cx, 2.66, 0.03, { cast: false }); shell.receiveShadow = seal.receiveShadow = true;
      many(g, std(0xb6c1cf, 0.42, 0.7), 0, 0, 0, Array.from({ length: n * 2 + 1 }, (_, i) => [-1, 1].map((q) => [cx - w / 2 + (pane * i) / 2, 2.66 + q * 0.47, 0.1])).flat(), { geo: cached('bolt', () => new THREE.SphereGeometry(0.015, 14, 8, 0, Math.PI * 2, 0, 1.15).rotateX(Math.PI / 2).translate(0, 0, -0.006)) });
      for (const [a, b] of c.runs) { c.emitMesh(box(g, glow(0x56e2ff, 2.6), b - a, 0.02, 0.03, (a + b) / 2, 0.1, 0.035, { cast: false })); spill(g, c, 0x2fd0ff, 0.62, a, b, { open: a > c.left ? -1 : 1 }); }
      hoses(g, c);
      adrift(g, c, (i) => c.far([0.2, 0.52, 0.76][i]));
    },
  },
  express: EXPRESS,
};
