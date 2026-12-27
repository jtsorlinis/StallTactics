// Something wet on the floor. A thin film with a rounded lip, drawn in two goes: the first stains the floor that shows through it, and
// the second lays the shine on top. Its outline is a distance to the edge, worked out once, so it stays sharp however near you stand.
import * as THREE from 'three';
import { cached } from '../core/sdf.js';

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

// p: metres from the middle. The film is `lip` wide from its edge to where it lies flat.
const SHAPE = /* glsl */`
  uniform sampler2D uEdge; uniform float uDrip; varying vec2 vPool;
  vec3 pool(out float cover, out float deep, out vec2 tilt) {
    vec4 e = texture2D(uEdge, vPool); float d = e.r, aa = max(fwidth(d) * .75, 1e-4); cover = 1. - smoothstep(-aa, aa, d); deep = smoothstep(0., .07, -d);
    float t = clamp(-d / .05, 0., 1.); tilt = e.gb * min((1. - t) / sqrt(max(1. - (1. - t) * (1. - t), .02)), 1.6) * step(t, .999);
    vec2 p = (vec2(fract(vPool.x * ${KINDS}.), vPool.y) - .5) * ${SIZE.toFixed(3)} + vec2(.02, -.1); float r = length(p), age = mod(uDrip, 4.3), R = age * .34, w = (r - R) / .028; // now and then another drop
    tilt += p / max(r, .01) * sin(w * 2.4) * exp(-w * w) * exp(-age * 2.3) * .3 * deep; return e.rgb;
  }`;

/** The two coats every puddle in a venue shares. */
export function puddleMaterials(engine) {
  const drip = { value: 0 }, edge = { value: outlines() };
  const stain = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    uniforms: { uEdge: edge, uDrip: drip },
    vertexShader: 'varying vec2 vPool; varying vec3 vAt; void main(){ vPool = uv; vec4 w = modelMatrix * vec4(position, 1.); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `${SHAPE} varying vec3 vAt; void main(){ float cover, deep; vec2 tilt; float d = pool(cover, deep, tilt).r;
      vec3 c = mix(vec3(.98, .92, .7), vec3(.95, .78, .36), deep); c *= 1. - .5 * (1. - smoothstep(.004, .02, abs(d + .013))); // light is bent away from just inside the lip...
      float f = pow(1. - clamp(normalize(cameraPosition - vAt).y, 0., 1.), 2.2); c *= 1. - .62 * f; // what is mirrored isn't seen through
      vec3 damp = vec3(1.) - vec3(.34, .36, .4) * (1. - smoothstep(0., .034, d)) * (1. - cover); gl_FragColor = vec4(mix(damp, c, cover), 1.); }`,
  });
  const shine = engine.reflective(new THREE.MeshStandardMaterial({ color: 0x4d3604, roughness: 0.05, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, blending: THREE.AdditiveBlending, envMapIntensity: 1.2 }), { strength: 1.2, base: 0.1, haze: 0.12, distort: 0.35, power: 2.2, wet: true });
  const mirror = shine.onBeforeCompile;
  shine.onBeforeCompile = (s) => {
    mirror(s); s.uniforms.uEdge = edge; s.uniforms.uDrip = drip;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPool; varying vec3 vWet;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPool = uv; vWet = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWet;\n${SHAPE}`)
      .replace('#include <map_fragment>', 'float cover, deep; vec2 tilt; float rimAt = pool(cover, deep, tilt).r; if (cover < .004) discard; diffuseColor.a *= cover; diffuseColor.rgb *= .35 + .65 * deep;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(tilt.x * .8, 1., -tilt.y * .8, 0.)).xyz);')
      .replace('#include <opaque_fragment>', 'outgoingLight += (diffuseColor.rgb * 2.2 + .16) * reflectedLight.directDiffuse / max(diffuse.g, .001) * diffuse.g * (1. - smoothstep(.003, .014, abs(rimAt + .026))); // ...and gathered into a bright line beyond it\n vec4 edge = texture2D(uEdge, vPool); vec2 near = normalize(cameraPosition.xz - vWet.xz); float fine = fwidth(rimAt), faces = dot(vec2(edge.g, -edge.b), near), gleam = .55 + .45 * sin(vWet.x * 23. + 2. * sin(vWet.z * 17.)); // the lamps overhead, drawn out along the side of the lip that leans your way, and more faintly on the far one\n outgoingLight += (directionalLights[0].color * .34 + .08) * cover * (1.3 * smoothstep(.15, .75, faces) * smoothstep(.12, .75, gleam) * smoothstep(max(.011, fine * 1.5), max(.004, fine * .4), abs(rimAt + max(.017, fine * 1.6))) + .5 * smoothstep(.2, .8, -faces) * smoothstep(max(.009, fine * 1.2), 0., abs(rimAt + max(.03, fine * 2.4))));\n#include <opaque_fragment>');
  };
  shine.customProgramCacheKey = () => 'puddle';
  return { puddleStain: stain, puddleShine: shine, puddleDrip: drip };
}

/** One puddle, lying on the floor. There are four shapes. */
export function buildPuddle(s, kind) {
  const g = new THREE.Group(), geo = cached(`puddle${kind % KINDS}`, () => { const q = new THREE.PlaneGeometry(SIZE, SIZE), uv = q.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) * 0.998 + 0.001 + (kind % KINDS)) / KINDS); return q; });
  for (const [m, order] of [[s.puddleStain, -2], [s.puddleShine, -1]]) { const p = new THREE.Mesh(geo, m); p.renderOrder = order; p.receiveShadow = true; g.add(p); } g.rotation.x = -PI / 2; return g;
}
