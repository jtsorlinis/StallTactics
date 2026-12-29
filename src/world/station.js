// Overhead on the space station. The hull is held in shape by frames, with holes cut in them to save weight; the lamps are slung under those, and all the rest is
// clipped along them. The camera looks along the ceiling at a few degrees, so what it sees of one is the faces of the frames, stacked one above another.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { cached, paint } from '../core/sdf.js';
import { turned, run, welded } from '../core/forge.js';
import { PHONE, fewer } from '../core/device.js';
import { tube, plane, std, glow, signTexture, FONT } from './kit.js';
import { several } from './pipes.js';
import { fit } from './fittings.js';

const { PI, floor, max, min, abs } = Math, rnd = (i) => { const v = Math.sin(i * 91.7 + 13.1) * 43758.5453; return v - floor(v); };
const DEEP = 0.12, FACE = 0.11, LAMP = 5.2; // how far down a frame comes, how far its face is from the middle of it, and how long a lamp is

const frame = (len) => cached(`frame${len.toFixed(2)}`, () => run([[-FACE, 0.018 - DEEP, 0.007], [-FACE - 0.018, 0.016 - DEEP, 0.003], [-FACE - 0.018, -DEEP, 0.003], [FACE + 0.018, -DEEP, 0.003], [FACE + 0.018, 0.016 - DEEP, 0.003], [FACE, 0.018 - DEEP, 0.007], [FACE, 0.03], [-FACE, 0.03]], len));
/** One of the holes: the edge of it, turned out to keep the sheet stiff, and the dark behind. */
const slot = (S, w, h) => { const r = h / 2, a = w / 2 - r; S.moveTo(-a, -r); S.lineTo(a, -r); S.absarc(a, 0, r, -PI / 2, PI / 2); S.lineTo(-a, r); S.absarc(-a, 0, r, PI / 2, PI * 1.5); return S; };
const lip = () => cached('frame-lip', () => {
  const s = slot(new THREE.Shape(), 0.23, 0.076);
  s.holes.push(slot(new THREE.Path(), 0.206, 0.052));
  const rim = new THREE.ExtrudeGeometry(s, { depth: 0.004, bevelThickness: 0.005, bevelSize: 0.004, bevelSegments: fewer(2), curveSegments: fewer(7) });
  // Hundreds of these run across the ceiling. Skip the triangles completely
  // buried in the frame, keeping the bevel that meets it at grazing angles.
  const p = rim.attributes.position, outside = [];
  for (let i = 0; i < p.count; i += 3) {
    if (max(p.getZ(i), p.getZ(i + 1), p.getZ(i + 2)) >= 0) outside.push(i, i + 1, i + 2);
  }
  return rim.setIndex(outside);
});
const dark = () => cached('frame-dark', () => paint(new THREE.ShapeGeometry(slot(new THREE.Shape(), 0.214, 0.06), 7), (x, y) => { const k = 0.3 + 0.7 * min(1, max(0, 0.5 - y / 0.05)); return [k, k, k]; }));

const hull = () => cached('lamp-hull', () => run([[-0.09, -0.03, 0.009], [-0.044, -0.035, 0.002], [0.044, -0.035, 0.002], [0.09, -0.03, 0.009], [0.07, 0.034, 0.016], [-0.07, 0.034, 0.016]], LAMP).rotateY(PI / 2));
const glass = () => cached('lamp-glass', () => run([[-0.036, -0.03], [-0.029, -0.06, 0.014], [0.029, -0.06, 0.014], [0.036, -0.03]], LAMP - 0.06).rotateY(PI / 2));
const cap = () => cached('lamp-cap', () => welded([[new RoundedBoxGeometry(0.204, 0.112, 0.055, 3, 0.016), 0, -0.01, 0], ...[-0.074, 0.074].map((x) => [turned([[0, 0], [0.0105, 0], [0.0105, 0.004, 0.002], [0, 0.004]], { around: 6, seg: 1 }), x, -0.01, 0.027, PI / 2]), [new RoundedBoxGeometry(0.05, 0.03, 0.03, 2, 0.008), 0, 0.012, 0.03]]));
const rail = () => cached('handrail', () => { const l = 1.02, r = 0.013; return welded([[turned([[0, -l / 2], [r, -l / 2, 0.006], [r, l / 2, 0.006], [0, l / 2]], { around: 14 }), 0, 0, 0, 0, 0, PI / 2], ...[-1, 0, 1].map((s) => [new RoundedBoxGeometry(0.028, 0.062, 0.03, 2, 0.007), s * (l / 2 - 0.055), 0.026, 0])]); });
const clip = () => cached('loom-clip', () => welded([[new RoundedBoxGeometry(0.03, 0.088, 0.07, 2, 0.008)], [turned([[0, 0], [0.0085, 0], [0.0085, 0.004, 0.002], [0, 0.004]], { around: 6, seg: 1 }), 0, 0.024, 0.034, PI / 2]]));

const headroom = () => signTexture('headroom', 1024, 144, (c, w, h) => {
  c.fillStyle = '#ffc41f'; c.fillRect(0, 0, w, h); c.fillStyle = '#14181f'; for (const x of [0, w - 150]) { c.save(); c.beginPath(); c.rect(x, 0, 150, h); c.clip(); for (let i = -2; i < 6; i++) { c.beginPath(); c.moveTo(x + i * 56, h); c.lineTo(x + i * 56 + 28, h); c.lineTo(x + i * 56 + 28 + h * 0.7, 0); c.lineTo(x + i * 56 + h * 0.7, 0); c.fill(); } c.restore(); }
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `900 74px ${FONT}`; c.fillText('MIND YOUR HEAD', w / 2, h / 2 + 5);
});
// What runs in the loom: colour, thickness, where in the bundle it lies, and how much slack it was given.
const CABLES = [[0xe9eef4, 0.0145, 0, 0, 1], [0xe07a2f, 0.011, 0.02, 0.008, 1.3], [0x2b3a55, 0.013, -0.018, 0.013, 0.75], [0xcfd8e2, 0.0075, 0.01, 0.027, 1.6]];

/** The frames at each of `zs`, and what hangs from them. `xs` is where the lamps are. */
export function overheads(g, c, zs, xs) {
  const { H, left, right, s } = c, W = right - left, mid = (left + right) / 2, gap = xs.length > 1 ? xs[1] - xs[0] : 1.9, between = xs.slice(0, -1).map((x) => x + gap / 2), y = H - DEEP - 0.048;
  const far = 0.42, near = far + LAMP, n = floor((W - 0.3) / 0.42), sign = mid + (Math.round((c.mid(-0.13) - mid) / 0.42 - n / 2) + n / 2) * 0.42, beam = zs.find((z) => z > near + 0.3) ?? zs[0]; // the sign takes the place of two holes, on the first frame with nothing hung in front of it
  const holes = zs.flatMap((z) => Array.from({ length: n }, (_, i) => [mid + (i - (n - 1) / 2) * 0.42, H - 0.054, z + FACE]).filter(([x]) => z !== beam || abs(x - sign) > 0.5));
  several(g, frame(W), s.rib, zs.map((z) => [mid, H, z]), false); several(g, lip(), s.rib, holes, false); several(g, dark(), std(0x16203a, 0.7, 0, { vertexColors: true }), holes.map(([x, y, z]) => [x, y, z + 0.002]), false);
  plane(g, std(0xffffff, 0.45, 0, { map: headroom() }), 0.72, 0.101, sign, H - 0.058, beam + FACE + 0.021);

  // the lamps, on a saddle under each frame they pass, with a light on the end to say that they're working
  const alloy = std(0x7d8aa0, 0.42, 0.6);
  several(g, hull(), std(0xe4ebf2, 0.38), xs.map((x) => [x, y, far + LAMP / 2]), false); several(g, cap(), std(0x46546e, 0.45, 0.2), xs.flatMap((x) => [[x, y, near], [x, y, far]]), false);
  several(g, cached('lamp-saddle', () => new RoundedBoxGeometry(0.11, 0.022, 0.1, 2, 0.006)), alloy, xs.flatMap((x) => zs.filter((z) => z < near).map((z) => [x, H - DEEP - 0.008, z])), false);
  for (const x of xs) c.emitMesh(fit(g, glass(), glow(0xe2f6ff, 3), x, y, far + LAMP / 2, { cast: false })), c.streak(x, y, far + LAMP / 2, 0.04, 0xe2f6ff, 3);
  c.emitMesh(several(g, cached('lamp-led', () => new THREE.CircleGeometry(0.0062, 12)), glow(0x67ffb0, 2.4), xs.map((x) => [x + 0.046, y - 0.03, near + 0.029]), false));

  // something to hold on to, between one lamp and the next
  if (between.length) several(g, rail(), std(0xf2b531, 0.36, 0.25), between.map((x) => [x, H - DEEP - 0.054, zs[1] + 0.02]), false);

  // the loom that feeds them, looped from clip to clip, and a lead out of it to each lamp
  const z = near + 0.14, step = gap / 2, first = xs[0] - step * Math.ceil((xs[0] - left) / step - 0.2), top = H - 0.075, N = 10;
  CABLES.forEach(([color, r, dz, dy, slack], k) => { const pts = []; for (let i = 0; first + (i * step) / N <= right - 0.02; i++) { const x = first + (i * step) / N, u = (i % N) / N, bay = floor(i / N); if (x > left + 0.02) pts.push([x, top - dy - 0.05 * slack * (0.65 + 0.7 * rnd(bay * 7 + k)) * (1 - (2 * u - 1) ** 2), z + dz]); } tube(g, std(color, 0.55), pts, r, { seg: pts.length * 2, cast: false }); });
  several(g, clip(), alloy, Array.from({ length: floor((right - 0.1 - first) / step) + 1 }, (_, i) => first + i * step).filter((x) => x > left + 0.1).map((x) => [x, top - 0.012, z]), false);
  const lead = cached('lamp-lead', () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.05, top - H - 0.02, 0.145], [0.075, top - H - 0.075, 0.16], [0.045, top - H - 0.115, 0.13], [0, -DEEP - 0.036, 0.04]].map((p) => new THREE.Vector3(...p))), 18, 0.0075, 7)); several(g, lead, std(0x2b3a55, 0.55), xs.map((x) => [x, H, near]), false);
}

// ------------------------------------------------------------------ hoses
/** A ribbed hose along `curve`, `r` to the crest of a rib, with one every `pitch`. */
function ribbed(curve, r, pitch, deep) {
  const each = PHONE ? 4 : 6, n = Math.round(curve.getLength() / pitch) * each, t = new THREE.TubeGeometry(curve, n, r, fewer(16)), P = t.attributes.position, N = t.attributes.normal, ring = t.parameters.radialSegments + 1, color = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) {
    const j = floor(i / ring), a = ((j % each) / each) * 2 * PI, in_ = deep * (0.5 - 0.5 * Math.cos(a)), lean = ((deep * PI) / pitch) * Math.sin(a), T = t.tangents[j], x = N.getX(i), y = N.getY(i), z = N.getZ(i), l = Math.sqrt(1 + lean * lean), k = 1 - 0.5 * (in_ / deep) ** 1.5;
    P.setXYZ(i, P.getX(i) - x * in_, P.getY(i) - y * in_, P.getZ(i) - z * in_); N.setXYZ(i, (x + T.x * lean) / l, (y + T.y * lean) / l, (z + T.z * lean) / l); color.fill(k, i * 3, i * 3 + 3);
  }
  t.setAttribute('color', new THREE.BufferAttribute(color, 3)); return t;
}
/** What holds one of radius `r` off a wall `out` behind it: a band round it that closes with a screw, on a stem with a foot. The hose runs up through it. */
const clampOf = (r, out) => cached(`hose-clamp${r}${out}`, () => {
  const screw = turned([[0, 0], [0.0062, 0], [0.0062, 0.0032, 0.0014], [0, 0.0032]], { around: 12, seg: 2 }), e = r + 0.005;
  return welded([[turned([[r - 0.004, -0.013], [e, -0.013, 0.0016], [e, 0.013, 0.0016], [r - 0.004, 0.013]], { around: 28, seg: 2 }), 0, 0, 0], [new RoundedBoxGeometry(0.018, 0.022, out - r, 2, 0.003), 0, 0, -(out + r) / 2], [new RoundedBoxGeometry(0.066, 0.03, 0.006, 2, 0.0025), 0, 0, 0.003 - out], ...[-1, 1].map((s) => [screw, s * 0.024, 0, 0.006 - out, PI / 2]),
    [new RoundedBoxGeometry(0.018, 0.024, 0.016, 2, 0.003), e + 0.006, 0, 0], [screw, e + 0.006, 0, 0.008, PI / 2]]);
});
const seat = () => cached('hose-seat', () => turned([[0, 0], [0.085, 0], [0.085, 0.012, 0.005], [0.058, 0.018, 0.006], [0.052, 0.06, 0.006], [0.04, 0.07, 0.006], [0.036, 0.07]], { around: 28 }));

/** Two hoses up the far end of the wall, the thin one behind the thick one: where they come through the floor and the ceiling, and the clamps that hold them. */
export function hoses(g, c) {
  const alloy = std(0xaab4c0, 0.4, 0.8), H = c.H, line = (pts) => new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(c.far(x), y, z)), false, 'centripetal');
  for (const [pts, r, holds, big, make] of [
    [[[0.95, 0, 0.12], [0.9, 1, 0.12], [0.5, 1.5, 0.12], [0.45, H, 0.12]], 0.035, [0.72, 2.2], 1, (l) => new THREE.Mesh(ribbed(l, 0.035, 0.026, 0.0055), std(0xe07a2f, 0.5, 0, { vertexColors: true }))],
    [[[0.8, 0, 0.09], [0.79, 0.7, 0.052], [0.77, 1.25, 0.046], [0.6, 1.72, 0.046], [0.6, 2.5, 0.046], [0.6, H, 0.07]], 0.021, [0.92, 2.05], 0.66, (l) => new THREE.Mesh(new THREE.TubeGeometry(l, 90, 0.021, 14), std(0xe4ebf2, 0.36))],
  ]) {
    const l = line(pts), m = make(l); m.castShadow = m.receiveShadow = true; g.add(m); const S = l.getSpacedPoints(200);
    for (const y of holds) { const i = max(1, S.findIndex((p) => p.y >= y)), p = S[i], q = S[i - 1]; fit(g, clampOf(r, p.z), alloy, p.x, p.y, p.z, { cast: false }).rotation.z = Math.atan2(q.x - p.x, p.y - q.y); }
    for (const [i, up] of [[0, 1], [S.length - 1, -1]]) { const s = fit(g, seat(), alloy, S[i].x, up > 0 ? 0 : H, S[i].z); s.scale.setScalar(big); if (up < 0) s.rotation.x = PI; }
  }
}
