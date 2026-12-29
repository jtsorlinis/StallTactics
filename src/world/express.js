// The Non-Stop: the Endless stage. One night train whose every carriage is faster,
// and further from anywhere on the map, than the one before.
import * as THREE from 'three';
import { PHONE } from '../core/device.js';
import { tiles, panels, canvasTexture } from '../core/textures.js';
import { cached } from '../core/sdf.js';
import { box, cyl, plane, std, glow, signTexture, FONT } from './kit.js';
import { surf, chrome, porcelain, cans, spread, overhead, many } from './venues.js';
import { bin, brushed, cove, fit, suitcase } from './fittings.js';
import { bar, run, swept, welded } from '../core/forge.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { outside } from './scenery.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// What's outside, carriage by carriage. `kind` picks the place, and the lamps inside pick up the colours.
const SCENES = [
  { kind: 0, top: 0x33407f, band: 0xb5627e, hor: 0xff9c56, far: 0x6d4a7c, mid: 0x3a2a48, near: 0x17121f, lite: 0xffc877, glow: 0xff9a4c, tint: 0xff9a5c }, // sunset over a lake
  { kind: 1, top: 0x060c26, band: 0x142b57, hor: 0x35639a, far: 0x5f82b3, mid: 0x152a45, near: 0x070f1c, lite: 0xffb75e, glow: 0xb9d6ff, tint: 0x7db4ff }, // moonlit mountains
  { kind: 2, top: 0x0d0828, band: 0x3b1758, hor: 0x94357f, far: 0x2e2258, mid: 0x15102e, near: 0x080614, lite: 0x39e6ff, glow: 0xff6fc4, tint: 0xff5fd0 }, // a city that doesn't sleep
  { kind: 3, top: 0x18282f, band: 0x3b5a61, hor: 0x86aaa8, far: 0x4a686b, mid: 0x213c42, near: 0x0a1518, lite: 0xffd58c, glow: 0xb9dedd, tint: 0x8fd6d0 }, // a storm
  { kind: 4, top: 0x1a0708, band: 0x5e1710, hor: 0xc9441a, far: 0x55201a, mid: 0x260e0c, near: 0x0e0504, lite: 0xffa030, glow: 0xff5316, tint: 0xff5a24 }, // somewhere hot
  { kind: 5, top: 0x03030e, band: 0x1a0d44, hor: 0x2a0f5c, far: 0x5a3fe0, mid: 0x21b8c9, near: 0xff6a8c, lite: 0xfff0d8, glow: 0xb44fd8, tint: 0xa77bff }, // off the rails
];

/** Everything about carriage `c` (from 0) that isn't the puzzle. */
export function carriageMood(c) {
  const s = SCENES[Math.min(c, SCENES.length - 1)], lost = Math.max(0, c - SCENES.length + 1);
  const tint = new THREE.Color(s.tint); if (lost) tint.offsetHSL(lost * 0.13, 0, 0);
  return {
    c, scene: s, lost, tint: tint.getHex(),
    fast: Math.min(1, c / 8),                  // 0..1, how hard the scenery smears
    speed: (120 + 40 * Math.min(c, 10)) / 3.6, // metres a second, and it means it
    kmh: 120 + 40 * c,
    sway: Math.min(1, 0.2 + c * 0.11),
    rush: Math.min(0.45, c * 0.05),            // how much the band hurries
  };
}

const WIN = { w: 1.4, h: 0.64, y: 2.61, r: 0.13 }, VIEW = { ...WIN, h: 0.7 }; // high enough that the numbers hang clear of them, and the view goes on behind the frame
const paneGeo = () => cached('train-pane', () => { const s = new THREE.Shape(), lap = 0.022, w = WIN.w + 2 * lap, h = WIN.h + 2 * lap, r = WIN.r + lap, x = -w / 2, y = -h / 2; // it goes in under the rubber all round
   s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2); s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5); return new THREE.ShapeGeometry(s, 10); });

// The aluminium pressing rolls back to the wall on the outside. A dark double lip
// grips the pane and tucks into the inside of the pressing. Both follow its corners.
const surround = (rubber) => cached(rubber ? 'train-seal' : 'train-rim', () => {
  const shape = rubber ? [
    [-0.035, -0.009, 0.005], [-0.009, 0.008], [-0.009, 0.029], [-0.047, 0.029, 0.003],
    [-0.05, 0.013, 0.005], [-0.044, 0.007, 0.002], [-0.045, 0.002, 0.002],
  ] : [
    [-0.053, 0.02, 0.004], [0, 0.021], [0, 0.072, 0.005], [-0.018, 0.072, 0.009],
    [-0.048, 0.061, 0.012], [-0.056, 0.049, 0.009],
  ];
  return swept(bar(WIN.w, WIN.h, WIN.r), shape, { closed: true, seg: 12, fine: 3 }).rotateY(Math.PI / 2);
});

// A pleated blind, so many folds of it let down, and the rail it ends in, with a wide flat grip to pull (a half-round one looked like a second moon). It runs between the glass
// and the rubber lip, so that its square corners are out of sight behind the round ones of the frame.
const FOLD = 0.0245, SLOT = 0.0195, pleats = (n) => cached(`pleats${n}`, () => { const o = [[-0.003, 0]]; for (let i = 0; i <= n * 2; i++) o.unshift([i % 2 ? 0.0115 : 0.002, -i * FOLD / 2, 0.0044]); o.unshift([-0.003, -n * FOLD]); return run(o, WIN.w); });
const rounded = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 2, r), blindRails = (n) => cached(`blind-rails${n}`, () => { const y = -n * FOLD, tab = rounded(0.15, 0.03, 0.007, 0.0034); return welded([[rounded(WIN.w, 0.022, 0.0145, 0.006), 0, y - 0.006, 0.006], [tab, 0, y - 0.022, 0.014], [rounded(0.13, 0.006, 0.01, 0.0028), 0, y - 0.031, 0.018]]); });

let travelled = 0, lastView = -1; // keep moving along the same stretch of line between rounds

export const EXPRESS = {
  sign: { bg: '#f0561d', fg: '#ffffff' }, accent: '#ff8a3c', model: 'modern', flush: 'sensor', divider: 'train', hall: 0xffd9a0,
  split: 1.6, doorStyle: 'port',
  light: { hemi: [0xfff1dc, 0x7e8581, 0.66], key: [0xffefd6, 3.0], env: 0.56, points: [], down: { color: 0xffe2b4, i: 10, every: 1.1, z: 0.6, focus: 3.6 } },
  env: { room: 0x6d7f80, floor: 0x2c3436, panels: [[0xfff0d2, 9, 8, 0.5, 0, 2.7, 2], [0xfff0d2, 8, 8, 0.5, 0, 2.7, -2], [0xffa060, 4, 1.6, 2.4, -5, 1, 2]] },
  grade: { sat: 1.14, contrast: 1.07, shadow: 0x03070b, high: 0xfffaf0, vignette: 0.24, expose: 0.86, bloom: 0.13 }, // so many strip lights would turn the whole carriage milky
  mood: carriageMood,
  /** Who rides it. Further out, the passengers get stranger. */
  crowd: (m) => [...['office', 'airport', 'bar', 'stadium', 'casino'], ...Array(Math.min(8, Math.max(0, m.c - 4) * 2)).fill('orbital')],
  /** The lamps stay warm; whatever is outside leaks in around the windows. */
  lightFor(m) {
    const l = EXPRESS.light, dusk = m.scene.kind !== 0;
    return {
      ...l, hemi: [dusk ? 0xd6e3fe : 0xffedda, 0x768581, 0.63],
      key: [dusk ? 0xfff6eb : 0xffe4c3, dusk ? 2.48 : 2.95],
      down: { ...l.down, i: dusk ? 7.3 : 9.2 },
      points: [
        { color: m.tint, i: 7, x: 0.2, y: 2.6, z: 1.05, dist: 6 },
        { color: m.tint, i: 7, x: 0.8, y: 2.6, z: 1.05, dist: 6 },
        { color: m.tint, i: 0, x: 0.5, y: 2.45, z: 0.91, dist: 6 },
        { color: 0xffdfa8, i: 5, x: 0.5, y: 2.6, z: 3, dist: 9 },
      ],
    };
  },
  surfaces: () => { const high = surf(panels({ w: 1.92, h: 1.65, color: 0xf2e8d4, color2: 0xeee3cc, seam: 0xb9ab8e, rough: 0.38, wear: 0.1, meters: 3.84, offset: 0 })); return {
    high, low: surf(panels({ w: 0.96, h: 0.8, color: 0x0f5c62, color2: 0x0d5359, seam: 0x062a2e, rough: 0.3, wear: 0.16, meters: 1.92, offset: 0 })),
    floor: surf(tiles({ w: 1, color: 0x2b3a40, grout: 0x1b262b, gap: 0.0014, bevel: 0.001, depth: 0.0005, vary: 0.03, rough: 0.24, stone: [[0x33454c, 0.4], [0x25333a, 0.24], [0x455a61, 0.2], [0x54564f, 0.09], [0x6d7a7b, 0.07]], meters: 2 })),
    ceil: overhead(0xffffff, 0.27, high, { roughness: 0.6 }), cove: overhead(0xefe6d3, 0.2, null, { roughness: 0.45 }), trim: std(0xd7dcdc, 0.26, 1, { envMapIntensity: 1.4 }), skirt: std(0x9aa1a2, 0.5, 0.9), door: std(0xe8551d, 0.36), frame: std(0xc7cdcd, 0.28, 1),
    porcelain: porcelain(0xfff9ee, { roughness: 0.14 }), chrome: chrome(), cake: std(0x2fc4b2, 0.6), divider: std(0xe8551d, 0.36), dividerRail: std(0xfff1d6, 0.28),
  }; },
  dress(g, c) {
    const m = c.mood, sc = m.scene, W = c.right - c.left, mid = (c.left + c.right) / 2, steel = c.s.trim, dark = std(0x1a2226, 0.5), grille = steel.clone(); steel.defines.GLINT = grille.defines.GLINT = '1.6'; // the thin rims of vents and rails flared up for a frame at a time as the train rocked
    cans(g, c, EXPRESS, 0xffe0b0);

    // A new landscape starts with the landmark in sight.
    if (sc.kind !== lastView) { travelled = 0; lastView = sc.kind; }
    // ---- windows
    const blind = std(0xe0742f, 0.85, 0, { emissive: new THREE.Color(sc.hor).lerp(new THREE.Color(0xff7a2c), 0.75), emissiveIntensity: 0.16 }), rim = std(0xb9c0c0, 0.5, 0.35), far = -c.dir * (c.row / 2 + 1.2), near = c.dir * (c.near - 0.42), at = spread(Math.min(far, near), Math.max(far, near), 1.74); // stops short of the exit sign
    const home = c.dir * 0.375, focus = at.reduce((a, x) => Math.abs(x + c.dir * 1.6) < Math.abs(a + c.dir * 1.6) ? x : a), sun = focus - 0.12 - home, sky = outside(sc, VIEW, sun, { hue: m.lost * 0.85 });
    const shadeAt = at.indexOf(focus) % 3 === 1 ? 2 : 1;
    at.forEach((x, i) => {
      fit(g, surround(false), rim, x, WIN.y);
      fit(g, surround(true), dark, x, WIN.y, 0, { cast: false });
      const p = c.live(new THREE.Mesh(paneGeo(), sky)); p.position.set(x, WIN.y, 0.0075); g.add(p); if (PHONE) { const q = new THREE.Mesh(p.geometry, sky); q.position.set(x, WIN.y, 0.0055); g.add(q); c.noReflect(q); } // one that goes on the plate, or the wall would show in a thin line round the edge of it
      if (i % 3 === shadeAt) {
        const n = [6, 4, 9][(i / 3 | 0) % 3];
        fit(g, pleats(n), blind, x, WIN.y + WIN.h / 2, SLOT);
        fit(g, blindRails(n), rim, x, WIN.y + WIN.h / 2, SLOT);
      }
    });

    // ---- the destination board, which is not reassuring
    const text = `CARRIAGE ${m.c + 1}   ·   NEXT STOP: NEVER   ·   ${m.kmh} KM/H   ·   `;
    let long = 1800; const led = canvasTexture(2048, 64, (x, w, h) => {
      x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.fillStyle = '#ffb03a'; x.textBaseline = 'middle'; x.font = `800 50px ${FONT}`; const tw = (long = x.measureText(text).width); x.save(); x.scale(w / tw, 1); x.fillText(text, 0, h / 2 + 5); x.restore();
      x.fillStyle = 'rgba(0,0,0,.62)'; for (let i = 0; i < w; i += 5) x.fillRect(i, 0, 1.6, h); for (let i = 0; i < h; i += 5) x.fillRect(0, i, w, 1.6);
    });
    led.wrapS = THREE.RepeatWrapping; led.repeat.x = (2.4 / 0.14) * (64 / long); const lm = new THREE.MeshBasicMaterial({ map: led, color: new THREE.Color(2.1, 2.1, 2.1) }), bx = c.mid(0.0);
    box(g, dark, 2.5, 0.21, 0.09, bx, 2.965, 0.3, { r: 0.02 }); c.live(plane(g, lm, 2.4, 0.14, bx, 2.965, 0.347)).receiveShadow = false; for (const s of [-1, 1]) cyl(g, steel, 0.012, 0.012, 0.18, bx + s * 1.1, 3.16, 0.3, { cast: false });

    // ---- ceiling: curved down to the walls, lit in strips, with air coming out along the middle. An upright screen sees a long way back along it
    c.emit(c.s.cove); fit(g, cove(W), c.s.cove, mid, c.H, 0, { cast: false }); for (const [x, o] of [[c.left, 1], [c.right, -1]]) fit(g, cove(17.5), c.s.cove, x, c.H, 8.75, { cast: false }).rotation.y = o * Math.PI / 2;
    const VENTS = [2.12, 4.05, 6.9, 9.6, 12.3], bays = []; for (let x = Math.ceil(c.left / 1.92) * 1.92 - 0.96; x < c.right; x += 1.92) if (x - 0.5 > c.left && x + 0.5 < c.right) bays.push(x);
    many(g, grille, 1.02, 0.012, 0.17, bays.flatMap((x) => VENTS.map((z) => [x, c.H - 0.004, z])), { r: 0.005 }); many(g, dark.clone(), 0.94, 0.006, 0.013, bays.flatMap((x) => VENTS.flatMap((z) => [-1.5, -0.5, 0.5, 1.5].map((k) => [x, c.H - 0.0085, z + k * 0.034]))), { r: 0.002 });
    for (const z of [1.15, 2.6, 5.35, 8.1, 10.9, 13.6]) { box(g, steel, W, 0.04, 0.2, mid, c.H - 0.01, z, { cast: false }); c.emitMesh(box(g, glow(0xffedcb, 3.1), W, 0.02, 0.11, mid, c.H - 0.034, z, { cast: false })); if (z < 3) c.streak(mid, c.H - 0.04, z, W / 2, 0xffedcb, 1.3); }
    // a grab rail and its straps
    const rail = cyl(g, steel, 0.017, 0.017, W, mid, 3.03, 1.75, { cast: false }); rail.rotation.z = Math.PI / 2;
    const band = std(0x22302f, 0.7), grip = std(0xf0561d, 0.4), ring = cached('strap-grip', () => new THREE.TorusGeometry(0.052, 0.011, 8, 20)), straps = [];
    spread(c.left + 0.3, c.right - 0.3, 0.78).forEach((x, i) => { if (Math.abs(x - bx) < 1.5) return; const s = new THREE.Group(); s.position.set(x, 3.03, 1.75); box(s, band, 0.028, 0.15, 0.008, 0, -0.075, 0, { r: 0.003, cast: false }); const r = new THREE.Mesh(ring, grip); r.position.y = -0.2; s.add(r); g.add(c.live(s)); straps.push([s, i * 0.37]); });

    // ---- floor: advice for passengers
    const lines = (x, w, h) => { x.fillStyle = '#ffc400'; x.fillRect(0, 0, w, 14); x.fillRect(0, h - 14, w, 14); }, paint = (map) => new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
    const gm = paint(signTexture('mind-the-gap', 1536, 160, (x, w, h) => { lines(x, w, h); x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `900 96px ${FONT}`; x.fillText('MIND THE GAP', w / 2, h / 2 + 8); })), only = c.quiet && paint(signTexture('gap-lines', 16, 160, lines));
    for (let x = mid - Math.ceil(W / 3.4) * 1.7; x < c.right; x += 3.4) { if (x - 1.7 < c.left - 0.01 || x + 1.7 > c.right + 0.01) continue; const p = plane(g, only && x < mid ? only : gm, 3.4, 0.5, x, 0.004, 2.9); p.rotation.x = -Math.PI / 2; c.noReflect(p); }

    // ---- by the far wall
    bin(g, brushed(), c.far(0.84), 0.36);
    const red = std(0xd02a20, 0.4), bk = new THREE.Group(); bk.position.set(c.far(0.78), 1.3, 0); g.add(bk); box(bk, red, 0.26, 0.34, 0.07, 0, 0, 0.035, { r: 0.02 }); box(bk, dark, 0.18, 0.16, 0.01, 0, 0.05, 0.072, { r: 0.004 }); const pull = c.live(box(bk, std(0xffd23b, 0.4), 0.13, 0.035, 0.03, 0, 0.05, 0.09, { r: 0.012 }));
    const tag = signTexture('brake', 256, 96, (x, w, h) => { x.fillStyle = '#fff6df'; x.fillRect(0, 0, w, h); x.fillStyle = '#14171c'; x.textAlign = 'center'; x.font = `900 40px ${FONT}`; x.fillText('BRAKE', w / 2, 44); x.fillStyle = '#d02a20'; x.font = `900 26px ${FONT}`; x.fillText('OUT OF ORDER', w / 2, 80); }); const note = plane(bk, std(0xffffff, 0.8, 0, { map: tag }), 0.21, 0.079, 0.01, -0.1, 0.0735); note.rotation.z = 0.07;
    const bag = c.live(suitcase(g, 0x2f9fa0, c.far(0.42), 0.72, 0.35, { code: 'NVR' }));

    // ---- motion
    const lamp = c.rig.points[2], slow = calm ? 0.25 : 1;
    const tint = new THREE.Color(m.tint), reflected = new THREE.Color(), bright = new THREE.Color();
    const spill = [1.65, 2.12, 2.27, 1.99, 2.72, 2.48][sc.kind];
    let bolt = 5 + Math.random() * 4, wasLit = 0, wasAt = 0;
    c.tick((dt, t) => {
      travelled += m.speed * slow * dt;
      const u = sky.uniforms;
      u.t.value = t % 3600; u.d.value = travelled; u.pace.value = m.speed * slow / 110;
      led.offset.x = (led.offset.x + dt * 0.07) % 1;
      reflected.copy(tint).multiplyScalar(spill);
      if (!calm) {
        // A broad wash from the glass plus a stronger pool of light
        // under the landmark. Use the same phases as the view outside.
        let x = focus, power = 0;
        lamp.color.copy(tint);
        if (sc.kind === 0) {
          const clear = 0.78 + 0.22 * Math.cos(travelled * 0.037);
          reflected.multiplyScalar(clear); power = 8 * clear; lamp.color.set(sc.lite);
        } else if (sc.kind === 1) {
          power = 6.2; lamp.color.set(sc.glow);
        } else if (sc.kind === 2) {
          const arc = Math.sin(t * 0.16) * 0.55;
          x = focus + 1.2 - travelled * 0.0005 + 2 * Math.tan(arc);
          power = 5.2 + 3.8 * Math.cos(travelled * 0.042); lamp.color.set(sc.lite);
          reflected.lerp(bright.set(sc.lite).multiplyScalar(2.3), power * 0.062);
        } else if (sc.kind === 3) {
          // One soft flash with a finite attack. Never strobe the room.
          bolt -= dt;
          if (bolt < -2) bolt = 4 + Math.random() * 6;
          const flash = THREE.MathUtils.smoothstep(-bolt, 0, 0.1) * Math.exp(-3.8 * Math.max(0, -bolt - 0.1));
          u.flash.value = flash;
          reflected.lerp(bright.set(0xdbeaff).multiplyScalar(6.7), flash);
          const turn = t * 1.1, facing = Math.pow(Math.max(0, Math.cos(turn)), 24);
          x = focus - travelled * 0.00075 + Math.sin(turn) * 2;
          power = 6.9 * facing; lamp.color.set(sc.lite);
        } else if (sc.kind === 4) {
          const pulse = 0.86 + 0.14 * Math.sin(t * 2.1 + Math.sin(t * 3.14));
          x -= travelled * 0.00067;
          reflected.multiplyScalar(pulse); power = 9.2 * pulse * pulse;
        } else {
          x -= travelled * 0.0004;
          power = 5.3 + 1.9 * Math.sin(t * 1.28);
          lamp.color.set(sc.mid).lerp(tint, 0.41);
        }
        lamp.position.x = x;
        lamp.userData.base = power;
        // What goes by outside has its light sweep along the wall, or come and go.
        const lit = power + 7 * u.flash.value; if (Math.abs(lit - wasLit) / 7 + (power > 0.05 ? Math.abs(x - wasAt) / 2 : 0) > 0.2 * dt) c.stir(); wasLit = lit; wasAt = x;
        lamp.intensity = power * (0.02 + 0.98 * c.rig.power);
      }
      c.rig.throughGlass(at[0], at[1] - at[0] || WIN.w, at.length, WIN.y, reflected);
      if (calm) return;
      straps.forEach(([s, o]) => { s.rotation.z = (Math.sin(t * 2.3 + o) * 0.16 + Math.sin(t * 3.9 + o * 2) * 0.07) * (0.35 + m.sway); s.rotation.x = Math.sin(t * 2.9 + o) * 0.08 * m.sway; });
      bag.position.x = c.far(0.42) + Math.sin(t * 1.15 - 0.5) * 0.1 * m.sway; bag.rotation.z = Math.cos(t * 1.15 - 0.5) * 0.03 * m.sway; pull.rotation.z = Math.sin(t * 2.6) * 0.1 * m.sway;
    });
  },
};
