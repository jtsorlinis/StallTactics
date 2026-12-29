// Cigar smoke, in two parts. A thread climbs straight off the lit end, starts to waver, and frays as it is drawn away to one side. There it spreads into a bank that hangs over
// the next two places: three sheets, one behind another, with whoever is standing in it between them. Each is a slice through the same slow, turning air, and is carried along by it from
// one frame to the next, which is what draws smoke out into wisps and rolls them up. Whoever walks through one shoves it aside and drags some of it after him, and it closes behind him.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { field } from '../core/textures.js';
import { drop, OVER } from './kit.js';
import { BACK, SLOT } from './row.js';

const { smoothstep } = THREE.MathUtils; // the number comes first in this one, then where it starts and ends
const N = 54, EVERY = 0.05, LIFE = (N - 1) * EVERY; // the thread: how many points there are to it, how many seconds from one to the next, and how old it gets
const TALL = 2.3, LOW = -1.0, SHEETS = [[0.44, 1.0], [1.42, 0.62], [1.58, 0.5]]; // how high the bank's sheets are and where they start, from the height they hang at. Then how far each is from the wall, and how thick. The near ones hang further out than anyone's ponytail or rucksack reaches
const BEHIND = 0.7; // how far the sheets go on behind the man with the cigar. There's no smoke there but what he blows, and from the side his mouth is seen a good way back from where it hangs
const CELLS = new THREE.Vector2(352, 256); // about a centimetre each

let noise = null, air = null;
/** Lumps in red, two slow swirls in green and blue, and the fine stuff in alpha. Repeats at its edges. */
const smokeNoise = () => {
  if (noise) return noise; const N = 128, d = new Uint8Array(N * N * 4), a = field(5, 4), b = field(3, 2), c = field(3, 2), e = field(12, 3), billow = (v) => 1 - Math.abs(2 * v - 1) ** 0.8;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N, v = y / N, i = (y * N + x) * 4; d[i] = 255 * (0.55 * a(u * 5, v * 5, 3) + 0.45 * billow(a(u * 5 + 2.5, v * 5 + 1.5, 11))); d[i + 1] = 255 * b(u * 3, v * 3, 21); d[i + 2] = 255 * c(u * 3, v * 3, 33); d[i + 3] = 255 * e(u * 12, v * 12, 47); }
  noise = new THREE.DataTexture(d, N, N); noise.wrapS = noise.wrapT = THREE.RepeatWrapping; noise.magFilter = THREE.LinearFilter; noise.minFilter = THREE.LinearMipmapLinearFilter; noise.generateMipmaps = true; noise.needsUpdate = true; return noise;
};
/** Which way the air is going: two patterns of eddies of all sizes that never bunch it up or thin it out anywhere, and repeat at their edges. They're added up from whole waves, so there's no grid to them. */
const eddies = () => {
  if (air) return air; const N = 64, v = new Float32Array(N * N * 4), sine = Float32Array.from({ length: N }, (_, i) => Math.sin((i / N) * 2 * Math.PI)); let h = 5; const dice = () => { h = (Math.imul(h, 1103515245) + 12345) & 0x7fffffff; return h / 0x7fffffff; };
  for (let c = 0; c < 4; c += 2) for (let p = 0; p <= 6; p++) for (let q = p ? -6 : 1; q <= 6; q++) {
    const k = Math.hypot(p, q); if (k < 1.5 || k > 6.2) continue; const s = Math.floor(dice() * N), much = k ** -1.35 * (0.5 + dice());
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const w = sine[(p * x + q * y + s + N * 6) % N] * much, i = (y * N + x) * 4 + c; v[i] += (w * q) / k; v[i + 1] -= (w * p) / k; }
  }
  let sum = 0; for (const a of v) sum += a * a; const even = 1 / Math.sqrt(sum / v.length);
  air = new THREE.DataTexture(Uint16Array.from(v, (a) => THREE.DataUtils.toHalfFloat(a * even)), N, N, THREE.RGBAFormat, THREE.HalfFloatType); air.wrapS = air.wrapT = THREE.RepeatWrapping; air.magFilter = air.minFilter = THREE.LinearFilter; air.needsUpdate = true; return air;
};

const FLAT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
// One step of it. Each channel is a sheet: look back along the way the air has come, take what was there, and let it go slowly over to how thick the smoke ought to be here.
const CARRY = /* glsl */`
  uniform sampler2D uWas, uNoise, uAir; uniform float uT, uDt, uLong, uEnd, uNear, uTip, uFresh; uniform vec2 uCells; uniform vec3 uAt, uAside; uniform vec4 uMen[4], uPuff; varying vec2 vUv;
  vec4 was(vec2 uv) { // sharper than the card's own filter, which sixty times a second would soon blur everything away
    vec2 s = uv * uCells - 0.5, i = floor(s), f = s - i, a = f * (-0.5 + f * (1.0 - 0.5 * f)), b = 1.0 + f * f * (1.5 * f - 2.5), c = f * (0.5 + f * (2.0 - 1.5 * f)), d = f * f * (0.5 * f - 0.5), m = b + c;
    vec2 p = (i - 0.5) / uCells, q = (i + 0.5 + c / m) / uCells, r = (i + 2.5) / uCells;
    vec4 o = texture2D(uWas, q) * m.x * m.y + texture2D(uWas, vec2(q.x, p.y)) * m.x * a.y + texture2D(uWas, vec2(p.x, q.y)) * a.x * m.y + texture2D(uWas, vec2(r.x, q.y)) * d.x * m.y + texture2D(uWas, vec2(q.x, r.y)) * m.x * d.y;
    return o / (m.x * m.y + m.x * a.y + a.x * m.y + d.x * m.y + m.x * d.y);
  }
  float along(float x) { return (x + 0.2) / uNear - 0.2; } // where that would be with the places as far apart as they mostly are. In a tighter row it all comes to an end sooner, or it'd hang over the gaps and not the places
  vec2 wind(vec2 p, float k) {
    float far = smoothstep(0.2, 1.7, along(p.x)); vec2 t = k * vec2(3.7, 1.9);
    vec2 a = texture2D(uAir, p * 0.3 + t + uT * vec2(-0.012, 0.006)).rg, b = texture2D(uAir, vec2(p.y, -p.x) * 0.62 + t.yx + uT * vec2(0.011, -0.016)).ba, c = texture2D(uAir, vec2(-p.y, p.x) * 1.35 - t + uT * vec2(0.03, 0.021)).rg;
    return vec2(mix(0.15, 0.02, far), mix(0.045, 0.0, far)) + 0.085 * a + 0.07 * vec2(-b.y, b.x) + 0.05 * vec2(c.y, -c.x);
  }
  float goal(vec2 p, float k, out float env) { // it widens as it leaves the cigar, and has come to an end before the third place along
    float x = along(p.x) - (0.2 * uEnd - 0.228) /* 0.3 with two places to cover, and nearer to him with only the one */, far = smoothstep(0.0, 1.15, x), mid = uTip + 0.12 + 0.05 * far, off = (p.y - mid) / mix(0.09, 0.62, sqrt(far));
    env = exp(-off * off * 1.5) * smoothstep(-0.06, 0.24, x) * (1.0 - smoothstep(uEnd - 1.3, uEnd - 0.72, x)) * smoothstep(-0.95, -0.55, p.y) * (1.0 - smoothstep(0.22, 0.78, p.y));
    vec2 f = p + vec2(-0.1, -0.03) * uT + k * vec2(3.1, 1.7); float n = texture2D(uNoise, f * 0.37).r * 0.74 + texture2D(uNoise, f * 1.1 + 0.3).r * 0.26;
    return env * (0.05 + 2.3 * smoothstep(0.39, 0.65, n));
  }
  float breath(vec2 p) { vec2 q = p - uPuff.xy; float w = 0.05 + 0.27 * max(q.x, 0.0); return uPuff.w * exp(-q.y * q.y / (w * w)) * smoothstep(-0.05, 0.04, q.x) * (1.0 - smoothstep(uPuff.z - 0.3, uPuff.z, q.x)); } // a lungful, blown along the row. uPuff: where his mouth is, how far it has got, and how hard
  float sheet(vec2 p, float z, float k, vec3 which) {
    vec2 v = wind(p, k); float room = 1.0, puff = breath(p) * which.z; v.x += 1.5 * puff;
    for (int i = 0; i < 4; i++) { // whoever is coming through: x, how far from the wall, how fast along the row, and how fast he's going at all
      float off = abs(uMen[i].y - z), by = p.x + dot(uAside, which) - uMen[i].x, near = (1.0 - smoothstep(0.2, 0.62, off)) * smoothstep(1.0, 0.62, p.y);
      v.x += near * (uMen[i].z * exp(-by * by * 7.0) + mix(-2.6, 4.2, smoothstep(-0.24, 0.1, uMen[i].y - z)) * min(uMen[i].w, 1.6) * by * exp(-by * by * 9.0)); // aside as he comes, and in again behind him
      room *= 1.0 - (1.0 - smoothstep(0.12, 0.38, off)) * smoothstep(0.98, 0.72, p.y) * exp(-by * by * by * by * 260.0);
    }
    float env, want = goal(p, k, env), d = uFresh > 0.5 ? want : max(0.0, dot(was(vUv - v * uDt / vec2(uLong + ${BEHIND.toFixed(1)}, ${TALL.toFixed(1)})), vec4(which, 0.0)));
    float rag = texture2D(uNoise, p * vec2(0.5, 0.62) + k * vec2(1.3, 2.9) + uT * vec2(-0.021, 0.013)).r - 0.5; // or where it stops would be a ruled line
    float gone = max(max(smoothstep(0.4, 0.86, p.y + 0.55 * rag), smoothstep(0.74, 0.92, p.y)), max(smoothstep(uEnd - 1.0, uEnd - 0.34, along(p.x) + 1.5 * rag), smoothstep(uEnd - 0.4, uEnd - 0.14, along(p.x)))); // it thins out before it gets to the numbers, or to the third place along
    want = max(want, puff * (1.0 + 1.7 * smoothstep(0.36, 0.62, texture2D(uNoise, (p - vec2(uT * 0.55, 0.0)) * 0.95 + k).r)));
    return mix(d, want, 1.0 - exp(-uDt * (mix(1.7, 0.34, smoothstep(0.0, 0.35, env)) + 5.0 * gone + 8.0 * puff))) * room;
  }
  void main() { vec2 p = vUv * vec2(uLong + ${BEHIND.toFixed(1)}, ${TALL.toFixed(1)}) + vec2(-${BEHIND.toFixed(1)}, ${LOW.toFixed(1)}); gl_FragColor = vec4(sheet(p, uAt.x, 0.0, vec3(1.0, 0.0, 0.0)), sheet(p, uAt.y, 0.37, vec3(0.0, 1.0, 0.0)), sheet(p, uAt.z, 0.71, vec3(0.0, 0.0, 1.0)), 1.0); }`;
// How much of the light from the ceiling gets down through what hangs above, and which way each billow faces: bright along the top, dark underneath, or it would be a grey smudge.
const SHADE = /* glsl */`
  uniform sampler2D uWas; uniform float uLong; varying vec2 vUv;
  void main() { vec3 all = vec3(0.0); vec2 q = vUv; float h = 0.018; for (int i = 0; i < 7; i++) { q += vec2(-0.22 * h / (uLong + ${BEHIND.toFixed(1)}), h / ${TALL.toFixed(1)}); all += texture2D(uWas, q).rgb * h; h *= 1.5; }
    vec3 gx = vec3(0.0), gy = vec3(0.0); for (int i = 1; i <= 3; i++) { float r = 0.028 * float(i); vec2 e = vec2(r / (uLong + ${BEHIND.toFixed(1)}), 0.0), f = vec2(0.0, r / ${TALL.toFixed(1)}); gx += (texture2D(uWas, vUv + e).rgb - texture2D(uWas, vUv - e).rgb) / r; gy += (texture2D(uWas, vUv + f).rgb - texture2D(uWas, vUv - f).rgb) / r; }
    gx *= -0.024; gy *= -0.024; vec3 lit = (0.3 * gx + 0.82 * gy + 0.48) / sqrt(1.0 + gx * gx + gy * gy);
    gl_FragColor = vec4(exp(-all * 2.6) * smoothstep(-0.25, 1.0, lit), 1.0); }`;

/** The air over two places, moved on a step at a time by the graphics card. There are as many as there have ever been smokers in one room, and they're used again. */
class Bank {
  static idle = []; static gear = null;
  static tools() {
    return (Bank.gear ??= {
      carry: new THREE.ShaderMaterial({ uniforms: { uWas: { value: null }, uNoise: { value: smokeNoise() }, uAir: { value: eddies() }, uT: { value: 0 }, uDt: { value: 0 }, uLong: { value: 1 }, uEnd: { value: 1 }, uNear: { value: 1 }, uTip: { value: 0 }, uFresh: { value: 0 }, uCells: { value: CELLS }, uAt: { value: new THREE.Vector3(...SHEETS.map((s) => s[0])) }, uAside: { value: null }, uMen: { value: null }, uPuff: { value: null } }, vertexShader: FLAT, fragmentShader: CARRY, blending: THREE.NoBlending, depthTest: false, depthWrite: false }),
      shade: new THREE.ShaderMaterial({ uniforms: { uWas: { value: null }, uLong: { value: 1 } }, vertexShader: FLAT, fragmentShader: SHADE, blending: THREE.NoBlending, depthTest: false, depthWrite: false }), quad: new FullScreenQuad(),
    });
  }
  constructor() {
    const sheet = (k) => new THREE.WebGLRenderTarget(CELLS.x * k, CELLS.y * k, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.now = sheet(1); this.next = sheet(1); this.light = sheet(0.5); this.smoke = { value: this.now.texture }; this.lit = { value: this.light.texture };
  }
  pass(r, m, to) { const { quad } = Bank.tools(), was = r.getRenderTarget(); quad.material = m; r.setRenderTarget(to); quad.render(r); r.setRenderTarget(was); }
  step(r, dt, look, fresh = false) {
    const { carry, shade } = Bank.tools(), u = carry.uniforms; u.uWas.value = this.now.texture; u.uDt.value = dt; u.uFresh.value = fresh ? 1 : 0; for (const k of ['uT', 'uLong', 'uEnd', 'uNear', 'uTip', 'uMen', 'uPuff', 'uAside']) u[k].value = look[k].value;
    this.pass(r, carry, this.next); [this.now, this.next] = [this.next, this.now]; this.smoke.value = this.now.texture;
    shade.uniforms.uWas.value = this.now.texture; shade.uniforms.uLong.value = look.uLong.value; this.pass(r, shade, this.light);
  }
}
/** Has the shaders behind it made while there's a loading screen up, side by side with the rest. */
export function readySmoke(renderer) {
  const { carry, shade, quad } = Bank.tools(), b = new Bank(), none = new THREE.OrthographicCamera(); Bank.idle.push(b); renderer.setRenderTarget(b.next);
  for (const m of [carry, shade]) { const q = new THREE.Mesh(quad._mesh.geometry, m); renderer.compile(q, none); } renderer.setRenderTarget(null);
}

// From across the room it has to be plain which places are in it. From close to, that much haze would grey out the whole picture.
const VEIL_V = `uniform float uDir, uLong; varying vec2 vUv, vAt; varying float vAway; void main(){ vAt = position.xy; vUv = vec2((position.x * uDir + ${BEHIND.toFixed(1)}) / (uLong + ${BEHIND.toFixed(1)}), (position.y - ${LOW.toFixed(1)}) / ${TALL.toFixed(1)}); vec4 p = modelViewMatrix * vec4(position, 1.0); vAway = smoothstep(4.5, 7.5, -p.z); gl_Position = projectionMatrix * p; }`;
const VEIL_F = /* glsl */`
  uniform sampler2D uSmoke, uLit; uniform vec2 uCells; uniform vec3 uWhich, uTint, uDark; uniform float uPower, uThick; uniform vec3 uFace; varying vec2 vUv, vAt; varying float vAway;
  vec3 smooth_(vec2 uv) { // no creases between its cells, which would show from close to
    vec2 p = uv * uCells - 0.5, i = floor(p), f = p - i, g = 1.0 - f, a = g * g * g, b = 4.0 - 6.0 * f * f + 3.0 * f * f * f, c = 4.0 - 6.0 * g * g + 3.0 * g * g * g, d = f * f * f, l = a + b, r = c + d; vec2 P = (i - 0.5 + b / l) / uCells, Q = (i + 1.5 + d / r) / uCells;
    return (texture2D(uSmoke, P).rgb * l.x * l.y + texture2D(uSmoke, vec2(Q.x, P.y)).rgb * r.x * l.y + texture2D(uSmoke, vec2(P.x, Q.y)).rgb * l.x * r.y + texture2D(uSmoke, Q).rgb * r.x * r.y) / 36.0;
  }
  void main() {
    float d = dot(smooth_(vUv), uWhich), light = dot(texture2D(uLit, vUv).rgb, uWhich); d *= uThick * mix(0.8, uWhich.x > 0.5 ? 1.75 : 1.15, vAway) * mix(0.45, 1.0, smoothstep(0.1, 0.75, d)); vec2 f = (vAt - uFace.xy) * vec2(1.0, 0.88); f.y -= clamp(f.y, -1.1, 0.0); d *= 1.0 - uFace.z * (1.0 - smoothstep(0.2, 0.52, length(f))); d *= smoothstep(0.0, 0.05, min(vUv.x, 1.0 - vUv.x)); if (d < 0.003) discard; // it never hides his face, or lies on the rest of him in patches like a stain
    gl_FragColor = vec4(mix(uDark, uTint, uWhich.x > 0.5 ? light : 0.45 + 0.55 * light) * uPower, // no dark smears across anyone's face
      min(0.9, 1.0 - exp(-d)));
  }`;
const THREAD_V = /* glsl */`
  attribute vec3 way, bit; varying vec3 vB;
  void main() { // a ribbon that always turns its flat side to you. way: along it, as long as it may be wide there. bit: which edge, how old it is, and how much smoke there is to it. Folded so tight that it has far less room than it would take up, it's gone
    vec4 p = modelViewMatrix * vec4(position, 1.0); vec3 w = (modelViewMatrix * vec4(way, 0.0)).xyz; float want = (0.009 + 0.04 * pow(bit.y, 1.2)) * (1.9 - 0.9 * bit.z) * mix(1.0, 1.9, smoothstep(4.5, 7.5, -p.z)) /* from across the room it has to be drawn a little broader than it is */, may = length(way); p.xy += normalize(vec2(-w.y, w.x) + vec2(1e-5, 0.0)) * bit.x * min(want, may); vB = vec3(bit.xy, bit.z * smoothstep(0.3, 0.95, may / want)); gl_Position = projectionMatrix * p;
  }`;
const THREAD_F = /* glsl */`
  uniform float uT, uPower; uniform vec3 uTint; varying vec3 vB;
  void main() {
    float a = vB.y, s = a * 9.0 - uT * ${(9 / LIFE).toFixed(3)}, w = mix(0.42, 0.13, smoothstep(0.0, 0.5, a)), part = smoothstep(0.12, 0.7, a) * 0.62, d = 0.0; // one strand to begin with, which comes apart into three
    for (int i = -1; i <= 1; i++) { float k = float(i), u = (vB.x - part * (k + 0.45 * sin(s * (1.0 + 0.23 * k) + k * 2.1))) / (w * (1.0 + 0.5 * k * k)); d += exp(-u * u) * (i == 0 ? 1.0 : 0.62 * part); }
    d *= (1. - smoothstep(0.72, 1.0, abs(vB.x))) * smoothstep(0.0, 0.03, a) * pow(max(1.0 - a, 0.0), 1.25) * mix(0.85, 0.6, a) * vB.z; gl_FragColor = vec4(uTint * mix(vec3(0.82, 0.88, 1.0), vec3(0.9), smoothstep(0.0, 0.5, a)) * uPower, clamp(d, 0.0, 1.0));
  }`;

/**
 * The thread off the end of it. Each point keeps where and when it left; how far it has got since follows from its age, so it can be drawn from any moment. As much smoke leaves the
 * cigar at one moment as at the next. So where he moved his hand it's drawn out thin, or it would trace the way his hand went like a pen.
 */
function thread(tip, dir, common) {
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(N * 6), way = new Float32Array(N * 6), bit = new Float32Array(N * 6), idx = [], from = [], at = Array.from({ length: N + 1 }, () => new THREE.Vector3()), m = new THREE.Vector3(), was = new THREE.Vector3(), room = new Float32Array(N); let t = 40 + Math.random() * 40, speed = 0;
  for (let i = 0; i < N; i++) { bit.set([-1, i / (N - 1), 1, 1, i / (N - 1), 1], i * 6); if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('way', new THREE.BufferAttribute(way, 3)); geo.setAttribute('bit', new THREE.BufferAttribute(bit, 3)); geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: common, vertexShader: THREAD_V, fragmentShader: THREAD_F, ...OVER, side: THREE.DoubleSide })); mesh.renderOrder = 5; mesh.frustumCulled = false;
  const went = (o, q, a) => { // straight up at first, slowing, then away with the air in the room. What makes it waver is caught in it and grows, and pushes it to either side of the way it's going: so it bends one way and the other, but never doubles back
    const e = Math.exp(-a / 0.8), f = Math.exp(-a / 0.95), u = dir * 0.17 * (1 - e), v = 0.379 * f, g = q.t + 0.35 * Math.sin(q.t * 0.7), k = smoothstep(a, 0.15, 1.7), side = (k * (0.032 * Math.sin(g * 4.6) + 0.007 * Math.sin(g * 8.3 + 1))) / Math.hypot(u, v);
    return o.set(q.x + dir * 0.17 * (a - 0.8 * (1 - e)) - v * side, q.y + 0.36 * (1 - f) + u * side, q.z + k * 0.03 * Math.sin(g * 3.7 + 1.3));
  };
  return { mesh, update(dt) {
    t += dt; tip.updateWorldMatrix(true, false); tip.localToWorld(m.set(0, 0.055, 0)); if (!from.length) { was.copy(m); for (let i = 0; i < N; i++) from.push({ x: m.x, y: m.y, z: m.z, t: t - i * EVERY, k: 1 }); }
    if (dt > 0) { speed += (m.distanceTo(was) / dt - speed) * Math.min(1, dt * 16); was.copy(m); } const now = 1 / (1 + (speed / 0.22) ** 2); // how thick it is as it leaves, 1 with his hand held still
    while (t - from[0].t > EVERY) { const f = from[0], k = Math.min(1, EVERY / (t - f.t)); from.unshift({ x: f.x + (m.x - f.x) * k, y: f.y + (m.y - f.y) * k, z: f.z + (m.z - f.z) * k, t: f.t + EVERY, k: now }); from.length = N; }
    went(at[0], { x: m.x, y: m.y, z: m.z, t }, 0); for (let i = 0; i < N; i++) went(at[i + 1], from[i], t - from[i].t);
    for (let pass = 0; pass < 5; pass++) for (let i = 2; i < N; i++) { const a = Math.min(1, Math.max(0, (t - from[i - 1].t - 0.08) / 0.5)), o = at[i], p = at[i - 1], q = at[i + 1], k = 0.5 * a; o.x += ((p.x + q.x) / 2 - o.x) * k; o.y += ((p.y + q.y) / 2 - o.y) * k; o.z += ((p.z + q.z) / 2 - o.z) * k; } // the air rounds its corners off
    // Where it turns on itself it can be no wider than the bend, or its edges would cross: like a sheet there, seen from the side
    for (let i = 0; i < N; i++) { const p = at[i], a = at[Math.max(0, i - 1)], b = at[i + 1], x = p.x - a.x, y = p.y - a.y, u = b.x - p.x, v = b.y - p.y; room[i] = i ? Math.min(0.2, (0.45 * (Math.hypot(x, y) + Math.hypot(u, v))) / (Math.abs(Math.atan2(x * v - y * u, x * u + y * v)) + 1e-3)) : 0.2; }
    const tight = (i) => Math.min(room[Math.max(0, i - 1)], room[Math.min(N - 1, i)], room[Math.min(N - 1, i + 1)]);
    // A scrap from when he held his hand still for a moment, with next to nothing before it or after it, is lost in the air as it gets older
    const much = (i) => (i > 0 ? from[Math.min(N - 1, i) - 1].k : now), about = (i) => { let s = 0; for (let j = -10; j <= 10; j++) s += much(i + j); return smoothstep(s / 21, 0.5, 0.85); };
    for (let i = 0; i < N; i++) { const p = at[i], a = at[Math.max(0, i - 1)], b = at[Math.min(N, i + 1)], l = Math.max(0.002, (tight(Math.max(0, i - 1)) + tight(i) * 2 + tight(i + 1)) / 4) / (b.distanceTo(a) + 1e-6), age = i ? Math.min(1, (t - from[i - 1].t) / LIFE) : 0, k = much(i) * (1 + (about(i) - 1) * smoothstep(age, 0.22, 0.5)); for (let e = 0; e < 2; e++) { const j = i * 6 + e * 3; pos[j] = p.x; pos[j + 1] = p.y; pos[j + 2] = p.z; way[j] = (b.x - a.x) * l; way[j + 1] = (b.y - a.y) * l; way[j + 2] = (b.z - a.z) * l; bit[j + 1] = age; bit[j + 2] = k; } }
    for (const n of ['position', 'way', 'bit']) geo.attributes[n].needsUpdate = true;
  }, dispose() { geo.dispose(); drop(mesh.material); } };
}

/**
 * Smoke from the cigar whose lit end is `tip`, held by the man at `x`, drifting over as many as `places`, each `slot` wide, on one side of him. It takes its colour from the lamps in `scene`.
 * An upright screen looks straight at `mid` on the wall, and towards either end it sees what hangs out in the room half a place further along than it is. There each sheet is brought in by that much.
 */
export function buildSmoke(x, dir, slot, places, mid, tip, scene, renderer) {
  const g = new THREE.Group(), long = slot * (places + 0.75), wake = new WeakMap(), bank = Bank.idle.pop() ?? new Bank(), uT = { value: Math.random() * 60 }, uPower = { value: 1 }, uMen = { value: Array.from({ length: 4 }, () => new THREE.Vector4(99, 99, 0, 0)) }, uTip = { value: 0 }, uLong = { value: long }, geo = new THREE.PlaneGeometry(long + BEHIND, TALL).translate((dir * (long - BEHIND)) / 2, LOW + TALL / 2, 0); g.position.set(x + dir * 0.2, 1.2, 0);
  const tint = new THREE.Color(0, 0, 0), lamp = new THREE.Color(); for (const l of scene.children) if (l.isHemisphereLight || l.isDirectionalLight) { lamp.copy(l.color); tint.add(lamp.multiplyScalar((l.isHemisphereLight ? 0.25 : 0.75) / Math.max(lamp.r, lamp.g, lamp.b, 1e-3))); } const top = Math.max(tint.r, tint.g, tint.b, 1e-3); tint.multiplyScalar(1 / top); const deep = tint.clone(); for (const k of 'rgb') { tint[k] = 0.83 * Math.pow(tint[k], 1.7) + 0.17; deep[k] = 0.05 + 0.29 * Math.pow(deep[k], 2.6); } const uTint = { value: tint }, uDark = { value: deep.lerp(new THREE.Color(0.2, 0.19, 0.28), 0.2) }; // lit by the lamps, and in its own shade darker and richer
  SHEETS.forEach(([z, k], i) => { const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { uSmoke: bank.smoke, uLit: bank.lit, uCells: { value: CELLS }, uWhich: { value: new THREE.Vector3().setComponent(i, 1) }, uPower, uTint, uDark, uDir: { value: dir }, uLong, uThick: { value: k }, uFace: { value: new THREE.Vector3() } }, vertexShader: VEIL_V, fragmentShader: VEIL_F, ...OVER, side: THREE.DoubleSide })); m.position.z = z; m.renderOrder = 5; g.add(m); });
  const veils = [...g.children], up = thread(tip, dir, { uT, uPower, uTint }), all = new THREE.Group(), uPuff = { value: new THREE.Vector4(0, 0.35, 0, 0) }, look = { uT, uLong, uEnd: { value: SLOT * (places + 0.75) }, uNear: { value: slot / SLOT }, uTip, uMen, uPuff, uAside: { value: new THREE.Vector3(...SHEETS.map(([z]) => mid === null ? 0 : (mid * dir - x * dir - (slot * (places + 1)) / 2) * (z - 0.3) / BACK)) } }, mouth = new THREE.Vector3(), aside = look.uAside.value.toArray(); veils.forEach((m, i) => { m.position.x = dir * aside[i]; }); all.add(g, up.mesh); let rest = 9, begun = false, blown = null;
  for (const m of veils) m.userData.veil = true; // for the rehearsal in engine.js
  return { g: all, veils,
    /** Whoever's holding it, `man`, blows a lungful in the face of `him`. */
    blow(man, him) { blown = { man, him, t: 0 }; }, over: (at) => (at - x) * dir > 0 && (at - x) * dir < long,
    update(dt, power, men, density, eye) {
    if (blown) {
      // It's on the nearest sheet, in front of them both, wherever the camera sees the one's mouth and the other's cheek
      const b = blown, seen = (c, along, down) => { c.headWorld(mouth); mouth.x += along * dir; mouth.y -= down; return mouth.lerp(eye, (SHEETS[2][0] - mouth.z) / (eye.z - mouth.z)); }; b.t += dt;
      const { x: mx, y: my } = seen(b.man, 0.19, 0.055), to = (seen(b.him, -0.12, 0.06).x - mx) * dir; uPuff.value.set((mx - g.position.x) * dir - aside[2], my - 1.2, Math.min(to + 0.2, 0.1 + b.t * 2.1), smoothstep(b.t, 0, 0.12) * (1 - smoothstep(b.t, 0.8, 1.3)));
      for (const m of veils) if (m.position.z > 1) { b.him.headWorld(mouth); mouth.lerp(eye, (m.position.z - mouth.z) / (eye.z - mouth.z)); m.material.uniforms.uFace.value.set(mouth.x - g.position.x - m.position.x, mouth.y - 1.24, 0.9 * smoothstep(b.t, 0, 0.35)); }
    }
    // Part the haze in front of the lens for a reaction shot. Leave the
    // plume and the far bank visible so the cause still reads.
    for (const m of veils) {
      const u = m.material.uniforms;
      const base = m.userData.density ??= u.uThick.value;
      const mix = blown && m === veils[2] ? 2.2 * (1 - 0.6 * smoothstep(blown.t, 1.3, 2.6)) : m.position.z > 1 ? Math.min(density, Math.max(0.5, 1.5 - 0.75 * density)) : 0.65 + 0.35 * density; // over one, there's more of it behind him and less in his face
      u.uThick.value += (base * mix - u.uThick.value) * (1 - Math.exp(-5 * dt));
    }
    uPower.value = 0.05 + 0.95 * power; up.update(dt); uTip.value = rest = Math.min(rest, up.mesh.geometry.attributes.position.array[1] - 1.2); let n = 0; // from where he holds it, not from where he puts it in his mouth
    for (const c of men) {
      const p = c.root.position; let w = wake.get(c); if (!w) wake.set(c, (w = { x: p.x, z: p.z, u: 0, v: 0 }));
      if (dt > 0) { const k = 1 - Math.exp(-14 * dt); w.u += (THREE.MathUtils.clamp((p.x - w.x) / dt, -4, 4) - w.u) * k; w.v += (THREE.MathUtils.clamp((p.z - w.z) / dt, -4, 4) - w.v) * k; w.x = p.x; w.z = p.z; }
      if (n < 4 && c.root.visible && p.z > 0.86 && p.z < 2.6 && Math.abs(p.x - g.position.x - (dir * long) / 2) < long / 2 + 0.6) uMen.value[n++].set((p.x - g.position.x) * dir, p.z, w.u * dir, Math.hypot(w.u, w.v));
    }
    while (n < 4) uMen.value[n++].set(99, 99, 0, 0);
    if (!begun) { begun = true; bank.step(renderer, 0, look, true); for (let i = 0; i < 40; i++) { uT.value += 0.1; bank.step(renderer, 0.1, look); } } // it has been hanging there for a while already
    for (let left = Math.min(dt, 0.2); left > 1e-5; left -= 0.05) { const s = Math.min(left, 0.05); uT.value += s; bank.step(renderer, s, look); }
  }, dispose() { geo.dispose(); up.dispose(); veils.forEach((m) => drop(m.material)); all.removeFromParent(); Bank.idle.push(bank); } };
}
