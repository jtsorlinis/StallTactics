// The Non-Stop: the Endless stage. One night train whose every carriage is faster,
// and further from anywhere on the map, than the one before.
import * as THREE from 'three';
import { tiles, panels, canvasTexture } from '../core/textures.js';
import { cached } from '../core/sdf.js';
import { box, cyl, ball, plane, std, glow, signTexture, FONT } from './kit.js';
import { surf, chrome, porcelain, bin, cans, spread, overhead } from './venues.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// What's outside, carriage by carriage. `kind` picks the shapes in the shader; the lamps inside pick up the colours.
const SCENES = [
  { kind: 0, top: 0x2b2f7a, hor: 0xff8f4f, far: 0x7a3f74, mid: 0x3d2350, near: 0x1a1128, lite: 0xffd28a, glow: 0xff9a5c }, // sunset over the hills
  { kind: 1, top: 0x050b24, hor: 0x2c5a8f, far: 0x4d6f9e, mid: 0x12263f, near: 0x060d18, lite: 0xffe3a6, glow: 0x7db4ff }, // moonlit mountains
  { kind: 2, top: 0x0c0626, hor: 0x8a2a86, far: 0x2a1a58, mid: 0x120a2c, near: 0x07040f, lite: 0x39e6ff, glow: 0xff5fd0 }, // a city that doesn't sleep
  { kind: 3, top: 0x14282d, hor: 0x6f9c9b, far: 0x2f4d50, mid: 0x182c30, near: 0x070d0f, lite: 0xc8f5ff, glow: 0x8fd6d0 }, // a storm
  { kind: 4, top: 0x160405, hor: 0xc43a12, far: 0x3b0f0c, mid: 0x1c0706, near: 0x0b0302, lite: 0xff7a1c, glow: 0xff5a24 }, // somewhere hot
  { kind: 5, top: 0x04010f, hor: 0x2a0f5c, far: 0x6a35ff, mid: 0x21d0c3, near: 0xff4fa0, lite: 0xffffff, glow: 0xa77bff }, // off the rails
];

/** Everything about carriage `c` (from 0) that isn't the puzzle. */
export function carriageMood(c) {
  const s = SCENES[Math.min(c, SCENES.length - 1)], lost = Math.max(0, c - SCENES.length + 1);
  const tint = new THREE.Color(s.glow); if (lost) tint.offsetHSL(lost * 0.13, 0, 0);
  return {
    c, scene: s, lost, tint: tint.getHex(),
    fast: Math.min(1, c / 8),                  // 0..1, how hard the scenery smears
    speed: 5 + 2.6 * Math.min(c, 10),          // metres of scenery a second
    kmh: 120 + 40 * c,
    sway: Math.min(1, 0.2 + c * 0.11),
    rush: Math.min(0.45, c * 0.05),            // how much the band hurries
  };
}

const SKY = {
  vertexShader: 'varying vec2 w, l; void main(){ vec4 p = modelMatrix * vec4(position, 1.); w = p.xy; l = position.xy; gl_Position = projectionMatrix * viewMatrix * p; }',
  fragmentShader: `varying vec2 w, l; uniform float t, d, v, y0, yh, cx, flash, hue; uniform int kind; uniform vec3 top, hor, far, mid, near, lite;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    float b2(vec2 p){ return .64 * n(p) + .3 * n(p * 2.1 + 5.); }
    float under(float y, float e){ return smoothstep(.007, -.007, y - e); }
    vec3 spin(vec3 c, float a){ vec3 k = vec3(.57735); return c * cos(a) + cross(k, c) * sin(a) + k * dot(k, c) * (1. - cos(a)); }
    vec3 stars(float x, float y, float k){ vec2 q = vec2(x * 9., y * 8.), id = floor(q), f = fract(q) - .5; float r = h(id); return vec3(.85, .92, 1.) * step(.72, r) * smoothstep(.1, .0, length(f - (vec2(h(id + 3.), h(id + 5.)) - .5) * .7)) * (.4 + .6 * sin(t * (1. + r * 3.) + r * 40.)) * k; }
    // one row of towers with lit windows
    vec3 city(vec3 c, float x, float y, float X, float tall, float nx, vec3 wall, float k){ float id = floor(X), bh = tall * (.45 + .55 * h(vec2(id, 4.))), f = fract(X); float in_ = under(y, bh) * step(.04, f) * step(f, .96);
      vec2 g = vec2(f * nx, y * 13.), gi = floor(g), gf = fract(g); float on = step(.5, h(gi + id * 17.)) * step(.24, gf.x) * step(gf.x, .78) * step(.22, gf.y) * step(gf.y, .74);
      vec3 neon = mix(lite, mix(vec3(1., .35, .8), vec3(1., .8, .35), step(.5, h(vec2(id, 8.)))), step(.35, h(vec2(id, 6.)))); c = mix(c, wall + neon * on * k, in_); return c + neon * in_ * smoothstep(.02, .0, bh - y) * k * .7; }
    void main(){
      float x = w.x - cx, y = (w.y - y0) / yh; vec3 c = mix(hor, top, pow(smoothstep(.1, 1., y), .75));
      if (kind == 5) { // past the end of the line
        float a = b2(vec2(x * .7 + d * .03, y * 2.8 + t * .05)), e = b2(vec2(x * 1.1 - d * .02, y * 3.4 + 9.)); c = top + far * pow(a, 2.5) * 1.9 + mid * pow(e, 4.) * 1.8 + stars(x + d * .01, y, .9);
        for (float i = 0.; i < 3.; i++) { float row = floor(y * (16. + i * 9.)), r = h(vec2(row, i)), X = x * .35 + d * (.18 + r * .3), s = fract(X), id = h(vec2(floor(X), row + i * 31.)); c += mix(near, mid, r) * 2.2 * step(.8, id) * smoothstep(.0, .5 + .4 * v, s) * smoothstep(1., .97, s) * smoothstep(.5, .1, abs(fract(y * (16. + i * 9.)) - .5) * 2.2); }
        c = max(spin(c, hue), 0.);
      } else {
        if (kind == 0) { float s = length(vec2(x + 1.1, (y - .4) * yh)); c += vec3(1., .5, .2) * exp(-s * 2.2) * .9; c = mix(c, vec3(1.9, 1.25, .62), smoothstep(.155, .145, s)); c = mix(c, hor * 1.35 + .08, smoothstep(.52, .78, b2(vec2(x * .34 + d * .004, y * 5.5))) * .6); }
        if (kind == 1) { c += stars(x + d * .002, y, 1.1) * smoothstep(.3, .7, y); float s = length(vec2(x - 1.5, (y - .74) * yh)); c += vec3(.5, .7, 1.) * exp(-s * 5.) * .6; c = mix(c, vec3(1.35, 1.4, 1.5) * (.82 + .25 * n(vec2(x * 22., y * 16.))), smoothstep(.115, .108, s)); }
        if (kind == 3) { c = mix(c, hor * .45, b2(vec2(x * .6 + d * .03, y * 2.6 - t * .03)) * 1.1); c += vec3(.75, .9, 1.) * flash * smoothstep(.1, 1., y) * (.35 + b2(vec2(x * .7, y * 2.4))); }
        if (kind == 4) { float s = b2(vec2(x * .6 + d * .012, y * 2.2 - t * .06)); c = mix(c, vec3(.06, .015, .015), smoothstep(.42, .75, s) * .85); }
        // far off: hills, peaks, towers
        float X = x * .3 + d * .016, rid = 1. - abs(2. * n(vec2(X * 4., 3.)) - 1.), f = kind == 1 || kind == 4 ? .16 + .46 * rid + .1 * n(vec2(X * 9., 2.)) : .24 + .3 * b2(vec2(X * 1.3, 3.));
        if (kind == 2) c = city(c, x, y, x * 2.1 + d * .03, .8, 6., far * .55, .3);
        else { c = mix(c, mix(far, hor, .25 * (1. - y / max(f, .01))), under(y, f)); if (kind == 1) c = mix(c, vec3(.78, .86, 1.), under(y, f) * smoothstep(.0, .02, y - .42 - .09 * n(vec2(X * 34., 5.)) + .05 * n(vec2(X * 90., 1.)))); if (kind == 4) { float k = abs(n(vec2(X * 14., y * 7. - t * .08)) - .5); c += lite * smoothstep(.05, .0, k) * under(y, f) * 1.3; } }
        // nearer: trees and cottages
        X = x * .75 + d * .085; float tr = abs(fract(X * 3.2) - .5) * 2., m = .1 + .17 * n(vec2(X, 7.)) + (kind == 1 || kind == 3 ? .1 * (1. - tr) * (.4 + .6 * h(vec2(floor(X * 3.2), 1.))) : .05 * n(vec2(X * 9., 2.)));
        if (kind == 2) c = city(c, x, y, x * 1.2 + d * .1, .52, 10., mid, .9);
        else { c = mix(c, mid, under(y, m)); vec2 q = vec2(X * 6., y * 26.), id = floor(q); c += lite * step(.955, h(id)) * step(y, m - .04) * step(.3, fract(q.x)) * step(.35, fract(q.y)) * 1.3; }
        // trackside, smeared by speed
        float g = .055 + .05 * n(vec2(x * 1.1 + d * .8, 1.)); c = mix(c, near * (.6 + .9 * n(vec2(x * mix(2.6, .5, v) + d * 2., y * 34.))), under(y, g));
        float p = abs(fract((x + d) / 5.5) - .5) * 5.5, pw = .022 + .2 * v; c = mix(c, near * .5, smoothstep(pw, pw * .35, p) * mix(1., .45, v)); // poles
        for (float i = 0.; i < 2.; i++) { float sag = fract((x + d) / 5.5 + .5) - .5; c = mix(c, near * .5, smoothstep(.009, .003, abs(y - .9 + i * .07 - sag * sag * .28)) * .75); } // wires
        if (kind == 3) { vec2 r = vec2(x * 15. + y * (3. + 5. * v), y * 1.6 + t * 4.); c += vec3(.6, .8, .85) * step(.9, h(floor(vec2(r.x, r.y + h(vec2(floor(r.x), 1.)) * 9.)))) * smoothstep(.5, .1, abs(fract(r.x) - .5) * 2.6) * .2; }
        if (kind == 4) for (float i = 0.; i < 2.; i++) { vec2 q = vec2(x * (5. + i * 3.) + d * .25 + sin(t + y * 9.) * .2, y * 5. - t * (.5 + i * .3)), id = floor(q); c += lite * step(.86, h(id + i * 9.)) * smoothstep(.16, .0, length(fract(q) - .5)) * 2.2; } // embers
      }
      c += vec3(.045) * smoothstep(.02, .0, abs(l.x + l.y * .55 - .22) - .1) + vec3(.03) * smoothstep(.015, .0, abs(l.x + l.y * .55 + .12) - .035); // glass
      gl_FragColor = vec4(c, 1.);
    }`,
};

const WIN = { w: 1.4, h: 0.7, y: 2.41, r: 0.13 };
const paneGeo = () => cached('train-pane', () => { const s = new THREE.Shape(), { w, h, r } = WIN, x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2); s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5); return new THREE.ShapeGeometry(s, 10); });

// Compiled once and re-dressed for each carriage.
const u = (value) => ({ value }), tint = () => u(new THREE.Color());
let sky = null;
const skyFor = (m, cx) => {
  if (!sky) { sky = new THREE.ShaderMaterial({ ...SKY, uniforms: { t: u(0), d: u(0), v: u(0), y0: u(WIN.y - WIN.h / 2), yh: u(WIN.h), cx: u(0), flash: u(0), hue: u(0), kind: u(0), top: tint(), hor: tint(), far: tint(), mid: tint(), near: tint(), lite: tint() } }); sky.userData.shared = true; }
  const q = sky.uniforms; for (const k of ['top', 'hor', 'far', 'mid', 'near', 'lite']) q[k].value.set(m.scene[k]);
  q.kind.value = m.scene.kind; q.v.value = m.fast; q.hue.value = m.lost * 0.85; q.cx.value = cx; q.flash.value = 0; return sky;
};

let travelled = 0; // keeps the scenery from jumping back between rounds

export const EXPRESS = {
  sign: { bg: '#f0561d', fg: '#ffffff' }, accent: '#ff8a3c', model: 'modern', flush: 'sensor', divider: 'train', hall: 0xffd9a0,
  split: 1.6,
  light: { hemi: [0xfff1dc, 0x7e8581, 0.66], key: [0xffefd6, 3.0], env: 0.56, points: [], down: { color: 0xffe2b4, i: 10, every: 1.1, z: 0.6, focus: 3.6 } },
  env: { room: 0x6d7f80, floor: 0x2c3436, panels: [[0xfff0d2, 9, 8, 0.5, 0, 2.7, 2], [0xfff0d2, 8, 8, 0.5, 0, 2.7, -2], [0xffa060, 4, 1.6, 2.4, -5, 1, 2]] },
  grade: { sat: 1.14, contrast: 1.07, shadow: 0x03070b, high: 0xfffaf0, vignette: 0.24, expose: 0.86 },
  mood: carriageMood,
  /** Who rides it. Further out, the passengers get stranger. */
  crowd: (m) => [...['office', 'airport', 'bar', 'stadium', 'casino'], ...Array(Math.min(8, Math.max(0, m.c - 4) * 2)).fill('orbital')],
  /** The lamps stay warm; whatever is outside leaks in around the windows. */
  lightFor: (m) => ({ ...EXPRESS.light, points: [{ color: m.tint, i: 6, x: 0.2, y: 2.5, z: 1.1, dist: 6 }, { color: m.tint, i: 6, x: 0.8, y: 2.5, z: 1.1, dist: 6 }, { color: 0xffe9c8, i: 0, x: 0.5, y: 2.3, z: 2.4, dist: 6 }, { color: 0xffdcae, i: 6, x: 0.5, y: 2.1, z: 3, dist: 9 }] }),
  surfaces: () => ({
    low: surf(panels({ w: 0.96, h: 0.8, color: 0x0f5c62, color2: 0x0d5359, seam: 0x062a2e, rough: 0.3, wear: 0.16, meters: 1.92, offset: 0 })),
    high: surf(panels({ w: 1.92, h: 1.65, color: 0xf2e8d4, color2: 0xeee3cc, seam: 0xb9ab8e, rough: 0.38, wear: 0.1, meters: 3.84, offset: 0 })),
    floor: surf(tiles({ w: 1, color: 0x2b3a40, grout: 0x1b262b, gap: 0.0014, bevel: 0.001, depth: 0.0005, vary: 0.03, rough: 0.24, speckle: [0x7a5f48, 0x5d6d70, 0x35515a, 0x1c272c], meters: 2 })),
    ceil: overhead(0xefe6d3, 0.3, null, { roughness: 0.7 }), trim: std(0xd7dcdc, 0.26, 1, { envMapIntensity: 1.4 }), door: std(0xe8551d, 0.36), frame: std(0xc7cdcd, 0.28, 1),
    porcelain: porcelain(0xfff9ee, { roughness: 0.14 }), chrome: chrome(), cake: std(0x2fc4b2, 0.6), divider: std(0xe8551d, 0.36), dividerRail: std(0xfff1d6, 0.28),
  }),
  dress(g, c) {
    const m = c.mood, sc = m.scene, W = c.right - c.left, mid = (c.left + c.right) / 2, steel = c.s.trim, dark = std(0x1a2226, 0.5);
    cans(g, c, EXPRESS, 0xffe0b0);

    // ---- windows
    const sky = skyFor(m, c.mid(0));
    const blind = std(0xe0742f, 0.85), rim = std(0xb9c0c0, 0.5, 0.35), far = -c.dir * (c.row / 2 + 1.2), near = c.dir * (c.row / 2 + 0.3), at = spread(Math.min(far, near), Math.max(far, near), 1.74); // stops short of the exit sign
    at.forEach((x, i) => {
      box(g, rim, WIN.w + 0.15, WIN.h + 0.15, 0.06, x, WIN.y, 0.02, { r: 0.03 }); box(g, dark, WIN.w + 0.05, WIN.h + 0.05, 0.02, x, WIN.y, 0.045, { r: 0.009 });
      const p = new THREE.Mesh(paneGeo(), sky); p.position.set(x, WIN.y, 0.0565); g.add(p);
      if (i % 3 === 1) { box(g, blind, WIN.w, 0.17, 0.012, x, WIN.y + 0.275, 0.066, { r: 0.005 }); box(g, steel, WIN.w, 0.02, 0.022, x, WIN.y + 0.185, 0.07, { r: 0.008 }); }
    });

    // ---- the destination board, which is not reassuring
    const text = `CARRIAGE ${m.c + 1}   ·   NEXT STOP: NEVER   ·   ${m.kmh} KM/H   ·   `;
    let long = 1800; const led = canvasTexture(2048, 64, (x, w, h) => {
      x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.fillStyle = '#ffb03a'; x.textBaseline = 'middle'; x.font = `800 50px ${FONT}`; const tw = (long = x.measureText(text).width); x.save(); x.scale(w / tw, 1); x.fillText(text, 0, h / 2 + 5); x.restore();
      x.fillStyle = 'rgba(0,0,0,.62)'; for (let i = 0; i < w; i += 5) x.fillRect(i, 0, 1.6, h); for (let i = 0; i < h; i += 5) x.fillRect(0, i, w, 1.6);
    });
    led.wrapS = THREE.RepeatWrapping; led.repeat.x = (2.4 / 0.14) * (64 / long); const lm = new THREE.MeshBasicMaterial({ map: led, color: new THREE.Color(2.1, 2.1, 2.1) }), bx = c.mid(0.0);
    box(g, dark, 2.5, 0.21, 0.09, bx, 2.965, 0.3, { r: 0.02 }); plane(g, lm, 2.4, 0.14, bx, 2.965, 0.347).receiveShadow = false; for (const s of [-1, 1]) cyl(g, steel, 0.012, 0.012, 0.18, bx + s * 1.1, 3.16, 0.3, { cast: false });

    // ---- ceiling: two strips, a grab rail and its straps
    for (const z of [1.15, 2.6]) { box(g, steel, W, 0.04, 0.2, mid, c.H - 0.01, z, { cast: false }); c.emitMesh(box(g, glow(0xffedcb, 3.1), W, 0.02, 0.11, mid, c.H - 0.034, z, { cast: false }), z > 2); }
    const rail = cyl(g, steel, 0.017, 0.017, W, mid, 3.03, 1.75, { cast: false }); rail.rotation.z = Math.PI / 2;
    const band = std(0x22302f, 0.7), grip = std(0xf0561d, 0.4), ring = cached('strap-grip', () => new THREE.TorusGeometry(0.052, 0.011, 8, 20)), straps = [];
    spread(c.left + 0.3, c.right - 0.3, 0.78).forEach((x, i) => { if (Math.abs(x - bx) < 1.5) return; const s = new THREE.Group(); s.position.set(x, 3.03, 1.75); box(s, band, 0.028, 0.15, 0.008, 0, -0.075, 0, { r: 0.003, cast: false }); const r = new THREE.Mesh(ring, grip); r.position.y = -0.2; s.add(r); g.add(s); straps.push([s, i * 0.37]); });

    // ---- floor: advice for passengers
    const gap = signTexture('mind-the-gap', 1536, 160, (x, w, h) => { x.fillStyle = '#ffc400'; x.fillRect(0, 0, w, 14); x.fillRect(0, h - 14, w, 14); x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `900 96px ${FONT}`; x.fillText('MIND THE GAP', w / 2, h / 2 + 8); });
    const gm = new THREE.MeshStandardMaterial({ map: gap, transparent: true, roughness: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
    for (let x = mid - Math.ceil(W / 3.4) * 1.7; x < c.right; x += 3.4) { if (x - 1.7 < c.left - 0.01 || x + 1.7 > c.right + 0.01) continue; const p = plane(g, gm, 3.4, 0.5, x, 0.004, 2.9); p.rotation.x = -Math.PI / 2; c.noReflect(p); }

    // ---- by the far wall
    bin(g, chrome(0xb9c1c3, 0.32), c.far(0.84), 0.38, dark);
    const red = std(0xd02a20, 0.4), bk = new THREE.Group(); bk.position.set(c.far(0.78), 1.3, 0); g.add(bk); box(bk, red, 0.26, 0.34, 0.07, 0, 0, 0.035, { r: 0.02 }); box(bk, dark, 0.18, 0.16, 0.01, 0, 0.05, 0.072, { r: 0.004 }); const pull = box(bk, std(0xffd23b, 0.4), 0.13, 0.035, 0.03, 0, 0.05, 0.09, { r: 0.012 });
    const tag = signTexture('brake', 256, 96, (x, w, h) => { x.fillStyle = '#fff6df'; x.fillRect(0, 0, w, h); x.fillStyle = '#14171c'; x.textAlign = 'center'; x.font = `900 40px ${FONT}`; x.fillText('BRAKE', w / 2, 44); x.fillStyle = '#d02a20'; x.font = `900 26px ${FONT}`; x.fillText('OUT OF ORDER', w / 2, 80); }); const note = plane(bk, std(0xffffff, 0.8, 0, { map: tag }), 0.21, 0.079, 0.01, -0.1, 0.0735); note.rotation.z = 0.07;
    const bag = new THREE.Group(), shell = std(0x2f9fa0, 0.4); box(bag, shell, 0.4, 0.56, 0.23, 0, 0.36, 0, { r: 0.06 }); for (const x of [-0.12, -0.04, 0.04, 0.12]) box(bag, shell, 0.028, 0.47, 0.25, x, 0.36, 0, { r: 0.012 }); for (const x of [-0.08, 0.08]) cyl(bag, chrome(), 0.008, 0.008, 0.3, x, 0.78, -0.07); box(bag, dark, 0.2, 0.03, 0.035, 0, 0.94, -0.07); for (const x of [-0.14, 0.14]) for (const z of [-0.07, 0.07]) ball(bag, dark, 0.032, x, 0.04, z); bag.position.set(c.far(0.42), 0, 0.72); bag.rotation.y = 0.35; g.add(bag);

    // ---- motion
    const lamp = c.rig.points[2], slow = calm ? 0.25 : 1; let bolt = 5 + Math.random() * 4, flash = 0;
    c.tick((dt, t) => {
      travelled += m.speed * slow * dt; sky.uniforms.t.value = t; sky.uniforms.d.value = travelled; led.offset.x = (led.offset.x + dt * 0.07) % 1;
      if (calm) return;
      straps.forEach(([s, o]) => { s.rotation.z = (Math.sin(t * 2.3 + o) * 0.16 + Math.sin(t * 3.9 + o * 2) * 0.07) * (0.35 + m.sway); s.rotation.x = Math.sin(t * 2.9 + o) * 0.08 * m.sway; });
      bag.position.x = c.far(0.42) + Math.sin(t * 1.15 - 0.5) * 0.1 * m.sway; bag.rotation.z = Math.cos(t * 1.15 - 0.5) * 0.03 * m.sway; pull.rotation.z = Math.sin(t * 2.6) * 0.1 * m.sway;
      // lights from outside sweep down the carriage
      const q = (travelled / 34) % 1, k = Math.sin(Math.min(1, q * 2.4) * Math.PI); lamp.position.x = c.right - (q * 2.4) * W; lamp.userData.base = q < 1 / 2.4 ? k * 8 : 0; lamp.intensity = lamp.userData.base * (0.3 + 0.7 * c.rig.power);
      if (sc.kind === 3) { bolt -= dt; if (bolt < 0) { bolt = 6 + Math.random() * 6; flash = 1; } flash *= Math.exp(-2.6 * dt); sky.uniforms.flash.value = flash; } // one soft flash, never a strobe
    });
  },
};
