// The venues: palette, surfaces, fixtures, dressing and lighting.
import * as THREE from 'three';
import { tiles, plaster, brick, block, panels, damask, concrete, planks, canvasTexture } from '../core/textures.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { box, cyl, ball, plane, tube, std, glow, neonSign, drawMan, FONT, glowTexture } from './kit.js';
import { meshSDF, cached, ellipsoid, smin, box as sBox } from '../core/sdf.js';
import { EXPRESS } from './express.js';

export const surf = (set, extra = {}) => {
  const m = new THREE.MeshStandardMaterial({ map: set.map, normalMap: set.normalMap, roughnessMap: set.roughnessMap, metalnessMap: set.roughnessMap, roughness: 1, metalness: 1, ...extra });
  m.userData.maps = [set.map, set.normalMap, set.roughnessMap];
  return m;
};
export const chrome = (c = 0xdfe6ea, r = 0.14) => std(c, r, 1, { envMapIntensity: 1.6 });
export const porcelain = (color = 0xf7f8f6, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 0.95, ...o });

/**
 * A ceiling, lit by what bounces up off the floor. The lamps are all fixed to it or hang from it, so on their own they
 * would leave it black, and it is a good part of the picture in the long rooms. `like` lends it a surface that the room
 * has already baked.
 */
export const overhead = (color, bounce, like = null, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, emissive: color, emissiveIntensity: bounce, ...(like && { map: like.map, emissiveMap: like.map, normalMap: like.normalMap }), ...o });
/** The same box many times over, in one draw: beams, slats and strip lights. `at` is a list of centres. */
export function many(g, mat, w, h, d, at, { r = 0.01, geo = null } = {}) {
  const m = new THREE.InstancedMesh(geo ?? cached(`many${w.toFixed(3)},${h},${d}`, () => new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2.01, h / 2.01, d / 2.01))), mat, at.length), o = new THREE.Matrix4();
  at.forEach((p, i) => m.setMatrixAt(i, o.makeTranslation(...p))); m.computeBoundingSphere(); g.add(m); return m;
}
const REACH = 10; // how far out from the wall a ceiling is dressed: as much of it as any camera sees

// ----------------------------------------------------------------- dressing
function poster(g, draw, w, h, x, y, { frame = 0x1b1b1d, px = 512, z = 0.02, tilt = 0 } = {}) {
  const tex = canvasTexture(px, Math.round(px * h / w), draw);
  const p = new THREE.Group();
  box(p, std(frame, 0.45), w + 0.06, h + 0.06, 0.03, 0, 0, 0, { r: 0.006 });
  plane(p, std(0xffffff, 0.5, 0, { map: tex }), w, h, 0, 0, 0.0165);
  p.position.set(x, y, z); p.rotation.z = tilt;
  g.add(p);
  return p;
}
function plant(g, x, z, s = 1) {
  const p = new THREE.Group();
  const pot = std(0xf0ede6, 0.5), soil = std(0x2e2119, 1), leaf = std(0x2f7d4a, 0.55, 0, { side: THREE.DoubleSide });
  cyl(p, pot, 0.19, 0.14, 0.34, 0, 0.17, 0); cyl(p, soil, 0.17, 0.17, 0.01, 0, 0.336, 0, { cast: false });
  const geo = cached('leaf', () => {
    const b = new THREE.PlaneGeometry(0.15, 0.85, 4, 12); b.translate(0, 0.425, 0);
    const a = b.attributes.position;
    for (let i = 0; i < a.count; i++) {
      const t = a.getY(i) / 0.85, w = Math.sin(Math.PI * Math.min(1, t * 0.93 + 0.05)) ** 0.75;
      const x0 = a.getX(i) * w;
      a.setXYZ(i, x0, a.getY(i) * (1 - t * 0.18), t * t * 0.42 + Math.abs(x0) * 0.5);
    }
    b.computeVertexNormals(); return b;
  });
  for (let i = 0; i < 15; i++) {
    const l = new THREE.Mesh(geo, leaf); l.castShadow = l.receiveShadow = true;
    l.position.y = 0.32; l.rotation.set(0, i * 2.4, 0); l.rotateX(0.06 + (i % 5) * 0.14);
    l.scale.setScalar(0.75 + ((i * 7) % 5) * 0.1); p.add(l);
  }
  p.position.set(x, 0, z); p.scale.setScalar(s); g.add(p);
}
export function bin(g, mat, x, z, lid) {
  cyl(g, mat, 0.17, 0.15, 0.56, x, 0.29, z, { seg: 32 });
  cyl(g, lid ?? mat, 0.178, 0.178, 0.05, x, 0.59, z, { seg: 32 });
  cyl(g, std(0x101114, 0.9), 0.1, 0.1, 0.006, x, 0.617, z, { cast: false });
}
function dryer(g, mat, dark, x, y) {
  box(g, mat, 0.3, 0.36, 0.2, x, y, 0.1, { r: 0.05 });
  box(g, dark, 0.2, 0.03, 0.1, x, y - 0.17, 0.12, { r: 0.01 });
  cyl(g, dark, 0.035, 0.035, 0.02, x, y + 0.04, 0.2).rotation.x = Math.PI / 2;
}
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
function clock(g, x, y, c, rim = 0x22262c) {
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
  const m = new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(color).multiplyScalar(k), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  const sp = new THREE.Sprite(m); sp.position.set(x, y, z); sp.scale.setScalar(s); g.add(sp); ctx.emit(m); ctx.noReflect(sp);
  return sp;
}
/** The air lit up under a lamp. It thins out as the camera nears it: from close to, it would be a bright wedge with an edge. */
function coneOfLight(g, color, k, x, y, z, r0, r1, h, ctx) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { c: { value: new THREE.Color(color) }, k: { value: k } },
    vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vD; void main(){ vUv=uv; vec4 p=modelViewMatrix*vec4(position,1.); vD=-p.z; vN=normalize(normalMatrix*normal); vV=normalize(-p.xyz); gl_Position=projectionMatrix*p; }',
    fragmentShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vD; uniform vec3 c; uniform float k; void main(){ float f=pow(abs(dot(vN,vV)),2.2)*smoothstep(3.2,6.4,vD); gl_FragColor=vec4(c*k*f*vUv.y*vUv.y, 1.); }',
  });
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, 40, 1, true), mat);
  m.position.set(x, y - h / 2, z); g.add(m);
  ctx.onPower((p) => { mat.uniforms.k.value = k * p; }); ctx.noReflect(m);
}

/** Recessed fittings under the wall-washing downlights set in `light.down`. */
export function cans(g, c, v, color, k = 5) {
  const d = v.light.down; for (const x of spread(c.left, c.right, d.every)) { cyl(g, c.s.trim, 0.075, 0.075, 0.03, x, c.H - 0.012, d.z, { cast: false }); c.emitMesh(cyl(g, glow(color, k), 0.052, 0.052, 0.01, x, c.H - 0.029, d.z, { cast: false })); }
}
export const spread = (a, b, every) => { const n = Math.max(1, Math.round((b - a) / every)); return Array.from({ length: n }, (_, i) => a + (b - a) * (i + 0.5) / n); };

// ------------------------------------------------------------------ venues
export const VENUES = {
  office: {
    sign: { bg: '#1c4fa1', fg: '#ffffff' }, accent: '#ffc400', model: 'classic', flush: 'valve', divider: 'porcelain', hall: 0xffe9c4,
    split: 2.0, bpm: 'office',
    light: { hemi: [0xe6f4ff, 0xc9b899, 0.66], key: [0xfff3df, 3.0], env: 0.55, points: [{ color: 0xfff1d8, i: 3, x: 0.5, y: 2.9, z: 2.4 }], down: { color: 0xffeccd, i: 9, every: 1.2, z: 0.5, focus: 4 } },
    env: { room: 0x9fb4ba, floor: 0xb5aa98, panels: [[0xffffff, 7, 5, 1.2, 0, 2.8, 2], [0xffffff, 5, 1.4, 3, -5, 0.6, 3], [0xfff0d6, 3, 3, 2, 5, 1, 3]] },
    grade: { sat: 1.12, contrast: 1.05, shadow: 0x03070c, high: 0xfffdf8, vignette: 0.2, expose: 0.8 },
    surfaces: () => ({
      low: surf(tiles({ w: 0.16, color: 0x2389a0, grout: 0xdfe9e8, gap: 0.0028, bevel: 0.01, depth: 0.0032, vary: 0.1, rough: 0.12, wobble: 0.0022, meters: 1.92 })),
      high: surf(plaster({ color: 0xf3ecdd })),
      floor: surf(tiles({ w: 0.6, color: 0xe6ded0, grout: 0xb3aa9b, gap: 0.0022, bevel: 0.003, depth: 0.0012, vary: 0.02, rough: 0.22, speckle: [0xb98a5d, 0x5c7f86, 0xcfc3ae, 0x3d4a50, 0xd9a679], meters: 2.4 })),
      ceil: surf(tiles({ w: 0.6, color: 0xf3f2ec, grout: 0xc9c9c2, gap: 0.006, bevel: 0.004, rough: 0.9, vary: 0.015, meters: 2.4, px: 512 }), { emissive: 0xf3efe2, emissiveIntensity: 0.16 }),
      trim: std(0xf7f5ee, 0.4), door: std(0xd8a262, 0.48), frame: std(0xf7f5ee, 0.4),
      porcelain: porcelain(), chrome: chrome(), cake: std(0x2f7fe0, 0.6), divider: std(0xd8a262, 0.45), dividerRail: std(0xf7f5ee, 0.3),
    }),
    dress(g, c) {
      cans(g, c, VENUES.office, 0xfff0d0);
      for (const x of spread(c.left, c.right, 2.4)) {
        for (const z of [1.5, 3.9]) { box(g, c.s.trim, 1.26, 0.03, 0.66, x, c.H - 0.005, z, { cast: false }); c.emitMesh(box(g, glow(0xf4fbff, z < 2 ? 3.4 : 2.2), 1.18, 0.02, 0.58, x, c.H - 0.018, z, { cast: false })); }
      }
      dryer(g, porcelain(0xf3f5f5), std(0x23272d, 0.5), c.far(0.72), 1.32);
      bin(g, chrome(0xc6ced3, 0.32), c.far(0.72), 0.36); plant(g, c.far(0.1), 0.5, 1.15);
      poster(g, (x, w, h) => {
        x.fillStyle = '#f6b83c'; x.fillRect(0, 0, w, h); x.fillStyle = '#e8873a'; x.beginPath(); x.arc(w / 2, h * 0.62, w * 0.34, 0, 7); x.fill();
        drawMan(x, w * 0.2, h * 0.52, h * 0.42, '#173a6b'); drawMan(x, w * 0.8, h * 0.52, h * 0.42, '#173a6b');
        x.fillStyle = '#173a6b'; x.textAlign = 'center'; x.font = `900 ${w * 0.15}px ${FONT}`; x.fillText('TEAMWORK', w / 2, h * 0.17);
        x.font = `700 ${w * 0.066}px ${FONT}`; x.fillText('starts with personal space', w / 2, h * 0.9);
      }, 0.66, 0.84, c.mid(-0.17), 2.62, { frame: 0xf7f5ee });
      clock(g, c.mid(0.2), 2.62, c);
    },
  },

  bar: {
    sign: { bg: '#9c1f1a', fg: '#ffe9c2' }, accent: '#ff4fa3', model: 'classic', flush: 'valve', divider: 'wood', hall: 0xff8a3c,
    split: 2.0,
    light: { hemi: [0xc4b8d6, 0x66503c, 0.92], key: [0xffdcb4, 2.9], env: 0.56, keyFrom: [-1.6, 5, 4.4], points: [{ color: 0xff3d93, i: 7.5, x: 0.34, y: 2.5, z: 0.55, dist: 5 }, { color: 0x18d8c4, i: 6.5, x: 0.82, y: 2.5, z: 0.6, dist: 5 }, { color: 0xffb066, i: 7, x: 0.5, y: 2.4, z: 2.6, dist: 9 }, { color: 0xffb066, i: 5, x: 0.08, y: 2.3, z: 1.6, dist: 6 }], down: { color: 0xffa24e, i: 9, every: 2.1, z: 1.75, y: 2.85, focus: 2.4 } },
    env: { room: 0x2a2028, floor: 0x1b1512, panels: [[0xffa75a, 9, 2, 1, 0, 2.6, 2.5], [0xff3f97, 7, 3, 1.2, -5, 1, 1], [0x21e0cc, 6, 2.4, 1.2, 5, 1, 1]] },
    grade: { sat: 1.18, contrast: 1.08, shadow: 0x0a0312, high: 0xfff6ea, vignette: 0.32, expose: 0.92 },
    surfaces: () => ({
      low: surf(tiles({ w: 0.2, h: 0.1, offset: 0.5, color: 0x1d6b48, grout: 0x1d1a16, gap: 0.0032, bevel: 0.012, depth: 0.004, vary: 0.16, rough: 0.14, wobble: 0.0035, grime: 0.55, meters: 2 })),
      high: surf(brick({ color: 0x7d3a2a, color2: 0x4d241c, grout: 0x2a211c })),
      floor: surf(tiles({ w: 0.25, color: 0x1a1a1d, color2: 0xd9cfba, pattern: 'checker', grout: 0x14110e, gap: 0.002, bevel: 0.004, depth: 0.0015, vary: 0.08, rough: 0.26, grime: 0.5, meters: 2 })),
      ceil: surf(planks({ color: 0x6b4528, color2: 0x4a2d1a }), { emissive: 0x6b3f22, emissiveIntensity: 0.16 }), joist: overhead(0x3a2314, 0.12), trim: std(0x3a2013, 0.5), door: std(0x5b1d16, 0.45), frame: std(0x2c180e, 0.5),
      porcelain: porcelain(0xf1ead6, { roughness: 0.3 }), chrome: chrome(0xcab892, 0.3), cake: std(0xff5fa2, 0.6), divider: std(0x9c5a2a, 0.42), dividerRail: std(0xe8b04a, 0.3, 0.7, { envMapIntensity: 1.6 }),
    }),
    dress(g, c) {
      // joists, and a string of bulbs somebody put up one Christmas
      c.emit(c.s.joist); many(g, c.s.joist, 0.13, 0.17, REACH, spread(c.left, c.right, 1.05).map((x) => [x + 0.52, c.H - 0.08, REACH / 2]).filter(([x]) => x < c.right - 0.1));
      const hang = (x) => { const u = (((x - c.left) / 1.9) % 1 + 1) % 1; return c.H - 0.2 - 0.17 * (1 - (2 * u - 1) ** 2); }, wire = [], bulbs = [];
      for (let x = c.left + 0.02; x < c.right; x += 0.095) wire.push([x, hang(x), 3.1]); for (let x = c.left + 0.24; x < c.right - 0.1; x += 0.317) bulbs.push([x, hang(x) - 0.045, 3.1]);
      tube(g, std(0x0e0d0c, 0.7), wire, 0.006, { seg: wire.length * 2, cast: false });
      c.emitMesh(many(g, glow(0xffb259, 3.4), 0, 0, 0, bulbs, { geo: cached('festoon', () => new THREE.SphereGeometry(0.026, 12, 10)) }));
      for (const x of spread(c.left, c.right, 2.1)) {
        const lamp = new THREE.Group(); lamp.position.set(x, c.H, 1.75); g.add(lamp); // hangs from the ceiling, and swings a little to the band next door
        cyl(lamp, std(0x0e0d0c, 0.6), 0.006, 0.006, 0.24, 0, -0.12, 0, { cast: false });
        const shade = cyl(lamp, std(0x1f3d2f, 0.35, 0.3, { side: THREE.DoubleSide }), 0.05, 0.2, 0.16, 0, -0.3, 0, { open: true, cast: false }); shade.receiveShadow = false;
        c.emitMesh(ball(lamp, glow(0xffb45c, 6), 0.05, 0, -0.36, 0, { cast: false }));
        halo(lamp, 0xff9b3d, 0.5, 0, -0.36, 0, 1.1, c); coneOfLight(lamp, 0xff9a48, 0.08, 0, -0.34, 0, 0.17, 1.15, 2.7, c);
        if (!calm) c.tick((_, t) => { lamp.rotation.z = Math.sin(t * 1.9 + x) * 0.035; lamp.rotation.x = Math.sin(t * 1.5 + x * 2) * 0.02; });
      }
      const sign = (mat, w, h, x, y, flick) => { c.emit(mat, flick); const p = plane(g, mat, w, h, x, y, 0.05); c.noShadow(p); return p; };
      sign(neonSign('LAST CALL', 0xff3d93, { w: 768, h: 192, size: 128 }), 1.9, 0.475, c.mid(-0.12), 2.5);
      sign(neonSign('', 0x27e6cf, { w: 256, h: 256, draw: (x) => { x.beginPath(); x.roundRect(66, 78, 96, 130, 14); x.stroke(); x.beginPath(); x.arc(166, 140, 34, -1.3, 1.3); x.stroke(); x.beginPath(); x.moveTo(62, 78); x.bezierCurveTo(40, 40, 92, 22, 106, 48); x.bezierCurveTo(124, 18, 176, 34, 164, 78); x.stroke(); for (const k of [92, 114, 136]) { x.beginPath(); x.moveTo(k, 108); x.lineTo(k, 178); x.stroke(); } } }), 0.72, 0.72, c.mid(0.3), 2.5, true);
      const bill = (t1, t2, bg, fg) => (x, w, h) => { x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = fg; x.textAlign = 'center'; x.font = `900 ${w * 0.25}px ${FONT}`; x.fillText(t1, w / 2, h * 0.34); x.fillText(t2, w / 2, h * 0.54); x.fillRect(w * 0.12, h * 0.64, w * 0.76, 8); x.font = `700 ${w * 0.1}px ${FONT}`; x.fillText('FRI 9PM', w / 2, h * 0.8); };
      poster(g, bill('LOUD', 'BAND', '#e9c33b', '#1c1512'), 0.42, 0.58, c.far(0.72), 1.55, { tilt: 0.05, frame: 0x15100d }); poster(g, bill('OPEN', 'MIC', '#c4432f', '#f5e6c8'), 0.36, 0.5, c.far(0.16), 1.72, { tilt: -0.07, frame: 0x15100d });
      bin(g, std(0x3b3f3c, 0.5, 0.7), c.far(0.5), 0.4);
      const keg = std(0x9aa0a4, 0.35, 1); cyl(g, keg, 0.2, 0.2, 0.5, c.far(0.02), 0.26, 0.42); for (const y of [0.04, 0.2, 0.34, 0.49]) cyl(g, keg, 0.214, 0.214, 0.03, c.far(0.02), y, 0.42);
      tube(g, std(0x6d5a3c, 0.45, 0.8), [[c.left, c.H - 0.22, 0.14], [c.right, c.H - 0.22, 0.14]], 0.035);
    },
  },

  airport: {
    sign: { bg: '#ffc800', fg: '#14171c' }, accent: '#ffc800', model: 'modern', flush: 'sensor', divider: 'glass', hall: 0xf4fbff,
    split: 2.15,
    light: { hemi: [0xf4faff, 0x9aa3ad, 0.66], key: [0xffffff, 3.0], env: 0.62, points: [{ color: 0xdff1ff, i: 4, x: 0.5, y: 2.6, z: 2.6 }], down: { color: 0xfff2d8, i: 11, every: 0.96, z: 0.42, y: 2.6, focus: 4 } },
    env: { room: 0x8a98a5, floor: 0x7d858c, panels: [[0xffffff, 10, 8, 0.5, 0, 2.7, 2], [0xffffff, 8, 8, 0.5, 0, 2.7, -2], [0xffffff, 4, 2, 4, -5, 1, 3]] },
    grade: { sat: 1.08, contrast: 1.07, shadow: 0x02060c, high: 0xfbfdff, vignette: 0.18, expose: 0.86 },
    surfaces: () => ({
      low: surf(tiles({ w: 0.8, h: 0.4, color: 0x323a45, grout: 0x14181d, gap: 0.002, bevel: 0.002, depth: 0.0015, vary: 0.07, rough: 0.3, marble: true, vein: 0x56616f, veinAmt: 0.35, veinSharp: 8, meters: 1.6 })),
      high: surf(panels({ w: 1.2, h: 0.6, color: 0xf1f3f5, color2: 0xe6eaee, seam: 0x9aa4ad, rough: 0.42, wear: 0.12, meters: 2.4 })),
      floor: surf(tiles({ w: 1, color: 0xaab2ba, grout: 0x7c848c, gap: 0.0014, bevel: 0.001, depth: 0.0006, vary: 0.03, rough: 0.14, speckle: [0x59626b, 0xe3e8ec, 0x8a949d, 0x3b434b], meters: 2 })),
      ceil: overhead(0x8d99a4, 0.2), slat: overhead(0xf2f5f7, 0.3), trim: std(0xc3cbd2, 0.25, 1), door: std(0xe7ebee, 0.35), frame: std(0xaab4bd, 0.28, 1),
      porcelain: porcelain(0xffffff, { roughness: 0.14 }), chrome: chrome(), cake: std(0x34c3a2, 0.6),
      divider: new THREE.MeshPhysicalMaterial({ color: 0xa8ecec, roughness: 0.28, transparent: true, opacity: 0.72, clearcoat: 1, metalness: 0, envMapIntensity: 1.4 }), dividerRail: glow(0x8ff3ea, 1.25),
    }),
    dress(g, c) {
      cans(g, c, VENUES.airport, 0xfff6e4); c.emit(c.s.dividerRail);
      c.emitMesh(box(g, glow(0xffe9bd, 3.2), c.right - c.left - 0.1, 0.03, 0.05, (c.left + c.right) / 2, 2.2, 0.07, { cast: false }));
      box(g, c.s.trim, c.right - c.left, 0.1, 0.12, (c.left + c.right) / 2, 2.14, 0.06, { r: 0.004 });
      for (const z of [1.2, 2.5]) { box(g, c.s.trim, c.right - c.left, 0.04, 0.22, (c.left + c.right) / 2, c.H - 0.01, z, { cast: false }); c.emitMesh(box(g, glow(0xf2faff, 3.6), c.right - c.left, 0.02, 0.13, (c.left + c.right) / 2, c.H - 0.034, z, { cast: false })); }
      c.emit(c.s.slat); many(g, c.s.slat, 0.05, 0.15, REACH - 2.75, spread(c.left, c.right, 0.3).map((x) => [x, c.H - 0.075, 2.75 + (REACH - 2.75) / 2]));
      // wayfinding board
      const tex = canvasTexture(1536, 256, (x, w, h) => {
        x.fillStyle = '#ffc800'; x.fillRect(0, 0, w, h); drawMan(x, 120, h / 2, 190, '#14171c'); x.fillStyle = '#14171c'; x.fillRect(222, 30, 8, h - 60);
        x.font = `900 118px ${FONT}`; x.textBaseline = 'middle'; x.fillText('Gates 18–42', 270, h / 2 + 10);
        x.lineWidth = 24; x.lineCap = 'square'; x.lineJoin = 'miter'; x.strokeStyle = '#14171c'; x.beginPath(); x.moveTo(1180, h / 2); x.lineTo(1400, h / 2); x.moveTo(1320, 52); x.lineTo(1400, h / 2); x.lineTo(1320, h - 52); x.stroke();
      });
      const sx = c.mid(0.02); const m = std(0xffffff, 0.5, 0, { map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.55 }); c.emit(m);
      box(g, std(0x14171c, 0.4), 2.5, 0.46, 0.1, sx, 2.78, 0.2); plane(g, m, 2.4, 0.4, sx, 2.78, 0.2515);
      dryer(g, chrome(0xb9c1c8, 0.3), std(0x1b1f25, 0.5), c.far(0.74), 1.32); bin(g, chrome(0xb2bbc2, 0.35), c.far(0.74), 0.4, std(0x1b1f25, 0.5));
      // a forgotten suitcase
      const s = std(0xe2572b, 0.4), k = std(0x1d2126, 0.5); const b = new THREE.Group(); box(b, s, 0.42, 0.6, 0.24, 0, 0.38, 0, { r: 0.06 }); for (const x of [-0.12, -0.04, 0.04, 0.12]) box(b, s, 0.03, 0.5, 0.26, x, 0.38, 0, { r: 0.012 });
      for (const x of [-0.09, 0.09]) cyl(b, chrome(), 0.008, 0.008, 0.34, x, 0.83, -0.08); box(b, k, 0.22, 0.03, 0.035, 0, 1.0, -0.08); for (const x of [-0.15, 0.15]) ball(b, k, 0.035, x, 0.04, 0.06);
      b.position.set(c.far(0.1), 0, 0.62); b.rotation.y = 0.5; g.add(b);
    },
  },

  stadium: {
    sign: { bg: '#0d6b3c', fg: '#ffffff' }, accent: '#ff5a36', model: 'modern', flush: 'valve', divider: 'steel', hall: 0xfff4c9,
    split: 1.7,
    light: { hemi: [0xe8f0e4, 0x6f6a5e, 0.64], key: [0xfff6d8, 3.2], env: 0.56, points: [{ color: 0xf2ffd8, i: 5, x: 0.18, y: 2.8, z: 1.4 }, { color: 0xf2ffd8, i: 5, x: 0.82, y: 2.8, z: 1.4 }], down: { color: 0xf4ffd6, i: 9, every: 1.3, z: 1.0, focus: 2.2 } },
    env: { room: 0x7c7f78, floor: 0x5b5a55, panels: [[0xf8ffe6, 9, 3, 0.5, -2, 2.7, 2], [0xf8ffe6, 9, 3, 0.5, 2, 2.7, 2], [0xffd9c0, 3, 2, 3, 5, 0, 3]] },
    grade: { sat: 1.12, contrast: 1.09, shadow: 0x040805, high: 0xfffef2, vignette: 0.26, expose: 0.86 },
    surfaces: () => { const floor = surf(concrete({ color: 0x9a978f, color2: 0x74726c, rough: 0.55, meters: 3 })); return {
      low: surf(block({ color: 0xc02a30, color2: 0xa81f27, rough: 0.36 })), high: surf(block({ color: 0xeee8d8, color2: 0xe0d8c4, rough: 0.5 })),
      floor, ceil: overhead(0xb4b2a4, 0.13, floor), rib: overhead(0xa8a698, 0.16),
      trim: std(0x1c2b4a, 0.45), door: std(0x1c3f7c, 0.42), frame: std(0x1c2b4a, 0.4),
      porcelain: std(0xc8d0d4, 0.3, 1, { envMapIntensity: 1.35 }), chrome: chrome(0xcfd5d8, 0.22), cake: std(0xffd23b, 0.6), divider: std(0x1f4a94, 0.38), dividerRail: std(0xf4f1e6, 0.35),
    }; },
    dress(g, c) {
      const steel = std(0x585c5c, 0.5, 0.8);
      for (const x of spread(c.left, c.right, 2.6)) {
        for (const z of [1.35, 4.5]) { box(g, steel, 1.5, 0.06, 0.16, x, c.H - 0.1, z, { cast: false }); const t = cyl(g, glow(0xf6ffe2, z < 2 ? 4 : 2.6), 0.028, 0.028, 1.36, x, c.H - 0.16, z, { cast: false }); t.rotation.z = Math.PI / 2; c.emitMesh(t, z < 2 && x > c.right - 2.4); }
      }
      // the underside of the stand: concrete ribs with a beam across them every few metres
      c.emit(c.s.rib); const bays = Math.max(1, Math.round((c.right - c.left) / 2.6)), W = c.right - c.left;
      many(g, c.s.rib, 0.24, 0.26, REACH, Array.from({ length: bays + 1 }, (_, i) => [c.left + (W * i) / bays, c.H - 0.12, REACH / 2])); many(g, c.s.rib, W, 0.17, 0.2, [2.9, 6.1, 8.6].map((z) => [(c.left + c.right) / 2, c.H - 0.08, z]));
      tube(g, steel, [[c.left, c.H - 0.3, 0.2], [c.right, c.H - 0.3, 0.2]], 0.055); tube(g, std(0xb5352c, 0.5, 0.4), [[c.left, c.H - 0.46, 0.14], [c.right, c.H - 0.46, 0.14]], 0.032);
      const banner = (txt, bg, fg, x, w) => { const tex = canvasTexture(1024, 256, (k, W, H) => { k.fillStyle = bg; k.fillRect(0, 0, W, H); k.fillStyle = fg; k.fillRect(0, 18, W, 12); k.fillRect(0, H - 30, W, 12); k.textAlign = 'center'; k.textBaseline = 'middle'; k.font = `italic 900 ${txt.length > 10 ? 112 : 140}px ${FONT}`; k.fillText(txt, W / 2, H / 2 + 12); }); const p = plane(g, std(0xffffff, 0.8, 0, { map: tex }), w, w / 4, x, 2.34, 0.03); p.castShadow = true; };
      banner('HOLD THE LINE', '#16315f', '#ffd23b', c.mid(-0.16), 2.2); banner('HALF TIME', '#ffd23b', '#16315f', c.mid(0.26), 1.7);
      bin(g, std(0x2c5fae, 0.5), c.far(0.66), 0.42, std(0x1c3f7c, 0.5));
      const cup = std(0xe8edf0, 0.5), red = std(0xd8362e, 0.5); for (const [x, z, r] of [[0.3, 0.9, 0], [0.12, 0.6, 1.5], [-0.1, 0.95, 1.57]]) { const k = cyl(g, r ? red : cup, 0.042, 0.03, 0.12, c.far(x), r ? 0.04 : 0.06, z); k.rotation.set(r, 0, x * 9); }
      const pad = std(0x2c5fae, 0.6); box(g, pad, 0.3, 0.42, 0.16, c.far(0.02), 1.4, 0.08, { r: 0.03 });
    },
  },

  casino: {
    sign: { bg: '#15110c', fg: '#e9c46a' }, accent: '#f2c14e', model: 'classic', flush: 'sensor', divider: 'marble', hall: 0xffc873,
    split: 2.05,
    light: { hemi: [0xffe6c4, 0x5a2a28, 0.66], key: [0xffe2b8, 3.2], env: 0.66, points: [{ color: 0xffb04d, i: 8, x: 0.16, y: 2.35, z: 0.75, dist: 5 }, { color: 0xffb04d, i: 8, x: 0.84, y: 2.35, z: 0.75, dist: 5 }, { color: 0xffc679, i: 9, x: 0.5, y: 2.35, z: 2.2, dist: 9 }], down: { color: 0xffc27a, i: 13, every: 1.05, z: 0.46, focus: 5 } },
    env: { room: 0x50301f, floor: 0x3b1a17, panels: [[0xffd591, 11, 1.4, 1.4, 0, 2.7, 2], [0xffc266, 8, 0.7, 1.6, -4, 0.8, 3], [0xffc266, 8, 0.7, 1.6, 4, 0.8, 3], [0xfff0d0, 3, 5, 1, 0, 1, 5]] },
    grade: { sat: 1.15, contrast: 1.08, shadow: 0x0b0304, high: 0xfff8ea, vignette: 0.3, expose: 0.92 },
    surfaces: () => { const high = surf(damask({ color: 0x640f1e, color2: 0xa8473a })); return {
      low: surf(tiles({ w: 0.8, h: 1.0, color: 0x17130f, grout: 0x8a6a2c, gap: 0.0022, bevel: 0.002, depth: 0.001, vary: 0.1, rough: 0.12, marble: true, vein: 0xb98f45, veinAmt: 0.75, veinSharp: 70, meters: 4 })),
      high,
      floor: surf(tiles({ w: 0.5, color: 0xf0e6d4, color2: 0x4a0f18, pattern: 'checker', grout: 0xb08a3e, gap: 0.0022, bevel: 0.001, depth: 0.0006, vary: 0.04, rough: 0.1, marble: true, vein: 0xb39b7c, veinAmt: 0.5, veinSharp: 10, meters: 2 })),
      ceil: overhead(0xb98f7c, 0.2, high), beam: overhead(0x5a2414, 0.17, null, { roughness: 0.75 }), bead: overhead(0xd9a441, 0.26, null, { roughness: 0.5, metalness: 0.5 }), trim: std(0xe0b04c, 0.24, 1, { envMapIntensity: 1.5 }), door: std(0x3a1710, 0.32), frame: std(0xe0b04c, 0.24, 1, { envMapIntensity: 1.5 }),
      porcelain: porcelain(0xfffaf0, { roughness: 0.1 }), chrome: chrome(0xf0bd55, 0.16), rim: std(0xf0bd55, 0.16, 1, { envMapIntensity: 1.8 }), cake: std(0xb3263a, 0.5), divider: porcelain(0x97162a, { roughness: 0.16 }), dividerRail: std(0xffca62, 0.22, 0.6, { envMapIntensity: 1.9 }),
    }; },
    dress(g, c) {
      cans(g, c, VENUES.casino, 0xffd59a);
      const gold = c.s.trim;
      // a coffered ceiling, its beams edged in gold. An odd number of bays, so that none of them runs over the chandelier
      c.emit(c.s.beam); c.emit(c.s.bead); const W = c.right - c.left, mid = (c.left + c.right) / 2, bays = 2 * Math.round(W / 3.6) + 1, at = Array.from({ length: bays + 1 }, (_, i) => c.left + (W * i) / bays), zs = [3.15, 5.55, 7.95];
      many(g, c.s.beam, 0.2, 0.17, REACH, at.map((x) => [x, c.H - 0.08, REACH / 2])); many(g, c.s.beam, W, 0.17, 0.2, zs.map((z) => [mid, c.H - 0.08, z]));
      many(g, c.s.bead, 0.026, 0.026, REACH, at.flatMap((x) => [-1, 1].map((q) => [x + q * 0.1, c.H - 0.16, REACH / 2]))); many(g, c.s.bead, W, 0.026, 0.026, zs.map((z) => [mid, c.H - 0.16, z + 0.1]));
      for (const x of [c.mid(-0.31), c.mid(0.31)]) {
        cyl(g, gold, 0.02, 0.045, 0.22, x, 2.42, 0.1); box(g, gold, 0.09, 0.2, 0.03, x, 2.36, 0.016);
        c.emitMesh(cyl(g, glow(0xffd08a, 3.6), 0.09, 0.055, 0.17, x, 2.62, 0.1, { cast: false })); halo(g, 0xffa845, 0.5, x, 2.64, 0.2, 1.5, c);
      }
      const portrait = (bg, hat) => (x, w, h) => {
        const gr = x.createRadialGradient(w / 2, h * 0.4, 10, w / 2, h * 0.4, h * 0.7); gr.addColorStop(0, bg[0]); gr.addColorStop(1, bg[1]); x.fillStyle = gr; x.fillRect(0, 0, w, h);
        x.save(); x.translate(w / 2, h * 0.98); x.scale(2.1, 2.1); drawMan(x, 0, 0, h * 0.62, '#f1d9a4'); x.restore();
        x.fillStyle = '#120c08'; const y = h * 0.345;
        if (hat) { x.fillRect(w * 0.31, y, w * 0.38, 12); x.fillRect(w * 0.37, y - h * 0.16, w * 0.26, h * 0.165); } else { x.beginPath(); x.moveTo(w * 0.36, y + 8); x.lineTo(w * 0.34, y - 52); x.lineTo(w * 0.43, y - 22); x.lineTo(w * 0.5, y - 64); x.lineTo(w * 0.57, y - 22); x.lineTo(w * 0.66, y - 52); x.lineTo(w * 0.64, y + 8); x.fillStyle = '#e9b93f'; x.fill(); }
      };
      poster(g, portrait(['#39594c', '#101b16'], true), 0.52, 0.68, c.mid(-0.1), 2.62, { frame: 0xc9963a }); poster(g, portrait(['#5a3a66', '#170d1d'], false), 0.52, 0.68, c.mid(0.1), 2.62, { frame: 0xc9963a });
      // chandelier
      const ch = new THREE.Group(); ch.position.set(c.mid(0), c.H - 0.5, 2.0); g.add(ch); cyl(ch, gold, 0.012, 0.012, 0.5, 0, 0.25, 0, { cast: false }); ball(ch, gold, 0.07, 0, 0, 0, { cast: false });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.016, 10, 48), gold); ring.rotation.x = Math.PI / 2; ch.add(ring);
      for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, x = Math.cos(a) * 0.42, z = Math.sin(a) * 0.42; cyl(ch, std(0xfff4dc, 0.5), 0.013, 0.013, 0.1, x, 0.06, z, { cast: false }); c.emitMesh(ball(ch, glow(0xffd28a, 7), 0.022, x, 0.13, z, { cast: false })); }
      halo(g, 0xffb75a, 0.6, c.mid(0), c.H - 0.42, 2.0, 2.2, c);
      // urn and velvet rope
      cyl(g, gold, 0.16, 0.1, 0.46, c.far(0.62), 0.3, 0.42); cyl(g, gold, 0.18, 0.18, 0.03, c.far(0.62), 0.54, 0.42); cyl(g, std(0xe7dcc3, 1), 0.15, 0.15, 0.01, c.far(0.62), 0.556, 0.42); cyl(g, gold, 0.14, 0.15, 0.06, c.far(0.62), 0.04, 0.42);
      plant(g, c.far(0.05), 0.5, 1.1);
    },
  },

  orbital: {
    sign: { bg: '#0f1c2e', fg: '#7ff3ff' }, accent: '#5ceaff', model: 'pod', flush: 'sensor', divider: 'holo', hall: 0x9fe9ff,
    split: 2.0,
    light: { hemi: [0xbfdcff, 0x26324a, 0.62], key: [0xe8f3ff, 2.8], env: 0.6, points: [{ color: 0x35d6ff, i: 3.6, x: 0.2, y: 0.35, z: 1.5, dist: 7 }, { color: 0x35d6ff, i: 3.6, x: 0.8, y: 0.35, z: 1.5, dist: 7 }, { color: 0xb06bff, i: 5, x: 0.5, y: 2.3, z: 1.5, dist: 7 }, { color: 0xcfe9ff, i: 6, x: 0.5, y: 2.2, z: 3 }], down: { color: 0xbfeaff, i: 8, every: 1.9, z: 0.7, focus: 3 } },
    env: { room: 0x2c3b55, floor: 0x1c2536, panels: [[0xe6f7ff, 9, 7, 0.4, 0, 2.7, 2], [0x38dcff, 7, 6, 0.4, 0, -1.6, 4], [0xb27bff, 5, 1.2, 3, -5, 1, 1]] },
    grade: { sat: 1.14, contrast: 1.07, shadow: 0x020818, high: 0xf6fbff, vignette: 0.28, expose: 0.94 },
    surfaces: () => { const high = surf(panels({ w: 1.6, h: 0.8, color: 0xd5dde6, color2: 0xc2ccd8, seam: 0x1a2436, rough: 0.4, vents: true, bolts: true, wear: 0.3, meters: 3.2 })); return {
      low: surf(panels({ w: 0.8, h: 0.65, color: 0x2c3d5c, color2: 0x35496c, seam: 0x0a101c, rough: 0.34, bolts: true, wear: 0.35, meters: 3.2, offset: 0 })),
      high,
      floor: surf(panels({ w: 1, h: 1, color: 0x475468, color2: 0x3f4b5e, seam: 0x0b111c, rough: 0.3, tread: true, wear: 0.4, metal: 0.4, meters: 2, bump: 0.7 })), ceil: overhead(0x5f7391, 0.26, high), rib: overhead(0x8ea2bd, 0.2, null, { roughness: 0.45 }),
      trim: std(0xe4ebf2, 0.35), door: std(0xd7dfe8, 0.3, 0.2), frame: std(0x26344d, 0.35, 0.5),
      porcelain: porcelain(0xffffff, { roughness: 0.1 }), chrome: chrome(0xcfe0ee, 0.15), halo: glow(0x4fe3ff, 2.6), cake: glow(0x6ff2ff, 1.4),
      divider: new THREE.MeshPhysicalMaterial({ color: 0x54dcff, emissive: 0x1aa7d8, emissiveIntensity: 0.75, roughness: 0.15, transparent: true, opacity: 0.6, clearcoat: 1, depthWrite: false }), dividerRail: glow(0x7fefff, 2.2),
    }; },
    dress(g, c) {
      c.emit(c.s.halo); c.emit(c.s.divider); c.emit(c.s.dividerRail); c.emit(c.s.rib);
      many(g, c.s.rib, c.right - c.left, 0.09, 0.22, [1.0, 3.2, 5.4, 7.6].map((z) => [(c.left + c.right) / 2, c.H - 0.035, z]));
      const w = Math.min(c.right - c.left - 1.2, 7.4), cx = c.mid(0.02);
      const sky = new THREE.ShaderMaterial({
        uniforms: { t: { value: 0 }, a: { value: w / 0.95 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: `varying vec2 vUv; uniform float t,a; float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);} float b(vec2 p){float v=0.,k=.5;for(int i=0;i<5;i++){v+=k*n(p);p*=2.03;k*=.5;}return v;}
          void main(){ vec2 p=(vUv-.5)*vec2(a,1.); vec3 c=vec3(.004,.008,.025); float neb=b(p*1.3+vec2(t*.01,0.)); c+=vec3(.16,.05,.3)*pow(neb,3.)*1.6+vec3(.02,.12,.2)*pow(b(p*1.1+7.),3.)*1.4;
            for(float k=0.;k<3.;k++){ vec2 q=p*(16.+k*13.)+vec2(t*(.05+k*.03),k*9.); vec2 id=floor(q),f=fract(q)-.5; float r=h(id); if(r>.86) c+=vec3(.8,.9,1.)*smoothstep(.13,.0,length(f-(vec2(h(id+3.),h(id+5.))-.5)*.6))*(.5+2.5*h(id+9.)); }
            vec2 q=p-vec2(a*.2,-1.02); float R=1.22,d=length(q); if(d<R){ vec3 N=vec3(q/R,sqrt(1.-d*d/R/R)); vec2 s=N.xy*2.2+vec2(t*.02,0.); float l=b(s*1.5+3.),cl=b(s*2.6+vec2(t*.03,4.)); vec3 sea=mix(vec3(.02,.16,.42),vec3(.08,.4,.6),b(s)); vec3 g=mix(sea,vec3(.16,.36,.14),smoothstep(.5,.56,l)); g=mix(g,vec3(1.),smoothstep(.5,.75,cl)*.85); float li=clamp(dot(N,normalize(vec3(-.5,.75,.55))),0.,1.); c=g*(li*1.5+.015)+vec3(.2,.6,1.)*pow(1.-N.z,3.)*li*1.6; }
            c+=vec3(.15,.5,1.)*exp(-max(d-R,0.)*16.)*.5*step(R,d); gl_FragColor=vec4(c*1.25,1.); }`,
      });
      c.tick((_, t) => { sky.uniforms.t.value = t; });
      box(g, std(0x131c2c, 0.35, 0.6), w + 0.26, 1.08, 0.1, cx, 2.66, 0.03, { r: 0.05 }); const win = plane(g, sky, w, 0.84, cx, 2.66, 0.0825); win.receiveShadow = false;
      const n = Math.round(w / 1.5); for (let i = 1; i < n; i++) box(g, std(0xd7dfe8, 0.35), 0.06, 0.9, 0.06, cx - w / 2 + (w * i) / n, 2.66, 0.1, { r: 0.02 });
      c.emitMesh(box(g, glow(0x56e2ff, 2.6), c.right - c.left, 0.02, 0.03, (c.left + c.right) / 2, 0.1, 0.035, { cast: false }));
      for (const x of spread(c.left, c.right, 1.9)) { box(g, c.s.trim, 0.16, 0.1, 6, x, c.H - 0.04, 2.6, { r: 0.03, cast: false }); c.emitMesh(box(g, glow(0xe2f6ff, 3), 0.06, 0.02, 5.6, x, c.H - 0.096, 2.6, { cast: false })); }
      tube(g, std(0xe07a2f, 0.45), [[c.far(0.95), 0, 0.12], [c.far(0.9), 1, 0.12], [c.far(0.5), 1.5, 0.12], [c.far(0.45), c.H, 0.12]], 0.035); tube(g, std(0xe4ebf2, 0.4), [[c.far(0.8), 0, 0.1], [c.far(0.78), 1.3, 0.1], [c.far(0.6), 1.7, 0.1], [c.far(0.6), c.H, 0.1]], 0.022);
      // things that forgot about gravity
      const loose = [box(g, std(0xffffff, 0.8), 0.13, 0.13, 0.13, 0, 0, 0, { r: 0.04 }), cyl(g, std(0xf8f8f4, 0.9), 0.06, 0.06, 0.1, 0, 0, 0), ball(g, std(0xffc400, 0.4), 0.06, 0, 0, 0)];
      loose.forEach((o, i) => c.tick((_, t) => { o.position.set(c.far(0.2 + i * 0.28) + Math.sin(t * 0.4 + i * 2) * 0.12, 1.15 + i * 0.28 + Math.sin(t * 0.6 + i) * 0.14, 0.75 + i * 0.1); o.rotation.set(t * 0.3 + i, t * 0.23, i); }));
    },
  },
  express: EXPRESS,
};
