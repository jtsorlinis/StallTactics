// Renderer, planar reflections, post-processing and adaptive quality.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { N8AOPass } from 'n8ao';
import { PHONE, TOUCH, view } from './device.js';
import { Beat } from './beat.js';
import { thinner } from './far.js';
import { Plate, Finish } from './plate.js';
import { hookLights } from '../world/lights.js';
import { held } from '../world/kit.js';

// The film curve. A straight middle, so a colour on screen is the colour that was mixed, with a short toe for the
// blacks and a long shoulder for the lamps. Judged mostly on the brightest channel, so that yellow stays yellow as it
// gets brighter where a curve on each channel alone would turn it to mustard and then to cream.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `
  vec3 film( vec3 x ) {
    const float m = 0.24, a = 1.06, l = 0.34, c = 1.22; // where the straight part starts, its slope, its length, and the toe
    const float l0 = ( 1.0 - m ) * l / a, S0 = m + l0, S1 = m + a * l0, C2 = a / ( 1.0 - S1 );
    vec3 w0 = 1.0 - smoothstep( 0.0, m, x ), w2 = step( m + l0, x ), w1 = 1.0 - w0 - w2;
    return m * pow( x / m, vec3( c ) ) * w0 + ( m + a * ( x - m ) ) * w1 + ( 1.0 - ( 1.0 - S1 ) * exp( - C2 * ( x - S0 ) ) ) * w2;
  }
  vec3 CustomToneMapping( vec3 color ) {
    color = max( color * toneMappingExposure, 0.0 );
    float peak = max( color.r, max( color.g, color.b ) );
    vec3 each = film( color ), kept = color * ( film( vec3( peak ) ).x / max( peak, 1e-4 ) );
    return saturate( mix( kept, each, 0.35 + 0.65 * smoothstep( 0.7, 3.5, peak ) ) );
  }`);

const srgb = (hex) => new THREE.Color().setHex(hex, THREE.LinearSRGBColorSpace);

const GRADE = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 }, uAspect: { value: 1.6 },
    uVignette: { value: 0.42 }, uSat: { value: 1.1 }, uContrast: { value: 1.05 },
    uShadow: { value: new THREE.Color(0, 0, 0) }, uHigh: { value: new THREE.Color(1, 1, 1) },
    uDanger: { value: 0 }, uDangerColor: { value: srgb(0xff7a1a) },
    uShame: { value: 0 }, uFlash: { value: 0 }, uDim: { value: 0 },
    uSpot: { value: new THREE.Vector4() }, uAlso: { value: new THREE.Vector3() }, uToWorld: { value: new THREE.Matrix4() }, tDepth: { value: null }, tThem: { value: null }, tHaze: { value: null }, uReach: { value: new THREE.Vector2(0.1, 80) },
    uTitleScale: { value: 0 }, uIris: { value: 99 }, uIrisAt: { value: new THREE.Vector2(0.5, 0.5) }, uIrisColor: { value: srgb(0x0d1420) },
    uRim: { value: srgb(0xffc400) },
    uLines: { value: 0 }, uLinesAt: { value: new THREE.Vector2(0.5, 0.5) },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */`
    varying vec2 vUv;
    uniform sampler2D tDiffuse;
    uniform float uTime, uAspect, uVignette, uSat, uContrast, uDanger, uShame, uFlash, uDim, uIris, uTitleScale, uLines;
    uniform vec3 uShadow, uHigh, uDangerColor, uIrisColor, uRim;
    uniform vec2 uIrisAt, uLinesAt, uReach; uniform vec4 uSpot; uniform vec3 uAlso; uniform mat4 uToWorld; uniform sampler2D tDepth, tThem, tHaze;
    // Whether what's here belongs to the two men the scene is about. They and what they've got to say have been drawn once more by themselves: wherever that is as far off as what the
    // picture shows, it's them. So is the floor at their feet.
    float pool(vec2 p, vec2 at, float reach){ return 1.0 - smoothstep(0.3, 0.95, length(vec2(max(0.0, abs(p.x - at.x) - reach), p.y - at.y))); }
    float metres(float z){ return uReach.x * uReach.y / (uReach.y - z * (uReach.y - uReach.x)); }
    float spot(vec2 uv, vec2 px){
      float z = texture2D(tDepth, uv).x, here = metres(z), them = metres(texture2D(tThem, uv).x), off = abs(here - them);
      // One of the two pictures has its edges smoothed and the other hasn't, so where an arm passes in front of a chest they can be a pixel out. It will do if what's next door agrees.
      off = min(off, min(min(abs(here - metres(texture2D(tThem, uv + vec2(px.x, 0.0)).x)), abs(here - metres(texture2D(tThem, uv - vec2(px.x, 0.0)).x))), min(abs(here - metres(texture2D(tThem, uv + vec2(0.0, px.y)).x)), abs(here - metres(texture2D(tThem, uv - vec2(0.0, px.y)).x)))));
      float on = 1.0 - smoothstep(0.015, 0.035, off); if (them < uReach.y * 0.98 && here > them + 1.0) on = 1.0;
      vec4 q = uToWorld * vec4(vec3(uv, z) * 2.0 - 1.0, 1.0); vec3 p = q.xyz / q.w;
      on = max(on, (1.0 - smoothstep(0.012, 0.022, p.y)) * // the floor and what's painted on it, but not the feet of what stands on it
        max(pool(p.xz, uSpot.xw, uSpot.y), uAlso.z * pool(p.xz, uAlso.xy, 0.0)));
      return on;
    }
    // The light catches in the smoke round them too.
    float haze(vec2 uv){
      float h = texture2D(tHaze, uv).r; if (h < 0.01) return 0.0;
      vec4 a = uToWorld * vec4(uv * 2.0 - 1.0, 0.0, 1.0), b = uToWorld * vec4(uv * 2.0 - 1.0, 0.9, 1.0); vec3 p = a.xyz / a.w, q = b.xyz / b.w; float x = mix(p.x, q.x, (uSpot.w - p.z) / (q.z - p.z));
      return 0.92 * smoothstep(0.02, 0.4, h) * (1.0 - smoothstep(0.25, 1.15, abs(x - uSpot.x) - uSpot.y));
    }
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float rbox(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
    // the washroom man, one unit tall with his chest at the origin
    float man(vec2 p, float zoom){
      // As the icon rushes past, keep its head window over the face until it meets the shoulders.
      p.x = abs(p.x); float d = length(p - vec2(0.0, 0.35 * min(1.0, 0.55 / zoom))) - 0.095;
      d = min(d, rbox(p - vec2(0.0, 0.02), vec2(0.115, 0.17), 0.05)); d = min(d, rbox(p - vec2(0.162, 0.0), vec2(0.037, 0.19), 0.037));
      d = min(d, rbox(p - vec2(0.1, 0.16), vec2(0.099, 0.03), 0.03)); return min(d, rbox(p - vec2(0.059, -0.33), vec2(0.052, 0.31), 0.045));
    }
    // On the title screen the pictogram grows from the face down.
    // Keep the gaps in it open long enough to read the sign, then let
    // the shoulders swallow the circle as the room comes through.
    vec3 titleIris(vec2 at, vec3 room){
      float s = max(1.27 * uIris, 0.001), w = s * uTitleScale;
      float head = 0.37 * min(1.0, 0.508 / s);
      vec2 p = vec2(abs(at.x), at.y) / w;
      float d = length(p) - 0.132;
      p.y += head;
      d = min(d, rbox(p - vec2(0.0, -0.028), vec2(0.105, 0.218), 0.05));
      d = min(d, rbox(p - vec2(0.164, 0.0), vec2(0.035, 0.184), 0.035));
      d = min(d, rbox(p - vec2(0.1, 0.16), vec2(0.099, 0.03), 0.03));
      d = min(d, rbox(p - vec2(0.058, -0.358), vec2(0.047, 0.277), 0.045));
      d = (d - 0.047 * smoothstep(0.579, 1.1, s)) * w;
      float px = max(fwidth(d) * 1.2, 1e-6);
      float show = mix(smoothstep(0.56, 0.887, s), smoothstep(0.384, 0.508, s), smoothstep(0.192, 0.226, p.y));
      float rim = 0.014 * uTitleScale * smoothstep(0.553, 0.91, s);
      vec3 gold = uRim * (1.0 + 0.16 * p.y);
      vec3 inset = mix(gold, room, show * (1.0 - smoothstep(-px, px, d)));
      return mix(uIrisColor, inset, (1.0 - smoothstep(rim - px, rim + px, d)) * step(0.02, s));
    }
    void main(){
      vec2 c = vUv - 0.5;
      float r2 = dot(c, c);
      float ab = 0.0004 * r2 * 4.0 + uShame * 0.0024 * r2 * 4.0;
      vec3 col = vec3(texture2D(tDiffuse, vUv + c * ab).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - c * ab).b);
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722)), lamp = 1.0 - 0.85 * smoothstep(0.88, 0.985, 0.5 * (col.r + col.g)) * smoothstep(0.42, 0.75, col.b); // a lamp is still a lamp in a dark corner: grey ones look like paper. They all hang over everyone's heads, and whatever's as bright as that lower down is only china
      // shame: the room goes cold and dark, and leaves the two of them in the light
      float away = 0.0; if (uShame > 0.002) { vec2 px = fwidth(vUv), e = px * 0.75; vec4 at = uToWorld * vec4(vec3(vUv, texture2D(tDepth, vUv).x) * 2.0 - 1.0, 1.0); lamp = mix(1.0, lamp, smoothstep(2.0, 2.15, at.y / at.w)); away = uShame * (1.0 - smoothstep(0.25, 0.85, 0.25 * (spot(vUv + e, px) + spot(vUv - e, px) + spot(vUv + vec2(e.x, -e.y), px) + spot(vUv - vec2(e.x, -e.y), px)))) * (1.0 - haze(vUv)); }
      col = mix(vec3(l), col, uSat * (1.0 - away * 0.72));
      col = (col - 0.5) * uContrast + 0.5;
      col = col * uHigh + uShadow * (1.0 - smoothstep(0.0, 0.55, l));
      col *= mix(vec3(1.0), vec3(0.6, 0.68, 0.86), away * lamp);
      float v = smoothstep(0.18, 0.86, length(c * vec2(1.0, 0.86)) * 1.28);
      col *= 1.0 - v * (uVignette + away * 0.5) * lamp;
      col *= 1.0 - uDim;
      float edge = smoothstep(0.24, 0.74, length(c * vec2(1.0, 0.9)));
      col = mix(col, uDangerColor, edge * uDanger * 0.55);
      col += uFlash * vec3(1.0, 0.96, 0.86);
      // Interleaved gradient noise anchored to the display. Dither a code value without making still walls crawl.
      float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      col += (dither - 0.5) / 255.0;
      if (uLines > 0.002) {
        // Two sets of wedges, broad and fine, that come to a point on the way in. They're drawn afresh twelve times a second, as if by hand, and always in solid ink: they go by flying off the edge.
        vec2 q = (vUv - uLinesAt) * vec2(uAspect, 1.0); float r = length(q), t = floor(uTime * 12.0), gone = 1.0 - uLines, turn = atan(q.y, q.x) / 6.2832 + 0.5, px = fwidth(vUv.y), ink = 0.0;
        for (int j = 0; j < 2; j++) {
          float n = j == 0 ? 44.0 : 116.0, a = turn * n, i = floor(a), h = hash(vec2(i + float(j) * 71.0, t)), k = hash(vec2(t + 9.0, i * 1.7 + float(j))), from = (j == 0 ? 0.5 : 0.4) + 0.42 * k + gone * (0.22 + 0.46 * gone), aa = n / (6.2832 * max(r, 0.05)) * px;
          ink = max(ink, step(j == 0 ? 0.42 : 0.3, h) * smoothstep(aa, -aa, abs(a - i - 0.5) - min(0.42, (r - from) * (j == 0 ? 0.62 : 0.8))) * step(from, r));
        }
        col = mix(col, vec3(0.015, 0.014, 0.022), ink * 0.94);
      }
      if (uIris < 90.0 && uTitleScale > 0.0) {
        col = titleIris((vUv - uIrisAt) * vec2(uAspect, 1.0), col);
      } else if (uIris < 90.0) {
        vec2 q = (vUv - uIrisAt) * vec2(uAspect, 1.0); float s = max(uIris, 0.001), d = (man(q / s, s) - 0.036 * smoothstep(0.5, 1.5, s)) * s, px = fwidth(d) * 1.2; // the gaps round his arms close as he comes near: they'd sweep across the picture as bars
        float ring = (1.0 - smoothstep(0.016 - px, 0.016 + px, d)) * step(0.02, uIris);
        col = mix(mix(uIrisColor, uRim, ring), col, (1.0 - smoothstep(-px, px, d)) * step(0.02, uIris));
      }
      gl_FragColor = vec4(col, 1.0);
    }`,
};

// Depth of field for close-ups: a golden-angle gather sized by distance from the focal plane.
const LAMPS = 12; // how many lamps a floor can draw out into streaks
const FOCUS = {
  uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, uNear: { value: 0.1 }, uFar: { value: 80 }, uFocus: { value: 5 }, uTilt: { value: 0 }, uAmount: { value: 0 }, uMax: { value: 12 }, uTaps: { value: 41 }, uPx: { value: new THREE.Vector2() } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */`
    varying vec2 vUv; uniform sampler2D tDiffuse, tDepth; uniform float uNear, uFar, uFocus, uTilt, uAmount, uMax, uTaps; uniform vec2 uPx;
    float dist(vec2 uv){ float z = textureLod(tDepth, uv, 0.0).x * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
    float blur(float d){ return clamp((abs(d * (1.0 - (vUv.x * 2.0 - 1.0) * uTilt) - uFocus) - 0.45) / d * 2.1, 0.0, 1.0) * uAmount * uMax; }
    // How much what's at n stands sharp in front of what's at d. The front of a head is nearer than its own rim too, but about as blurred, and then there's nothing to keep apart
    float before(float n, float d){ float a = blur(n), b = blur(d); return step(n + 0.12, d) * (1.0 - smoothstep(0.5, 2.5, a)) * smoothstep(0.1, 0.25, (b - a) / uMax); }
    const mat2 TURN = mat2(-0.73736887, 0.67549029, -0.67549029, -0.73736887); // by the golden angle, from each sample to the next
    void main(){
      vec3 here = texture2D(tDiffuse, vUv).rgb; float d0 = dist(vUv), c0 = blur(d0), most = uMax * uAmount, reach = min(most, c0 * 1.3 + 1.2); vec2 lean = vec2(0.0), at = vec2(1.0, 0.0);
      // It only looks as far round as the blur here goes, or a few samples would have to do for a small blur and a pinhole of light would come out as a ring of dots. Further, where something nearer spreads wider than that
      for (int i = 0; i < 12; i++) { float f = float(i) + 0.5, a = f * 2.39996, d = dist(vUv + vec2(cos(a), sin(a)) * sqrt(f / 12.0) * most * uPx), c = blur(d) + 1.2; if (d < d0 && c > reach) reach = min(most, c); }
      // And a small blur has only so many pixels in it. Two samples for every four of those will do, and what's sharp gets by on a dozen, where the widest takes as many as there are
      float area = 3.14 * reach * reach, taps = clamp(0.5 * area, 12.0, uTaps), w0 = taps * max(1.0 / uTaps, 1.0 / area), w = w0; vec3 sum = here * w0;
      // The same pattern at every pixel. Turned a different way at each, it would leave a grain along everything it blurs
      for (int i = 1; i < 84; i++) {
        float f = float(i), r = sqrt(f / taps) * reach; if (f > taps) break; at = TURN * at; vec2 uv = vUv + at * r * uPx;
        float d = dist(uv), c = blur(d); if (d > d0) c = min(c, c0 * 1.3); float s = before(d, d0), k = smoothstep(r - 1.2, r + 1.2, c) * smoothstep(0.0, 1.5, c); k *= 1.0 - s; lean += at * s; sum += min(textureLod(tDiffuse, uv, 0.0).rgb, vec3(9.0)) * k; w += k;
      }
      // With something nearer and sharper close by, once more without the pixels along its outline. They're partly him, though they lie as deep as the wall, and would leave a faint line of his colour a little way off him
      if (c0 > 0.5 && dot(lean, lean) > 0.01) {
        taps = uTaps; w0 = max(1.0, taps / area); // so many of them don't count here that it takes them all to keep the outline even
        lean = normalize(lean) * uPx * 1.5; w = w0 * (1.0 - 0.98 * before(dist(vUv + lean), d0)); sum = here * w; at = vec2(1.0, 0.0);
        for (int i = 1; i < 84; i++) {
          float f = float(i), r = sqrt(f / taps) * reach; if (f > taps) break; at = TURN * at; vec2 uv = vUv + at * r * uPx;
          float d = dist(uv), c = blur(d); if (d > d0) c = min(c, c0 * 1.3); float k = smoothstep(r - 1.2, r + 1.2, c) * smoothstep(0.0, 1.5, c) * (1.0 - before(d, d0)) * (1.0 - before(dist(uv + lean), d)); sum += min(textureLod(tDiffuse, uv, 0.0).rgb, vec3(9.0)) * k; w += k;
        }
      }
      sum /= w;
      // On the outline of something nearer and sharper a pixel is part him and part wall. How much of it is him is read off its colour, and that much of him goes back over the blurred wall: his edge stays as smooth as it was drawn, with none of the sharp wall left round it
      vec2 to = vec2(0.0); float sharp = 0.0; for (int i = 0; i < 8; i++) { float a = float(i) * 0.7854; vec2 q = vec2(cos(a), sin(a)); float k = before(dist(vUv + q * uPx), d0); to += q * k; sharp = max(sharp, k); }
      if (sharp > 0.0 && dot(to, to) > 0.01) {
        vec2 n = normalize(to) * uPx * 1.5; vec3 him = texture2D(tDiffuse, vUv + n).rgb, u = him - sum, v = him - texture2D(tDiffuse, vUv - n).rgb;
        sum = mix(sum, him, sharp * clamp(min(1.0 - dot(him - here, u) / max(dot(u, u), 1e-4), 1.0 - dot(him - here, v) / max(dot(v, v), 1e-4)), 0.0, 1.0));
      }
      gl_FragColor = vec4(sum, 1.0);
    }`,
};

const FULL = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }', drawn = (uniforms, fragmentShader) => new FullScreenQuad(new THREE.ShaderMaterial({ uniforms, vertexShader: FULL, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false }));

/** The room as it is, with no contact shading. It's drawn where that would have drawn it, so its outlines are as smooth, and what comes after has its depth to go by. */
class Plain extends Pass {
  constructor(ao) { super(); this.ao = ao; this.copy = drawn({ tDiffuse: { value: null } }, 'varying vec2 vUv; uniform sampler2D tDiffuse; void main(){ gl_FragColor = textureLod(tDiffuse, vUv, 0.0); }'); }
  render(r, write) {
    const { scene, camera, beautyRenderTarget: beauty } = this.ao;
    r.setRenderTarget(beauty); r.render(scene, camera); this.copy.material.uniforms.tDiffuse.value = beauty.texture; r.setRenderTarget(write); this.copy.render(r);
  }
}

/**
 * FOCUS for a phone, at about a tenth of the cost. The picture is halved first, each dot of it keeping how blurred it is (below nought if it's nearer than what's sharp), then each dot of that takes in
 * the ones around it whose own blur reaches it. That goes over the picture wherever it isn't sharp.
 */
class SoftFocus extends Pass {
  constructor(from) {
    super(); this.from = from; const { tDepth, uNear, uFar, uFocus, uTilt, uAmount, uMax, uPx } = from, own = { tDiffuse: { value: null }, tDepth, uNear, uFar, uFocus, uTilt, uAmount, uMax, uPx }, target = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    this.half = target(); this.soft = target();
    const HOW = `varying vec2 vUv; uniform sampler2D tDiffuse, tDepth; uniform float uNear, uFar, uFocus, uTilt, uAmount, uMax; uniform vec2 uPx;
      float dist(vec2 uv){ float z = textureLod(tDepth, uv, 0.0).x * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
      float blur(float d){ float off = d * (1.0 - (vUv.x * 2.0 - 1.0) * uTilt) - uFocus; return sign(off) * clamp((abs(off) - 0.45) / d * 2.1, 0.0, 1.0) * uAmount * uMax; }`;
    this.halve = drawn(own, `${HOW}
      void main(){ vec3 sum = vec3(0.0); float w = 0.0, c = 0.0; for (int i = 0; i < 4; i++) { vec2 at = vUv + (vec2(float(i & 1), float(i >> 1)) - 0.5) * uPx; float b = blur(dist(at)), k = 0.01 + abs(b); sum += min(textureLod(tDiffuse, at, 0.0).rgb, vec3(9.0)) * k; c += b * k; w += k; } gl_FragColor = vec4(sum, c) / w; }`); // the more blurred of the four count for more, so what's sharp doesn't leak into what's behind it
    this.gather = drawn({ tDiffuse: { value: null }, uPx, uMost: { value: 0 } }, `varying vec2 vUv; uniform sampler2D tDiffuse; uniform vec2 uPx; uniform float uMost;
      void main(){
        vec4 here = textureLod(tDiffuse, vUv, 0.0); float c0 = abs(here.a), reach = max(4.0, c0 * 1.3 + 1.2);
        for (int i = 0; i < 6; i++) { float a = (float(i) + 0.5) * 2.39996, s = textureLod(tDiffuse, vUv + vec2(cos(a), sin(a)) * sqrt((float(i) + 0.5) / 6.0) * uMost * uPx, 0.0).a; if (-s > reach) reach = -s; } // something nearer may spread this far
        vec3 sum = here.rgb * 0.02; float w = 0.02, near = 0.0;
        for (int i = 0; i < 20; i++) {
          float f = float(i) + 0.3, r = sqrt(f / 20.0) * reach, a = f * 2.39996; vec4 q = textureLod(tDiffuse, vUv + vec2(cos(a), sin(a)) * r * uPx, 0.0); float c = abs(q.a); if (q.a > here.a) c = min(c, max(2.5, c0 * 1.3));
          float k = smoothstep(r - 2.0, r + 2.0, c) * smoothstep(0.0, 1.5, c); sum += q.rgb * k; w += k; if (q.a < -0.5) near += k;
        }
        gl_FragColor = vec4(sum / w, min(1.0, near / 9.0));
      }`);
    this.lay = drawn({ ...own, tDiffuse: { value: null }, tSoft: { value: this.soft.texture } }, `${HOW} uniform sampler2D tSoft;
      void main(){
        vec3 here = textureLod(tDiffuse, vUv, 0.0).rgb; float d = dist(vUv), c = abs(blur(d)); vec4 soft = vec4(0.0); for (int i = 0; i < 4; i++) soft += 0.25 * textureLod(tSoft, vUv + (vec2(float(i & 1), float(i >> 1)) - 0.5) * 1.6 * uPx, 0.0);
        vec3 col = mix(here, soft.rgb, max(smoothstep(0.4, 2.0, c), soft.a));
        // A dot on the outline of whoever is sharp is part him and part wall: that much of him goes back over the blurred wall, or his edge would be a row of steps.
        if (c > 0.4) { vec2 to = vec2(0.0); for (int i = 0; i < 4; i++) { vec2 q = i < 2 ? vec2(float(i) * 2.0 - 1.0, 0.0) : vec2(0.0, float(i) * 2.0 - 5.0); float n = dist(vUv + q * uPx); if (n + 0.12 < d && abs(blur(n)) < 1.0) to += q; }
          if (dot(to, to) > 0.01) { vec2 n = normalize(to) * uPx * 1.5; vec3 him = textureLod(tDiffuse, vUv + n, 0.0).rgb, u = him - textureLod(tDiffuse, vUv - n, 0.0).rgb; col = mix(col, him, clamp(1.0 - dot(him - here, u) / max(dot(u, u), 1e-4), 0.0, 1.0)); } }
        gl_FragColor = vec4(col, 1.0);
      }`);
  }
  setSize(w, h) { this.half.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); this.soft.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); }
  render(r, write, read) {
    this.halve.material.uniforms.tDiffuse.value = this.lay.material.uniforms.tDiffuse.value = read.texture; this.gather.material.uniforms.tDiffuse.value = this.half.texture; this.gather.material.uniforms.uMost.value = this.from.uAmount.value * this.from.uMax.value;
    for (const [quad, to] of [[this.halve, this.half], [this.gather, this.soft], [this.lay, write]]) { r.setRenderTarget(to); quad.render(r); }
  }
}

// Shortest time between frames, in ms: no limit in play, or sixty a second on a screen that could show twice as many from a battery; about 30 a second for scenes behind a title that
// has been left alone (a computer's screen may be one of 75 or 144, and gets what comes nearest without going under: every third of 75 would be 25); and a once-a-second touch-up of a frozen picture that is covered by a menu.
export const PLAY = { gap: TOUCH ? 10 : 0 }, REST = { gap: TOUCH ? 29 : 24 }, STILL = { gap: 1000 };

/** Walls, floors and ceilings go last of all that's solid, so that no dot of them is worked out only to have somebody drawn in front of it. Otherwise it's in the order three.js would have it, which changes from one material to another as seldom as can be. */
const broad = (o) => { let k = o.userData.broad; if (k === undefined) { const g = o.isInstancedMesh ? o : o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); k = o.userData.broad = o.isMesh && g.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis() > 2 ? 1 : 0; } return k; };
const wallsLast = (a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || broad(a.object) - broad(b.object) || a.material.id - b.material.id || a.materialVariant - b.materialVariant || a.z - b.z || a.id - b.id;

/** The oldest that what the floor mirrors may get, in seconds: what it is on a screen that shows sixty frames in one, and a little over. A faster screen has no need of a new one for every frame while the camera is at rest. Once it stirs by more than `STIR` it does, or what's in the floor would lag behind the floor. */
const MIRRORED = 1 / 60 + 0.0005, STIR = 1e-4;

export class Engine {
  constructor(canvas) {
    this.canvas = canvas;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }));
    r.toneMapping = THREE.CustomToneMapping;
    r.toneMappingExposure = 0.6;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.debug.checkShaderErrors = import.meta.env.DEV; // reading back every shader's log is slow, and only of use to somebody who can mend it
    this.keepShaders();
    this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = false; // where everything is gets worked out once a frame, in `step`, and not again for each time it's drawn
    this.camera = new THREE.PerspectiveCamera(32, 1.6, 0.1, 80);
    this.pmrem = new THREE.PMREMGenerator(r);

    // planar floor reflection
    this.mirrorCam = new THREE.PerspectiveCamera(); this.mirrorCam.mirrors = true; this.mirrored = Infinity; // and how old what's in it is, in seconds
    this.mirrorRT = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 0, depthTexture: new THREE.DepthTexture(512, 512) });
    this.mirrorMat = new THREE.Matrix4();
    // For the rehearsal: one like what the floor mirrors is drawn on, and one like the picture itself, which takes several samples of each dot. A graphics card gets ready for each kind by itself.
    this.stamp = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType }); this.grain = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(16, 16, THREE.UnsignedIntType) });
    // Whoever stays in the light when the rest of the picture goes dark, drawn once more by themselves, and only for how far off they are.
    this.lit = []; this.haze = []; this.said = []; this.also = null; this.themRT = new THREE.WebGLRenderTarget(4, 4, { format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: new THREE.DepthTexture(4, 4) });
    this.them = new THREE.Scene(); this.them.matrixWorldAutoUpdate = false; this.them.overrideMaterial = new THREE.MeshBasicMaterial({ colorWrite: false });
    this.mirrorUniforms = { uRefl: { value: this.mirrorRT.texture }, uReflZ: { value: this.mirrorRT.depthTexture }, uReflMat: { value: this.mirrorMat }, uReflCam: { value: new THREE.Vector3() }, uReflOn: { value: 1 } };
    this.noReflect = new Set();

    this.composer = new EffectComposer(r, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }));
    this.ao = new N8AOPass(this.scene, this.camera, 4, 4);
    Object.assign(this.ao.configuration, { aoRadius: 0.75, distanceFalloff: 0.9, intensity: 2.6, gammaCorrection: false, halfRes: true, depthAwareUpsampling: true, transparencyAware: false });
    this.ao.configuration.color = new THREE.Color(0x05070d);
    this.ao.setQualityMode('Medium');
    // Both inputs have a single mip. The neighbour taps sit inside a loop which some
    // D3D drivers can't take derivatives in, just as in the lens gather.
    const blur = this.ao.standardDenoiseMaterial;
    for (const map of ['tDiffuse', 'sceneDepth']) blur.fragmentShader = blur.fragmentShader.replace(`texture2D(${map}, uv + offset)`, `textureLod(${map}, uv + offset, 0.0)`);
    // The shading has to leave alone whatever smoke or glass hides. Left to itself it finds them by drawing everything see-through twice over, and takes lamplight for something solid,
    // which then shows as a shape with an edge. Here the picture's own alpha says how much of what's solid can still be seen (`OVER` and `ADD` in kit.js see to that), and costs nothing.
    // Lamps count as hidden too (lights.js, neon.js). Shaded by a tenth, a strip light drops out of the bloom, and since the shading is never quite the same twice, its glow came and went as the train rocked.
    this.ao.autoDetectTransparency = false; const last = this.ao.standardCompositerMaterial, clear = 'finalAo = mix(finalAo, 1.0, fogFactor);', black = 'vec3 aoApplied = color * mix(vec3(1.0), sceneTexel.rgb, float(colorMultiply));'; if (![clear, black].every((x) => last.fragmentShader.includes(x))) console.warn('the contact shading has changed: it will show through smoke, or look dirty on bright colours');
    // And it goes towards black, which on anything bright yellow looks like dirt. Something bright and strongly coloured lights its own corners, so there the shade is a deeper colour instead.
    last.fragmentShader = last.fragmentShader.replaceAll('sceneTexel.a)', '1.0)').replace(clear, 'finalAo = mix(1.0, finalAo, clamp(sceneTexel.a, 0.0, 1.0));').replace(black, `vec3 lit = max(sceneTexel.rgb, vec3(0.0)); float top = max(max(lit.r, lit.g), max(lit.b, 1e-4)), low = min(lit.r, min(lit.g, lit.b)); vec3 hue = lit / top;
      vec3 aoApplied = lit * (color + hue * hue * (0.45 * (1.0 - low / top) * min(1.0, top * 1.5)));`);
    this.plain = new Plain(this.ao);
    // What glows comes in by degrees. A strip light down the far end of a train is two pixels thick, and with a hard limit a row of it counted wholly or not at all: rocking by half a pixel made the ceiling flicker.
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.35, 0.55, 1.8); this.bloom.highPassUniforms.smoothWidth.value = 0.8;
    // One pixel that is not a number would be spread by the blur over the whole picture, and black it out. The larger of it and nought is nought.
    // The other end is held too, so that a lamp caught in the edge of something doesn't flare up brighter than the lamp.
    const high = this.bloom.materialHighPassFilter, plainly = 'vec4 texel = texture2D( tDiffuse, vUv );'; high.fragmentShader = high.fragmentShader.replace(plainly, `${plainly} texel = min(max(texel, vec4(0.0)), vec4(6.0));`);
    this.grade = new ShaderPass(GRADE); this.lens = new ShaderPass(FOCUS); this.lens.enabled = false; this.softer = new SoftFocus(this.lens.uniforms); this.softer.enabled = false; this.focus = { at: 5, amount: 0 };
    this.smaa = new SMAAPass(); if (!PHONE) this.smaa._edgesRT.texture.type = THREE.UnsignedByteType; /* whether there's an edge or not is all that's kept there, which takes up half the room this way */ this.smaa._materialWeights.defines.SMAA_MAX_SEARCH_STEPS = '24'; // as it comes, it gives up on the long shallow steps of a door frame or a pole, and leaves them looking drawn by hand
    const film = new OutputPass(); if (!PHONE) { this.alongside(film); r.setOpaqueSort(wallsLast); }
    for (const p of [this.ao, this.plain, this.lens, this.softer, this.bloom, film, this.smaa, this.grade]) this.composer.addPass(p);
    this.fx = this.grade.uniforms;
    // A phone draws the room on a plate whenever it can, and takes fewer passes to finish the picture: see plate.js.
    this.astir = 0; this.lean = { roll: 0, rocks: false }; this.resting = false; this.reach = null; this.plate = PHONE ? new Plate(this) : null; this.finish = PHONE ? new Finish(this, GRADE.fragmentShader) : null; if (PHONE) { this.ao.configuration.autoRenderBeauty = false; const { texture } = this.ao.beautyRenderTarget; texture.minFilter = texture.magFilter = THREE.LinearFilter; }

    this.updaters = [];
    this.tier = 0;
    this.autoQuality = true;
    this.frame = { t: 0, all: [] }; // how long the latest frames took, to judge the machine by
    this.due = 1 / 42; // and how long one may take. Any longer and it's asked to draw less
    this.doubt = null; // while it's finding out whether that would help
    this.timeScale = 1;
    this.time = 0;
    this.onResize = this.onLost = this.onBack = this.onEase = () => {};
    this.pace = () => PLAY; this.beat = new Beat();
    this.stale = true; // the canvas needs drawing whatever the pace
    this.fresh = true; this.drawnAt = 0; // whether the shadows and the reflections both do, and when they last were
    this.idle = false; // set by an updater when there's no need to draw this time
    this.cold = null; // while things are being got ready to draw
    addEventListener('resize', () => this.resize());
    // An iPhone says it has been turned before the page has its new size, and what it says of the window can be out of date even then. The canvas itself never is, so it has the last word, or the picture would stay stretched until the next turn.
    new ResizeObserver(() => { if (canvas.clientWidth !== view.w || canvas.clientHeight !== view.h) this.resize(); }).observe(canvas);
    document.addEventListener('visibilitychange', () => { this.stale = true; });
    // A phone short of memory may take the graphics away, and give them back when it can. three.js puts nearly everything back itself.
    canvas.addEventListener('webglcontextlost', () => this.onLost());
    canvas.addEventListener('webglcontextrestored', () => { this.pmrem = new THREE.PMREMGenerator(r); this.keepShaders(); this.stale = this.fresh = true; this.plate?.spoil(); this.onBack(); });
    this.setTier(1);
  }

  /** The glow is added in along with the film curve, which looks at every dot of the picture anyway, rather than drawn over all of it beforehand. */
  alongside(film) {
    const { bloom } = this, { _fsQuad: quad, blendMaterial } = bloom, plainly = 'gl_FragColor = texture2D( tDiffuse, vUv );', m = film.material;
    if (!m.fragmentShader.includes(plainly)) { console.warn('three.js has another film curve: the glow is drawn by itself again'); return; }
    m.fragmentShader = m.fragmentShader.replace(plainly, `${plainly} gl_FragColor.rgb += texture2D( tGlow, vUv ).rgb;`).replace('uniform sampler2D tDiffuse;', 'uniform sampler2D tDiffuse, tGlow;'); m.uniforms.tGlow = { value: bloom.renderTargetsHorizontal[0].texture };
    const draw = quad.render; quad.render = function (r) { if (this.material !== blendMaterial) draw.call(this, r); };
  }

  // `edges` is how many samples each pixel's outlines are drawn with. SMAA can soften a step but can't put back a bevel or a
  // wire that fell between pixels, and these rooms are full of both. `lens` is how close-ups are blurred, if at all.
  // The first is what the settings call High, the last is Low, and the second is where it starts by itself. On a phone neither contact shading nor SMAA can be told from none at the size it is, so only High has them all the time. But what's sharp in front of a blur has steps along its edges without SMAA.
  static TIERS = PHONE ? [
    { dpr: 1.75, ao: true, mirror: 0.6, edges: 4, smaa: true, lens: 'softer' },
    { dpr: 1.35, ao: false, mirror: 0.5, edges: 4, smaa: 'lens', lens: 'softer' },
    { dpr: 1.15, ao: false, mirror: 0.4, edges: 4, smaa: 'lens', lens: 'softer' },
    { dpr: 1.0, ao: false, mirror: 0.35, edges: 2, smaa: 'lens', lens: 'softer' },
    { dpr: 0.85, ao: false, mirror: 0.25, edges: 0, smaa: true, lens: null },
  ] : [
    { dpr: 1.75, ao: true, mirror: 0.6, edges: 4, smaa: true, lens: 'lens' },
    { dpr: 1.35, ao: true, mirror: 0.45, edges: 4, smaa: true, lens: 'lens' },
    { dpr: 1.0, ao: true, mirror: 0.35, edges: 2, smaa: true, lens: 'lens' },
    { dpr: 0.85, ao: false, mirror: 0.25, edges: 0, smaa: true, lens: null },
  ];

  setTier(i) {
    this.tier = Math.max(0, Math.min(Engine.TIERS.length - 1, i));
    const t = (this.q = Engine.TIERS[this.tier]);
    this.ao.enabled = t.ao;
    this.plain.enabled = !t.ao; this.smaa.enabled = t.smaa === true;
    this.frame = { t: 0, all: [] }; this.doubt = null;
    this.resize();
  }

  resize() {
    const { clientWidth, clientHeight } = this.renderer.domElement, w = Math.max(1, clientWidth), h = Math.max(1, clientHeight), d = Math.min(devicePixelRatio, this.q.dpr);
    this.stale = this.fresh = true; this.plate?.spoil();
    this.renderer.setPixelRatio(d);
    this.renderer.setSize(w, h, false);
    const beauty = this.ao.beautyRenderTarget, edges = w * h * d * d > 4.5e6 ? Math.min(2, this.q.edges) : this.q.edges; // a very fine screen needs it less, and has less memory to spare
    if (beauty.samples !== edges) { beauty.samples = edges; beauty.dispose(); }
    this.composer.setPixelRatio(d);
    this.composer.setSize(w, h);
    this.mirrorRT.setSize(Math.max(1, Math.round(w * d * this.q.mirror)), Math.max(1, Math.round(h * d * this.q.mirror)));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.fx.uAspect.value = w / h;
    // A change of render scale leaves both the framing and the spot
    // under a held finger alone. A change of viewport invalidates both.
    if (w !== view.w || h !== view.h) {
      view.w = w; view.h = h;
      this.onResize(w, h);
    }
  }

  /** three.js throws a shader away with the last thing that used it, which here is at the end of every round, only to make it again for the next. So each has one more user put down for it. */
  keepShaders() { const all = this.renderer.info.programs, push = all.push; all.push = function (p) { p.usedTimes++; return push.call(this, p); }; held.clear(); }
  /**
   * Has every shader the scene will need made now, hidden things and all, side by side in the background. Left to itself each is made when it's first seen, and the game
   * stops for it. It's done as if drawing to a texture, since that's where the picture goes first and a shader is made to suit where it draws. Nothing is drawn until they're done.
   */
  warm(work = this.cold?.work ?? null) { const r = this.renderer; r.setRenderTarget(this.stamp); r.compile(this.scene, this.camera); r.setRenderTarget(null); this.finish?.warm(); this.cold = { since: performance.now(), made: 0, of: 1, share: 0, rehearsal: null, sent: null, work, thin: thinner(this.scene) }; } // `work`: something to get on with meanwhile, so many milliseconds at a time, that has to be finished before anything is drawn. It says whether any is left
  /**
   * Whether everything can be drawn without a stop. Asking moves it along: once the shaders are made there's a rehearsal, and once the graphics card has finished with that, it's ready.
   * `slowly` has the rehearsal done a bit at a time as well, for a loading screen that wants to show how it's going: see `readiness`. Nothing else in the scene may change until it's over.
   */
  warmed(slowly = false) {
    const c = this.cold, gl = this.renderer.getContext(); if (!c) return true;
    const { programs } = this.renderer.info, made = c.rehearsal ? c.made : programs.filter((p) => p.isReady()).length; if (made > c.made) { c.made = made; c.since = performance.now(); } c.of = programs.length;
    const late = performance.now() - c.since > 6000 || gl.isContextLost(); // nothing has come of it for so long that whatever has gone wrong, it's better to carry on
    gl.getError(); // Chrome only hears how things are getting on when it's made to ask the graphics card something, and with nothing being drawn there's nothing else to ask
    const making = !late && !c.rehearsal && made < programs.length;
    for (const k of ['thin', 'work']) if (c[k]) { if (c[k](late ? Infinity : making ? 30 : 150)) return false; c[k] = null; } // in short goes while there are shaders to wait for, and then in long ones
    if (!c.sent) { if (making) return false; c.rehearsal ??= this.rehearse(slowly); let go; const till = performance.now() + 40; do { go = c.rehearsal.next(); gl.getError(); } while (!go.done && performance.now() < till); if (!go.done) { c.share = go.value; return false; } c.sent = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); return false; }
    if (!late && gl.getSyncParameter(c.sent, gl.SYNC_STATUS) !== gl.SIGNALED) return false;
    gl.deleteSync(c.sent); this.cold = null; return true;
  }
  /** How far that has got: up to 1 while the shaders are being made, up to 2 while what's left of the other work is done, up to 3 in the rehearsal, and 3 when it's only for the graphics card to finish. */
  get readiness() { const c = this.cold; return !c || c.sent ? 3 : c.rehearsal ? 2 + c.share : c.made < c.of ? c.made / c.of : c.thin || c.work ? 1 : 2; }
  /**
   * Draws every last thing, hidden or behind the camera, the size of a stamp: what a graphics card only sees to when it first draws something is then out of the way.
   * If it's to go `slowly` that's a few shaders at a time, since it's for each of those that there's something to see to. It says what share of it is done after every few.
   */
  *rehearse(slowly) {
    const r = this.renderer, undo = [], set = (o, k, v) => { const was = o[k]; o[k] = v; undo.push(() => { o[k] = was; }); };
    this.scene.traverse((o) => { if (o.isLight) return; if (!o.visible) set(o, 'visible', true); if (o.frustumCulled) set(o, 'frustumCulled', false); if (o.isInstancedMesh && !o.count) set(o, 'count', 1); });
    // Rehearsal samples the floor before its first reflection. After a resize,
    // let the target resize its depth texture before a sampler can upload it
    // using the previous dimensions and leave the framebuffer incomplete.
    r.initRenderTarget(this.mirrorRT); this.scene.updateMatrixWorld(); if (this.plate) { r.initRenderTarget(this.plate.target); this.camera.layers.enableAll(); }
    const { samples } = this.ao.beautyRenderTarget; if (this.grain.samples !== samples) { this.grain.samples = samples; this.grain.dispose(); }
    const lots = new Map(), layers = []; this.scene.traverse((o) => { if (!o.material) return; layers.push([o, o.layers.mask]); const by = r.properties.get([o.material].flat()[0]).currentProgram ?? null; if (lots.has(by)) lots.get(by).add(o); else lots.set(by, new Set([o])); });
    const each = [...lots.values()], goes = slowly ? Math.ceil(each.length / 4) : 1, to = samples ? [this.stamp, this.grain] : [this.stamp], whole = goes * (to.length + 1); let gone = 0;
    const inGoes = function* (draw) { for (let k = 0; k < goes; k++) { if (goes > 1) { const now = each.slice(k * 4, k * 4 + 4); for (const [o, mask] of layers) o.layers.mask = now.some((lot) => lot.has(o)) ? mask : 0; } draw(); if (slowly && ++gone < whole) yield gone / whole; } for (const [o, mask] of layers) o.layers.mask = mask; };
    for (const at of to) yield* inGoes(() => { r.shadowMap.autoUpdate = at === to[0]; r.setRenderTarget(at); r.render(this.scene, this.camera); r.setRenderTarget(null); }); r.shadowMap.autoUpdate = false;
    // Then as they're drawn for whoever has been caught out: by themselves, with no lamps, for which three.js makes other shaders. Whichever of them it turns out to be, smoke, bubbles and all, it's been done. A bubble is new when it's needed, and keeps to the shader it's first drawn with, so here each has a new material.
    const { haze, said } = this; this.haze = []; this.said = []; this.scene.traverse((o) => { if (o.isLight) set(o, 'visible', false); else if (o.isSprite) { const m = o.material.clone(); set(o, 'material', m); undo.push(() => m.dispose()); this.said.push(o); } else if (o.userData.veil) this.haze.push(o); }); yield* inGoes(() => this.drawThem([this.scene])); this.haze = haze; this.said = said;
    for (const f of undo) f(); this.fresh = true; if (this.plate) this.plate.rest();
  }

  /** Lets a standard material mirror the room; used by floors and puddles. */
  /** `fade` melts what's far off the floor, so that a bright shirt doesn't lie in it as a patch by itself, a long way from the shoes it goes with. `walk` is for the floor itself: [where it starts to fall into shade towards you, how much of its pattern goes there, how much of its light, and how worn the way along the row is]. */
  reflective(mat, { strength = 0.6, base = 0.08, haze = 1, distort = 0.08, power = 4, fade = 0, wet = false, walk = null } = {}) {
    const u = this.mirrorUniforms;
    // The mirror has the lamps in it already, and shows them as they are. Left alone, each would also be a round white blob with nothing above it to explain it.
    const dull = 'vec3 spot = reflectedLight.directSpecular; outgoingLight += spot * (.3 / (1. + 4. * max(spot.r, max(spot.g, spot.b))) - 1.);';
    // Whatever lights the room is drawn out into a long streak towards you, as on any floor that has been polished and then walked on. Most lamps hang too high for the mirror, which only sees as much of the room as the picture does.
    const streaks = `vec3 foot = vec3(vAt.x, 0., vAt.y), toEye = normalize(cameraPosition - foot), away = reflect(-toEye, nW); float al = .07 + 1.25 * rg * rg; al *= al;
          for (int i = 0; i < ${LAMPS}; i++) {
            vec4 l = uLampAt[i]; if (l.y < .1) continue; // half of l.w to either side of l.x, and from all that the part that's nearest to where the eye is sent
            vec3 to = vec3(clamp(foot.x + away.x * (l.y / max(away.y, .06)), l.x - l.w, l.x + l.w), l.yz) - foot; float far2 = dot(to, to); vec3 half_ = normalize(to * inversesqrt(far2) + toEye);
            float nh = clamp(dot(nW, half_), 0., 1.), q = nh * nh * (al - 1.) + 1., glaze = .06 + .94 * pow(1. - clamp(dot(toEye, half_), 0., 1.), 5.);
            outgoingLight += uLampC[i] * (.022 * al / (q * q)) * glaze / (1. + .1 * far2); // the rougher it is, the wider and fainter
          }`;
    const own = { uRStr: { value: strength }, uRBase: { value: base }, uRHaze: { value: haze }, uRDist: { value: distort }, uRPow: { value: power }, uRFade: { value: fade }, ...(walk && { uWalk: { value: new THREE.Vector4(...walk) }, uLampAt: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4()) }, uLampC: { value: Array.from({ length: LAMPS }, () => new THREE.Color(0)) } }) };
    mat.userData.refl = own;
    mat.onBeforeCompile = (s) => {
      hookLights(s); Object.assign(s.uniforms, u, own);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uReflMat; varying vec4 vRefl;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvRefl = uReflMat * modelMatrix * vec4(transformed, 1.0);');
      if (walk) {
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt;').replace('#include <project_vertex>', '#include <project_vertex>\nvAt = (modelMatrix * vec4(transformed, 1.0)).xz;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
          varying vec2 vAt; uniform vec4 uWalk, uLampAt[${LAMPS}]; uniform vec3 uLampC[${LAMPS}]; float dent(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
          float scuff(vec2 p){ vec2 i = floor(p), f = p - i; f *= f * (3. - 2. * f); return mix(mix(dent(i), dent(i + vec2(1., 0.)), f.x), mix(dent(i + vec2(0., 1.)), dent(i + 1.), f.x), f.y); }`)
          .replace('#include <map_fragment>', `#include <map_fragment>
          float trod = uWalk.w * smoothstep(.35, 1.15, vAt.y) * (1. - smoothstep(1.7, 3.1, vAt.y)) * smoothstep(.22, .78, scuff(vAt * vec2(1.1, 2.3)) * .62 + scuff(vAt * vec2(4.1, 9.) + 7.) * .38), off = smoothstep(uWalk.x, uWalk.x + 3.4, vAt.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * textureLod(map, vMapUv, 12.).rgb, max(off * uWalk.y, trod * .42)) * (1. - uWalk.z * off) * (1. - .09 * trod);`)
          .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor = min(1., roughnessFactor + trod * .16);`);
      }
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform sampler2D uRefl; uniform highp sampler2D uReflZ; uniform vec3 uReflCam; uniform float uReflOn, uRStr, uRBase, uRHaze, uRDist, uRPow, uRFade; varying vec4 vRefl;
        float beyondAt(vec2 at, float none) { float z = textureLod(uReflZ, at, 0.).r; return z > .9999 ? none : clamp(1. - vRefl.w * (uReflCam.y + uReflCam.z - (z * 2. - 1.) * (uReflCam.z - uReflCam.y)) / (2. * uReflCam.y * uReflCam.z), 0., 1.); }`)
        .replace('#include <opaque_fragment>', `{
          vec3 nW = inverseTransformDirection(normal, viewMatrix);
          vec2 ruv = vRefl.xy / vRefl.w, size = vec2(textureSize(uRefl, 0));
          // Half the angle the floor scatters light over, as a share of the picture's height, and how much of the way there lies beyond the floor: none where something touches it.
          float rg = clamp(roughnessFactor, 0.0, 1.0), cone = (.015 + 2. * rg * rg) * uRHaze * uReflCam.x, here = beyondAt(ruv, 0.), beyond = here * .2;
          for (int i = 0; i < 4; i++) beyond += .2 * beyondAt(ruv + vec2(0., (float(i) - 1.5) * .5 * cone * here), here);
          float melt = uRFade * smoothstep(.08, .36, beyond); cone *= 1. + 3. * melt;
          ruv += nW.xz * uRDist * beyond; // a bump bends it by more the further off it is
          // Seen at a slant it's smeared towards you, a few times as long as it is wide.
          float gap = max(cone * beyond * .25, .32 / size.y), lod = max(.4, log2(gap * size.y) + .35), sum = 0.; vec3 acc = vec3(0.);
          ${wet ? 'vec2 turn = fwidth(nW.xz) * uRDist * beyond * size; lod = max(lod, log2(max(1., max(turn.x, turn.y))));' : '' /* along the lip of a puddle one dot of the screen takes in half the room. Picking a single point out of all that would make the glint there a row of dots */}
          for (int i = 0; i < 9; i++) { float t = float(i) - 4., k = exp(-.14 * t * t); acc += k * min(textureLod(uRefl, ruv + gap * vec2((mod(float(i), 2.) - .5) * 1.5 * size.y / size.x, t), lod).rgb, vec3(6.)); sum += k; }
          acc *= (1. - .86 * melt) / sum;
          ${wet ? '' : dull}
          float fr = uRBase + (1.0 - uRBase) * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), uRPow);
          outgoingLight += acc * fr * uRStr * (1.0 - rg * 0.75) * uReflOn;
          ${walk ? streaks : ''}
        }
        #include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => `reflective${walk ? 'walk' : ''}${wet ? 'wet' : ''}`;
    return mat;
  }

  renderMirror(c = this.camera) {
    const m = this.mirrorCam;
    c.updateMatrixWorld();
    const p = new THREE.Vector3().setFromMatrixPosition(c.matrixWorld);
    const q = new THREE.Vector3(0, 0, -1).transformDirection(c.matrixWorld).add(p);
    const up = new THREE.Vector3(0, 1, 0).transformDirection(c.matrixWorld);
    m.position.set(p.x, -p.y, p.z);
    m.up.set(up.x, -up.y, up.z);
    m.lookAt(q.x, -q.y, q.z);
    m.updateMatrixWorld();
    m.projectionMatrix.copy(c.projectionMatrix); m.projectionMatrix.elements[8] *= -1; // left and right are the other way round in a mirror, which shows as soon as the picture isn't centred
    m.projectionMatrixInverse.copy(m.projectionMatrix).invert();
    this.mirrorMat.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
    this.mirrorUniforms.uReflCam.value.set(c.projectionMatrix.elements[5] / 2, c.near, c.far);
    const hidden = [];
    this.noReflect.forEach((o) => { if (o.visible) { o.visible = false; hidden.push(o); } });
    const r = this.renderer;
    r.setRenderTarget(this.mirrorRT);
    r.clear();
    r.render(this.scene, m);
    r.setRenderTarget(null);
    hidden.forEach((o) => { o.visible = true; });
    r.shadowMap.autoUpdate = false;
  }

  /** Draws every frame in play, and no more often than `pace()` asks when there is little to see. */
  start() {
    let last = performance.now(), was = null, turn = last;
    const tick = (stamp) => {
      requestAnimationFrame(tick); const beat = (stamp - turn) / 1000, now = this.beat.steady(stamp); turn = stamp;
      const pace = this.pace(stamp), resume = was === STILL && pace !== was, gap = resume ? 0 : now - last;
      if (pace !== was) { was = pace; this.frame = { t: 0, all: [] }; this.doubt = null; } // never judge the machine on a deliberate slowdown
      if (this.doubt && this.wonder(beat)) return;
      if (!resume && gap < pace.gap && !this.stale) return;
      last = now; this.stale = false; this.resting = pace === REST;
      const seen = this.step(pace === STILL ? 0 : Math.min(gap / 1000, 0.05));
      if (!seen) this.frame = { t: 0, all: [] }; else if (pace !== STILL) this.watchQuality((gap - (pace === REST ? REST.gap : 0)) / 1000); // at rest, only by what it took on top
    };
    requestAnimationFrame(tick);
  }

  /** Blurs whatever is far from `focus.at` metres, and picks out whoever stays in the light. Both go by the picture's depth, which with several samples to a pixel takes some working out, so it's only asked for when it's needed. */
  aim() {
    const { uAlso, uToWorld, uReach, tDepth, tThem } = this.fx, { x, z } = this.also?.position ?? uAlso.value, shame = this.fx.uShame.value > 0.002, beauty = this.ao.beautyRenderTarget; uAlso.value.set(x, z, this.also ? 1 : 0);
    if (shame) { tDepth.value = beauty.depthTexture; tThem.value = this.themRT.depthTexture; this.fx.tHaze.value = this.themRT.texture; uReach.value.set(this.camera.near, this.camera.far); uToWorld.value.multiplyMatrices(this.camera.matrixWorld, this.camera.projectionMatrixInverse); this.drawThem(this.lit); }
    const u = this.lens.uniforms, a = this.q.lens ? this.focus.amount : 0, on = a > 0.02; this.lens.enabled = on && this.q.lens === 'lens'; this.softer.enabled = on && this.q.lens === 'softer'; this.smaa.enabled = this.q.smaa === true || (on && this.q.smaa === 'lens'); beauty.resolveDepthBuffer = this.q.ao || shame || on; if (!on) return;
    u.tDepth.value = beauty.depthTexture; u.uFocus.value = this.focus.at; u.uTilt.value = this.focus.tilt ?? 0; u.uAmount.value = a; u.uNear.value = this.camera.near; u.uFar.value = this.camera.far;
    const s = this.renderer.getDrawingBufferSize(new THREE.Vector2()); u.uPx.value.set(1 / s.x, 1 / s.y); u.uMax.value = s.y * 0.0115; u.uTaps.value = Math.round(Math.min(80, Math.max(41, u.uMax.value * 3.3)));
  }

  /** Draws them once more, by themselves, and only for how far off they are. */
  drawThem(who) {
    const r = this.renderer, s = r.getDrawingBufferSize(new THREE.Vector2()), on = r.shadowMap.autoUpdate; if (this.themRT.width !== s.x || this.themRT.height !== s.y) this.themRT.setSize(s.x, s.y);
    this.them.children = who; r.shadowMap.autoUpdate = false; r.setRenderTarget(this.themRT); r.clear(); r.render(this.them, this.camera);
    // What a man's own shader moves has to be moved here too, or the light falls on where he would have been without it.
    const plain = this.them.overrideMaterial, clear = r.autoClear; r.autoClear = false; for (const m of who) m.traverse((o) => { const { melted } = o.userData; if (melted) { this.them.children = melted.parts; this.them.overrideMaterial = melted.shape; r.render(this.them, this.camera); } });
    if (this.haze.length) { this.them.children = this.haze; this.them.overrideMaterial = null; r.render(this.them, this.camera); } // how thick the smoke is, in the red
    if (this.said.length) { const was = this.said.map(({ material: m }) => { const { colorWrite } = m; m.colorWrite = false; return colorWrite; }); this.them.children = this.said; this.them.overrideMaterial = null; r.render(this.them, this.camera); this.said.forEach(({ material: m }, i) => { m.colorWrite = was[i]; }); } // and what they've got to say, all of it, or the dark would cut it in two at the height of their heads
    r.autoClear = clear; this.them.overrideMaterial = plain; r.setRenderTarget(null); r.shadowMap.autoUpdate = on; this.them.children = [];
  }

  /** Whether it's a new shot, or so much later that nothing in it is where it was. Or, with a smaller `much`, whether the camera has stirred at all. */
  moved(much = 0.5) {
    const now = this.camera.matrixWorld.elements, was = this.seen ??= new Float64Array(16); this.camera.updateMatrixWorld(); let far = this.fresh || Math.abs(this.time - this.drawnAt) > 0.1 ? 1 : 0; for (let i = 0; i < 16; i++) { far += Math.abs(now[i] - was[i]); was[i] = now[i]; }
    this.drawnAt = this.time; this.fresh = false; return far > much;
  }
  /** What's drawn afresh along with the picture. On a phone the shadows and what the floor mirrors take turns: each is then a sixtieth of a second old every other time, which can't be seen unless it's a new shot. */
  turn() { return this.moved() ? 'both' : (this.last = this.last === 'mirror' ? 'shadows' : 'mirror'); }
  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    this.time += dt; this.idle = false;
    for (const u of this.updaters) u(dt, this.time, dtRaw);
    if (this.idle || !this.warmed()) return false; // nothing to see yet: what was last drawn stays up
    this.fx.uTime.value = this.time % 10; if (PHONE) { this.sparing(); return true; }
    const { shadowMap } = this.renderer; this.scene.updateMatrixWorld(); shadowMap.autoUpdate = true;
    this.mirrored += dtRaw; if (this.moved(STIR) || this.mirrored + dtRaw > MIRRORED) { this.mirrored = 0; this.renderMirror(); } this.aim(); // it's done now if by the next frame it would be too old
    this.composer.render(dtRaw); shadowMap.autoUpdate = false; return true;
  }
  /** The same on a phone, with whatever needn't be drawn afresh taken off the plate. */
  sparing() {
    const { plate, camera: c, lean, renderer: r, scene } = this; scene.updateMatrixWorld(); c.updateMatrixWorld();
    const plan = plate.plan(c, lean, this.astir, this.resting), turn = plan ? null : this.turn(), does = (k, whole) => (plan ? plan.includes(k) : turn === 'both' || turn === whole); if (plan?.includes('m')) this.fresh = false;
    r.shadowMap.autoUpdate = does('s', 'shadows'); if (does('m', 'mirror')) this.renderMirror(plan ? plate.cam : c); this.aim();
    const band = plan && this.reach && !lean.rocks && !this.q.ao && !this.smaa.enabled && !this.softer.enabled && !this.lens.enabled && this.fx.uShame.value <= 0.002 ? plate.span(c, this.reach) : null; // a man who has been caught out is lit by how far off he is, and whatever is blurred goes by that too: they need the whole of it
    if (plan) { if (plan.includes('r')) plate.make(lean.rocks); plate.over(lean, band); } else { r.setRenderTarget(this.ao.beautyRenderTarget); r.render(scene, c); }
    this.finish.render(!plan || plan.includes('g'), band);
  }

  /**
   * Draws less when the machine can't keep up. That's judged over two seconds, or one if it's nowhere near, however few frames there were in them: a slow phone would take a quarter of a minute over
   * a hundred. The slowest few are left out, since that's the machine seeing to something else.
   */
  watchQuality(raw) {
    const f = this.frame; if (!this.autoQuality || this.tier === Engine.TIERS.length - 1 || document.hidden || raw > 1) return;
    f.t += raw; if (f.t < 0.5) return; // the first of them still have the change of scene to get over
    f.all.push(raw); if (f.t < (f.again ? 2.6 : 1.6) || f.all.length < 4) return;
    const all = [...f.all].sort((a, b) => a - b).slice(0, Math.min(f.all.length - 1, Math.ceil(f.all.length * 0.85))), each = all.reduce((s, v) => s + v, 0) / all.length;
    if (!f.again && each < this.due * 1.6) { f.again = true; return; } this.frame = { t: 0.5, all: [] };
    if (each > this.due) this.doubt = { each, beat: 1, left: 4 };
  }
  /** A phone that's saving its battery shows thirty frames a second however little there is in them, and it would lose its looks for nothing. So first a few go by with nothing drawn, to see how soon the screen would take the next. True until that's known. */
  wonder(beat) {
    const d = this.doubt; d.beat = Math.min(d.beat, beat); if (d.left-- > 0) return true;
    this.doubt = null; this.due = Math.max(1 / 42, d.beat * 1.4); if (d.each > this.due) { this.setTier(this.tier + (d.each > this.due * 1.6 ? 2 : 1)); this.onEase(this.tier); }
    return false;
  }

  project(v, out = {}) {
    const p = v.clone().project(this.camera);
    out.x = (p.x * 0.5 + 0.5) * view.w;
    out.y = (-p.y * 0.5 + 0.5) * view.h;
    return out;
  }
}
