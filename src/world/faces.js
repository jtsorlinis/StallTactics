import * as THREE from 'three';
import { cached } from '../core/sdf.js';
import { clamp, damp } from '../core/tween.js';
import { hookLights } from './lights.js';

const { hypot } = Math;
export const faceLight = { value: 1 };

// ------------------------------------------------------------------- faces
/** A small patch that hugs the front of a head, so faces can be drawn on it. `p` is metres from its centre. */
export const patch = (key, f, w, h, y0, nx, ny) => cached(key, () => {
  const g = new THREE.PlaneGeometry(w * 2, h * 2, nx, ny), p = g.attributes.position, n = g.attributes.normal, at = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i) + y0; at[i * 2] = x; at[i * 2 + 1] = y - y0; let z = 0.3; for (let k = 0; k < 24; k++) z -= f(x, y, z) * 0.9;
    p.setXYZ(i, x, y, z + 0.0016); const e = 0.004, gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e), l = hypot(gx, gy, gz) || 1; n.setXYZ(i, gx / l, gy / l, gz / l);
  }
  g.setAttribute('at', new THREE.BufferAttribute(at, 2)); return g;
});
const FACE_VERT = 'attribute vec2 at; varying vec2 p; void main(){ p = at; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
// o: how open, c: smile (+) or frown (-), w: half width, q: wobble, g: gritted teeth
const MOUTH = `uniform float o, c, w, q, g, t, lit; varying vec2 p;
  float aa(float d){ float f = max(0.0001, fwidth(d) * 0.68); return 1.0 - smoothstep(-f, f, d); }
  vec4 mouth(vec2 p, float line){
    float k = clamp(p.x / w, -1.0, 1.0), e = 1.0 - k * k;
    float mid = -c * w * 0.49 * e + sin(p.x * 177.0 + t * 17.0) * q * 0.004 * e;
    float up = mid + o * w * 0.3 * e, dn = mid - o * w * 0.92 * pow(e, 0.75);
    float edge = max(abs(p.x) - w, 0.0), gap = max(p.y - up, dn - p.y);
    float shape = length(vec2(edge, max(gap, 0.0))) + min(gap, 0.0) - line;
    vec3 ink = vec3(0.018, 0.008, 0.008), col = ink;
    float inside = aa(max(gap, abs(p.x) - w) + line * 0.35) * step(0.12, o);
    vec3 mth = mix(vec3(0.16, 0.012, 0.015), vec3(0.75, 0.13, 0.12), smoothstep(0.15, 0.6, (up - p.y) / max(up - dn, 1e-4)) * aa(length((p - vec2(0.0, dn)) / vec2(0.75, 1.0)) - w * 0.62));
    float seam = min(abs(p.y - (up + dn) * 0.5), abs(fract(p.x / 0.0125) - 0.5) * 0.0125); // between gritted teeth
    mth = mix(mth, vec3(0.9, 0.88, 0.82) * (1.0 - 0.85 * g * aa(seam - 0.0007)), max(aa(up - w * 0.3 * e - p.y) * step(0.3, o), g));
    col = mix(ink, mth, inside);
    return vec4(col * lit, aa(shape));
  }`;
const faceMaterial = (frag, uniforms) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { o: { value: 0 }, c: { value: 0.2 }, w: { value: 0.026 }, q: { value: 0 }, g: { value: 0 }, t: { value: 0 }, lit: faceLight, ...uniforms }, vertexShader: FACE_VERT, fragmentShader: MOUTH + frag });
// Paint the entire eye on one curved surface. The eyelids mask the pupils and
// both reflections together, even when the character is looking sideways.
export function eyeMaterial(skin, side, tone) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.55 });
  m.color = skin;
  const gaze = m.userData.gaze = new THREE.Vector4(0, 0, 0.55, 0.85);
  m.onBeforeCompile = (shader) => {
    hookLights(shader);
    Object.assign(shader.uniforms, { gaze: { value: gaze }, side: { value: side }, tone: { value: new THREE.Vector3(...tone) }, lit: faceLight });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 eye;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\neye = normal;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 eye;
      uniform vec4 gaze;
      uniform float side, lit;
      uniform vec3 tone;
      float maskEye(float d) {
        float a = max(0.005, 0.65 * fwidth(d));
        return 1.0 - smoothstep(-a, a, d);
      }`)
      .replace('#include <color_fragment>', `
        vec3 n = normalize(eye);
        float arch = 0.14 * n.x * n.x;
        float lid = n.y + 0.21 - arch - gaze.w * (1.22 - 1.55 * arch);
        float lower = -n.y - 0.21 + arch - gaze.w * 0.85;
        float visibleEye = maskEye(max(max(lid, lower), 0.08 - n.z));
        vec2 uv = (n.xy - gaze.xy + vec2(0.13 * side, 0.0)) / gaze.z;
        float pupil = maskEye(length(uv) - 1.0);
        float glint = max(maskEye(length(uv - vec2(-0.28, 0.36)) - 0.28),
                          maskEye(length(uv - vec2(0.39, -0.25)) - 0.12));
        vec3 iris = mix(vec3(0.011, 0.007, 0.014), tone, max(smoothstep(0.2, 1.0, -uv.y), 0.55 * smoothstep(0.58, 0.7, length(uv)) * (1.0 - smoothstep(0.84, 0.94, length(uv))))); // the colour shows best at the bottom, where the light comes through
        vec3 sclera = vec3(1.0, 0.97, 0.91) * (0.66 + 0.34 * smoothstep(0.0, 0.48, -lid));
        float lash = maskEye(max(abs(lid) - 0.069, 0.22 - n.z));
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(sclera, iris, pupil), visibleEye);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.029, 0.012, 0.009), lash);
      `)
      .replace('#include <opaque_fragment>', `
        outgoingLight += lit * visibleEye * (1.0 - lash) * (1.8 * glint + 0.13 * (1.0 - pupil));
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'cartoon-eye';
  return m;
}

export function aimEye(gaze, dt, shut, open, radius, dx, dy) {
  gaze.x = damp(gaze.x, clamp(dx, -0.44, 0.44), 28, dt);
  gaze.y = damp(gaze.y, clamp(dy, -0.35, 0.35), 28, dt);
  gaze.z = damp(gaze.z, radius, 18, dt);
  gaze.w = open * (1 - shut);
}

export const npcMouth = () => faceMaterial('void main(){ vec4 m = mouth(p, 0.0058); if (m.a < 0.01) discard; gl_FragColor = m; }', {});
export const PLAYER_HEAD = 0.242;
// The hero's face is drawn like the sign he stepped out of: flat black shapes.
export const heroFace = () => faceMaterial(`
  uniform float open, happy, tense, blush, browY, browT, sweat; uniform vec2 look;
  float seg(vec2 p, vec2 a, vec2 b){ vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0)); }
  void main(){
    float s = p.x < 0.0 ? -1.0 : 1.0;
    vec2 e = vec2(abs(p.x) - 0.072, p.y - 0.021);
    vec2 r = vec2(0.0265, 0.041 * max(open, 0.12)), v = e - look * vec2(s, 1.0);
    float oval = (length(v / r) - 1.0) * min(r.x, r.y);
    float arc = length(vec2(max(abs(e.x) - 0.032, 0.0), e.y - 0.013 + min(e.x * e.x, 0.001024) * 24.0)) - 0.008;
    float chev = min(seg(e, vec2(0.024, 0.024), vec2(-0.021, 0.0)), seg(e, vec2(-0.021, 0.0), vec2(0.024, -0.024))) - 0.0078;
    float eye = aa(mix(mix(oval, chev, tense), arc, happy));
    float glint = max(aa(length(v - vec2(-0.008 * s, 0.014)) - 0.0085),
                      aa(length(v - vec2(0.01 * s, -0.01)) - 0.0038)) * eye * (1.0 - max(happy, tense)) * smoothstep(0.35, 0.72, open);
    // One raised brow on the worried face. Keep the ends round, even at a tilt.
    vec2 b = vec2(abs(p.x) - 0.073, p.y - 0.094 - browY + s * browT * 0.009);
    float bx = clamp(b.x, -0.03, 0.03);
    float brow = aa(length(vec2(b.x - bx, b.y + bx * bx * 6.0 - bx * browT)) - 0.0083 + bx * 0.046);
    vec4 m = mouth(p - vec2(0.0, -0.061), 0.007);
    vec2 cheek = vec2(abs(p.x) - 0.123, p.y + 0.041);
    float ck = exp(-dot(cheek / vec2(0.037, 0.022), cheek / vec2(0.037, 0.022))) * blush;
    vec4 col = vec4(vec3(1.0, 0.085, 0.026) * lit, ck * 0.68);
    float bk = max(eye, brow);
    col = vec4(mix(col.rgb, vec3(0.012, 0.009, 0.017), bk), max(col.a, bk));
    col.rgb = mix(col.rgb, vec3(1.5) * lit, glint);
    // A bead forms high on the temple, slips, then disappears.
    float beat = fract(t * 0.52);
    vec2 drop = p - vec2(0.15, 0.077 - smoothstep(0.33, 0.97, beat) * 0.132);
    float size = sweat * smoothstep(0.0, 0.18, beat) * (1.0 - smoothstep(0.86, 1.0, beat));
    drop /= max(size, 0.01);
    float taper = clamp((drop.y + 0.008) / 0.035, 0.0, 1.0);
    float bead = length(drop - vec2(0.0, -0.008 + 0.035 * taper)) - mix(0.0165, 0.001, taper);
    float mask = aa(bead - 0.0025) * smoothstep(0.01, 0.25, size);
    vec3 water = mix(vec3(0.014, 0.16, 0.28), vec3(0.052, 0.69, 1.0), aa(bead));
    water += vec3(1.2) * aa(length(drop - vec2(-0.005, -0.003)) - 0.0046);
    col = vec4(mix(col.rgb, water * lit, mask), max(col.a, mask));
    col = vec4(mix(col.rgb, m.rgb, m.a), max(col.a, m.a)); if (col.a < 0.01) discard; gl_FragColor = col;
  }`, { open: { value: 1 }, happy: { value: 0 }, tense: { value: 0 }, blush: { value: 0 }, sweat: { value: 0 }, browY: { value: 0 }, browT: { value: 0 }, look: { value: new THREE.Vector2() } });
