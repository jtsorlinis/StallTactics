// What is screwed to a washroom's walls and stood on its floor: the door and its furniture, partitions, dryers, bins, basins and plants.
import * as THREE from 'three';
import { meshSDF, cached, paint, box as sBox, ellipsoid, smin, smax, hypot } from '../core/sdf.js';
import { turned, swept, run, bar, welded } from '../core/forge.js';
import { PHONE } from '../core/device.js';
import { ADD, OVER, box, plane, std, glow, glowTexture, signTexture, plateMaterial, FONT } from './kit.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { canvasTexture } from '../core/textures.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { hookLights } from './lights.js';
import { canopy, petioles, veins } from './monstera.js';

const { sin, cos, abs, max, min, PI, exp, sqrt, atan2 } = Math;

/** Puts one mesh of a shared geometry on something, in shadow and casting it. */
export function fit(parent, geo, mat, x = 0, y = 0, z = 0, { cast = true } = {}) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m; }
/** Satin steel, or brass: brushed one way, so that its highlights are drawn out the other. */
export const brushed = (color = 0xb9c0c5, roughness = 0.46, o = {}) => { const m = new THREE.MeshPhysicalMaterial({ color, roughness, metalness: 1, anisotropy: 0.6, anisotropyRotation: PI / 2, envMapIntensity: 1.2, ...o }); m.defines.SQUARED = ''; return m; }; // see lights.js

/**
 * Sheet steel, scrubbed up and down with something coarse. The strokes smear what it mirrors out sideways, so all that's left to see in it is how bright the room is from the floor up to the lamps, and that
 * is what is painted here: a pale floor, a dark line where it ends, the far wall, a dim ceiling and two rows of tubes. A rounded edge takes in the lot within a few centimetres, which is what tells steel from
 * clay. Past its sides it mirrors the wall it hangs on, `wall`, but dimly, or it would look painted, and one tube drawn out down each of them. The geometry's uv is in metres, with v going up, and its colours are those of `geometry` in urinal.js.
 */
export const scrubbed = (color, roughness, { wall = 0x808080, ...o } = {}) => {
  const m = new THREE.MeshPhysicalMaterial({ color, roughness, metalness: 1, anisotropy: 0.65, anisotropyRotation: 0, ...o }), near = new THREE.Color(wall);
  m.defines.SQUARED = ''; // the vertical coordinate is constant across a flat top
  m.onBeforeCompile = (s) => {
    hookLights(s); s.uniforms.uWall = { value: near }; s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform vec3 uWall;
      float rub1(float x, float y){ vec2 p = vec2(x, y), i = floor(p), f = p - i; f *= f * (3. - 2. * f); vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1., 0.), vec2(127.1, 311.7)), dot(i + vec2(0., 1.), vec2(127.1, 311.7)), dot(i + 1., vec2(127.1, 311.7)))) * 43758.5); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }
      float row(float y, float at, float half_, float soft_) { return smoothstep(at - half_ - soft_, at - half_ + soft_, y) * (1. - smoothstep(at + half_ - soft_, at + half_ + soft_, y)); }
      vec3 mirrored(vec3 r, float soft_, float inner, float out_) { // inner: how far into the bowl this is, where all there is to see at the sides is more steel
        float y = r.y; vec3 c = vec3(.40, .39, .36) * mix(.62, 1.25, smoothstep(-.9, -.08, y));
        c = mix(c, vec3(.2, .205, .21), row(y, -.05, .04, soft_ * .8)); c = mix(c, vec3(.66, .65, .57), smoothstep(-soft_, soft_, y - .015)); c = mix(c, vec3(.2, .2, .19), smoothstep(-soft_, soft_, y - .3));
        c += vec3(2.9, 3., 2.6) * (row(y, .52, .055, soft_) + .8 * row(y, .8, .06, soft_)); c *= 1. - .38 * smoothstep(.25, .8, abs(r.x));
        c += vec3(1.5, 1.55, 1.4) * row(abs(r.x), .74, .05, .1) * smoothstep(-.75, .1, y); vec3 beside = mix(vec3(.3, .31, .31), uWall, .4) * mix(.55, 1.1, smoothstep(-.6, .5, y)) + vec3(.85, .88, .8) * row(out_, .155, .012, .03) * smoothstep(-.8, .4, y);
        return mix(mix(beside, vec3(.34, .35, .35), inner), c, smoothstep(-.35, .2, r.z));
      }`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= pow(clamp(vColor.rgb, .05, 2.), vec3(-.4)); // the shade in the hollow was mixed for china')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n float fine = 1. - smoothstep(.0008, .004, fwidth(vUv.x)), rub = mix(.5, rub1(vUv.x * 620., vUv.y * 13.), fine) * .65 + rub1(vUv.x * 85., vUv.y * 6.) * .35; roughnessFactor = clamp(roughnessFactor + (rub - .5) * .14, .08, 1.); diffuseColor.rgb *= .9 + .2 * rub;')
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n vec3 seen = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix); radiance = mirrored(seen, .09 + min(.25, 9. * length(fwidth(geometryNormal))), clamp((vColor.b / max(vColor.g, .01) - 1.) * 9., 0., 1.), dot(viewMatrix[2].xyz, -vViewPosition - viewMatrix[3].xyz)) * envMapIntensity * 1.9; // the last is how far out from the wall it is')
      .replace('#include <opaque_fragment>', 'vec3 spot = reflectedLight.directSpecular; outgoingLight += spot * (.75 / (1. + 1.1 * max(spot.r, max(spot.g, spot.b))) - 1.); // so a lamp right over it is a sheen, not a glare\n#include <opaque_fragment>');
  }; m.customProgramCacheKey = () => 'scrubbed'; return m;
};
/** A flat plate, but dished by a hair, as pressed metal is: so it mirrors a sweep of the room, light above and dark below, rather than one colour all over. */
export const plate = (w, h, d, r) => cached(`plate${w},${h},${d}`, () => {
  const g = new RoundedBoxGeometry(w, h, d, 2, r), p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) if (n.getZ(i) > 0.9) { const x = (p.getX(i) / w) * 0.3, y = (p.getY(i) / h) * 0.7, l = hypot(x, y, 1); n.setXYZ(i, x / l, y / l, 1 / l); } return g;
});

// ------------------------------------------------------------------- doors
const W = 1.0, H = 2.12; // the opening
const frameGeo = () => cached('door-frame', () => {
  // the lining of the hole in the wall, with a stop for the leaf to close against and a broad, splayed architrave round the front: anything finer breaks up into dashes from across the room
  const g = swept([[-W / 2, 0], [-W / 2, H], [W / 2, H], [W / 2, 0]], [[-0.036, -0.095, 0.012], [0.09, -0.095], [0.09, 0], [0.006, 0, 0.005], [0.006, 0.03, 0.0085], [-0.012, 0.03, 0.0085], [-0.012, 0.002, 0.005], [-0.036, -0.026, 0.012]]);
  g.rotateY(PI / 2); return g;
});
/** A moulding right round an opening `w` by `h`, mitred at the corners and facing out from the wall. */
export const loop = (w, h, key, sect) => cached(`loop${key}${w},${h}`, () => { const g = swept([[-w / 2, -h / 2], [-w / 2, h / 2], [w / 2, h / 2], [w / 2, -h / 2]], sect, { closed: true }); g.rotateY(PI / 2); return g; });
const BEAD = [[-0.016, -0.018, 0.005], [0.004, -0.018], [0.004, 0.018], [-0.004, 0.018, 0.003], [-0.009, 0.004, 0.004]];
const screws = (at, r = 0.006) => welded(at.map(([x, y]) => [turned([[0, 0], [r, 0], [r, 0.0016, 0.001], [0, 0.0024]], { around: 10, seg: 2 }), x, y, 0, PI / 2]));

/** What shows through the window of a carriage's or a station's door: a lit passage, out of focus. It takes its colour from the light out there. */
const passage = () => signTexture('passage', 128, 192, (c, w, h) => {
  c.fillStyle = '#777'; c.fillRect(0, 0, w, h); c.filter = 'blur(2.5px)'; const X = w * 0.46, Y = h * 0.46, quad = (f, ...p) => { c.fillStyle = f; c.beginPath(); p.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x, y)); c.fill(); };
  quad('#a9a9a9', [-9, -9], [w + 9, -9], [X + 22, Y - 34], [X - 22, Y - 34]); quad('#4a4a4a', [-9, h + 9], [w + 9, h + 9], [X + 22, Y + 40], [X - 22, Y + 40]); quad('#6a6a6a', [w + 9, -9], [w + 9, h + 9], [X + 22, Y + 40], [X + 22, Y - 34]); quad('#989898', [X - 22, Y - 34], [X + 22, Y - 34], [X + 22, Y + 40], [X - 22, Y + 40]);
  quad('#fff', [w * 0.3, -9], [w * 0.62, -9], [X + 5, Y - 34], [X - 5, Y - 34]); quad('#5b5b5b', [X - 11, Y - 18], [X + 11, Y - 18], [X + 11, Y + 40], [X - 11, Y + 40]); quad('#dadada', [X - 6, Y - 12], [X + 6, Y - 12], [X + 6, Y + 4], [X - 6, Y + 4]); for (const [x, k] of [[0.86, 1.6], [0.72, 1]]) quad('#8d8d8d', [w * x, Y - 30 * k], [w * x + 5 * k, Y - 32 * k], [w * x + 5 * k, Y + 34 * k], [w * x, Y + 32 * k]);
  c.filter = 'none'; const g = c.createLinearGradient(0, 0, w, h * 0.7); for (const [t, a] of [[0.18, 0], [0.24, 0.3], [0.4, 0.22], [0.42, 0], [0.47, 0], [0.49, 0.2], [0.55, 0.16], [0.57, 0]]) g.addColorStop(t, `rgba(255,255,255,${a})`); c.fillStyle = g; c.fillRect(0, 0, w, h); const e = c.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, h * 0.62); e.addColorStop(0, 'rgba(0,0,0,0)'); e.addColorStop(1, 'rgba(0,0,0,.45)'); c.fillStyle = e; c.fillRect(0, 0, w, h);
});

/** The door, its frame and everything fixed to them. `swing(angle)` turns the leaf, and the arm of its closer goes along with it. */
export function buildDoor(g, x, dir, s, { style = 'flush', sign, beyond = 0xffffff }) {
  const root = new THREE.Group(); root.position.x = x; g.add(root); fit(root, frameGeo(), s.frame);
  const leaf = new THREE.Group(), hinge = dir * (W / 2 - 0.02), on = new THREE.Group(); leaf.position.set(hinge, 0, -0.03); root.add(leaf); on.position.x = -hinge; leaf.add(on); // `on` puts the middle of the leaf back at nought
  const LW = W - 0.05, face = 0.0255, metal = s.doorMetal ?? s.chrome, worn = brushed(metal.color.clone().multiplyScalar(0.9), 0.5, { envMapIntensity: 1.25 }), push = -dir * 0.36; // the plates have been rubbed dull
  box(on, s.door, LW, H - 0.03, 0.05, 0, H / 2, 0, { r: 0.004 });
  if (style === 'panel') for (const [y, h] of [[1.56, 0.72], [0.66, 0.6]]) { fit(on, loop(0.6, h, 'bead', BEAD), s.doorBead ?? s.door, 0, y, face - 0.002); box(on, s.door, 0.5, h - 0.1, 0.012, 0, y, face, { r: 0.006, cast: false }); }
  if (style === 'louvre') { fit(on, loop(0.56, 0.36, 'bead', BEAD), s.door, 0, 0.52, face - 0.002); const slat = cached('louvre', () => { const p = run([[0, -0.016, 0.002], [0.014, -0.02, 0.002], [0.014, -0.015, 0.002], [0, 0.012, 0.002]], 0.55); return welded(Array.from({ length: 9 }, (_, i) => [p, 0, i * 0.036 - 0.144])); }); fit(on, slat, s.door, 0, 0.52, face - 0.002, { cast: false }); }
  if (style === 'port') { // a carriage door: a tall window with a rubber seal
    const pane = cached('door-port', () => { const q = new THREE.Shape(), w = 0.17, h = 0.26, r = 0.12; q.moveTo(-w + r, -h); q.lineTo(w - r, -h); q.absarc(w - r, -h + r, r, -PI / 2, 0); q.lineTo(w, h - r); q.absarc(w - r, h - r, r, 0, PI / 2); q.lineTo(-w + r, h); q.absarc(-w + r, h - r, r, PI / 2, PI); q.lineTo(-w, -h + r); q.absarc(-w + r, -h + r, r, PI, PI * 1.5); return new THREE.ShapeGeometry(q, 8); });
    const seal = cached('door-seal', () => { const g = swept([[-0.17, -0.26, 0.12], [-0.17, 0.26, 0.12], [0.17, 0.26, 0.12], [0.17, -0.26, 0.12]], bar(0.02, 0.03, 0.008), { closed: true, seg: 10 }); g.rotateY(PI / 2); return g; });
    { const p = pane.attributes.position, uv = pane.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 0.34 + 0.5, p.getY(i) / 0.52 + 0.5); }
    fit(on, pane, new THREE.MeshBasicMaterial({ map: passage(), color: new THREE.Color(beyond).multiplyScalar(1.05) }), 0, 1.52, face + 0.001, { cast: false }); fit(on, seal, std(0x15191c, 0.7), 0, 1.52, face + 0.002);
  }
  // plates where the feet and hands go
  fit(on, plate(LW - 0.09, 0.21, 0.004, 0.0018), worn, 0, 0.145, face + 0.001, { cast: false }); const pins = std(0x8d969c, 0.35, 1);
  fit(on, cached('kick-screws', () => screws([-1, 0, 1].flatMap((i) => [[i * 0.405, 0.06], [i * 0.405, 0.23]]))), pins, 0, 0, face + 0.003, { cast: false });
  if (style === 'louvre') { // a bar right across, for leaving in a hurry
    fit(on, cached('panic-bar', () => welded([[turned([[0, -0.36], [0.019, -0.36, 0.006], [0.019, 0.36, 0.006], [0, 0.36]], { around: 16 }), 0, 0, 0.055, 0, 0, PI / 2], ...[-0.37, 0.37].map((x) => [turned([[0, -0.05], [0.036, -0.05, 0.01], [0.036, 0.05, 0.01], [0, 0.05]], { around: 20 }), x, 0, 0.034]), ...[-0.37, 0.37].map((x) => [turned([[0, 0], [0.05, 0], [0.05, 0.012, 0.005], [0, 0.012]], { around: 24 }), x, 0, 0, PI / 2])])), metal, 0, 1.03, face);
  } else {
    fit(on, plate(0.085, 0.32, 0.004, 0.0018), worn, push, 1.08, face + 0.001, { cast: false }); fit(on, cached('push-screws', () => screws([[-0.03, -0.145], [0.03, -0.145], [-0.03, 0.145], [0.03, 0.145]], 0.005)), pins, push, 1.08, face + 0.003, { cast: false });
  }
  if (sign) plane(on, sign, 0.32, 0.32, 0, style === 'port' ? 1.0 : 1.56, face + (style === 'panel' ? 0.0075 : 0.003));
  // The closer: a box on the leaf, a bracket on the frame, and two arms between them that fold as it swings.
  const arms = [];
  if (style !== 'port') {
    const S = [0.2, 0.062], F = [0.4, 0.05], L = 0.245, y = 2.018, u = -dir, body = cached('closer', () => welded([[turned([[0, 0], [0.019, 0], [0.019, 0.036, 0.004], [0.012, 0.042, 0.002], [0, 0.042]], { around: 16 }), 0, 0.02, 0.03]]));
    const paint = std(metal.color.clone().multiplyScalar(0.62), 0.55, 0.25); box(leaf, paint, 0.25, 0.058, 0.046, u * 0.2, y, face + 0.023, { r: 0.01 }); fit(leaf, body, paint, u * S[0], y, face, { cast: false }); // sprayed to match: bare metal that near a lamp is all glare
    box(root, paint, 0.075, 0.046, 0.02, hinge + u * F[0], H + 0.02, 0.038, { r: 0.006 }); fit(root, cached('closer-pin', () => turned([[0, 0], [0.013, 0, 0.003], [0.013, 0.02, 0.003], [0.0085, 0.024, 0.002], [0.0085, 0.062], [0, 0.062]], { around: 14 })), paint, hinge + u * F[0], y + 0.05, F[1], { cast: false }); // the foot, and the pin that comes down from it to the arm
    for (const k of [0, 1]) { const a = box(root, paint, L, 0.009, 0.026, 0, y + 0.058 + k * 0.01, 0, { r: 0.004, cast: false }); arms.push(a); }
    arms.swing = (t) => {
      const c = cos(t), n = sin(t), sx = S[0] * c + S[1] * n, sz = S[1] * c - S[0] * n, dx = F[0] - sx, dz = F[1] - sz, d = min(hypot(dx, dz), L * 1.999), h = sqrt(L * L - d * d / 4), ex = sx + dx / 2 - (dz / d) * h, ez = sz + dz / 2 + (dx / d) * h; // the elbow stays on the room's side
      for (const [m, ax, az, bx, bz] of [[arms[0], sx, sz, ex, ez], [arms[1], ex, ez, F[0], F[1]]]) { m.position.x = hinge + u * (ax + bx) / 2; m.position.z = (az + bz) / 2; m.rotation.y = -atan2(bz - az, u * (bx - ax)); }
    };
  }
  const door = { root, leaf, on, parts: [leaf, ...arms], swing(t) { leaf.rotation.y = -dir * t; arms.swing?.(t); } }; door.swing(0); return door;
}

// -------------------------------------------------------------- partitions
const DIV = { out: 0.62, top: 1.6, low: 0.3, bend: 0.13 };
const divPath = [[0, DIV.top], [DIV.out, DIV.top, DIV.bend], [DIV.out, DIV.low, 0.05], [0, DIV.low]];
const sheet = () => cached('divider-sheet', () => {
  const { out, top, low, bend } = DIV, q = new THREE.Shape(); q.moveTo(0, low); q.lineTo(out - 0.05, low); q.absarc(out - 0.05, low + 0.05, 0.05, -PI / 2, 0); q.lineTo(out, top - bend); q.absarc(out - bend, top - bend, bend, 0, PI / 2); q.lineTo(0, top); q.closePath();
  const f = new THREE.ShapeGeometry(q, 12), b = f.clone(); f.rotateY(-PI / 2); f.translate(-0.012, 0, 0); b.rotateY(-PI / 2); b.translate(0.012, 0, 0); // drawn in z-y, so a quarter turn puts it in place
  const flip = b.index.array; for (let i = 0; i < flip.length; i += 3) [flip[i + 1], flip[i + 2]] = [flip[i + 2], flip[i + 1]]; const n = b.attributes.normal; for (let i = 0; i < n.count; i++) n.setX(i, 1);
  return welded([[f], [b]]);
});
/**
 * Glass for a partition, with lamps in the channel round it. Their light runs in from the edges and dies away, the green of the glass shows where you look along it, and the
 * middle is clear, or `etched` as far as a margin all round. `body` is how much of it there is to see where nothing else is going on.
 */
export function litGlass({ tint, edge, body = 0.08, etched = 0, strength = 1 }) {
  const { out, top, low, bend } = DIV, mid = (top + low) / 2, n = (v) => v.toFixed(3);
  const m = new THREE.MeshPhysicalMaterial({ color: tint, emissive: edge, emissiveIntensity: strength, roughness: etched ? 0.34 : 0.08, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.2, ...OVER }); m.defines = { ...m.defines, USE_UV: '' };
  m.onBeforeCompile = (s) => {
    hookLights(s); s.uniforms.uPane = { value: new THREE.Vector2(body, etched) };
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform vec2 uPane; float inset(vec2 p){ float r = p.y > ${n(mid)} ? ${n(bend)} : .05; vec2 q = vec2(p.x - ${n(out)} + r, abs(p.y - ${n(mid)}) - ${n((top - low) / 2)} + r); return r - length(max(q, 0.)) - min(max(q.x, q.y), 0.); }`)
      .replace('#include <emissivemap_fragment>', `
        float deep = max(0., inset(vUv) - .012), slant = 1. - abs(dot(normalize(normal), normalize(vViewPosition))), leak = .95 * exp(-deep / .012) + .3 * exp(-deep / .07) + .07 * exp(-deep / .4), etch = uPane.y * smoothstep(.052, .052 + max(.002, fwidth(deep)), deep) * smoothstep(.03, .034, vUv.x);
        totalEmissiveRadiance *= leak * (1. + etch); diffuseColor.a = clamp(uPane.x + .5 * pow(slant, 5.) + .8 * leak + etch, 0., 1.); diffuseColor.rgb *= mix(vec3(1.), emissive / max(emissive.r, max(emissive.g, emissive.b)), .35 * (1. - etch));`);
  };
  m.customProgramCacheKey = () => 'lit-glass'; return m;
}
/** What the glass stands in shows its lit edge: white by the lamp at the top, greener the further its light has had to come. */
export const litEdge = (near, far, k = 1.8) => {
  const map = canvasTexture(256, 4, (c, w, h) => { const g = c.createLinearGradient(0, 0, w, 0); for (const [at, v] of [[0, near], [0.3, near], [0.72, far], [0.9, far], [1, near]]) g.addColorStop(at, v); c.fillStyle = g; c.fillRect(0, 0, w, h); });
  map.repeat.x = 1 / 2.44; return new THREE.MeshBasicMaterial({ map, color: new THREE.Color(k, k, k) }); // along the edge in metres, from the wall and back to it
};

/**
 * A partition from knee to head height, hung off the wall on clamps with one foot on the floor. People see these edge-on, so it's the
 * framed edge that has to say there's something in the way: it's as wide as it can be without looking like a post.
 */
export function buildDivider(panel, rail, { solid = true, metal, glowing = false, channel = metal } = {}) {
  const g = new THREE.Group(), { out, low, top } = DIV;
  fit(g, sheet(), panel, 0, 0, 0, { cast: solid }).receiveShadow = solid;
  fit(g, cached('divider-edge', () => swept(divPath, [[-0.029, -0.034, 0.009], [0.029, -0.034, 0.009], [0.029, 0.012, 0.013], [-0.029, 0.012, 0.013]], { seg: 12, fine: 4 })), glowing ? channel : rail, 0, 0, 0, { cast: solid }).receiveShadow = solid && !glowing;
  if (glowing) fit(g, cached('divider-lit', () => swept(divPath, [[-0.0145, -0.0385, 0.004], [0.0145, -0.0385, 0.004], [0.0145, -0.02], [-0.0145, -0.02]], { seg: 12, fine: 3 })), rail, 0, 0, 0, { cast: false }).receiveShadow = false; // a channel, and the lit edge of the glass standing in it
  fit(g, cached('divider-foot', () => welded([[turned([[0, 0], [0.052, 0], [0.052, 0.006, 0.004], [0.022, 0.014, 0.01], [0.0145, 0.03, 0.006], [0.0145, low], [0, low]], { around: 24 }), 0, 0, out - 0.045]])), metal, 0, 0, 0);
  fit(g, cached('divider-clamps', () => {
    const arm = swept([[0.002, 0.03], [0.075, 0.03, 0.012], [0.075, -0.03, 0.012], [0.002, -0.03]], bar(0.052, 0.006, 0.002), { closed: false }), pin = turned([[0, 0], [0.011, 0], [0.011, 0.005, 0.003], [0, 0.007]], { around: 14, seg: 2 }), flange = turned([[0, 0], [0.036, 0], [0.036, 0.004, 0.002], [0, 0.007]], { around: 20, seg: 2 });
    return welded([top - 0.2, low + 0.17].flatMap((y) => [[arm, 0, y, 0], [flange, 0, y, 0.001, PI / 2], [pin, 0.026, y, 0.05, 0, 0, -PI / 2], [pin, -0.026, y, 0.05, 0, 0, PI / 2]]));
  }), metal, 0, 0, 0, { cast: false });
  return g;
}

// ------------------------------------------------------------------- walls
/** The same material for a moulding on a wall, which takes the light as one piece from far away: see MOULD in lights.js. */
const asOne = new WeakMap(); export const moulded = (m) => { let c = asOne.get(m); if (!c) { c = m.clone(); c.defines = { ...(m.metalness > 0.5 && { GLINT: '0.9' }), ...m.defines, MOULD: 'vec3( 0.0, 0.0, 1.0 )' }; asOne.set(m, c); } return c; };
/** The skirting and the rail where one wall finish meets the next, moulded. Lengths along x; turn them for the side walls. */
export const skirting = (len) => cached(`skirt${len.toFixed(2)}`, () => run([[0, 0], [0.026, 0], [0.026, 0.088, 0.004], [0.019, 0.097, 0.004], [0.012, 0.112, 0.005], [0, 0.116]], len));
/** The curve of a carriage's wall into its ceiling. */
export const cove = (len) => cached(`cove${len.toFixed(2)}`, () => run([[0, -0.25], [0.012, -0.25, 0.004], [0.012, -0.012, 0.2], [0.25, -0.012, 0.004], [0.25, 0], [0, 0]], len, { seg: 10 }));
export const dado = (len) => cached(`dado${len.toFixed(2)}`, () => run([[0, -0.026], [0.012, -0.026, 0.004], [0.018, -0.014, 0.004], [0.034, -0.005, 0.005], [0.036, 0.013, 0.007], [0.018, 0.021, 0.004], [0.01, 0.026, 0.003], [0, 0.026]], len));

/** A hand dryer with a proper spout, a sensor under the lip and instructions nobody has ever read. */
export function dryer(g, mat, dark, x, y) {
  g.shade?.wall(x, y, 0.33, 0.35, 0.056, 0.092);
  const d = new THREE.Group(); d.position.set(x, y, 0); g.add(d);
  fit(d, cached('dryer', () => meshSDF((x, y, z) => {
    const t = y / 0.17, q = z - 0.012 * t; let s = sBox(x * (1 + 0.05 * -t), y, q, 0, 0, 0.075, 0.148, 0.168, 0.105, 0.052);
    s = smin(s, sBox(x, y, z, 0, -0.165, 0.105, 0.062, 0.028, 0.046, 0.016), 0.03); // spout
    const seam = abs(z - 0.034) - 0.002; s = smax(s, -max(seam, -(s + 0.004)), 0.004); return max(s, -z);
  }, [-0.18, -0.21, -0.012, 0.18, 0.2, 0.22], 0.0105)), mat);
  box(d, dark, 0.096, 0.004, 0.066, 0, -0.1935, 0.105, { r: 0.001, cast: false }); box(d, dark, 0.05, 0.016, 0.006, 0, -0.112, 0.169, { r: 0.0028, cast: false });
  const art = signTexture('dryer', 256, 256, (c, w) => {
    c.fillStyle = c.strokeStyle = '#3a4651'; c.textAlign = 'center'; c.font = `italic 900 62px ${FONT}`; c.fillText('GUST', w / 2, 66); c.font = `800 19px ${FONT}`; c.fillText('NINE THOUSAND', w / 2, 94);
    c.lineWidth = 7; c.lineCap = c.lineJoin = 'round'; for (const k of [-1, 0, 1]) { c.beginPath(); c.moveTo(w / 2 + k * 30, 128); c.bezierCurveTo(w / 2 + k * 30 - 12, 142, w / 2 + k * 30 + 12, 152, w / 2 + k * 30, 168); c.stroke(); }
    c.beginPath(); c.moveTo(58, 206); c.quadraticCurveTo(96, 180, 128, 200); c.quadraticCurveTo(162, 180, 198, 206); c.quadraticCurveTo(162, 236, 128, 222); c.quadraticCurveTo(94, 236, 58, 206); c.stroke();
  });
  const label = plane(d, plateMaterial(art, { rough: 0.5 }), 0.17, 0.17, 0, 0.022, 0.1915); label.rotation.x = 0.0; label.material.alphaTest = 0.02; label.material.depthWrite = false; label.receiveShadow = true;
  return d;
}
/** A round grating in the floor. */
export function drain(g, mat, x, z) {
  const d = new THREE.Group(); d.position.set(x, 0, z); g.add(d); const r = 0.085;
  fit(d, cached('drain-well', () => new THREE.CircleGeometry(r, 28).rotateX(-PI / 2)), std(0x050607, 0.95), 0, 0.0012, 0, { cast: false });
  fit(d, cached('drain', () => {
    const rim = turned([[r - 0.012, 0], [r + 0.012, 0], [r + 0.012, 0.0045, 0.002], [r - 0.012, 0.0045, 0.002], [r - 0.012, 0]], { around: 40, seg: 2 }), parts = [[rim], [turned([[0, 0], [0.013, 0], [0.013, 0.0045, 0.002], [0, 0.0045]], { around: 16, seg: 2 })]];
    for (let i = -3; i <= 3; i++) { if (!i) continue; const z = i * 0.021, l = 2 * sqrt(max(0, r * r - z * z)); parts.push([run([[-0.0055, 0], [0.0055, 0], [0.0055, 0.0038, 0.0015], [-0.0055, 0.0038, 0.0015]], l, { seg: 1 }), 0, 0, z]); }
    parts.push([run([[-0.0055, 0], [0.0055, 0], [0.0055, 0.0038, 0.0015], [-0.0055, 0.0038, 0.0015]], r * 2, { seg: 1 })], [run([[-0.006, 0], [0.006, 0], [0.006, 0.004, 0.0015], [-0.006, 0.004, 0.0015]], r * 2, { seg: 1 }), 0, 0, 0, 0, PI / 2]); return welded(parts);
  }), mat, 0, 0, 0, { cast: false });
  return d;
}

// ------------------------------------------------------------------- floor
const scrunch = () => cached('paper-ball', () => { // creased rather than lumpy: flat scraps of paper that meet in sharp folds, some standing proud and some pushed in
  let q = 7; const r = () => (q = (q * 16807) % 2147483647) / 2147483647, way = () => { const z = r() * 2 - 1, a = r() * PI * 2, k = sqrt(1 - z * z); return [k * cos(a), k * sin(a), z]; };
  const flats = Array.from({ length: 15 }, () => [...way(), 0.72 + r() * 0.2]), folds = Array.from({ length: 5 }, () => [...way(), r() * 0.7 - 0.35, 0.1 + r() * 0.12]), g = new THREE.IcosahedronGeometry(1, 6), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); let k = 1.16; for (const [a, b, c, d] of flats) { const t = a * x + b * y + c * z; if (t > 0.3) k = min(k, d / t); } for (const [a, b, c, o, deep] of folds) k -= deep * max(0, 1 - abs(a * x + b * y + c * z - o) / 0.34); k *= 0.047; p.setXYZ(i, x * k, y * k * 0.94, z * k); }
  g.computeVertexNormals(); return g;
});
/** A crumpled towel, thrown at the bin with more hope than aim. */
export function litter(g, x, z, y = 0.034, k = 1) { const m = fit(g, scrunch(), std(0xf4f1ea, 0.92), x, y * k, z); m.scale.setScalar(k); m.rotation.set(x * 7, z * 5, x * 3); return m; }
/** An open bin with a rolled rim, its bag folded over the edge, and what people have left in it. */
export function bin(g, mat, x, z, { liner = 0xcdd1d1, base = null, h = 0.58, full = true } = {}) {
  g.shade?.base(x, z, 0.305);
  const b = new THREE.Group(); b.position.set(x, 0, z); g.add(b);
  fit(b, cached(`bin${h}`, () => turned([[0, 0.012], [0.146, 0.012, 0.006], [0.15, 0.05, 0.004], [0.147, 0.056, 0.003], [0.176, h - 0.03, 0.004], [0.184, h - 0.022, 0.007], [0.184, h - 0.004, 0.008], [0.166, h - 0.004, 0.006], [0.15, h * 0.35]], { around: 48 })), mat);
  fit(b, cached('bin-foot', () => turned([[0, 0], [0.152, 0], [0.152, 0.02, 0.005], [0, 0.02]], { around: 40 })), base ?? std(0x17191c, 0.6));
  if (liner !== null) {
    const skin = std(liner, 0.3, 0, { side: THREE.DoubleSide, transparent: true, opacity: liner > 0x808080 ? 0.72 : 0.94 });
    fit(b, cached(`bin-liner${h}`, () => { // thin stuff, turned down over the rim: pinched into sharp little pleats, with a hem nobody has straightened
      const n = 210, V = [[0.152, -0.17, 1], [0.158, -0.09, 0.7], [0.164, -0.02, 0.3], [0.169, 0.001, 0.12], [0.177, 0.0042, 0.05], [0.1855, 0.001, 0.12], [0.1885, -0.012, 0.35], [0.1895, -0.034, 0.7], [0.191, -0.058, 1], [0.1925, -0.078, 1.3]], pos = [], idx = [], crease = (x) => 1 - 2 * abs(sin(x)), rows = V.length;
      V.forEach(([r, y, k], j) => { for (let i = 0; i <= n; i++) { const a = (i / n) * PI * 2, q = a + 0.05 * k * sin(a * 3 + 1), fold = 0.42 * crease(q * 8.5 + 1.6 * sin(q * 2) + 0.6 * sin(q * 5)) + 0.34 * crease(q * 19 + 2.1 * sin(q * 3 + 1)) + 0.24 * crease(q * 37 + 1.5 * sin(q * 7)), hem = j > 5 ? (j - 5) / 4 : 0, R = r + 0.0042 * fold * k, Y = h + y * (1 + (y < -0.005 && j > 5 ? 0.16 * sin(a * 2 + 0.6) + 0.1 * sin(a * 5 + 2) + 0.05 * sin(a * 13) : 0)) - 0.0035 * hem * fold; pos.push(cos(a) * R, Y, sin(a) * R); if (i < n && j + 1 < rows) { const p = j * (n + 1) + i; idx.push(p, p + 1, p + n + 1, p + 1, p + n + 2, p + n + 1); } } });
      const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); q.setIndex(idx); q.computeVertexNormals(); return q;
    }), skin, 0, 0, 0, { cast: false });
  }
  fit(b, cached('bin-dark', () => new THREE.CircleGeometry(0.16, 32).rotateX(-PI / 2)), std(0x0b0c0e, 1), 0, h - 0.13, 0, { cast: false });
  if (full) for (const [px, pz, py, k] of [[-0.07, 0.03, 0.1, 1.2], [0.06, 0.05, 0.095, 1.35], [0.0, -0.06, 0.085, 1.5], [0.09, -0.05, 0.12, 1], [-0.05, 0.09, 0.12, 1.05], [-0.1, -0.05, 0.12, 1.1]]) litter(b, px, pz, (h - py) / k, k);
  return b;
}

// --------------------------------------------------------------- suitcases
/** A hard case on four wheels, grooved front and back, with its handle left up and a tag on it from the last place it was. (x, z) is the middle of what it stands on. */
export function suitcase(g, color, x, z, turn, { code = 'LOO', w = 0.42, h = 0.56, d = 0.25 } = {}) {
  g.shade?.stamp(x, -z, w * 1.14, d * 1.35, 0.1, 0.19, 0.47);
  const b = new THREE.Group(), foot = 0.066, top = foot + h, mid = foot + h / 2, key = `${w},${h},${d}`; b.position.set(x, 0, z); b.rotation.y = turn; g.add(b);
  const shell = std(color, 0.34), dark = std(0x191c21, 0.48), metal = std(0xc6cdd3, 0.26, 1, { envMapIntensity: 1.2 });
  fit(b, cached(`case${key}`, () => { // one section, grooves and all, taken right round the case, and two flat sides
    const grooves = [0.14, 0.084, 0.028, -0.028, -0.084, -0.14].flatMap((q) => [[q + 0.0085, 0, 0.003], [q + 0.0045, -0.0058, 0.003], [q - 0.0045, -0.0058, 0.003], [q - 0.0085, 0, 0.003]]);
    const body = swept([[-d / 2, -h / 2, 0.06], [d / 2, -h / 2, 0.06], [d / 2, h / 2, 0.06], [-d / 2, h / 2, 0.06]], [[-w / 2, -0.056], [w / 2, -0.056], [w / 2, 0, 0.045], ...grooves, [-w / 2, 0, 0.045]], { closed: true, seg: 7 });
    const side = new THREE.PlaneGeometry(d - 0.1, h - 0.1); return welded([[body], [side, w / 2 - 0.0004, 0, 0, 0, PI / 2], [side, 0.0004 - w / 2, 0, 0, 0, -PI / 2]]);
  }), shell, 0, mid, 0);
  const round = (o, sect) => { const q = swept([[-w / 2 - o, -h / 2 - o, 0.045 + o], [w / 2 + o, -h / 2 - o, 0.045 + o], [w / 2 + o, h / 2 + o, 0.045 + o], [-w / 2 - o, h / 2 + o, 0.045 + o]], sect, { closed: true, seg: 6 }); q.rotateY(PI / 2); return q; };
  const arch = (a, up, r, wide, deep) => { const q = swept([[a, 0], [a - 0.006, up, r], [0.006 - a, up, r], [-a, 0]], bar(wide, deep, deep * 0.38), { seg: 7 }); q.rotateY(PI / 2); return q; };
  fit(b, cached(`case-dark${key}`, () => {
    const caster = welded([[turned([[0, 0.032], [0.019, 0.032, 0.004], [0.026, 0.05, 0.006], [0.031, 0.07], [0, 0.07]], { around: 18, seg: 2 })], ...[-0.0115, 0.0115].map((q) => [turned([[0, -0.0075], [0.024, -0.0075, 0.003], [0.024, 0.0075, 0.003], [0, 0.0075]], { around: 22, seg: 2 }), q, 0.024, 0.009, 0, 0, PI / 2])]);
    const strap = arch(0.076, 0.03, 0.02, 0.026, 0.011), knob = turned([[0.02, 0], [0.02, 0.006, 0.003], [0, 0.008]], { around: 18, seg: 2 });
    return welded([[round(0, [[-0.011, -0.014], [0.011, -0.014], [0.011, 0.0026, 0.002], [-0.011, 0.0026, 0.002]]), 0, mid, 0], [strap, 0, top - 0.001, 0.034], [strap, w / 2 - 0.001, mid + 0.02, 0.034, 0, 0, -PI / 2], ...[-1, 1].map((s) => [knob, s * 0.088, top - 0.002, 0.05 - d / 2]),
      [arch(0.094, 0.052, 0.024, 0.032, 0.023), 0, top + 0.31, 0.05 - d / 2], ...[[-1, 1, 0.5], [1, 1, -0.9], [-1, -1, 2.2], [1, -1, 0.2]].map(([p, q, a]) => [caster, p * 0.145, 0, q * (d / 2 - 0.05), 0, a])]);
  }), dark);
  fit(b, cached(`case-metal${key}`, () => {
    const tube = turned([[0.0105, 0], [0.0105, 0.176, 0.001], [0.012, 0.178, 0.001], [0.012, 0.19, 0.002], [0.0078, 0.192], [0.0078, 0.33]], { around: 14, seg: 2 });
    return welded([[round(0, [[-0.003, 0.001], [0.003, 0.001], [0.003, 0.0044, 0.001], [-0.003, 0.0044, 0.001]]), 0, mid, 0], ...[-1, 1].map((s) => [tube, s * 0.088, top, 0.05 - d / 2])]);
  }), metal);
  const art = signTexture(`tag-${code}`, 96, 336, (c, W, H) => {
    c.fillStyle = '#fbfaf4'; c.fillRect(0, 0, W, H); c.fillStyle = '#2f9e62'; c.fillRect(0, 0, 7, H); c.fillRect(W - 7, 0, 7, H); c.fillStyle = '#15191f'; c.textAlign = 'center'; c.font = `900 34px ${FONT}`; c.fillText(code, W / 2, 196);
    for (let i = 0, y = 214; y < 312; i++) { const t = 2 + ((i * 7 + 3) % 5); c.fillRect(18, y, W - 36, t); y += t + 2 + ((i * 5) % 4); }
  });
  fit(b, cached(`case-tag${key}`, () => { // round the handle, over the edge and down the front
    const q = new THREE.PlaneGeometry(0.046, 0.161, 1, 18), p = q.attributes.position, path = [[0.034, top + 0.036], [0.085, top + 0.017], [d / 2 + 0.002, top - 0.012], [d / 2 + 0.013, top - 0.05], [d / 2 + 0.006, top - 0.1]], curve = new THREE.CatmullRomCurve3(path.map(([a, c]) => new THREE.Vector3(0, c, a)));
    for (let i = 0; i < p.count; i++) { const t = 0.5 - p.getY(i) / 0.161, at = curve.getPointAt(t); p.setXYZ(i, p.getX(i) + 0.012 + t * 0.016, at.y - p.getX(i) * 0.18 * t, at.z); } q.computeVertexNormals(); return q;
  }), std(0xb9b8b2, 0.75, 0, { map: art, side: THREE.DoubleSide }));
  return b;
}

// ------------------------------------------------------------------ basins
/**
 * A looking-glass that works the room out rather than drawing it again: it follows each line of sight back into the room, finds which
 * wall, floor or ceiling that meets, and looks up what is on it there. It hangs tipped back by `tilt`, so as to show more than the same tiles it hangs on, and is tipped further when you stand so far to one
 * side that all it could see is the end wall: there are windows in that, or at least the top of the tiling. What it shows is a long way off, and so a little soft.
 */
function mirrorGlass(c, s, { split, lamps = null, warm = 0xffffff, haze = 0.0, tilt = 0.055, size = [0.52, 0.74] }) {
  const map = (m) => m?.map ?? null, met = (m) => (m?.map ? 1 / m.map.repeat.x : 1), tint = (m) => m?.color ?? new THREE.Color(1, 1, 1);
  const mat = new THREE.ShaderMaterial({
    uniforms: { lo: { value: map(s.low) }, hi: { value: map(s.high) }, fl: { value: map(s.floor) }, M: { value: new THREE.Vector3(met(s.low), met(s.high), met(s.floor)) }, B: { value: new THREE.Vector4(c.left, c.right, c.H, split) }, cc: { value: new THREE.Color().copy(tint(s.ceil)).multiplyScalar(s.ceil.map ? 0.55 : 0.4) }, lit: { value: 1 }, warm: { value: new THREE.Color(warm) }, L: { value: new THREE.Vector4(...(lamps ?? [0, 0, 0, 0])) }, haze: { value: haze }, tilt: { value: tilt }, size: { value: new THREE.Vector2(...size) }, rail: { value: new THREE.Color().copy(tint(s.trim)) } },
    vertexShader: 'varying vec3 w; varying vec2 vUv; varying float aside; void main(){ vUv = uv; vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; vec3 to = normalize(modelMatrix[3].xyz - cameraPosition); aside = smoothstep(.16, .5, abs(to.x)); gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `varying vec3 w; varying vec2 vUv; varying float aside; uniform sampler2D lo, hi, fl; uniform vec3 M, cc, warm, rail; uniform vec4 B, L; uniform float lit, haze, tilt; uniform vec2 size;
      void main(){ vec3 d = normalize(w - cameraPosition); d.z = -d.z; vec2 in2 = min(vUv, 1. - vUv) * size; float rim = 1. - smoothstep(.0105, .012, min(in2.x, in2.y)); // the edge of the glass, ground at a slant
        d.y += (tilt + .15 * aside) * length(d.xz); d = normalize(d); float tx = d.x > 0. ? (B.y - w.x) / d.x : (B.x - w.x) / min(d.x, -1e-4), ty = d.y > 0. ? (B.z - w.y) / d.y : -w.y / min(d.y, -1e-4), tz = (7.1 - w.z) / max(d.z, 1e-4), t = min(min(tx, ty), tz); vec3 q = w + d * t, c; vec2 gx = dFdx(q.zy) * 2.6, gy = dFdy(q.zy) * 2.6;
        if (tz < tx && tz < ty) { // the wall behind you: a row of cubicles, which is what there would be, with a gap underneath, each door with its hinges and its lock, and daylight from a strip of windows over them
          vec2 a = fwidth(q.xy) * .75 + .002; float n = floor(q.x / .97), u = q.x - n * .97, seam = min(abs(u - .13), abs(u - .85)), high = 1. - smoothstep(2.03 - a.y, 2.03 + a.y, q.y), low = smoothstep(.17 - a.y, .17 + a.y, q.y), post = 1. - step(.13, u) * step(u, .85);
          vec3 leaf = vec3(.36, .235, .15) * (.9 + .13 * sin(u * 47. + 3. * sin(u * 13. + n * 5.)) * sin(u * 21. + n) + .16 * smoothstep(.2, 2., q.y));
          c = mix(vec3(.86, .82, .73) * (.74 + .26 * smoothstep(3.2, 2.3, q.y)), mix(leaf, vec3(.5, .52, .52), post), high); c *= 1. - .7 * high * (1. - smoothstep(.005, .005 + a.x, seam)); c = mix(vec3(.05, .055, .06), c, max(low, 1. - high));
          c = mix(c, rail * 1.1, high * smoothstep(1.975 - a.y, 1.975 + a.y, q.y)); c *= 1. - .3 * (1. - high) * (1. - smoothstep(0., .09, q.y - 2.03));
          vec2 lock = vec2(u - .785, q.y - 1.12); float disc = length(lock), da = max(a.x, a.y); c = mix(c, vec3(.8, .82, .84), 1. - smoothstep(.034, .034 + da, disc)); c = mix(c, mod(n, 3.) == 1. ? vec3(.8, .1, .07) : vec3(.1, .62, .27), (1. - smoothstep(.022, .022 + da, disc)) * step(0., lock.y));
          vec2 pane = abs(vec2(fract(q.x / 1.94 + .28) - .5, 0.)) * 1.94; float sill = min(q.y - 2.3, 2.92 - q.y), side = .82 - pane.x, bar = min(abs(pane.x - .0), min(sill, side)), sky = smoothstep(.0, a.y + .01, sill) * smoothstep(.0, a.x + .01, side); c = mix(c, mix(rail * .8, mix(vec3(1.25, 1.32, 1.36), vec3(.82, 1.02, 1.36), smoothstep(2.3, 2.9, q.y)), smoothstep(.022, .022 + a.x + .01, bar)), sky);
        } else if (tx < ty) c = (q.y < B.w ? textureGrad(lo, q.zy / M.x, gx / M.x, gy / M.x).rgb : textureGrad(hi, q.zy / M.y, gx / M.y, gy / M.y).rgb) * (.55 + .5 * smoothstep(0., B.z, q.y)), c = mix(c, rail * .8 * (1. - .5 * smoothstep(B.w, B.w - .03, q.y)), (1. - smoothstep(.028, .034, abs(q.y - B.w)))); else if (d.y < 0.) c = textureLod(fl, vec2(q.x, B.x - q.z) / M.z, 1.5 + t * .25).rgb * .9;
        else { c = cc; if (L.x > 0.) { vec2 k = abs(fract(vec2((q.x - B.x) / L.x, q.z / L.y)) - .5) * vec2(L.x, L.y); c += warm * 3. * smoothstep(L.z + .03, L.z, k.x) * smoothstep(L.w + .03, L.w, k.y); } }
        if (tx < ty && tx < tz && d.x < 0. && L.x > 0.) {
          vec2 off = q.yz - vec2(2.59, 2.34);
          vec2 area = 1. - smoothstep(vec2(.5, 1.82), vec2(.51, 1.83), abs(off));
          vec2 bars = abs(fract(off / vec2(.485, .9) + .5) - .5) * vec2(.485, .9);
          float pane = smoothstep(.008, .046, min(bars.x, bars.y));
          c = mix(c, mix(rail * .79, vec3(1.3, 1.5, 1.85) * (.8 + .35 * smoothstep(-.5, .5, off.x)), pane), area.x * area.y);
        }
        c *= warm * 1.05 * (.32 + .68 * exp(-max(q.z - 2., 0.) * .13)) * lit; c = mix(c, vec3(.5, .56, .58) * lit, haze + .05); float s = (vUv.x * size.x + vUv.y * size.y * .55) / (size.x + size.y * .55); c += .035 * lit * smoothstep(.2, .5, s) * (1. - smoothstep(.5, .78, s)); c = mix(c, vec3(.72, .8, .82) * lit, .5 * rim); gl_FragColor = vec4(c, 1.); }`,
  });
  c.onPower((p) => { mat.uniforms.lit.value = 0.03 + 0.97 * p; }); return mat;
}
const basinGeo = () => cached('basin', () => paint(meshSDF((x, y, z) => {
  let d = smin(sBox(x, y, z, 0, 0.8, 0.2, 0.25, 0.055, 0.215, 0.05), ellipsoid(x, y, z, 0, 0.76, 0.2, 0.19, 0.13, 0.17), 0.06);
  d = smax(d, -ellipsoid(x, y, z, 0, 0.875, 0.235, 0.2, 0.135, 0.145), 0.022); return max(d, -z + 0.002);
}, [-0.27, 0.6, -0.01, 0.27, 0.88, 0.44], 0.0125), (x, y, z) => {
  const k = 1 - 0.4 * exp(-30 * z) - 0.22 * exp(-52 * (x * x + (z - 0.235) ** 2) - 520 * (y - 0.74) ** 2);
  return [k * k, k, 1 - (1 - k) * 0.63];
}));
const tapGeo = () => cached('tap', () => welded([
  [turned([[0, 0], [0.026, 0], [0.026, 0.008, 0.003], [0.017, 0.016, 0.006], [0.0165, 0.11, 0.004], [0.02, 0.118, 0.004], [0.02, 0.14, 0.008], [0, 0.144]], { around: 24 }), 0, 0.855, 0.07],
  [swept([[0.075, 0.945], [0.2, 0.958, 0.02], [0.2, 0.925]], bar(0.024, 0.017, 0.008), { seg: 8 })],
  [run([[-0.004, 0], [0.004, 0], [0.005, 0.007, 0.002], [-0.005, 0.007, 0.002]], 0.075), 0, 1.0, 0.105, 0.28, PI / 2],
]));
const trapGeo = () => cached('trap', () => welded([
  [turned([[0.016, 0.44], [0.016, 0.66]], { around: 16 }), 0, 0, 0.2], [turned([[0, 0.38], [0.033, 0.38, 0.012], [0.036, 0.405, 0.004], [0.036, 0.47, 0.008], [0.018, 0.482, 0.004], [0.018, 0.5]], { around: 24 }), 0, 0, 0.2], [turned([[0, 0.6], [0.032, 0.6, 0.004], [0.032, 0.63, 0.004], [0, 0.63]], { around: 24 }), 0, 0, 0.2],
  [turned([[0.015, 0], [0.015, 0.185]], { around: 16 }), 0, 0.455, 0.004, PI / 2], [turned([[0, 0], [0.042, 0], [0.036, 0.009, 0.004], [0.016, 0.014]], { around: 24 }), 0, 0.455, 0.001, PI / 2],
]));
/** A wash basin with its tap and trap, a soap dispenser and a mirror over it. */
export function basin(g, c, s, x, { split, glass = {}, frame = s.chrome, soap = null, w = 0.52, h = 0.74, y = 1.48, round = 0.03 } = {}) {
  g.shade?.wall(x, y, w + 0.024, h + 0.024, round, 0.045);
  g.shade?.wall(x, 0.77, 0.41, 0.144, 0.047, 0.111);
  g.shade?.stamp(x, -0.2, 0.52, 0.57, 0.2, 0.46, 0.34);
  const side = c.dir * (w / 2 + 0.115);
  if (soap) g.shade?.wall(x + side, 1.22, 0.102, 0.18);
  const b = new THREE.Group(); b.position.x = x; g.add(b); fit(b, basinGeo(), s.porcelain); fit(b, tapGeo(), s.chrome); fit(b, trapGeo(), s.chrome); fit(b, cached('plug', () => turned([[0, 0], [0.022, 0], [0.022, 0.004, 0.002], [0, 0.004]], { around: 20 })), s.chrome, 0, 0.742, 0.235, { cast: false });
  const pane = plane(b, mirrorGlass(c, s, { split, size: [w, h], ...glass }), w, h, 0, y, 0.022); pane.receiveShadow = false;
  fit(b, cached(`mirror${w},${h},${round}`, () => { const k = 0.004, q = swept([[-w / 2 - k, -h / 2 - k, round], [-w / 2 - k, h / 2 + k, round], [w / 2 + k, h / 2 + k, round], [w / 2 + k, -h / 2 - k, round]], [[-0.026, -0.013, 0.004], [0, -0.013], [0, 0.012], [-0.022, 0.012, 0.003], [-0.026, 0.006, 0.003]], { closed: true, seg: 6 }); q.rotateY(PI / 2); return q; }), frame, 0, y, 0);
  if (soap) {
    const nozzle = std(0x23292e, 0.4);
    box(b, soap, 0.102, 0.18, 0.08, side, 1.22, 0.042, { r: 0.021 });
    box(b, nozzle, 0.054, 0.024, 0.05, side, 1.127, 0.06, { r: 0.008, cast: false });
    box(b, nozzle, 0.015, 0.083, 0.011, side, 1.223, 0.078, { r: 0.005, cast: false });
    box(b, std(0x27a4ae, 0.19), 0.011, 0.049, 0.004, side, 1.209, 0.082, { r: 0.002, cast: false });
  }
  return b;
}

// ------------------------------------------------------------------ plants
const rnd = (i, k = 0) => { const v = sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
/** One arching frond of a parlour palm, with its leaflets in pairs down the stem. Each is folded along its rib, as they are, with the rib on top: a flat one all but vanishes when it's seen from the side, and with the rib underneath, the near half hides all but a hair of the far one. Either way a whole frond of them came apart into dashes. */
const frond = () => cached('frond', () => {
  const pos = [], col = [], idx = [], stem = (t) => [0, 0.92 * t - 0.42 * t ** 2.4, 0.78 * t ** 1.7], quad = (P, Q) => { const n = pos.length / 3; pos.push(...P[0], ...P[1], ...Q[0], ...Q[1]); idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); };
  for (let i = 0; i < 14; i++) { const a = stem(i / 14), b = stem((i + 1) / 14), r = 0.009 * (1 - i / 17); quad([[-r, a[1], a[2]], [r, a[1], a[2]]], [[-r, b[1], b[2]], [r, b[1], b[2]]]); for (let k = 0; k < 4; k++) col.push(0.75, 0.8, 0.5); }
  for (let i = 0; i < 19; i++) for (const side of [-1, 1]) {
    const t = 0.24 + (i / 19) * 0.75, p = stem(t), q = stem(min(1, t + 0.02)), dz = q[2] - p[2] || 0.01, dy = q[1] - p[1], l = hypot(dy, dz) || 1, len = 0.34 * sin(PI * (0.16 + 0.8 * (i / 19))) ** 0.8 + 0.05, out = 0.95 - 0.42 * (i / 19), tw = rnd(i, side) * 0.16;
    for (const half of [0, 1]) for (let k = 0; k <= 6; k++) {
      const u = k < 6 ? k / 5.6 : 1, along = len * u, w = k < 6 ? 0.0145 * sin(PI * min(0.92, u * 0.86 + 0.13)) ** 0.7 : 0, x = side * along * out, f = along * sqrt(1 - out * out * 0.85), y = p[1] + (dy / l) * f + 0.06 * along - 0.95 * along * along * (0.7 + tw * 3), z = p[2] + (dz / l) * f + tw * along, rib = [x, y + w * 0.4, z], n = pos.length / 3, s = 0.8 + 0.24 * rnd(i, side + 5) - 0.14 * u;
      pos.push(...(half ? rib : [x, y - w * 0.5, z - w]), ...(half ? [x, y - w * 0.5, z + w] : rib)); col.push(s, s, s * 0.9, s, s, s * 0.9); if (k) idx.push(...(side > 0 ? [n - 2, n - 1, n, n - 1, n + 1, n] : [n - 2, n, n - 1, n - 1, n, n + 1])); // tops up
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
});
/** Leaves let light through: seen from below, one shows what falls on the top of it, duller and yellower and with none of the shine. */
const foliage = (color, waxy = 1) => {
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.62 - 0.2 * waxy, specularIntensity: 0.4 + 0.6 * waxy, clearcoat: 0.35 * waxy, clearcoatRoughness: 0.4, vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    hookLights(s); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;').replace('if ( facing < 0.06 )', 'if ( gl_FrontFacing && facing < 0.06 )'))
      .replace('#include <color_fragment>', '#include <color_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb *= vec3(0.78, 0.82, 0.4);')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nif (!gl_FrontFacing) { reflectedLight.directSpecular = vec3(0.0); reflectedLight.indirectSpecular = vec3(0.0); clearcoatSpecularDirect = vec3(0.0); clearcoatSpecularIndirect = vec3(0.0); }');
  }; m.customProgramCacheKey = () => 'foliage'; return m;
};
const soilGeo = () => cached('soil', () => {
  const soil = new THREE.CircleGeometry(0.171, 48).rotateX(-PI / 2), stone = new THREE.IcosahedronGeometry(1);
  const chips = Array.from({ length: 188 }, (_, i) => {
    const a = i * 2.4, r = sqrt(rnd(i, 24)) * 0.153, l = 0.006 + rnd(i, 25) ** 2 * 0.016;
    return [stone, r * cos(a), 0, r * sin(a), 0, a, 0, [l, 0.7 * l, 0.76 * l]];
  });
  const g = welded([[soil], ...chips]), bark = new THREE.Color();
  const colors = new Float32Array(g.attributes.position.count * 3), base = soil.attributes.position.count;
  for (let i = 0; i < colors.length / 3; i++) {
    const k = Math.floor((i - base) / stone.attributes.position.count);
    bark.set(k < 0 ? 0x26180d : k % 9 === 0 ? 0xc2a587 : 0x523523).multiplyScalar(0.47 + rnd(k, 26) * 0.68).toArray(colors, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
});
// The rear fronds grow upright and the ones with room to do so hang over the front.
const fan = [
  [0.78, -0.78, 1.14], [1.72, -0.95, 1.04], [3.24, -0.83, 0.83],
  [-0.77, -0.81, 0.81], [2.29, -0.52, 0.93], [0.01, -0.51, 1.01],
  [1.48, -0.46, 1.13], [-0.19, -0.25, 0.72], [0.8, -0.15, 1.02],
  [1.38, -0.03, 1.01], [0.29, 0.13, 0.82], [0.83, 0.17, 0.75],
];
const potGeo = (kind) => cached(`pot-${kind}`, () => kind === 'brass' ? turned([[0, 0], [0.13, 0, 0.004], [0.135, 0.02, 0.008], [0.118, 0.045, 0.012], [0.172, 0.17, 0.09], [0.176, 0.27, 0.03], [0.166, 0.3, 0.01], [0.188, 0.322, 0.006], [0.188, 0.336, 0.006], [0.168, 0.336, 0.004], [0.16, 0.24]], { around: 48, seg: 8 }) : turned([[0, 0.004], [0.128, 0.004, 0.012], [0.178, 0.3, 0.004], [0.19, 0.306, 0.005], [0.193, 0.35, 0.008], [0.172, 0.35, 0.006], [0.166, 0.28]], { around: 48 }));
/** A plant in a pot, a cheese plant or a palm. Its leaves are held up out of the way of whatever stands at `beside`. */
export function plant(g, x, z, k = 1, { kind = 'monstera', pot = std(0xf0ede6, 0.42), metal = false, turn = 0, beside = null } = {}) {
  g.shade?.base(x, z, 0.255 * k);
  const p = new THREE.Group(), leaf = kind === 'palm' ? foliage(0x2f6430, 0.15) : foliage(0xffffff), stalk = std(kind === 'palm' ? 0x7a6a3a : 0x568137, 0.55);
  fit(p, potGeo(metal ? 'brass' : 'clay'), pot); fit(p, soilGeo(), std(0xffffff, 1, 0, { vertexColors: true }), 0, 0.3, 0, { cast: false }); const top = 0.3;
  if (kind === 'palm') for (const [a, tilt, length] of fan) {
    const f = fit(p, frond(), leaf, sin(a) * 0.032, top, cos(a) * 0.032);
    f.rotation.set(tilt, a + turn, 0, 'YXZ');
    f.scale.set(0.9 * length, length, length);
  } else {
    leaf.map = veins();
    fit(p, petioles(), stalk, 0, top);
    fit(p, canopy(), leaf, 0, top);
    p.rotation.y = turn;
  }
  p.position.set(x, 0, z); p.scale.setScalar(k); if (beside !== null && beside < x) p.scale.x *= -1; g.add(p); return p;
}

// --------------------------------------------------------- gilt and glamour
/** Where a grand wall meets its ceiling. The top of it is at nought. */
export const cornice = (len) => cached(`cornice${len.toFixed(2)}`, () => run([[0, -0.118], [0.011, -0.118, 0.003], [0.015, -0.103, 0.003], [0.024, -0.096, 0.004], [0.036, -0.062, 0.03], [0.074, -0.034, 0.014], [0.082, -0.021, 0.003], [0.096, -0.017, 0.005], [0.096, 0], [0, 0]], len));
/** The moulding inside a coffer `w` by `d`, `deep` from the beams down to the panel, hung face down. What's painted on it, `carving`, goes round it about every 24 cm, a whole number of times along each side, and across it from the panel to the beams. */
export const coffer = (w, d, deep, carved = true) => cached(`coffer${w.toFixed(3)},${d.toFixed(3)}${carved ? '' : ' plain'}`, () => {
  const g = loop(w, d, 'coffer', [[-deep + 0.012, 0], [0, 0], [0, 0.082, 0.004], [-0.012, 0.082, 0.006], [-0.019, 0.07, 0.004], [-0.034, 0.052, 0.03], [-0.07, 0.03, 0.012], [-0.079, 0.018, 0.003], [-0.096, 0.016, 0.004], [-0.104, 0.007, 0.003], [-deep + 0.012, 0.007]]).clone(), uv = g.attributes.uv, from = deep - 0.012 + 0.082, to = 0.437;
  // Measured where it is, and not along the way round, or it leans over towards the mitres, as the inside of the moulding is shorter than the outside.
  const p = g.attributes.position, n = g.attributes.normal; let row = 0; while (uv.getX(row) === uv.getX(0) && uv.getY(row) >= (row ? uv.getY(row - 1) : 0)) row++;
  for (let i = 0; i < uv.count; i += row) { let up = 0; for (let j = 0; j < row; j++) up = max(up, abs(n.getX(i + j))); const side = (up > 0.5 ? d : w) - 0.1, eggs = Math.round(side / 0.24) / side; for (let j = i; j < i + row; j++) uv.setXY(j, (up > 0.5 ? p.getY(j) : p.getX(j)) * eggs, 1 - (uv.getY(j) - from) / (to - from)); }
  return welded([[g, 0, 0, 0, PI / 2], ...(carved ? leaves(w, d).map((q) => [q]) : [])]);
});
/**
 * A carved leaf in each corner, lying over the mitre, with its tip curling off the bottom edge. Nobody ever carved an egg that turned a corner. It takes its gold from the middle of a painted egg: the nearer
 * to nought `dull` is, the brighter.
 */
function leaves(w, d) {
  const path = [[-0.122, 0.006], [-0.108, 0.014], [-0.096, 0.021], [-0.08, 0.025], [-0.068, 0.036], [-0.05, 0.047], [-0.034, 0.06], [-0.018, 0.076], [-0.004, 0.09]], [R, C] = PHONE ? [14, 10] : [40, 24], N = 4; // there are more than two hundred of them, each a few dots across on a phone
  const at = (t) => { const q = t * (path.length - 1), i = min(path.length - 2, Math.floor(q)), f = q - i; return [0, 1].map((k) => path[i][k] + (path[i + 1][k] - path[i][k]) * f); }, ridge = (t, a) => { const f = (((t * N - a * 0.85) % 1) + 1) % 1; return 1 - abs(2 * f - 1); }; // fingers that spread upwards from the rib
  return [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([sx, sz]) => {
    const pos = [], uv = [], idx = [], g = new THREE.BufferGeometry(); for (let j = 0; j <= R; j++) for (let i = 0; i <= C; i++) {
      const t = j / R, u = (i / C) * 2 - 1, a = abs(u), [y, inn] = at(t), f = ridge(t, a), rib = exp(-((a / 0.1) ** 2)), wide = 0.004 + 0.082 * sin(PI * (0.06 + 0.86 * t)) ** 0.8 * (0.6 + 0.4 * sqrt(ridge(t, 1))), curl = max(0, 1 - t / 0.16) ** 2;
      const lift = 0.003 + 0.011 * (1 - a * a) * (0.45 + 0.55 * f) + 0.004 * rib + 0.012 * curl, off = a * wide, dull = min(1, 0.12 + 0.95 * (1 - f) ** 1.6 * (1 - 0.8 * rib) + 0.35 * a ** 4 - 0.1 * curl);
      pos.push(sx * (w / 2 - inn - lift - (u > 0 ? off : 0)), y - 0.4 * lift, sz * (d / 2 - inn - lift - (u < 0 ? off : 0))); uv.push(0.125, 1 - (0.347 - 0.122 * max(0, dull)));
    }
    for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) { const a = j * (C + 1) + i, b = a + 1, c = a + C + 1, e = c + 1; if (sx * sz > 0) idx.push(a, b, c, b, e, c); else idx.push(a, c, b, b, c, e); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); const m = (R / 2) * (C + 1) + C / 2; if (g.attributes.normal.getY(m) > 0) { idx.reverse(); g.setIndex(idx); g.computeVertexNormals(); } return g;
  });
}
/** Beads, then eggs and darts, then a plain fillet, all gilt, and a walnut board with a line let into it. Lit from below, as everything up there is. */
export const carving = () => { const t = signTexture('carving', 512, 512, (c, w, h) => {
  const band = (a, b, ...stops) => { const g = c.createLinearGradient(0, a * h, 0, b * h); stops.forEach(([at, ink]) => g.addColorStop(at, ink)); c.fillStyle = g; c.fillRect(0, a * h, w, (b - a) * h + 1); }, egg = (x, y, a, b, ...stops) => { const g = c.createRadialGradient(x, y + b * 0.42, 0, x, y, max(a, b) * 1.05); stops.forEach(([at, ink]) => g.addColorStop(at, ink)); c.fillStyle = g; c.beginPath(); c.ellipse(x, y, a, b, 0, 0, 7); c.fill(); };
  band(0, 0.13, [0, '#3a1206'], [0.5, '#5a260a'], [1, '#2a0d04']); for (let i = 0; i < 16; i++) egg((i + 0.5) * w / 16, 0.066 * h, w * 0.026, h * 0.042, [0, '#fff0b8'], [0.4, '#e6ab3e'], [1, '#7a4310']);
  band(0.13, 0.155, [0, '#8a5216'], [1, '#e9b850']); band(0.155, 0.5, [0, '#3d1a06'], [0.75, '#6d380c'], [1, '#8f5615']);
  for (let i = 0; i < 4; i++) {
    const x = (i + 0.5) * w / 4, y = 0.315 * h; c.lineWidth = w * 0.017; for (const [ink, d] of [['#30140499', 7], ['#c98a2c', 0], ['#f7d98a', -3]]) { c.strokeStyle = ink; c.lineWidth = w * (ink === '#f7d98a' ? 0.005 : 0.017); c.beginPath(); c.moveTo(x - w * 0.088 + d * 0.3, 0.17 * h); c.bezierCurveTo(x - w * 0.092, y + h * 0.2 + d, x + w * 0.092, y + h * 0.2 + d, x + w * 0.088 + d * 0.3, 0.17 * h); c.stroke(); }
    egg(x, y - h * 0.022, w * 0.056, h * 0.128, [0, '#fff3c4'], [0.28, '#f0bd55'], [0.7, '#b87522'], [1, '#6d3a0d']); const X = i * w / 4; for (const [k, ink] of [[1, '#5a2c0a'], [0.62, '#e2a944']]) for (const o of i ? [0] : [0, w]) { c.fillStyle = ink; c.beginPath(); c.moveTo(X + o - w * 0.02 * k, 0.175 * h); c.lineTo(X + o + w * 0.02 * k, 0.175 * h); c.lineTo(X + o + w * 0.009 * k, 0.36 * h); c.lineTo(X + o + w * 0.022 * k, 0.375 * h); c.lineTo(X + o, 0.485 * h); c.lineTo(X + o - w * 0.022 * k, 0.375 * h); c.lineTo(X + o - w * 0.009 * k, 0.36 * h); c.fill(); }
  }
  band(0.5, 0.575, [0, '#4a2208'], [0.3, '#d99b36'], [0.62, '#ffe6a0'], [1, '#a5661c']); band(0.575, 0.6, [0, '#2c1005'], [1, '#4a2208']); band(0.6, 0.71, [0, '#8a4f14'], [0.45, '#f4c866'], [1, '#93561a']);
  band(0.71, 1, [0, '#1d0a05'], [0.3, '#3d180b'], [1, '#4a1f0e']); c.globalAlpha = 0.16; for (let i = 0; i < 26; i++) { c.fillStyle = i % 2 ? '#000' : '#a3582c'; c.fillRect(0, h * (0.715 + 0.28 * ((i * 0.618) % 1)), w, 1 + (i % 3)); } c.globalAlpha = 1; band(0.815, 0.838, [0, '#b9792a'], [1, '#e9b654']);
}); t.wrapS = THREE.RepeatWrapping; return t; };
const hung = new Map();
/** A picture from a file, kept from then on. It takes a moment to arrive, so whoever knows it will be wanted can ask early. */
export const picture = (url) => { let t = hung.get(url); if (!t) { t = new THREE.TextureLoader().load(url); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.userData.shared = true; hung.set(url, t); } return t; };
/** A carved picture frame, and a canvas in it. */
export function painting(g, gilt, beads, map, w, h, x, y, tilt = 0) {
  g.shade?.wall(x, y, w + 0.06, h + 0.06, 0.035, 0.07);
  const p = new THREE.Group(); p.position.set(x, y, 0.01); p.rotation.z = tilt; g.add(p);
  fit(p, loop(w, h, 'gilt', [[-0.02, -0.084, 0.004], [0.004, -0.084], [0.004, 0], [-0.007, 0, 0.001], [-0.013, -0.004, 0.002], [-0.013, -0.012, 0.003], [-0.018, -0.017, 0.003], [-0.013, -0.034, 0.014], [-0.032, -0.055, 0.007], [-0.036, -0.068, 0.006], [-0.028, -0.076, 0.003]]), gilt);
  const bead = cached('gilt-bead', () => new THREE.SphereGeometry(0.0052, 8, 6)), at = [], n = Math.round((w - 0.02) / 0.0165), k = Math.round((h - 0.02) / 0.0165); for (let i = 0; i <= n; i++) for (const q of [-1, 1]) at.push([(i / n - 0.5) * (w + 0.016), q * (h / 2 + 0.008), 0.0135]); for (let i = 1; i < k; i++) for (const q of [-1, 1]) at.push([q * (w / 2 + 0.008), (i / k - 0.5) * (h + 0.016), 0.0135]);
  const m = new THREE.InstancedMesh(bead, beads, at.length), o = new THREE.Matrix4(); at.forEach((q, i) => m.setMatrixAt(i, o.makeTranslation(...q))); m.computeBoundingSphere(); p.add(m);
  // a shell at each corner, and one in the middle of every side
  const shell = cached('gilt-shell', () => { const S = 40, R = 9, pos = [], idx = []; for (let j = 0; j <= R; j++) for (let i = 0; i <= S; i++) { const a = (i / S) * PI, t = j / R, rib = 0.5 + 0.5 * abs(cos(a * 3.5)), rr = 0.05 * t * (0.86 + 0.14 * rib); pos.push(cos(a) * rr * 1.05, sin(a) * rr, 0.02 * sqrt(max(0, 1 - t * t)) * (0.55 + 0.45 * rib) + 0.014 * (1 - t)); } for (let j = 0; j < R; j++) for (let i = 0; i < S; i++) { const a = j * (S + 1) + i; idx.push(a, a + S + 1, a + 1, a + 1, a + S + 1, a + S + 2); } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setIndex(idx); q.computeVertexNormals(); return q; });
  for (const [X, Y, a, k] of [[0, 1, 0, 1.15], [0, -1, PI, 0.8], [-1, 0, PI / 2, 0.75], [1, 0, -PI / 2, 0.75], [-1, 1, PI / 4, 1], [1, 1, -PI / 4, 1], [-1, -1, PI * 0.75, 1], [1, -1, -PI * 0.75, 1]]) { const c = X && Y ? 0.02 : 0.036, e = fit(p, shell, gilt, X * (w / 2 + c), Y * (h / 2 + c), 0.02, { cast: false }); e.rotation.z = a; e.scale.setScalar(k); }
  plane(p, std(0xffffff, 0.55, 0, { map }), w + 0.004, h + 0.004, 0, 0, 0.004); return p;
}
const curve = (pts, r, seg = 40, around = 10) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'centripetal'), seg, r, around);
const drop = () => cached('crystal', () => { const g = turned([[0, -0.024], [0.0085, -0.009], [0.0052, 0.012], [0, 0.019]], { around: 6, seg: 1 }).toNonIndexed(); g.computeVertexNormals(); return g; });
const crystals = (g, at) => { const m = new THREE.InstancedMesh(drop(), std(0xfff3e0, 0.06, 0.25, { envMapIntensity: 2.6, emissive: 0xffd9a0, emissiveIntensity: 0.32 }), at.length), o = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), k = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0); at.forEach(([x, y, z, s = 1], i) => m.setMatrixAt(i, o.compose(v.set(x, y, z), q.setFromAxisAngle(up, i * 1.3), k.setScalar(s)))); m.computeBoundingSphere(); g.add(m); return m; };
/** The glow of a silk shade, brightest a third of the way up where the bulb is. */
const silk = () => signTexture('silk-shade', 4, 128, (c, w, h) => { const q = c.createLinearGradient(0, h, 0, 0); q.addColorStop(0, '#d98a3c'); q.addColorStop(0.1, '#ffc67a'); q.addColorStop(0.38, '#fff0c8'); q.addColorStop(0.7, '#ffc27a'); q.addColorStop(1, '#b96a2c'); c.fillStyle = q; c.fillRect(0, 0, w, h); });
const flame = () => cached('flame-bulb', () => turned([[0, 0], [0.009, 0.004, 0.004], [0.0125, 0.02, 0.012], [0.006, 0.042, 0.02], [0, 0.056]], { around: 14, seg: 5 }));
/** A wall light: a rosette, a curled arm, and a pleated silk shade. */
export function sconce(g, c, metal, x, y) {
  const s = new THREE.Group(); s.position.set(x, y, 0); g.add(s);
  fit(s, cached('sconce', () => welded([[turned([[0, 0], [0.05, 0], [0.05, 0.008, 0.004], [0.036, 0.014, 0.004], [0.032, 0.024, 0.006], [0.014, 0.03, 0.004], [0, 0.034]], { around: 32 }), 0, -0.1, 0, PI / 2, 0, 0, [1, 1, 1.75]], [curve([[0, -0.1, 0.02], [0, -0.135, 0.06], [0, -0.13, 0.112], [0, -0.075, 0.128], [0, -0.03, 0.12]], 0.0075), 0, 0, 0], [curve([[0, -0.13, 0.095], [0, -0.165, 0.082], [0, -0.17, 0.048], [0, -0.148, 0.05]], 0.0045, 20, 8), 0, 0, 0], [turned([[0, 0], [0.012, 0, 0.004], [0.03, 0.02, 0.01], [0.034, 0.026, 0.002], [0.012, 0.03, 0.004], [0.012, 0.05], [0, 0.05]], { around: 24 }), 0, -0.035, 0.12]])), metal);
  const shade = cached('silk', () => { const N = 96, R = 10, pos = [], uv = [], idx = []; for (let j = 0; j <= R; j++) for (let i = 0; i <= N; i++) { const t = j / R, a = (i / N) * PI * 2, q = (0.094 - 0.042 * t - 0.01 * sin(t * PI)) * (1 + 0.022 * cos(a * 24)); pos.push(cos(a) * q, t * 0.155, sin(a) * q); uv.push(i / N, t); } for (let j = 0; j < R; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; idx.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2); } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); q.setIndex(idx); q.computeVertexNormals(); return q; });
  c.emitMesh(fit(s, shade, new THREE.MeshBasicMaterial({ map: silk(), color: new THREE.Color(1.75, 1.6, 1.4), side: THREE.DoubleSide }), 0, 0.0, 0.12, { cast: false })); fit(s, cached('silk-trim', () => welded([[new THREE.TorusGeometry(0.0945, 0.0032, 6, 48), 0, 0.001, 0, PI / 2], [new THREE.TorusGeometry(0.0525, 0.0026, 6, 40), 0, 0.154, 0, PI / 2]])), metal, 0, 0, 0.12, { cast: false }); return s;
}
/** Eight arms, eight candles, and as much glass as would hang on it. The hook it hangs from is at nought. */
export function chandelier(g, c, metal, x, y, z, long = 0.24) {
  const h = new THREE.Group(); h.position.set(x, y, z); g.add(h); const N = 8, R = 0.4, at = (a, q, yy) => [cos(a) * q, yy, sin(a) * q], base = -long - 0.3;
  fit(h, cached(`chandelier${long}`, () => {
    const arm = welded([[curve([[0.03, 0.06, 0], [0.1, 0.0, 0], [0.2, -0.045, 0], [0.32, -0.03, 0], [0.395, 0.03, 0], [0.4, 0.075, 0]], 0.0075), 0, 0, 0], [curve([[0.09, 0.0, 0], [0.14, 0.055, 0], [0.2, 0.05, 0], [0.19, 0.012, 0]], 0.0045, 24, 8), 0, 0, 0], [turned([[0, 0], [0.01, 0, 0.003], [0.036, 0.016, 0.01], [0.04, 0.022, 0.002], [0.014, 0.024, 0.004], [0.014, 0.034], [0, 0.034]], { around: 20 }), R, 0.072, 0]]);
    const post = turned([[0, -0.1], [0.008, -0.092, 0.004], [0.02, -0.07, 0.012], [0.01, -0.045, 0.006], [0.045, -0.02, 0.014], [0.05, 0.015, 0.012], [0.018, 0.045, 0.01], [0.014, 0.08, 0.006], [0.036, 0.115, 0.018], [0.014, 0.16, 0.01], [0.01, 0.2, 0.004], [0.024, 0.225, 0.01], [0.007, 0.25, 0.004], [0.007, 0.3], [0, 0.3]], { around: 24 });
    return welded([[post, 0, base, 0], ...Array.from({ length: N }, (_, i) => [arm, 0, base, 0, 0, (-i * PI * 2) / N, 0]), [turned([[0, -0.05], [0.012, -0.045, 0.004], [0.05, -0.012, 0.014], [0.055, 0], [0, 0]], { around: 24 }), 0, 0, 0], ...Array.from({ length: Math.floor((long - 0.03) / 0.022) }, (_, i) => [new THREE.TorusGeometry(0.0105, 0.0024, 6, 14), 0, -0.056 - i * 0.022, 0, 0, i % 2 ? PI / 2 : 0, 0, [0.75, 1.15, 1]])]);
  }), metal, 0, 0, 0, { cast: false });
  fit(h, cached(`candles${long}`, () => welded(Array.from({ length: N }, (_, i) => { const [a, , b] = at((i / N) * PI * 2, R, 0); return [turned([[0, 0], [0.0115, 0], [0.0115, 0.074, 0.003], [0, 0.076]], { around: 14 }), a, base + 0.1, b]; }))), std(0xfff4dc, 0.5, 0, { emissive: 0xffc27a, emissiveIntensity: 0.4 }), 0, 0, 0, { cast: false });
  c.emitMesh(fit(h, cached(`flames${long}`, () => welded(Array.from({ length: N }, (_, i) => { const [a, , b] = at((i / N) * PI * 2, R, 0); return [flame(), a, base + 0.176, b]; }))), glow(0xffd596, 5.5), 0, 0, 0, { cast: false }));
  const glass = [], wires = []; for (let i = 0; i < N; i++) { const a = (i / N) * PI * 2, b = a + (PI * 2) / N; const A = at(a, R - 0.02, 0), B = at(b, R - 0.02, 0), hangs = []; for (let k = 0; k <= 14; k++) { const t = k / 14, p = [A[0] + (B[0] - A[0]) * t, base + 0.072 - 0.085 * sin(t * PI), A[2] + (B[2] - A[2]) * t]; hangs.push(p); if (k && k < 14) glass.push([...p, k % 2 ? 0.52 : 0.4]); } wires.push(hangs); const drape = []; for (let k = 0; k <= 13; k++) { const t = k / 13, [p, , q] = at(a, 0.03 + (R - 0.06) * t, 0), P = [p, base + 0.215 - 0.15 * t - 0.09 * sin(t * PI), q]; drape.push(P); if (k < 13) glass.push([...P, k % 2 ? 0.5 : 0.38]); } wires.push(drape); const [p, , q] = at(a, R, 0); glass.push([p, base + 0.038, q, 1.25]); const [u, , v] = at(a + PI / N, 0.2, 0); glass.push([u, base - 0.075, v, 1]); }
  fit(h, cached(`crystal-wire${long}`, () => welded(wires.map((w) => [curve(w, 0.002, 14, 4)]))), metal, 0, 0, 0, { cast: false });
  glass.push([0, base - 0.135, 0, 2]); return [h, crystals(h, glass), base];
}

/** A standing ashtray, the kind in a hotel's lift lobby: a brass bowl of sand on a stem. */
export function ashStand(g, brass, x, z) {
  g.shade?.base(x, z, 0.25);
  const a = new THREE.Group(); a.position.set(x, 0, z); g.add(a);
  fit(a, cached('ash-stand', () => turned([[0, 0], [0.138, 0], [0.142, 0.014, 0.006], [0.122, 0.032, 0.012], [0.05, 0.05, 0.03], [0.022, 0.085, 0.03], [0.016, 0.2, 0.05], [0.034, 0.24, 0.014], [0.034, 0.258, 0.014], [0.016, 0.298, 0.02], [0.018, 0.42, 0.03], [0.05, 0.475, 0.03], [0.128, 0.512, 0.04], [0.156, 0.566, 0.012], [0.158, 0.582, 0.005], [0.143, 0.582, 0.004], [0.136, 0.552, 0.01], [0, 0.552]], { around: 48, seg: 6 })), brass);
  fit(a, cached('ash-sand', () => { const g2 = new THREE.PlaneGeometry(0.278, 0.278, 26, 26).rotateX(-PI / 2), p = g2.attributes.position; for (let i = 0; i < p.count; i++) { const X = p.getX(i), Z = p.getZ(i), r = hypot(X, Z), k = r > 0.139 ? 0.139 / r : 1; p.setXYZ(i, X * k, 0.006 * sin(X * 34 + 1) * cos(Z * 29) + 0.009 * exp(-(((X - 0.03) / 0.035) ** 2) - ((Z - 0.02) / 0.035) ** 2) - 0.004 * (r / 0.139) ** 4, Z * k); } g2.computeVertexNormals(); return g2; }), std(0xe4d6b8, 1), 0, 0.561, 0, { cast: false });
  const stub = cached('stub', () => turned([[0, 0], [0.0088, 0, 0.002], [0.0088, 0.062, 0.002], [0, 0.062]], { around: 12 })), ash = cached('stub-ash', () => turned([[0, 0], [0.0082, 0], [0.0074, 0.011, 0.004], [0, 0.014]], { around: 12 })), leaf = std(0x5a3219, 0.75), grey = std(0x9b9791, 1);
  for (const [X, Z, tx, tz, k] of [[0.03, 0.024, 0.5, -0.35, 1], [-0.045, 0.05, 0.25, 0.7, 0.72], [-0.02, -0.05, -0.5, 0.2, 0.85]]) { const c = new THREE.Group(); c.position.set(X, 0.556, Z); c.rotation.set(tx, 0, tz); c.scale.setScalar(k); a.add(c); fit(c, stub, leaf, 0, 0, 0, { cast: false }); fit(c, ash, grey, 0, 0.061, 0, { cast: false }); }
  return a;
}
/** A box of paper towels, with one hanging out of it. */
export function towels(g, mat, x, y) {
  g.shade?.wall(x, y, 0.32, 0.38, 0.044, 0.075);
  const t = new THREE.Group(); t.position.set(x, y, 0); g.add(t); const dark = std(0x14181d, 0.35), art = signTexture('towels', 256, 128, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = `900 62px ${FONT}`; c.fillText('PULL', w / 2, 60); c.beginPath(); c.moveTo(w / 2 - 26, 78); c.lineTo(w / 2 + 26, 78); c.lineTo(w / 2, 112); c.fill(); });
  fit(t, cached('towel-box', () => { const q = new RoundedBoxGeometry(0.3, 0.4, 0.15, 4, 0.032), p = q.attributes.position; for (let i = 0; i < p.count; i++) { const Y = p.getY(i); if (p.getZ(i) > 0) p.setZ(i, p.getZ(i) - 0.045 * max(0, -Y / 0.2) ** 2); } q.computeVertexNormals(); return q; }), mat, 0, 0, 0.076);
  box(t, std(0xcfd8e0, 0.4, 0.2), 0.304, 0.012, 0.118, 0, 0.11, 0.07, { r: 0.004, cast: false }); // where the lid shuts
  box(t, dark, 0.026, 0.17, 0.006, 0.105, -0.005, 0.1505, { r: 0.0028, cast: false }); box(t, std(0xf4f3ee, 0.9), 0.018, 0.095, 0.004, 0.105, -0.038, 0.1525, { r: 0.0015, cast: false }); // a slit to see how many are left
  fit(t, cached('towel-lock', () => turned([[0, 0], [0.013, 0], [0.013, 0.004, 0.002], [0.004, 0.005], [0.004, 0.002], [0, 0.002]], { around: 20 }).rotateX(PI / 2)), std(0xc9d0d6, 0.3, 1), 0, 0.152, 0.15, { cast: false });
  plane(t, plateMaterial(art), 0.13, 0.065, -0.03, 0.0, 0.1525); box(t, dark, 0.2, 0.02, 0.05, 0, -0.194, 0.07, { r: 0.006, cast: false });
  const sheet = cached('towel', () => { const q = new THREE.PlaneGeometry(0.17, 1, 12, 14), p = q.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / 0.17, v = 0.5 - p.getY(i), fold = Math.abs(u); p.setXYZ(i, p.getX(i) * (1 + 0.03 * v) + 0.012 * v * v, -0.19 - 0.125 * v - 0.012 * v * u * 2, 0.07 + 0.03 * v * v + 0.016 * v * (0.5 - fold) * 2 + 0.004 * sin(u * 9 + v * 4) * v); } q.computeVertexNormals(); return q; });
  fit(t, sheet, std(0xf6f4ee, 0.95, 0, { side: THREE.DoubleSide })); return t;
}
/** Printed cloth tied up along a wall by its eyelets, sagging between them, or hung by them from a pipe that passes `over` it. `draw` paints it. */
export function banner(g, key, draw, w, x, y, { ties = 5, over = null, deep = 0.25 } = {}) {
  const h = w * deep, b = new THREE.Group(); b.position.set(x, y, 0); g.add(b);
  const map = canvasTexture(1024, Math.round(1024 * deep), (c, W, H) => { draw(c, W, H); c.strokeStyle = 'rgba(0,0,0,.2)'; c.lineWidth = 2; c.strokeRect(11, 11, W - 22, H - 22); c.strokeStyle = 'rgba(255,255,255,.35)'; c.setLineDash([7, 5]); c.lineWidth = 1.6; c.strokeRect(13, 13, W - 26, H - 26); });
  const at = Array.from({ length: ties }, (_, i) => -w / 2 + 0.035 + ((w - 0.07) * i) / (ties - 1)), step = at[1] - at[0], sag = (X) => { const u = min(1, max(0, (X - at[0]) / (at[ties - 1] - at[0]))) * (ties - 1), f = u - Math.floor(u); return sin(f * PI) ** 1.5; };
  const cloth = cached(`banner${key}`, () => {
    const q = new THREE.PlaneGeometry(w, h, ties * 18, 16), p = q.attributes.position; for (let i = 0; i < p.count; i++) {
      const X = p.getX(i), v = 0.5 - p.getY(i) / h, s = sag(X), k = (X - at[0]) / step, end = 1 - abs(v - 0.5) * 2; // tight at the ties, top and bottom, and full of slack between them
      p.setY(i, p.getY(i) - 0.02 * s * (1 - v) ** 2 + 0.012 * s * v * v); p.setZ(i, 0.03 + 0.011 * s * (0.4 + end) + 0.0075 * sin(k * PI * 2 * 2.1 + v * 5) * end + 0.005 * sin(k * 11 - v * 9) * (1 - s));
    } q.computeVertexNormals(); return q;
  });
  const m = fit(b, cloth, std(0xffffff, 0.86, 0, { map, side: THREE.DoubleSide })); m.receiveShadow = true;
  const rings = at.flatMap((X) => [[X, h / 2 - 0.034, 0.04], [X, -h / 2 + 0.034, 0.04]]), I = new THREE.InstancedMesh(cached('eyelet', () => new THREE.TorusGeometry(0.0125, 0.0045, 8, 18)), std(0xd9c07a, 0.35, 1), rings.length), o = new THREE.Matrix4(); rings.forEach((p, i) => I.setMatrixAt(i, o.makeTranslation(...p))); I.computeBoundingSphere(); b.add(I);
  fit(b, cached(`banner-ties${key}`, () => welded(rings.map(([X, Y], i) => { const up = Y > 0 ? 1 : -1; if (over && up > 0) { const Q = over.y - y, R = over.r + 0.004, z = over.z, lean = i % 4 < 2 ? 0.006 : -0.006; return [curve([[X, Y - 0.006, 0.046], [X, Y + 0.012, 0.075], [X + lean, Q - 0.012, z + R], [X + lean, Q + R * 0.72, z + R * 0.72], [X + lean, Q + R, z], [X + lean, Q + R * 0.3, z - R], [X, Y + 0.02, 0.05], [X, Y - 0.006, 0.036]], 0.0032, 40, 5)]; }
    return [curve([[X, Y, 0.045], [X + 0.004, Y + up * 0.03, 0.035], [X + (i % 4 < 2 ? 0.01 : -0.01), Y + up * 0.07, 0.006]], 0.0032, 8, 5)]; }))), std(0xe9e6da, 0.8), 0, 0, 0, { cast: false }); return b;
}

// ------------------------------------------------- what forgot about gravity
const looRoll = () => cached('loo-roll', () => { const end = (y, s) => Array.from({ length: 9 }, (_, i) => [0.0215 + 0.0034 * i, y + s * (i % 2 ? 0 : 0.0011)]); return turned([[0.0202, 0], ...end(0.001, -1), [0.0545, 0.001, 0.0045], [0.0545, 0.099, 0.0045], ...end(0.099, 1).reverse(), [0.0202, 0.1]], { around: 40, seg: 3 }).translate(0, -0.05, 0); });
const looCore = () => cached('loo-core', () => turned([[0.0204, 0.0985], [0.0182, 0.0985], [0.0182, 0.0015], [0.0204, 0.0015]], { around: 30 }).translate(0, -0.05, 0));
const paper = () => { const t = signTexture('loo-paper', 64, 128, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(70,80,110,.1)'; for (let y = 0; y < 12; y++) for (let x = 0; x < 6; x++) { c.beginPath(); c.arc((x + (y % 2 ? 0.75 : 0.25)) * (w / 6), (y + 0.5) * (h / 12), 1.9, 0, 7); c.fill(); } c.fillStyle = 'rgba(70,80,110,.42)'; for (let x = 1; x < w; x += 6) c.fillRect(x, h - 3, 4, 2.4); }); t.wrapT = THREE.RepeatWrapping; return t; };
/** A roll of paper that has come undone, and trails its end behind it in slow waves. */
function unrolling(g, c) {
  const roll = new THREE.Group(), N = 44, L = 0.66, white = std(0xf8f8f4, 0.92), tail = new THREE.PlaneGeometry(1, 1, 1, N), p = tail.attributes.position, n = tail.attributes.normal, uv = tail.attributes.uv; g.add(roll);
  fit(roll, looRoll(), white); fit(roll, looCore(), std(0xa9825a, 0.95), 0, 0, 0, { cast: false }); for (let i = 0; i < p.count; i++) uv.setY(i, (Math.floor(i / 2) / N) * (L / 0.105));
  const m = fit(roll, tail, std(0xffffff, 0.92, 0, { map: paper(), side: THREE.DoubleSide })); m.frustumCulled = false;
  c.tick((_, t) => {
    let x = 0.0549, z = 0; const ds = L / N; for (let i = 0; i <= N; i++) {
      const s = i * ds, free = min(1, s / 0.12), a = PI / 2 + 1.5 * exp(-s / 0.07) * min(1, s / 0.03) * 0.5 - 0.5 * s + free * free * (0.85 * sin(s * 15 - t * 0.85) + 0.3 * sin(s * 31 - t * 1.4 + 1)), twist = free * (0.55 * sin(s * 6 - t * 0.5 + 1) + 0.5 * s), C = cos(a), S = sin(a), k = cos(twist), q = sin(twist);
      for (let e = 0; e < 2; e++) { const o = (e - 0.5) * 0.098; p.setXYZ(i * 2 + e, x - S * q * o, k * o, z + C * q * o); n.setXYZ(i * 2 + e, S * k, q, -C * k); } x += C * ds; z += S * ds; // along, and leaning over as it goes
    } p.needsUpdate = n.needsUpdate = true;
  }); return roll;
}
const spanner = () => cached('spanner', () => {
  const s = new THREE.Shape(), way = PI + 0.26, d = [cos(way), sin(way)], q = [-sin(way), cos(way)], on = (a, b) => [d[0] * a + q[0] * b, d[1] * a + q[1] * b], mouth = 0.0108, r = 0.028, turn = Math.asin(mouth / r);
  s.absarc(0, 0, r, 0.32, way - turn, false); s.lineTo(...on(0.004, -mouth)); s.quadraticCurveTo(...on(-0.002, -mouth), ...on(-0.003, 0)); s.quadraticCurveTo(...on(-0.002, mouth), ...on(0.004, mouth)); s.absarc(0, 0, r, way + turn, 2 * PI - 0.32, false);
  s.quadraticCurveTo(0.036, -0.0078, 0.055, -0.0078); s.lineTo(0.15, -0.007); s.quadraticCurveTo(0.162, -0.007, 0.1685, -0.0125); s.absarc(0.186, 0, 0.0215, PI + 0.62, 3 * PI - 0.62, false); s.quadraticCurveTo(0.162, 0.007, 0.15, 0.007); s.lineTo(0.055, 0.0078); s.quadraticCurveTo(0.036, 0.0078, r * cos(0.32), r * sin(0.32));
  const hole = new THREE.Path(); for (let i = 0; i <= 24; i++) { const a = (-i / 24) * 2 * PI, k = i % 2 ? 0.0114 : 0.0132; hole[i ? 'lineTo' : 'moveTo'](0.186 + k * cos(a), k * sin(a)); } s.holes.push(hole);
  return toCreasedNormals(new THREE.ExtrudeGeometry(s, { depth: 0.007, bevelThickness: 0.0024, bevelSize: 0.0022, bevelSegments: 2, curveSegments: 16 }).translate(-0.095, 0, -0.0035), 0.7);
});
/** A drop of something golden. With nothing to fall towards it pulls itself into a ball and wobbles, and gathers the light that goes through it on its far side. */
const golden = () => {
  const m = new THREE.MeshStandardMaterial({ color: 0xffa800, roughness: 0.05, envMapIntensity: 1.5 });
  m.onBeforeCompile = (s) => { hookLights(s); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `vec3 eye = normalize(vViewPosition), lamp = directionalLights[0].direction; float face = saturate(dot(normal, eye)), deep = smoothstep(0.0, 0.55, face), through = pow(saturate(dot(normal, normalize(eye * 0.9 - lamp))), 5.0);
    outgoingLight = outgoingLight * mix(0.5, 0.82, deep) + vec3(1.0, 0.5, 0.05) * (0.16 * deep + 1.5 * through) * (0.35 + 0.4 * directionalLights[0].color.g);
#include <opaque_fragment>`); }; m.customProgramCacheKey = () => 'golden'; return m;
};
/** The things that come loose where there's no gravity: a roll of paper, somebody's spanner, and what somebody else didn't quite catch. `at(i)` is where along the wall each one hangs. */
export function adrift(g, c, at) {
  const roll = unrolling(g, c), tool = fit(g, spanner(), std(0xdfe6ec, 0.3, 0.55)), wet = golden(), ball = cached('globule', () => new THREE.SphereGeometry(1, 36, 24)), pool = new THREE.Group(); g.add(pool); for (const o of [roll, tool, pool]) c.live(o);
  const drops = [[0.043, 0, 0, 0], [0.017, 0.074, 0.03, 0.02], [0.011, 0.05, -0.055, 0.03], [0.0075, -0.066, 0.036, 0.015], [0.006, -0.03, 0.07, -0.02]].map(([r, x, y, z], i) => { const lean = new THREE.Group(), m = fit(lean, ball, wet); pool.add(lean); return (t) => { const v = 0.16 * sin((t * 0.42) / sqrt(r) + i * 2), a = t * 0.11 + i; lean.position.set(x * cos(a * 0.7) - z * sin(a * 0.7), y + 0.012 * sin(t * 0.5 + i * 1.7), z * cos(a * 0.7) + x * sin(a * 0.7)); lean.rotation.set(a, i, a * 1.3 + i); m.scale.set(r * (1 + v), r / sqrt(1 + v), r / sqrt(1 + v)); }; }); // it pulls out long and springs back flat, the small ones faster
  const drift = (o, i, y, t) => o.position.set(at(i) + sin(t * 0.31 + i * 2) * 0.1, y + sin(t * 0.43 + i) * 0.1, 0.72 + i * 0.08);
  c.tick((_, t) => { drift(tool, 0, 1.12, t); tool.rotation.set(0.35 * sin(t * 0.17), 0.4 * sin(t * 0.21 + 1), t * 0.2 + 0.6); drift(roll, 1, 1.5, t); roll.rotation.set(1.05 + 0.25 * sin(t * 0.19), 0.3 * sin(t * 0.13), 0.5 + 0.35 * sin(t * 0.16 + 2)); drift(pool, 2, 1.3, t); for (const d of drops) d(t); });
}

// ------------------------------------------------------------- paper cups
const CUP = [0.031, 0.1224], cup = () => cached('paper-cup', () => { const [white, navy, gold] = [0xf1efe8, 0x1c3a86, 0xffc93a].map((h) => new THREE.Color(h).toArray()); // how wide it is at the foot, and how much wider for each metre up
  return paint(turned([[0, 0.007], [0.0272, 0.007, 0.001], [0.0288, 0, 0.0008], [0.031, 0, 0.0012], [0.03645, 0.0445], [0.0365, 0.0449], [0.0402, 0.0751], [0.04025, 0.0755], [0.0408, 0.08], [0.04085, 0.0804], [0.0455, 0.1185], [0.0487, 0.12, 0.0016], [0.0487, 0.1238, 0.0016], [0.0455, 0.1245, 0.0014], [0.0437, 0.1215, 0.001], [0.0295, 0.011, 0.002], [0, 0.0098]], { around: 40, seg: 2 }),
    (x, y, z) => (hypot(x, z) < CUP[0] + CUP[1] * y - 0.0013 || y < 0.0447 || y > 0.0802 ? white : y < 0.0753 ? navy : gold)); });
/** Cups that somebody has finished with, each at one of `at`: [x, z, which way it points if it's on its side]. It widens towards the top, so on its side it lies along that slant, mouth and foot both down. */
export function cups(g, at) {
  const m = new THREE.InstancedMesh(cup(), std(0xffffff, 0.5, 0, { vertexColors: true }), at.length), o = new THREE.Matrix4(), q = new THREE.Quaternion(), slant = atan2(0.0487 - CUP[0], 0.122), one = new THREE.Vector3(1, 1, 1);
  at.forEach(([x, z, lies], i) => m.setMatrixAt(i, o.compose(new THREE.Vector3(x, lies == null ? 0 : CUP[0] * cos(slant), z), q.setFromEuler(new THREE.Euler(0, lies ?? 0, lies == null ? 0 : slant - PI / 2)), one))); m.computeBoundingSphere(); m.castShadow = m.receiveShadow = true; g.add(m);
}

// ----------------------------------------------------------------- a beer keg
const RIM = 0.2012, HOLD = [0.512, 0.058, 0.0175]; // the rim's outside, and the slot in it for a hand: how high up, and half its width and height
const kegGeo = () => cached('keg', () => {
  const [y0, a, r] = HOLD, flat = 2 * (a - r), end = PI * r; // straight along the bottom, round the end, back along the top and round the other
  const grip = (turn) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 36 }, (_, i) => { const d = (i / 36) * 2 * (flat + end), back = d >= flat + end, q = back ? d - flat - end : d, f = (q - flat) / r - PI / 2, s = q < flat ? q - flat / 2 : flat / 2 + r * cos(f), h = q < flat ? -r : r * sin(f), th = turn + (back ? -s : s) / RIM; return new THREE.Vector3(cos(th) * RIM, y0 + (back ? -h : h), sin(th) * RIM); }), true), 84, 0.0036, 8, true);
  return welded([[turned([[0, 0.055], [0.15, 0.066], [0.2, 0.1, 0.035], [0.2, 0.196], [0.2125, 0.207, 0.007], [0.2125, 0.221, 0.007], [0.2, 0.232], [0.2, 0.338], [0.2125, 0.349, 0.007], [0.2125, 0.363, 0.007], [0.2, 0.374], [0.2, 0.452, 0.035], [0.15, 0.488], [0.046, 0.5, 0.01], [0.046, 0.527, 0.004], [0, 0.527]], { around: 64, seg: 5 })],
    [turned([[0.19, 0.1], [0.19, 0.012], [0.187, 0.006, 0.003], [0.19, 0, 0.004], [0.199, 0, 0.004], [0.202, 0.006, 0.003], [0.199, 0.012], [0.199, 0.1]], { around: 56 })], [turned([[0.1935, 0.45], [0.1935, 0.556], [0.1905, 0.562, 0.003], [0.1935, 0.568, 0.004], [0.201, 0.568, 0.004], [0.204, 0.562, 0.003], [0.201, 0.556], [0.201, 0.45]], { around: 56 })], [grip(0)], [grip(PI)]]);
});
/** What shows through the hand-holes, which is next to nothing. */
const kegHoles = () => cached('keg-holes', () => {
  const pos = [], nor = [], idx = [], N = 22, [y, a, r] = HOLD, R = RIM + 0.0006;
  for (const turn of [0, PI]) for (let i = 0; i <= N; i++) { const s = -a + (2 * a * i) / N, q = max(0, abs(s) - (a - r)), h = sqrt(max(0, r * r - q * q)), th = turn + s / R, b = pos.length / 3; for (const k of [-1, 1]) { pos.push(cos(th) * R, y + k * h, sin(th) * R); nor.push(cos(th), 0, sin(th)); } if (i < N) idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
});
/** A keg of beer, waiting to be changed. */
export function keg(g, x, z, turn = 0) {
  g.shade?.base(x, z, 0.37);
  const p = new THREE.Group(), label = canvasTexture(2048, 160, (c, w, h) => { c.fillStyle = '#8c1d22'; c.fillRect(0, 0, w, h); c.fillStyle = '#e9d9ae'; c.fillRect(0, 10, w, 7); c.fillRect(0, h - 17, w, 7); c.font = `900 84px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; for (let i = 0; i < 3; i++) { c.fillText('NO.1 BITTER', (w * (i + 0.5)) / 3, h / 2 + 5); for (const x of i ? [(w * i) / 3] : [0, w]) { c.beginPath(); c.arc(x, h / 2, 10, 0, 7); c.fill(); } } });
  label.wrapS = THREE.RepeatWrapping; label.repeat.set(-1, 1 / 0.092); p.position.set(x, 0, z); p.rotation.y = turn; g.add(p); fit(p, kegGeo(), brushed(0xb4bac0, 0.42)); fit(p, kegHoles(), std(0x0b0c0e, 0.85), 0, 0, 0, { cast: false });
  fit(p, cached('keg-band', () => turned([[0.2011, 0.239], [0.2011, 0.331]], { around: 64 })), std(0xffffff, 0.5, 0, { map: label }), 0, 0, 0, { cast: false }); fit(p, cached('keg-cap', () => turned([[0.049, 0.508], [0.049, 0.534, 0.005], [0.018, 0.536, 0.002], [0.016, 0.541, 0.002], [0, 0.541]], { around: 28 })), std(0xe0b62e, 0.42));
}

// ---------------------------------------------------------- a pendant lamp
/** An enamelled shade on a cord, hung from `top` below the ceiling, which is at the origin of `lamp`. The bulb goes inside at -0.366. */
export function pendant(g, lamp, c, top, enamel) {
  const black = std(0x0e0d0c, 0.6), cord = 0.176 - top, P = lamp.position; fit(g, cached('lamp-rose', () => turned([[0, -0.024], [0.011, -0.024, 0.01], [0.036, -0.009, 0.003], [0.036, 0], [0, 0]], { around: 24 })), black, P.x, P.y - top, P.z, { cast: false });
  fit(lamp, cached(`lamp-cord${top}`, () => new THREE.CylinderGeometry(0.0055, 0.0055, cord, 10, 1, true)), black, 0, -top - cord / 2, 0, { cast: false });
  fit(lamp, cached('lamp-grip', () => turned([[0, -0.232], [0.035, -0.232, 0.004], [0.033, -0.206, 0.005], [0.0195, -0.202, 0.003], [0.0195, -0.18, 0.004], [0.012, -0.17, 0.003], [0, -0.17]], { around: 28 })), black, 0, 0, 0, { cast: false });
  fit(lamp, cached('lamp-shade', () => turned([[0.2035, -0.39], [0.2035, -0.378], [0.2, -0.3765], [0.196, -0.358, 0.05], [0.152, -0.302, 0.11], [0.078, -0.251, 0.045], [0.046, -0.227, 0.008], [0.03, -0.226]], { around: 56, seg: 6 })), enamel, 0, 0, 0, { cast: false }).receiveShadow = false;
  const m = glow(0xffc987, 2.1); Object.assign(m, { vertexColors: true, side: THREE.DoubleSide }); c.emitMesh(fit(lamp, cached('lamp-lining', () => paint(turned([[0.2033, -0.39], [0.1955, -0.374, 0.01], [0.191, -0.359, 0.05], [0.148, -0.307, 0.11], [0.074, -0.256, 0.045], [0, -0.25]], { around: 40, seg: 5 }), (x, y, z) => { const k = 0.3 + 0.7 * max(0, 1 - hypot(x, z) / 0.2); return [k, k * (0.8 + 0.2 * k), k * (0.62 + 0.38 * k)]; })), m, 0, 0, 0, { cast: false }));
}

// ------------------------------------------- what sits in a suspended ceiling
/** The same thing in many places at once, for one draw. */
const copies = (g, geo, mat, at) => { const m = new THREE.InstancedMesh(geo, mat, at.length), o = new THREE.Matrix4(); at.forEach((p, i) => m.setMatrixAt(i, o.makeTranslation(...p))); m.computeBoundingSphere(); m.receiveShadow = true; g.add(m); return m; };
/** The face of a flat lamp: ribbed plastic with two tubes behind it, dimmer towards its edges and where its ends are shaded by the tray. */
const panelFace = () => signTexture('panel-face', 256, 128, (c, w, h) => {
  const d = c.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = (y + 0.5) / h, u = (x + 0.5) / w, tube = exp(-(((v - 0.29) / 0.12) ** 2)) + exp(-(((v - 0.71) / 0.12) ** 2)), end = min(1, min(u, 1 - u) / 0.09), side = min(1, min(v, 1 - v) / 0.1), k = (0.5 + 0.5 * tube) * (0.52 + 0.48 * sqrt(end)) * (0.5 + 0.5 * sqrt(side)) * (0.97 + 0.03 * ((x >> 1) & 1)), i = (y * w + x) * 4; d.data[i] = 255 * k ** 0.4545 * 0.985; d.data[i + 1] = 255 * k ** 0.4545; d.data[i + 2] = 255 * k ** 0.4545; d.data[i + 3] = 255; } c.putImageData(d, 0, 0);
});
/** Flat lamps in place of two tiles each, in a row at `z` out from the wall. The lip of each rests on the grid, and its face is set back a little inside that. */
export function troffers(g, c, xs, z, k) {
  const W = 1.178, D = 0.578, at = xs.map((x) => [x, c.H, z]); copies(g, cached('troffer', () => loop(W, D, 'troffer', [[-0.0005, 0], [-0.013, 0, 0.003], [-0.013, 0.017, 0.005], [-0.0035, 0.027, 0.002], [-0.0005, 0.027]]).clone().rotateX(PI / 2)), c.s.trim, at);
  c.emitMesh(copies(g, cached('troffer-face', () => new THREE.PlaneGeometry(W - 0.05, D - 0.05).rotateX(PI / 2).translate(0, -0.0032, 0)), new THREE.MeshBasicMaterial({ map: panelFace(), color: new THREE.Color(0xf4fbff).multiplyScalar(k) }), at));
}
/** Where the air comes in, in place of one tile: square rings of sloping blades, one inside another. They're painted, as from across the room each is thinner than a pixel. */
const blades = () => signTexture('air-blades', 256, 256, (c, w) => {
  c.fillStyle = '#f4f4f0'; c.fillRect(0, 0, w, w); for (let i = 0; i < 5; i++) { const a = w * (0.03 + i * 0.09), b = w * (0.03 + (i + 0.72) * 0.09), quad = (ink, p) => { c.fillStyle = ink; c.beginPath(); p.forEach(([x, y], k) => c[k ? 'lineTo' : 'moveTo'](x, y)); c.fill(); }; c.fillStyle = '#34332f'; c.fillRect(b, b, w - 2 * b, w - 2 * b); const e = w * (0.03 + (i + 1) * 0.09);
    for (const [ink, side] of [['#d9d8d2', 0], ['#f3f2ed', 2], ['#e4e3dd', 1], ['#e4e3dd', 3]]) { const turn = ([x, y]) => (side === 0 ? [x, y] : side === 1 ? [w - y, x] : side === 2 ? [w - x, w - y] : [y, w - x]); quad(ink, [[a, a], [w - a, a], [w - b, b], [b, b]].map(turn)); } if (i === 4) { c.fillStyle = '#ecebe6'; c.fillRect(e, e, w - 2 * e, w - 2 * e); } }
});
export function airVents(g, c, at) {
  if (!at.length) return; const on = at.map(([x, z]) => [x, c.H, z]); copies(g, cached('air-vent', () => loop(0.578, 0.578, 'vent-lip', [[-0.0005, 0], [-0.011, 0, 0.003], [-0.011, 0.02, 0.004], [-0.004, 0.026], [-0.0005, 0.026]]).clone().rotateX(PI / 2)), c.s.trim, on);
  const mat = std(0xffffff, 0.6, 0, { map: blades(), emissive: 0xffffff, emissiveMap: blades(), emissiveIntensity: 0.2 }); c.emit(mat); copies(g, cached('air-blades', () => new THREE.PlaneGeometry(0.53, 0.53).rotateX(PI / 2).translate(0, -0.0045, 0)), mat, on);
}
/** Smoke detectors: a white plastic dome with a slot round it, and a red light the size of a match head. */
export function detectors(g, c, at) {
  if (!at.length) return; const on = at.map(([x, z]) => [x, c.H, z]);
  copies(g, cached('detector', () => turned([[0, -0.044], [0.019, -0.044, 0.004], [0.024, -0.036, 0.003], [0.036, -0.032, 0.004], [0.036, -0.0275], [0.031, -0.0265], [0.031, -0.0225], [0.046, -0.0215, 0.003], [0.052, -0.006, 0.003], [0.052, 0]], { around: 36 })), c.s.trim, on);
  c.emitMesh(copies(g, cached('detector-light', () => new THREE.SphereGeometry(0.0034, 10, 6).translate(0.022, -0.0375, 0.018)), glow(0xff2a1c, 2.4), on));
}

// ------------------------------------------------------------- tube lights
const TUBE = 1.32; // from one block to the other
/** The steel of a tube light: a pressed spine, a block at each end to plug the tube into, and two rods up to the slab it hangs from, which is `drop` above the middle of the tube. */
const batten = (drop) => cached(`batten${drop}`, () => { const l = TUBE + 0.075, block = (w, h, d, r) => { const q = new RoundedBoxGeometry(w, h, d, 2, r), uv = q.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * d, uv.getY(i) * h); return q; }; return welded([[run([[-0.03, 0.034, 0.004], [0.03, 0.034, 0.004], [0.052, 0.05, 0.005], [0.052, 0.098, 0.006], [-0.052, 0.098, 0.006], [-0.052, 0.05, 0.005]], l)],
  ...[-1, 1].flatMap((s) => [[block(0.009, 0.072, 0.11, 0.003), s * (l / 2 + 0.003), 0.066, 0], [block(0.024, 0.078, 0.05, 0.008), s * (TUBE / 2 + 0.011), 0.008, 0], [turned([[0.0055, 0.09], [0.0055, drop]], { around: 10 }), s * l * 0.33, 0, 0], [turned([[0, 0], [0.027, 0], [0.027, 0.007, 0.002], [0, 0.007]], { around: 18 }), s * l * 0.33, drop - 0.007, 0]])]); });
/** What shines: the glass, gone brown at the ends the way old tubes do, and the underside of the spine, which its light falls on. */
const lit = () => cached('batten-lit', () => { const L = TUBE / 2 - 0.024, r = 0.021; return paint(welded([[turned([[r, -L], [r, -L + 0.02], [r, -L + 0.05], [r, -L + 0.1], [r, -L + 0.16], [r, L - 0.16], [r, L - 0.1], [r, L - 0.05], [r, L - 0.02], [r, L]], { around: 20 }), 0, 0, 0, 0, 0, PI / 2], [run([[-0.0526, 0.0494], [-0.0304, 0.0332], [0.0304, 0.0332], [0.0526, 0.0494]], TUBE - 0.03)]]), (x, y) => { if (y > 0.025) { const k = 0.4 - 0.2 * ((y - 0.033) / 0.0165); return [k, k, k * 0.98]; } const e = max(0, 1 - (L - abs(x)) / 0.14) ** 1.6; return [1 - 0.5 * e, 1 - 0.66 * e, 1 - 0.8 * e]; }); });
const ends = () => cached('batten-caps', () => welded([-1, 1].map((s) => [turned([[0.021, -0.013], [0.0222, -0.012, 0.001], [0.0222, 0.012, 0.004], [0, 0.0125]], { around: 20 }), s * (TUBE / 2 - 0.0125), 0, 0, 0, 0, -s * PI / 2])));
/** Tube lights along x, each with its middle at one of `at`: [x, z, how bright, something to be told when it falters]. `steel` is their paint, and should shine a little: nothing lights a ceiling but what comes back up off the floor. */
export function battens(g, c, at, y, steel) {
  const all = (geo, mat) => { const m = new THREE.InstancedMesh(geo, mat, at.length), o = new THREE.Matrix4(); at.forEach(([x, z], i) => m.setMatrixAt(i, o.makeTranslation(x, y, z))); m.computeBoundingSphere(); m.receiveShadow = true; g.add(m); };
  c.emit(steel); all(batten(c.H - y), steel); all(ends(), std(0xb4b8b4, 0.4, 0.8)); for (const [x, z, k, falter] of at) { const m = glow(0xf6ffe2, k); m.vertexColors = true; c.emitMesh(fit(g, lit(), m, x, y, z, { cast: false }), falter);
    const wash = new THREE.MeshBasicMaterial({ map: glowTexture(), color: new THREE.Color(0xf0f6d4).multiplyScalar(k * 0.085), ...ADD }), pool = plane(g, wash, 3.5, 2.6, x, c.H - 0.004, z); pool.rotation.x = PI / 2; pool.castShadow = pool.receiveShadow = false; c.emitMesh(pool, falter); c.noReflect(pool); // on the slab over it
  }
}
