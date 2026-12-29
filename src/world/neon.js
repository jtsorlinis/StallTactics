// Light with a shape to it: glass tubes full of gas, bulbs on a string, and what any small lamp throws on the surface close behind it.
import * as THREE from 'three';
import { cached } from '../core/sdf.js';
import { turned } from '../core/forge.js';
import { fewer } from '../core/device.js';
import { ADD, glowTexture, slabs, std } from './kit.js';

const { cos, sin, sqrt, min, max, ceil, PI } = Math, soft = (t) => { t = min(1, max(0, t)); return t * t * (3 - 2 * t); };

const fields = new Map();
/**
 * The light that reaches a flat patch, `w` by `h`, from small lamps close in front of it: which way it comes from, and how strongly. `from` lists them as [across, up, how far off, how bright, which colour].
 * Those of the second colour only leave their strength, in alpha. It fades out before the edge of the patch, so that the patch never shows.
 */
const field = (key, w, h, from, px) => {
  let t = fields.get(key); if (t) return t;
  const W = ceil(w / px), H = ceil(h / px), out = new Uint16Array(W * H * 4), half = THREE.DataUtils.toHalfFloat, rim = min(w, h) * 0.3;
  for (let j = 0, q = 0; j < H; j++) for (let i = 0; i < W; i++, q += 4) {
    const x = ((i + 0.5) / W) * w, y = ((j + 0.5) / H) * h, e = soft(min(x, w - x, y, h - y) / rim); let a = 0, b = 0, c = 0, d = 0;
    if (e) for (const [u, v, z, k, two] of from) { const dx = u - x, dy = v - y, r = dx * dx + dy * dy + z * z, f = k / (r * sqrt(r)); if (two) d += z * f; else { a += dx * f; b += dy * f; c += z * f; } }
    out[q] = half(a * e); out[q + 1] = half(b * e); out[q + 2] = half(c * e); out[q + 3] = half(d * e);
  }
  t = new THREE.DataTexture(out, W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; t.userData.shared = true; fields.set(key, t); return t;
};

/**
 * Lays that light on a wall, in the wall's own colours and catching its every bump. The patch is [left, bottom, right, top] and may run from one wall surface on to the other. With `skin` it's a ceiling at height
 * `over`, made of that, and the patch is [left, nearest the wall, right, furthest]. `lit` is something `emit` can dim.
 */
export function wash(g, c, key, [x0, y0, x1, y1], from, colors, lit, { px = 0.016, skin = null, over = 0 } = {}) {
  const w = x1 - x0, h = y1 - y0, map = field(`${key}${w.toFixed(2)},${h.toFixed(2)}`, w, h, from, px), [one, two = 0] = colors;
  for (const [m, lo, hi] of skin ? [[skin, y0, y1]] : [[c.s.low, 0, c.split], [c.s.high, c.split, c.H]]) {
    const a = max(y0, lo), b = min(y1, hi); if (b - a < 0.02) continue;
    const geo = new THREE.BufferGeometry(), at = (x, y) => (skin ? [x, over - 0.003, y] : [x, y, 0.003]), P = [], U = [], A = [], I = []; // the picture on it goes wherever the wall's own does
    for (const [xa, ya, xb, yb, kx, dx, ky, dy] of slabs([x0, a, x1, b], skin ? null : m.userData.slab)) { const n = P.length / 3; for (const y of [ya, yb]) for (const x of [xa, xb]) { P.push(...at(x, y)); U.push((x - x0) / w, (y - y0) / h); A.push(x * kx + dx, y * ky + dy, kx, ky); } I.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); }
    for (const [k, v, n] of [['position', P, 3], ['uv', U, 2], ['at', A, 4]]) geo.setAttribute(k, new THREE.Float32BufferAttribute(v, n)); geo.setIndex(I);
    const p = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      ...ADD, polygonOffset: true, polygonOffsetFactor: -1,
      uniforms: { tLight: { value: map }, tSkin: { value: m.map }, tBump: { value: m.normalMap }, uPer: { value: m.map.repeat.x }, uOne: { value: new THREE.Color(one) }, uTwo: { value: new THREE.Color(two) }, uSkin: { value: m.color }, uLit: { value: lit.color } },
      vertexShader: 'attribute vec4 at; varying vec2 vUv; varying vec4 vAt; uniform float uPer; void main(){ vUv = uv; vAt = at * vec4(uPer, uPer, 1., 1.); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 vUv; varying vec4 vAt; uniform sampler2D tLight, tSkin, tBump; uniform vec3 uOne, uTwo, uSkin, uLit;
        void main(){ vec4 l = texture2D(tLight, vUv); vec3 n = normalize((texture2D(tBump, vAt.xy).xyz * 2. - 1.) * vec3(vAt.zw, 1.)); gl_FragColor = vec4(texture2D(tSkin, vAt.xy).rgb * uSkin * uLit * (uOne * max(0., dot(n, l.xyz)) + uTwo * l.a * n.z), 1.); }`,
    })); g.add(p); c.noReflect(p);
  }
}

/** Something for `emit` to dim that isn't a material: whatever is lit by it takes its colour from there. */
export const lamp = (c, flicker) => { const lit = { color: new THREE.Color(1, 1, 1), userData: {} }; c.emit(lit, flicker); return lit; };

// ------------------------------------------------------------------- tubes
const R = 0.0132, OFF = 0.05, INK = [0.012, 0.012, 0.014], POST = [0.16, 0.16, 0.17];
/** A line in space with its corners bent rather than broken: each point is [x, y, z, how far back from it the bend starts]. */
const bend = (pts) => pts.flatMap((b, i) => {
  const a = pts[i - 1], c = pts[i + 1], r = b[3]; if (!a || !c || !r) return [b.slice(0, 3)];
  const to = (p) => { const d = [0, 1, 2].map((k) => p[k] - b[k]), l = Math.hypot(...d), s = min(r, l * 0.5) / l; return d.map((v, k) => b[k] + v * s); }, p = to(a), q = to(c);
  return [0, 0.25, 0.5, 0.75, 1].map((t) => [0, 1, 2].map((k) => p[k] * (1 - t) * (1 - t) + 2 * b[k] * t * (1 - t) + q[k] * t * t));
});
/** All of a sign in one piece. `ink` says what colour each part of it is, and its fourth number whether that part glows. */
const glass = (runs) => {
  const pos = [], nor = [], ink = [], idx = [];
  const pipe = (P, r, color, on, N = 8) => {
    P = P.filter((p, i) => !i || Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1], p[2] - P[i - 1][2]) > 1e-5); const V = P.map((p) => new THREE.Vector3(...p)), s = pos.length / 3, side = new THREE.Vector3(), up = new THREE.Vector3(), d = new THREE.Vector3(); let was = null;
    V.forEach((p, i) => {
      d.subVectors(V[min(i + 1, V.length - 1)], V[max(i - 1, 0)]).normalize(); if (!was) side.set(d.y, d.z, d.x).cross(d).normalize(); else side.addScaledVector(d, -side.dot(d)).normalize(); up.crossVectors(d, side); was = d.clone();
      const w = typeof r === 'number' ? r : r[i]; for (let k = 0; k < N; k++) { const a = (k / N) * PI * 2, x = side.clone().multiplyScalar(cos(a)).addScaledVector(up, sin(a)); pos.push(p.x + x.x * w, p.y + x.y * w, p.z + x.z * w); nor.push(x.x, x.y, x.z); ink.push(...color, on); }
      if (i) for (let k = 0; k < N; k++) { const a = s + (i - 1) * N + k, b = s + (i - 1) * N + ((k + 1) % N); idx.push(a, b, a + N, b, b + N, a + N); }
    });
  };
  let last = null;
  for (const [color, strokes] of runs) for (const line of strokes) {
    const c = new THREE.Color(color).toArray(), a = line[0], b = line.at(-1), mid = line.slice(1, -1).map(([x, y, r = 0]) => [x, y, OFF, r]);
    pipe(bend([[a[0], a[1], 0, 0], [a[0], a[1], OFF, 0.02], ...mid, [b[0], b[1], OFF, 0.02], [b[0], b[1], 0, 0]]), R, c, 1);
    for (const [x, y] of [a, b]) pipe([[x, y, 0], [x, y, 0.02], [x, y, 0.026], [x, y, 0.028]], [R + 0.0033, R + 0.0033, R + 0.0018, R * 0.9], INK, 0); // a rubber boot over each end, where the wire goes in
    for (let i = 0; i + 1 < line.length; i++) { const [p, q] = [line[i], line[i + 1]], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > 0.1) for (const t of l > 0.4 ? [0.3, 0.72] : [0.5]) pipe([[p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, 0], [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, OFF - R]], 0.0032, POST, 0, 5); }
    if (last) { const s = -0.012 - Math.hypot(a[0] - last[0], a[1] - last[1]) * 0.1; pipe(bend([[last[0], last[1], 0.008, 0], [(last[0] + a[0]) / 2, (last[1] + a[1]) / 2 + s, 0.008, 0.2], [a[0], a[1], 0.008, 0]]), 0.0028, INK, 0, 5); }
    last = b;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('ink', new THREE.Float32BufferAttribute(ink, 4)); g.setIndex(idx); return g;
};
/** Gas glows all the way through, so a tube is brightest down the middle, where there is most of it, and shows its colour at the sides. */
const GAS = {
  vertexShader: 'attribute vec4 ink; varying vec4 vInk; varying vec3 vN, vV; void main(){ vInk = ink; vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }',
  fragmentShader: `varying vec4 vInk; varying vec3 vN, vV; uniform vec3 uLit;
    void main(){ float f = clamp(dot(normalize(vN), normalize(vV)), 0., 1.), k = smoothstep(.7, 1., f); vec3 c = clamp(vInk.rgb, 0., 1.);
      vec3 gas = mix(c * 2.8, mix(c, vec3(1.), .35) * 4.2, k) * uLit + (.03 + .05 * f) * (1. - uLit.g); gl_FragColor = vInk.a > .5 ? vec4(gas, 0.) : vec4(c * (.35 + .65 * f), 1.); }`,
};
/** A sign made of bent glass tube, standing off the wall. `runs` are [colour, strokes], a stroke being a line of [x, y, how much its corner is rounded], in metres from the middle of the sign. The first two colours light the wall. */
export function neon(g, c, key, runs, x, y, { flicker = false, k = 0.075, reach = 0.42 } = {}) {
  const lit = lamp(c, flicker), m = new THREE.Mesh(cached(`neon${key}`, () => glass(runs)), new THREE.ShaderMaterial({ ...GAS, uniforms: { uLit: { value: lit.color } } })); m.position.set(x, y, 0); g.add(m);
  const all = runs.flatMap((r) => r[1].flat()), [l, r, b, t] = [min(...all.map((p) => p[0])), max(...all.map((p) => p[0])), min(...all.map((p) => p[1])), max(...all.map((p) => p[1]))], low = b - reach, left = l - reach, from = [];
  runs.forEach(([, strokes], two) => { for (const s of strokes) for (let i = 0; i + 1 < s.length; i++) { const [p, q] = [s[i], s[i + 1]], len = Math.hypot(q[0] - p[0], q[1] - p[1]), n = max(1, Math.round(len / 0.022)); for (let j = 0; j < n; j++) { const f = (j + 0.5) / n; from.push([p[0] + (q[0] - p[0]) * f - left, p[1] + (q[1] - p[1]) * f - low, OFF, len / n, two === 1]); } } });
  wash(g, c, `neon${key}`, [x + left, y + low, x + r + reach, y + t + reach], from, runs.slice(0, 2).map(([color]) => new THREE.Color(color).multiplyScalar(k)), lit); return lit;
}

const arc = (cx, cy, rx, ry, a, b, n = 12) => Array.from({ length: n + 1 }, (_, i) => { const t = ((a + ((b - a) * i) / n) * PI) / 180; return [cx + cos(t) * rx, cy + sin(t) * ry]; });
/** Capitals a glass bender would make, one line thick and one unit high: [how wide, its strokes]. */
const LETTERS = {
  A: [0.62, [[[0, 0], [0.31, 1, 0.1], [0.62, 0]], [[0.15, 0.34], [0.47, 0.34]]]], C: [0.6, [arc(0.34, 0.5, 0.34, 0.5, 48, 312, 18)]], L: [0.48, [[[0, 1], [0, 0, 0.12], [0.48, 0]]]],
  S: [0.54, [[...arc(0.27, 0.75, 0.25, 0.25, 24, 270, 14), ...arc(0.27, 0.25, 0.27, 0.25, 90, -154, 14).slice(1)]]], T: [0.6, [[[0, 1], [0.6, 1]], [[0.3, 0.9], [0.3, 0]]]],
};
/** Some words in those, `high` metres tall, about their middle. */
export const lettering = (text, high) => {
  const out = []; let x = 0; for (const ch of text) { const L = LETTERS[ch]; if (!L) { x += 0.42; continue; } for (const s of L[1]) out.push(s.map(([a, b, r]) => [(a + x) * high, (b - 0.5) * high, (r ?? 0) * high])); x += L[0] + 0.2; }
  const half = ((x - 0.2) * high) / 2; return out.map((s) => s.map(([a, b, r]) => [a - half, b, r]));
};
/** A pint with a handle: [the glass, what's in it, the head]. */
export const pint = (h) => [[[[-0.3, 0.6], [-0.27, 0, 0.09], [0.27, 0, 0.09], [0.3, 0.6]], [[0.31, 0.5], ...arc(0.33, 0.33, 0.21, 0.19, 78, -78, 10), [0.29, 0.13]]], [[[-0.14, 0.13], [-0.15, 0.5]], [[0, 0.13], [0, 0.5]], [[0.14, 0.13], [0.15, 0.5]]], [[[-0.33, 0.66], ...arc(-0.25, 0.78, 0.13, 0.12, 222, 70, 9), ...arc(-0.02, 0.86, 0.16, 0.14, 158, 24, 9), ...arc(0.22, 0.79, 0.14, 0.13, 110, -48, 9), [0.31, 0.665]]]].map((run) => run.map((s) => s.map(([a, b, r = 0]) => [a * h, (b - 0.47) * h, r * h])));

/** The light a sign lit from inside lets out round its edges, on the wall it hangs on. */
export function leak(g, c, key, x, y, w, h, color, k, { reach = 0.4, down = reach, lit = lamp(c) } = {}) {
  const from = [], n = Math.round((w + h) / 0.03), W = w + reach * 2, H = h + reach + down; for (let i = 0; i < n; i++) { const t = ((i + 0.5) / n) * (w + h), [a, b] = t < w ? [t - w / 2, -h / 2] : [w / 2, t - w - h / 2]; for (const s of [-1, 1]) from.push([a * s + W / 2, b * s + down + h / 2, 0.045, (w + h) / n]); }
  wash(g, c, key, [x - W / 2, y - h / 2 - down, x + W / 2, y + h / 2 + reach], from, [new THREE.Color(color).multiplyScalar(k)], lit);
}

// ------------------------------------------------------------------- bulbs
/** Little bulbs on a string, hung just under a ceiling `over` them: each in its holder, with a glow of its own and a warm patch above it. `at` is where the wire holds each. */
export function festoon(g, c, at, { color = 0xffa040, skin, over }) {
  const lit = lamp(c), o = new THREE.Matrix4(), put = (geo, mat) => { const m = new THREE.InstancedMesh(geo, mat, at.length); at.forEach((p, i) => m.setMatrixAt(i, o.makeTranslation(...p))); m.computeBoundingSphere(); m.castShadow = false; g.add(m); return m; }, uLit = { value: lit.color }, uC = { value: new THREE.Color(color) };
  put(cached('festoon-cap', () => turned([[0, -0.034], [0.0135, -0.034, 0.002], [0.0145, -0.01, 0.003], [0.009, 0.004, 0.004], [0, 0.006]], { around: 12 })), std(0x0e0d0c, 0.6));
  put(cached('festoon-bulb', () => new THREE.LatheGeometry(Array.from({ length: 21 }, (_, i) => { const a = (i / 10 - 1) * (Math.PI / 2), u = (i - 10) / 10; return i < 10 ? new THREE.Vector2(0.0285 * Math.cos(a), -0.075 + 0.029 * Math.sin(a)) : new THREE.Vector2(0.0125 + 0.008 * (1 + Math.cos(Math.PI * u)), -0.075 + 0.043 * u); }), fewer(24))), new THREE.ShaderMaterial({
    uniforms: { uLit, uC }, vertexShader: 'varying vec3 vN, vV; void main(){ vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'varying vec3 vN, vV; uniform vec3 uLit, uC; void main(){ float f = clamp(dot(normalize(vN), normalize(vV)), 0., 1.); gl_FragColor = vec4(mix(uC * 1.7, mix(uC, vec3(1., .9, .62), .55) * 4.4, smoothstep(.5, 1., f)) * uLit + .02, 0.); }',
  }));
  c.noReflect(put(cached('festoon-glow', () => new THREE.PlaneGeometry(1, 1)), new THREE.ShaderMaterial({
    ...ADD, uniforms: { uLit, uC, tGlow: { value: glowTexture() } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; vec4 p = modelViewMatrix * instanceMatrix * vec4(0., -.072, 0., 1.); p.xy += position.xy * .4; p.z += .05; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'varying vec2 vUv; uniform sampler2D tGlow; uniform vec3 uLit, uC; void main(){ float a = texture2D(tGlow, vUv).a; gl_FragColor = vec4(uC * uLit * (.5 * a * a), 1.); }',
  })));
  const z = at[0][2], l = c.left + 0.01, r = c.right - 0.01; wash(g, c, `festoon${at.length}`, [l, z - 0.7, r, z + 0.7], at.map(([x, y]) => [x - l, 0.7, over - y + 0.07, 1]), [new THREE.Color(color).multiplyScalar(0.075)], lit, { px: 0.05, skin, over });
}
