// The pipes along the top of a wall: lengths of them joined end to end, whatever holds them up, and what is fitted to them on the way. Left as plain tubes they
// look like beams of light, since all there is to see of a long thin cylinder is the one bright line down it.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { cached } from '../core/sdf.js';
import { turned, run, bar, welded } from '../core/forge.js';
import { cachedCanvas } from '../core/textures.js';
import { std } from './kit.js';
import { fit } from './fittings.js';

const { sin, cos, PI } = Math, rnd = (i) => { const v = sin(i * 127.1 + 31.7) * 43758.5453; return v - Math.floor(v); };

/** What years in a damp room do to metal and to paint: darker in patches, streaked along its length, rubbed paler here and there. It goes over any colour. */
const tarnish = () => {
  const t = cachedCanvas('tarnish', 1024, 128, (c, w, h) => {
    c.fillStyle = '#dcdcdc'; c.fillRect(0, 0, w, h);
    const blot = (i, rx, ry, ink) => { const x = rnd(i + 50) * w, y = rnd(i + 90) * h; for (const dx of [-w, 0, w]) { c.save(); c.translate(x + dx, y); c.scale(rx, ry); const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, ink(1)); g.addColorStop(0.55, ink(0.6)); g.addColorStop(1, ink(0)); c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore(); } };
    for (let i = 0; i < 52; i++) { const k = 0.14 + 0.34 * rnd(i); blot(i, 26 + 130 * rnd(i + 130) ** 2, 12 + 36 * rnd(i + 170), (a) => `rgba(22,18,16,${(k * a).toFixed(3)})`); }
    for (let i = 200; i < 218; i++) blot(i, 20 + 70 * rnd(i + 130), 8 + 20 * rnd(i + 170), (a) => `rgba(255,250,242,${(0.4 * a).toFixed(3)})`);
    for (let i = 300; i < 560; i++) { c.fillStyle = `rgba(${i % 3 ? '20,17,15' : '255,252,246'},${(0.03 + 0.08 * rnd(i)).toFixed(3)})`; const x = rnd(i + 0.3) * w, l = 50 + 380 * rnd(i + 0.6); for (const dx of [0, -w]) c.fillRect(x + dx, rnd(i + 0.9) * h, l, 1 + 1.6 * rnd(i + 0.45)); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / 1.6, 4.5); return t; // a pipe's own uv is in metres
};
/** Metal that has been up there a while, or its paint. */
export const weathered = (color, rough = 0.48, metal = 0.55, o = {}) => std(color, rough, metal, { map: tarnish(), ...o });

const X = [0, 0, 0, 0, 0, PI / 2], hoop = (r, R, half, round) => [turned([[r, -half], [R, -half, round], [R, half, round], [r, half]], { around: 28, seg: 3 }), ...X]; // from standing up to lying along the pipe
const bolt = (r, l) => turned([[0, -l / 2], [r, -l / 2, r * 0.2], [r, l / 2, r * 0.2], [0, l / 2]], { around: 6, seg: 1 }), rod = (r, l) => turned([[r, 0], [r, l]], { around: 10 });
const JOINTS = {
  /** Copper, slipped into a sleeve and soldered. */
  sleeve: (r) => [hoop(r * 0.97, r * 1.24, 0.044, 0.004), ...[-1, 1].map((s) => [turned([[r * 0.97, -0.007], [r * 1.13, 0, 0.004], [r * 0.97, 0.007]], { around: 28, seg: 2 }), s * 0.047, 0, 0, 0, 0, PI / 2])],
  /** A water main's: two flanges, bolted face to face. */
  flange: (r) => [[turned([[r * 0.98, -0.062], [r * 1.14, -0.034, 0.012], [r * 1.72, -0.024, 0.003], [r * 1.72, -0.004, 0.003], [r * 1.56, -0.004], [r * 1.56, 0.004], [r * 1.72, 0.004, 0.003], [r * 1.72, 0.024, 0.003], [r * 1.14, 0.034, 0.012], [r * 0.98, 0.062]], { around: 32, seg: 3 }), ...X],
    ...Array.from({ length: 8 }, (_, i) => { const a = ((i + 0.5) * PI) / 4; return [bolt(0.0095, 0.076), 0, sin(a) * r * 1.42, cos(a) * r * 1.42, 0, 0, PI / 2]; })],
  /** The sort that sprinklers are fed by: a clamp in two halves, closed round a groove in each end. */
  clamp: (r) => [hoop(r * 0.97, r * 1.42, 0.027, 0.007), ...[-1, 1].flatMap((s) => [[new RoundedBoxGeometry(0.034, 0.026, 0.044, 2, 0.006), 0, s * (r * 1.42 + 0.007), 0], [bolt(0.0088, 0.07), 0, s * (r * 1.42 + 0.0085), 0, PI / 2]])],
};
const HOLDS = {
  /** A ring in two halves on a stud out of the wall, which is `far` behind the middle of the pipe. */
  ring: (r, far) => [hoop(r * 0.98, r + 0.0065, 0.0105, 0.002), ...[-1, 1].flatMap((s) => [[new RoundedBoxGeometry(0.015, 0.016, 0.02, 2, 0.003), 0, s * (r + 0.011), 0], [bolt(0.0052, 0.028), 0, s * (r + 0.012), 0, PI / 2]]), [rod(0.0056, far - r), 0, 0, -far, PI / 2], [turned([[0, 0], [0.024, 0], [0.024, 0.004, 0.002], [0.012, 0.01, 0.003], [0, 0.01]], { around: 20 }), 0, 0, -far, PI / 2]],
  /** A strap on a threaded rod from the ceiling, which is `far` above. */
  rod: (r, far) => [hoop(r * 0.98, r + 0.005, 0.015, 0.002), [bolt(0.013, 0.013), 0, r + 0.01, 0], [rod(0.0062, far - r), 0, r, 0], [turned([[0, 0], [0.03, 0], [0.03, 0.008, 0.002], [0, 0.008]], { around: 20 }), 0, far - 0.008, 0]],
};
/** One shape in many places, in a single draw. */
export const several = (g, geo, mat, at, cast = true) => { const m = new THREE.InstancedMesh(geo, mat, at.length), o = new THREE.Matrix4(); at.forEach((p, i) => m.setMatrixAt(i, o.makeTranslation(...p))); m.computeBoundingSphere(); m.castShadow = cast; m.receiveShadow = true; g.add(m); return m; };

/**
 * A run of pipe from `x0` to `x1`, `r` thick, with a joint at each of `joints` and something holding it up at each of `holds`. `far` is how far off what it hangs from is. The
 * parts on it are drawn many at a time, so they want a material of their own.
 */
export function pipe(g, mat, parts, [x0, x1], y, z, r, { joint = 'sleeve', joints = [], hold = 'ring', holds = [], far = z } = {}) {
  const l = x1 - x0; fit(g, cached(`pipe${r},${l.toFixed(3)}`, () => run(bar(2 * r, 2 * r, r), l, { seg: 6 })), mat, (x0 + x1) / 2, y, z);
  if (joints.length) several(g, cached(`joint-${joint}-${r}`, () => welded(JOINTS[joint](r))), parts, joints.map((x) => [x, y, z]));
  if (holds.length) several(g, cached(`hold-${hold}-${r}-${far.toFixed(3)}`, () => welded(HOLDS[hold](r, far))), parts, holds.map((x) => [x, y, z]));
}

/** Sprinklers under a pipe: a tee, a short drop, and the head itself, whose two arms hold a toothed plate under the bulb. */
export function sprinklers(g, parts, metal, at, y, z, r) {
  const list = at.map((x) => [x, y, z]);
  several(g, cached(`tee-${r}`, () => welded([hoop(r * 0.97, r * 1.26, 0.034, 0.006), [turned([[0.021, 0, 0.004], [0.021, r * 0.6 + 0.022, 0.004], [0.0135, r * 0.6 + 0.022], [0.0135, r + 0.048], [0, r + 0.048]], { around: 20 }), 0, 0, 0, PI]])), parts, list);
  several(g, cached(`head-${r}`, () => { const top = -r - 0.046, teeth = 12, plate = new THREE.CylinderGeometry(0.0235, 0.0235, 0.0025, teeth * 2), p = plate.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), q = p.getZ(i); if (Math.hypot(x, q) > 0.02 && Math.round((Math.atan2(q, x) / (2 * PI)) * teeth * 2 + teeth * 2) % 2) { p.setX(i, x * 0.72); p.setZ(i, q * 0.72); } } plate.computeVertexNormals();
    return welded([[turned([[0, -0.012], [0.0135, -0.012, 0.002], [0.0135, 0, 0.002], [0, 0]], { around: 6, seg: 1 }), 0, top, 0], [new THREE.TorusGeometry(0.0165, 0.0028, 6, 20), 0, top - 0.026, 0, 0, 0, 0, [1, 0.88, 1]], [turned([[0, -0.04], [0.0032, -0.04, 0.002], [0.0032, -0.012, 0.002], [0, -0.012]], { around: 8 }), 0, top, 0], [plate, 0, top - 0.043, 0]]); }), metal, list);
}

/** A stopcock with a wheel to turn it by, facing out. Nobody has turned it in years. */
export function stopcock(g, mat, paint, x, y, z, r) {
  fit(g, cached(`stopcock-${r}`, () => welded([[turned([[r * 0.97, -0.074], [r * 1.42, -0.074, 0.003], [r * 1.42, -0.05, 0.003], [r * 1.16, -0.046, 0.003], [r * 1.72, -0.02, 0.012], [r * 1.72, 0.02, 0.012], [r * 1.16, 0.046, 0.003], [r * 1.42, 0.05, 0.003], [r * 1.42, 0.074, 0.003], [r * 0.97, 0.074]], { around: 28 }), ...X], [turned([[0.019, 0], [0.019, r + 0.022, 0.003], [0.0145, r + 0.026, 0.002], [0.0145, r + 0.042, 0.003], [0.006, r + 0.046, 0.002], [0.006, r + 0.082], [0, r + 0.082]], { around: 20 }), 0, 0, 0, PI / 2]])), mat, x, y, z);
  const wheel = fit(g, cached('stopcock-wheel', () => { const R = 0.052; return welded([[new THREE.TorusGeometry(R, 0.0072, 10, 36)], ...[0, 1, 2].map((i) => [turned([[0.0054, 0], [0.0044, R]], { around: 10 }), 0, 0, 0, 0, 0, (i * 2 * PI) / 3 + 0.4]), [turned([[0, -0.008], [0.0135, -0.008, 0.002], [0.0135, 0.009, 0.004], [0, 0.009]], { around: 20 }), 0, 0, 0, PI / 2]]); }), paint, x, y, z + r + 0.066); wheel.rotation.z = 0.5;
}
