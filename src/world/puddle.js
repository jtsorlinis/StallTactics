// Something wet on the floor. A thin film with a rounded lip, drawn in two goes: the first stains the floor that shows through it, and
// the second lays the shine on top. Its outline is a distance to the edge, worked out once, so it stays sharp however near you stand.
import * as THREE from 'three';
import { cached } from '../core/sdf.js';
import { welded } from '../core/forge.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { fit } from './fittings.js';
import { signTexture, std, FONT } from './kit.js';

const { sin, cos, min, max, abs, sqrt, PI } = Math, hypot = (x, y) => sqrt(x * x + y * y);
const N = 192, KINDS = 4, SIZE = 1.36; // samples across one, how many there are, and how wide the patch of floor is
const chance = (i, k) => { const v = sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };

/** Distance to the edge in red and the way out of the puddle in green and blue, for four puddles side by side. */
let sheet; const outlines = () => {
  if (sheet) return sheet; const d = new Float32Array(N * N), out = new Uint16Array(N * N * KINDS * 4), half = THREE.DataUtils.toHalfFloat, one = half(1);
  for (let k = 0; k < KINDS; k++) {
    const pools = [[0, 0, 0.25]], drops = [];
    for (let i = 0; i < 7; i++) { const a = i * 0.8976 + chance(i, k + 1) * 0.9, r = 0.075 + 0.1 * chance(i, k + 21), R = 0.16 + 0.19 * chance(i, k + 41); pools.push([cos(a) * R * 1.05, sin(a) * R * 1.12, r]); }
    for (let i = 0; i < 9; i++) { const a = chance(i, k + 61) * PI * 2, R = 0.42 + 0.19 * chance(i, k + 81), r = 0.009 + 0.026 * chance(i, k + 101) ** 2; drops.push([cos(a) * R, sin(a) * R * 1.03, r]); }
    const P = Float64Array.from(pools.flat()), D = Float64Array.from(drops.flat()), at0 = Float64Array.from({ length: N }, (_, i) => ((i + 0.5) / N - 0.5) * SIZE), sway = at0.map((x) => 0.022 * sin(x * 11 + k * 3.7));
    for (let j = 0; j < N; j++) for (let i = 0, y = at0[j], lean = 0.022 * sin(y * 13 + k * 2.1); i < N; i++) {
      const x = at0[i], u = x + lean + 0.009 * sin(y * 31 + x * 17 + k), v = y + sway[i] + 0.009 * sin(x * 29 - y * 19 + k); let m = 9;
      for (let n = 0; n < P.length; n += 3) { const q = hypot(u - P[n], v - P[n + 1]) - P[n + 2], h = max(0.075 - abs(m - q), 0) / 0.075; m = min(m, q) - h * h * 0.01875; }
      for (let n = 0; n < D.length; n += 3) m = min(m, hypot(x - D[n], (y - D[n + 1]) * 0.88) - D[n + 2]);
      d[j * N + i] = m;
    }
    const at = (i, j) => d[min(N - 1, max(0, j)) * N + min(N - 1, max(0, i))];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const gx = at(i + 1, j) - at(i - 1, j), gy = at(i, j + 1) - at(i, j - 1), l = hypot(gx, gy) || 1, o = (j * N * KINDS + k * N + i) * 4; out[o] = half(d[j * N + i]); out[o + 1] = half(gx / l); out[o + 2] = half(gy / l); out[o + 3] = one; }
  }
  sheet = new THREE.DataTexture(out, N * KINDS, N, THREE.RGBAFormat, THREE.HalfFloatType); sheet.magFilter = sheet.minFilter = THREE.LinearFilter; sheet.userData.shared = true; sheet.needsUpdate = true; return sheet;
};

/** Test a rolling sole against the very same outline that the floor shows. */
export function inPuddle(kind, x, z) {
  const i = Math.floor((0.5 + 0.998 * x / SIZE) * N), j = Math.floor((0.5 - z / SIZE) * N);
  if (i < 0 || j < 0 || i >= N || j >= N) return false;
  return THREE.DataUtils.fromHalfFloat(outlines().image.data[(j * N * KINDS + (kind % KINDS) * N + i) * 4]) < -0.005;
}

// p: metres from the middle. Two centimetres in from its rounded lip the film lies flat, or nearly: it never stops trembling, and that is what tells it from glass.
const SHAPE = /* glsl */`
  uniform sampler2D uEdge; uniform float uDrip; varying vec2 vPool;
  vec3 pool(out float cover, out float deep, out vec2 tilt) {
    vec4 e = texture2D(uEdge, vPool); float d = e.r, aa = max(fwidth(d) * .75, 1e-4); cover = 1. - smoothstep(-aa, aa, d); deep = smoothstep(0., .06, -d);
    float t = clamp(-d / .02, 0., 1.); tilt = e.gb * min((1. - t) / sqrt(max(1. - (1. - t) * (1. - t), .02)), 1.6) * step(t, .999) * (1. - smoothstep(.0045, .0098, aa)); // from too far off to be seen as a curve, it isn't one
    vec2 p = (vec2(fract(vPool.x * ${KINDS}.), vPool.y) - .5) * ${SIZE.toFixed(3)} + vec2(.02, -.1); float r = length(p), age = mod(uDrip, 4.3), R = age * .34, w = (r - R) / .028; // now and then another drop
    vec2 q = p + .02 * sin(p.yx * 19. + uDrip * .4); float px = length(fwidth(p)), calm = 1. / (1. + px * px * 900.);
    tilt += deep * (vec2(.35, .94) * .05 * cos(dot(q, vec2(9.1, 24.4)) + uDrip * .62) + vec2(-.62, .78) * .042 * cos(dot(q, vec2(-22.3, 28.)) - uDrip * .81) + calm * vec2(.9, .43) * .036 * cos(dot(q, vec2(53., 25.)) + uDrip * 1.1));
    tilt += p / max(r, .01) * sin(w * 2.4) * exp(-w * w) * exp(-age * 2.3) * .3 * deep; return e.rgb;
  }`;

// The first step pushes a bright crest ahead of a shallower return wave.
// Keep both sets of ripples running when the second foot lands.
const RIPPLE = /* glsl */`
  uniform vec3 uSteps[2];
  vec2 disturbance(vec2 at, vec3 impact) {
    float t = uDrip - impact.z;
    if (t < 0. || t > .83) return vec2(0.);
    vec2 d = at - impact.xy;
    float r = length(d), u = (r - .054 - .84 * t) / (.026 + .026 * t);
    float crest = u * exp(-u * u);
    u = (u + 2.65) * .83;
    return d / max(r, .01) * (crest - .56 * u * exp(-u * u)) * 1.45 * exp(-t * 3.6);
  }
`;

/** The two coats every puddle in a venue shares. `murk` is how much the liquid has in it to catch the light, from none to 1. On a dark floor a clear film shows nothing but the floor. */
export function puddleMaterials(engine, murk = 0) {
  const drip = { value: 0 }, edge = { value: outlines() }, uMurk = { value: murk };
  const steps = { value: [new THREE.Vector3(), new THREE.Vector3()] };
  const stain = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    uniforms: { uEdge: edge, uDrip: drip, uMurk },
    vertexShader: 'varying vec2 vPool; varying vec3 vAt; void main(){ vPool = uv; vec4 w = modelMatrix * vec4(position, 1.); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `${SHAPE} uniform float uMurk; varying vec3 vAt; void main(){ float cover, deep; vec2 tilt; float d = pool(cover, deep, tilt).r, px = fwidth(d);
      vec3 c = mix(vec3(1., .94, .7), vec3(1.12, .94, .4), deep) * (1. - uMurk * deep * vec3(.23, .21, .45)); float lip = max(.004, px * .6); c *= 1. - .3 * exp(-pow((d + .006) / lip, 2.)) * min(1., .009 / lip); // light is bent away from just inside the lip
      float f = .1 + .9 * pow(1. - clamp(normalize(cameraPosition - vAt).y, 0., 1.), 2.2); c *= 1. - .5 * f; // what is mirrored isn't seen through
      vec3 damp = vec3(1.) - vec3(.15, .16, .17) * (1. - smoothstep(0., .016, d)) * (1. - cover); gl_FragColor = vec4(mix(damp, c, cover), 1.); }`,
  });
  const shine = engine.reflective(new THREE.MeshStandardMaterial({ color: 0x33260a, roughness: 0.05, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, blending: THREE.AdditiveBlending, envMapIntensity: 1.2 }), { strength: 1.3, base: 0.1, haze: 0.08, distort: 1.1, power: 2.2, wet: true });
  const mirror = shine.onBeforeCompile;
  shine.onBeforeCompile = (s) => {
    mirror(s); s.uniforms.uEdge = edge; s.uniforms.uDrip = drip; s.uniforms.uSteps = steps; s.uniforms.uMurk = uMurk;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPool; varying vec3 vWet;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPool = uv; vWet = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uMurk; varying vec3 vWet;\n${SHAPE}\n${RIPPLE}`)
      // What's in it is lit like anything else, all the way out to the lip and darker along it, so the edge stays crisp.
      .replace('#include <map_fragment>', `float cover, deep; vec2 tilt; float rimAt = pool(cover, deep, tilt).r, brim = max(.005, fwidth(rimAt) * .7); if (cover < .004) discard; diffuseColor.a *= cover;
        diffuseColor.rgb += uMurk * vec3(.175, .125, .008) * mix(.6, 1., smoothstep(0., .025, -rimAt)) * (1. - .6 * exp(-pow((rimAt + .006) / brim, 2.)) * min(1., .011 / brim));`)
      .replace('#include <normal_fragment_maps>', `
        vec2 wave = deep * (disturbance(vWet.xz, uSteps[0]) + disturbance(vWet.xz, uSteps[1]));
        normal = normalize((viewMatrix * vec4(tilt.x * .8 + wave.x, 1., -tilt.y * .8 + wave.y, 0.)).xyz);
      `)
      // Where it lies flat the mirror shows the room. Only the lip leans far enough to see past that.
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n radiance *= smoothstep(.12, .6, length(tilt));')
      .replace('#include <opaque_fragment>', `
        // The lamps overhead, drawn out along the side of the lip that leans your way. From further off the line is no thicker, only fainter.
        vec4 edge = texture2D(uEdge, vPool); vec2 near = normalize(cameraPosition.xz - vWet.xz); float faces = dot(vec2(edge.g, -edge.b), near), wide = max(.0026, fwidth(rimAt) * .62), gleam = .5 + .5 * sin(vWet.x * 21. + 2. * sin(vWet.z * 15.) + faces * 3.);
        vec3 lamp = directionalLights[0].color * .34 + .08; float at = (rimAt + .0055) / wide, back = (rimAt + .013) / wide;
        outgoingLight += lamp * min(1., .011 / wide) * (1.5 * exp(-at * at) * smoothstep(.45, 1., faces) * smoothstep(.45, .95, gleam) + .25 * exp(-back * back) * smoothstep(.45, 1., -faces) * smoothstep(.55, .1, gleam));
        #include <opaque_fragment>`);
  };
  shine.customProgramCacheKey = () => 'puddle';
  return { puddleStain: stain, puddleShine: shine, puddleDrip: drip, steps: steps.value };
}

/** One puddle, lying on the floor. There are four shapes. */
export function buildPuddle(s, kind) {
  const g = new THREE.Group(), geo = cached(`puddle${kind % KINDS}`, () => { const q = new THREE.PlaneGeometry(SIZE, SIZE), uv = q.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) * 0.998 + 0.001 + (kind % KINDS)) / KINDS); return q; });
  for (const [m, order] of [[s.puddleStain, -2], [s.puddleShine, -1]]) { const p = new THREE.Mesh(geo, m); p.renderOrder = order; p.receiveShadow = true; g.add(p); } g.rotation.x = -PI / 2; return g;
}

// The screen print is on the plastic itself. Both faces can be seen in the floor.
const warning = () => signTexture('wet', 512, 864, (c, w, h) => {
  const ink = '#161821', yellow = '#ffc606';
  c.fillStyle = yellow; c.fillRect(0, 0, w, h);
  c.fillStyle = ink; c.beginPath(); c.roundRect(89, 162, 334, 83, 9); c.fill();
  c.fillStyle = yellow; c.textAlign = 'center'; c.font = `900 72px ${FONT}`; c.fillText('CAUTION', 256, 231, 308);
  c.fillStyle = c.strokeStyle = ink; c.lineCap = c.lineJoin = 'round';
  const line = (n, ...ps) => {
    c.beginPath(); c.lineWidth = n; ps.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke();
  };
  line(17, [256, 277], [415, 554], [97, 554], [256, 277]);
  c.beginPath(); c.arc(244, 378, 18, 0, 2 * PI); c.fill();
  line(30, [243, 412], [275, 471]);
  line(17, [210, 462], [229, 415], [249, 418], [293, 409]);
  line(19, [184, 511], [231, 484], [276, 471], [313, 448], [342, 492]);
  line(8, [260, 500], [236, 512], [271, 511], [251, 528]);
  line(5, [163, 526], [221, 526]); line(5, [290, 526], [352, 526]);
  c.font = `900 105px ${FONT}`; c.fillText('WET', 256, 654);
  c.font = `900 88px ${FONT}`; c.fillText('FLOOR', 256, 735);
});

function aFrame() {
  const p = new THREE.Shape();
  p.moveTo(-0.09, 0); p.lineTo(0.09, 0); p.quadraticCurveTo(0.112, 0, 0.115, -0.026);
  p.lineTo(0.15, -0.528); p.lineTo(0.1, -0.528); p.lineTo(0.1, -0.519);
  p.quadraticCurveTo(0.1, -0.49, 0.075, -0.49); p.lineTo(-0.075, -0.49);
  p.quadraticCurveTo(-0.1, -0.49, -0.1, -0.519); p.lineTo(-0.1, -0.528);
  p.lineTo(-0.15, -0.528); p.lineTo(-0.115, -0.026); p.quadraticCurveTo(-0.112, 0, -0.09, 0);
  const hole = new THREE.Path();
  hole.absarc(-0.047, -0.053, 0.025, PI / 2, PI * 1.5, false);
  hole.absarc(0.047, -0.053, 0.025, -PI / 2, PI / 2, false); hole.closePath();
  p.holes.push(hole);
  const board = new THREE.ExtrudeGeometry(p, { depth: 0.007, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 3, curveSegments: 8 });
  const { position, normal, uv } = board.attributes;
  for (let i = 0; i < uv.count; i++) {
    if (normal.getZ(i) < 0.99) uv.setXY(i, 0.01, 0.01);
    else uv.setXY(i, 0.5 + position.getX(i) / 0.32, 0.99 + position.getY(i) / 0.54);
  }
  const rib = new RoundedBoxGeometry(0.007, 0.41, 0.009, 2, 0.003);
  // The rims and pivot are moulded from bare, unprinted material.
  const pivot = new THREE.CylinderGeometry(0.015, 0.015, 0.065, 20);
  for (const o of [rib, pivot]) o.attributes.uv.array.fill(0.01);
  const face = welded([[board], ...[-1, 1].map(s => [rib, s * 0.126, -0.263, 0.011, 0, 0, s * 0.071])]);
  const parts = [-1, 1].map(s => [face, 0, 0, s * 0.009, -0.27 * s, s === 1 ? 0 : PI]);
  return welded([...parts, ...[-1, 0, 1].map(s => [pivot, 0.067 * s, -0.002, 0, 0, 0, PI / 2])]);
}

export function caution(g, x, z, dir) {
  const a = new THREE.Group(), angle = 0.075 * dir, scale = 0.89;
  a.position.set(x, 0.52 * scale, z); a.rotation.y = angle; a.scale.setScalar(scale); g.add(a);
  fit(a, cached('wet-frame', aFrame), std(0xffffff, 0.34, 0, { map: warning() }));
  fit(a, cached('wet-grips', () => {
    const grip = new RoundedBoxGeometry(0.058, 0.015, 0.027, 1, 0.004), pin = new THREE.CylinderGeometry(0.007, 0.007, 0.21, 16);
    return welded([[pin, 0, -0.002, 0, 0, 0, PI / 2], ...[-1, 1].flatMap(i => [-1, 1].map(j => [grip, i * 0.125, -0.512, j * 0.153]))]);
  }), std(0x36312a, 0.72));
  g.shade.stamp(x, -z, 0.32 * scale, 0.3 * scale, 0.07, 0.17, 0.41);
  for (const i of [-1, 1]) for (const j of [-1, 1]) {
    const dx = 0.125 * i * scale, dz = 0.153 * j * scale;
    g.shade.stamp(x + dx * cos(angle) + dz * sin(angle), -z + dx * sin(angle) - dz * cos(angle), 0.068 * scale, 0.047 * scale, 0.023, 0.036, 0.68);
  }
  return a;
}
