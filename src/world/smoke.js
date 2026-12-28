// Cigar smoke, in two parts. A thread climbs straight off the lit end, starts to waver, and frays as it is drawn away to one side. There it hangs in veils: sheets so
// thin that you see little of them but the folds, soft on one side and crisp on the other. Three layers hang one behind another, with whoever is standing in it
// between them. Anybody who walks through one parts it, and it closes again behind him.
import * as THREE from 'three';
import { field } from '../core/textures.js';
import { drop, OVER } from './kit.js';

const { smoothstep } = THREE.MathUtils; // the number comes first in this one, then where it starts and ends
const N = 54, EVERY = 0.05, LIFE = (N - 1) * EVERY; // the thread: how many points there are to it, how many seconds from one to the next, and how old it gets

let noise = null;
/** Lumps in red, two slow swirls in green and blue, and the fine stuff in alpha. Repeats at its edges. */
const smokeNoise = () => {
  if (noise) return noise; const N = 128, d = new Uint8Array(N * N * 4), a = field(5, 4), b = field(3, 2), c = field(3, 2), e = field(12, 3), billow = (v) => 1 - Math.abs(2 * v - 1) ** 0.8;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N, v = y / N, i = (y * N + x) * 4; d[i] = 255 * (0.55 * a(u * 5, v * 5, 3) + 0.45 * billow(a(u * 5 + 2.5, v * 5 + 1.5, 11))); d[i + 1] = 255 * b(u * 3, v * 3, 21); d[i + 2] = 255 * c(u * 3, v * 3, 33); d[i + 3] = 255 * e(u * 12, v * 12, 47); }
  noise = new THREE.DataTexture(d, N, N); noise.wrapS = noise.wrapT = THREE.RepeatWrapping; noise.magFilter = THREE.LinearFilter; noise.minFilter = THREE.LinearMipmapLinearFilter; noise.generateMipmaps = true; noise.needsUpdate = true; return noise;
};

// From across the room it has to be plain which places are in it. From close to, that much haze would grey out the whole picture.
const VEIL_V = 'uniform float uDir; varying vec2 vP; varying float vAway; void main(){ vP = vec2(position.x * uDir, position.y); vec4 p = modelViewMatrix * vec4(position, 1.0); vAway = smoothstep(4.5, 7.5, -p.z); gl_Position = projectionMatrix * p; }';
const VEIL_F = /* glsl */`
  uniform sampler2D uNoise; uniform float uT, uLong, uPower, uThick, uSeed, uAt, uTip; uniform vec2 uMen[4]; uniform vec3 uTint; varying vec2 vP; varying float vAway;
  vec4 soft(vec2 p) { p = p * 128.0 + 0.5; vec2 i = floor(p), q = p - i; return texture2D(uNoise, (i + q * q * (3.0 - 2.0 * q) - 0.5) / 128.0); } // the noise without the creases between its pixels, which show from close to
  float parted(vec2 p) { // how much of it is left near each man, by how far he is from this sheet and to the side of him
    float k = 1.0, stray = (texture2D(uNoise, p * vec2(0.5, 0.8) + uT * 0.02).a - 0.5) * 0.3; for (int i = 0; i < 4; i++) { float off = uMen[i].y - uAt; k = min(k, max(off > 0.0 ? smoothstep(0.42, 0.95, off) : smoothstep(0.42, 0.62, -off), smoothstep(0.24, 0.56, abs(p.x - uMen[i].x) + stray))); } return k;
  }
  void main() {
    float x = vP.x - 0.3, far = smoothstep(0.0, 1.15, x), mid = uTip + 0.12 + 0.07 * far + (0.03 + 0.035 * far) * sin(x * 2.5 - uT * 0.42 + uSeed * 9.0), wide = mix(0.07, 0.6, sqrt(far)), off = (vP.y - mid) / wide; // it widens as it leaves the cigar
    float env = exp(-off * off * 1.7) * smoothstep(-0.02, 0.22, x) * (1.0 - smoothstep(uLong - 1.25, uLong - 0.42, x)) * smoothstep(-0.98, -0.7, vP.y) * (1.0 - smoothstep(0.86, 1.28, vP.y)) - 0.012;
    env *= 1.0 - smoothstep(.58, .80, vP.y);
    if (env <= 0.0) discard; // and it is gone before the sheet ends
    vec2 f = vec2(x - uT * 0.15, (vP.y - mid) / mix(0.45, 1.0, far) - uT * 0.025) + uSeed * vec2(3.17, 1.73), w = texture2D(uNoise, f * 0.36 + uT * vec2(0.011, -0.019)).gb - 0.5; w += 0.55 * (texture2D(uNoise, f * 0.85 + w * 0.45 + uT * vec2(-0.018, 0.015)).bg - 0.5);
    vec4 n = soft(f * vec2(0.42, 0.6) + w * 0.5); float way = uSeed * 7.0, lump = smoothstep(0.28, 0.72, n.r), s = dot(f, vec2(sin(way), cos(way))) * 3.0 + n.g * 3.0 + w.x * 2.3, e = fwidth(s); s = fract(s); // sheets of it, one after another, and each layer's go their own way. If they went none, their folds would close into rings, and look like holes
    float crisp = mix(0.5, 0.82, smoothstep(0.35, 0.65, texture2D(uNoise, f * vec2(0.9, 1.3) + 0.37).b)), veil = pow(s, 1.7) * (1.0 - smoothstep(crisp - e, 1.0, s)) * (1.0 - smoothstep(0.35, 0.9, e)), d = env * (mix(0.18, 0.36, vAway) * lump + mix(0.09, 0.32, vAway) + mix(1.4, 2.0, vAway) * veil * (0.28 + 0.72 * lump)); // a fold is crisp in one place and lost in the next
    float lit = clamp(0.5 + 0.22 * off + 0.5 * veil, 0.0, 1.0); gl_FragColor = vec4(mix(vec3(0.44, 0.44, 0.46), vec3(0.8, 0.79, 0.77), lit) * uTint * uPower, min(0.8, d * uThick) * (uAt > 1.0 ? parted(vP) : 1.0));
  }`;
const THREAD_V = /* glsl */`
  attribute vec3 way, bit; varying vec3 vB;
  void main() { // a ribbon that always turns its flat side to you. way: along it, as long as it may be wide there. bit: which edge, how old it is, and how much smoke there is to it. Folded so tight that it has far less room than it would take up, it's gone
    vec4 p = modelViewMatrix * vec4(position, 1.0); vec3 w = (modelViewMatrix * vec4(way, 0.0)).xyz; float want = (0.009 + 0.04 * pow(bit.y, 1.2)) * (1.9 - 0.9 * bit.z), may = length(way); p.xy += normalize(vec2(-w.y, w.x) + vec2(1e-5, 0.0)) * bit.x * min(want, may); vB = vec3(bit.xy, bit.z * smoothstep(0.3, 0.95, may / want)); gl_Position = projectionMatrix * p;
  }`;
const THREAD_F = /* glsl */`
  uniform float uT, uPower; uniform vec3 uTint; varying vec3 vB;
  void main() {
    float a = vB.y, s = a * 9.0 - uT * ${(9 / LIFE).toFixed(3)}, w = mix(0.42, 0.13, smoothstep(0.0, 0.5, a)), part = smoothstep(0.12, 0.7, a) * 0.62, d = 0.0; // one strand to begin with, which comes apart into three
    for (int i = -1; i <= 1; i++) { float k = float(i), u = (vB.x - part * (k + 0.45 * sin(s * (1.0 + 0.23 * k) + k * 2.1))) / (w * (1.0 + 0.5 * k * k)); d += exp(-u * u) * (i == 0 ? 1.0 : 0.62 * part); }
    d *= (1. - smoothstep(0.72, 1.0, abs(vB.x))) * smoothstep(0.0, 0.03, a) * pow(max(1.0 - a, 0.0), 1.25) * mix(0.62, 0.46, a) * vB.z; gl_FragColor = vec4(mix(vec3(0.66, 0.71, 0.8), vec3(0.76, 0.75, 0.74), smoothstep(0.0, 0.5, a)) * uTint * uPower, clamp(d, 0.0, 1.0));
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

/** Smoke from the cigar whose lit end is `tip`, held by the man at `x`, drifting over the two places on one side of him. It takes its colour from the lamps in `scene`. */
export function buildSmoke(x, dir, slot, tip, scene) {
  const g = new THREE.Group(), long = slot * 2.75, wake = new WeakMap(), uT = { value: Math.random() * 60 }, uPower = { value: 1 }, uMen = { value: Array.from({ length: 4 }, () => new THREE.Vector2(99, 99)) }, uTip = { value: 0 }, geo = new THREE.PlaneGeometry(long, 2.3).translate((dir * long) / 2, 0.15, 0); g.position.set(x + dir * 0.2, 1.2, 0);
  const tint = new THREE.Color(0, 0, 0), lamp = new THREE.Color(); for (const l of scene.children) if (l.isHemisphereLight || l.isDirectionalLight) { lamp.copy(l.color); tint.add(lamp.multiplyScalar(0.5 / Math.max(lamp.r, lamp.g, lamp.b, 1e-3))); } const uTint = { value: tint.lerp(new THREE.Color(1, 1, 1), 0.2) };
  // The near ones hang further out than anyone's ponytail or rucksack reaches.
  for (const [z, k, seed] of [[0.44, 1.12, 0], [1.42, 0.6, 0.37], [1.58, 0.46, 0.71]]) { const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { uNoise: { value: smokeNoise() }, uT, uPower, uTint, uTip, uDir: { value: dir }, uLong: { value: long }, uThick: { value: k }, uSeed: { value: seed }, uAt: { value: z }, uMen }, vertexShader: VEIL_V, fragmentShader: VEIL_F, ...OVER, side: THREE.DoubleSide })); m.position.z = z; m.renderOrder = 5; g.add(m); }
  const veils = [...g.children], up = thread(tip, dir, { uT, uPower, uTint }), all = new THREE.Group(); all.add(g, up.mesh); let rest = 9;
  return { g: all, update(dt, power, men, density) {
    // Part the haze in front of the lens for a reaction shot. Leave the
    // plume and the far bank visible so the cause still reads.
    for (const m of veils) {
      const u = m.material.uniforms;
      const base = m.userData.density ??= u.uThick.value;
      const mix = m.position.z > 1 ? density : 0.65 + 0.35 * density;
      u.uThick.value += (base * mix - u.uThick.value) * (1 - Math.exp(-5 * dt));
    }
    uT.value += dt; uPower.value = 0.05 + 0.95 * power; up.update(dt); uTip.value = rest = Math.min(rest, up.mesh.geometry.attributes.position.array[1] - 1.2); let n = 0; // from where he holds it, not from where he puts it in his mouth
    for (const c of men) { // it takes a moment to drift back once he has gone through
      const p = c.root.position, was = wake.get(c) ?? p.z, z = p.z < was ? p.z + (was - p.z) * Math.exp(-4.5 * dt) : p.z; wake.set(c, z); if (n < 4 && c.root.visible && z > 0.8 && z < 2.6) uMen.value[n++].set((p.x - g.position.x) * dir, z);
    }
    while (n < 4) uMen.value[n++].set(99, 99);
  }, dispose() { geo.dispose(); up.dispose(); veils.forEach((m) => drop(m.material)); all.removeFromParent(); } };
}
