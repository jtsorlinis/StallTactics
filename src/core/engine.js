// Renderer, planar reflections, post-processing and adaptive quality.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { N8AOPass } from 'n8ao';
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
    uSpot: { value: new THREE.Vector4() }, uMen: { value: [0, 1].map(() => new THREE.Vector2(99, 99)) }, uArms: { value: Array.from({ length: 8 }, () => new THREE.Vector3(99, 99, 99)) }, uWare: { value: Array.from({ length: 4 }, () => new THREE.Vector3(1, 1, 1)) }, uToWorld: { value: new THREE.Matrix4() }, tDepth: { value: null },
    uTitleScale: { value: 0 }, uIris: { value: 99 }, uIrisAt: { value: new THREE.Vector2(0.5, 0.5) }, uIrisColor: { value: srgb(0x0d1420) },
    uRim: { value: srgb(0xffc400) },
    uWindow: { value: new THREE.Vector4() }, uInspect: { value: new THREE.Vector4() },
    uLines: { value: 0 }, uLinesAt: { value: new THREE.Vector2(0.5, 0.5) },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */`
    varying vec2 vUv;
    uniform sampler2D tDiffuse;
    uniform float uTime, uAspect, uVignette, uSat, uContrast, uDanger, uShame, uFlash, uDim, uIris, uTitleScale, uLines;
    uniform vec3 uShadow, uHigh, uDangerColor, uIrisColor, uRim;
    uniform vec4 uWindow, uInspect;
    uniform vec2 uIrisAt, uLinesAt, uMen[2]; uniform vec3 uArms[8], uWare[4]; uniform vec4 uSpot; uniform mat4 uToWorld; uniform sampler2D tDepth;
    // Whether what's here belongs to the two men the scene is about: whatever is close about either of them and out from the wall, their arms, which do reach that far, and the floor at their feet.
    // A hand is taken whole, thumb and all, by going well out from the arm and then leaving out the porcelain it's reaching over, whose shape is known.
    float spot(vec2 uv){
      vec4 q = uToWorld * vec4(vec3(uv, texture2D(tDepth, uv).x) * 2.0 - 1.0, 1.0); vec3 p = q.xyz / q.w; float on = smoothstep(0.64, 0.7, p.z) * (1.0 - smoothstep(0.62, 0.75, p.y)) * (1.0 - smoothstep(0.3, 0.95, length(vec2(max(0.0, abs(p.x - uSpot.x) - uSpot.y), p.z - uSpot.w))));
      for (int i = 0; i < 2; i++) on = max(on, smoothstep(0.49, 0.55, p.z) * (1.0 - smoothstep(0.46, 0.52, distance(p.xz, uMen[i]))));
      float arm = 9.0; for (int i = 0; i < 8; i += 2) { vec3 a = p - uArms[i], d = uArms[i + 1] - uArms[i]; arm = min(arm, length(a - d * clamp(dot(a, d) / max(dot(d, d), 1e-5), 0.0, 1.0))); }
      p.x -= uMen[0].x; p.x -= 0.96 * floor(p.x / 0.96 + 0.5); vec3 b = abs(p - uWare[0]) - uWare[1]; float ware = min(max(b.x, max(b.y, b.z)), (length((p - uWare[2]) / uWare[3]) - 1.0) * 0.24);
      on = max(on, smoothstep(0.0, 0.012, ware) * (1.0 - smoothstep(0.15, 0.18, arm)));
      return on;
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
      // Inspect a narrow row with a crop from this very frame. No second
      // scene render and no canvas readback on a phone.
      float rim = 99., shade = 1.;
      if (uWindow.w > 0.) {
        vec2 d = (vUv - uWindow.xy) * vec2(uAspect, 1.);
        float px = uInspect.w;
        rim = rbox(d, uWindow.zw, px * 16.) / px;
        shade = .62 + .38 * smoothstep(0., 14., rbox(d + vec2(0., 5. * px), uWindow.zw, px * 19.) / px);
        if (rim < 0.) {
          vec2 p = uInspect.xy + (vUv - uWindow.xy) / uInspect.z;
          vec2 texel = 1. / vec2(textureSize(tDiffuse, 0));
          col = textureLod(tDiffuse, p, 0.).rgb;
          vec3 near = textureLod(tDiffuse, p + vec2(texel.x,0.), 0.).rgb + textureLod(tDiffuse, p - vec2(texel.x,0.), 0.).rgb
                    + textureLod(tDiffuse, p + vec2(0.,texel.y), 0.).rgb + textureLod(tDiffuse, p - vec2(0.,texel.y), 0.).rgb;
          col = clamp(col + .16 * (4. * col - near), 0., 1.);
        }
      }
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      // shame: the room goes cold and dark, and leaves the two of them in the light
      float away = 0.0; if (uShame > 0.002) { if (uSpot.z > 0.0) { vec2 e = fwidth(vUv) * 0.75; away = uShame * (1.0 - smoothstep(0.4, 1.0, 0.25 * (spot(vUv + e) + spot(vUv - e) + spot(vUv + vec2(e.x, -e.y)) + spot(vUv - vec2(e.x, -e.y))))); } else away = uShame * smoothstep(0.12, 0.5, length(c * vec2(0.8, 0.92))); }
      col = mix(vec3(l), col, uSat * (1.0 - away * 0.72));
      col = (col - 0.5) * uContrast + 0.5;
      col = col * uHigh + uShadow * (1.0 - smoothstep(0.0, 0.55, l));
      col *= mix(vec3(1.0), vec3(0.6, 0.68, 0.86), away);
      float v = smoothstep(0.18, 0.86, length(c * vec2(1.0, 0.86)) * 1.28);
      col *= 1.0 - v * (uVignette + away * 0.5) * step(0., rim);
      col *= 1.0 - uDim;
      float edge = smoothstep(0.24, 0.74, length(c * vec2(1.0, 0.9)));
      col = mix(col, uDangerColor, edge * uDanger * 0.55);
      col += uFlash * vec3(1.0, 0.96, 0.86);
      if (rim < 5.) {
        vec3 line = mix(uRim, uIrisColor, smoothstep(1.6, 2.5, rim));
        col = mix(line, col * (rim > 0. ? shade : 1.), smoothstep(3.5, 4.5, rim) + 1. - smoothstep(-1., 0., rim));
      } else col *= shade;
      // Interleaved gradient noise anchored to the display. Dither a code value without making still walls crawl.
      float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      col += (dither - 0.5) / 255.0;
      if (uLines > 0.002) {
        // Two sets of wedges, broad and fine, that come to a point on the way in. They're drawn afresh fourteen times a second, as if by hand.
        vec2 q = (vUv - uLinesAt) * vec2(uAspect, 1.0); float r = length(q), t = floor(uTime * 14.0), turn = atan(q.y, q.x) / 6.2832 + 0.5, px = fwidth(vUv.y), ink = 0.0;
        for (int j = 0; j < 2; j++) {
          float n = j == 0 ? 44.0 : 116.0, a = turn * n, i = floor(a), h = hash(vec2(i + float(j) * 71.0, t)), k = hash(vec2(t + 9.0, i * 1.7 + float(j))), from = (j == 0 ? 0.5 : 0.4) + 0.42 * k + (1.0 - uLines) * 0.5, aa = n / (6.2832 * max(r, 0.05)) * px;
          ink = max(ink, step(j == 0 ? 0.42 : 0.3, h) * smoothstep(aa, -aa, abs(a - i - 0.5) - min(0.42, (r - from) * (j == 0 ? 0.62 : 0.8))) * step(from, r));
        }
        col = mix(col, vec3(0.015, 0.014, 0.022), ink * min(1.0, uLines * 1.25) * 0.92);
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
const FOCUS = {
  uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, uNear: { value: 0.1 }, uFar: { value: 80 }, uFocus: { value: 5 }, uTilt: { value: 0 }, uAmount: { value: 0 }, uMax: { value: 12 }, uTaps: { value: 41 }, uPx: { value: new THREE.Vector2() } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */`
    varying vec2 vUv; uniform sampler2D tDiffuse, tDepth; uniform float uNear, uFar, uFocus, uTilt, uAmount, uMax, uTaps; uniform vec2 uPx;
    float dist(vec2 uv){ float z = textureLod(tDepth, uv, 0.0).x * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
    float blur(float d){ return clamp((abs(d * (1.0 - (vUv.x * 2.0 - 1.0) * uTilt) - uFocus) - 0.45) / d * 2.1, 0.0, 1.0) * uAmount * uMax; }
    // How much what's at n stands sharp in front of what's at d. The front of a head is nearer than its own rim too, but about as blurred, and then there's nothing to keep apart
    float before(float n, float d){ float a = blur(n), b = blur(d); return step(n + 0.12, d) * (1.0 - smoothstep(0.5, 2.5, a)) * smoothstep(0.1, 0.25, (b - a) / uMax); }
    void main(){
      vec3 here = texture2D(tDiffuse, vUv).rgb; float d0 = dist(vUv), c0 = blur(d0), most = uMax * uAmount, reach = min(most, c0 * 1.3 + 1.2); vec2 lean = vec2(0.0);
      // It only looks as far round as the blur here goes, or a few samples would have to do for a small blur and a pinhole of light would come out as a ring of dots. Further, where something nearer spreads wider than that
      for (int i = 0; i < 12; i++) { float f = float(i) + 0.5, a = f * 2.39996, d = dist(vUv + vec2(cos(a), sin(a)) * sqrt(f / 12.0) * most * uPx), c = blur(d) + 1.2; if (d < d0 && c > reach) reach = min(most, c); }
      float w0 = max(1.0, uTaps / (3.14 * reach * reach)), w = w0; vec3 sum = here * w0;
      // The same pattern at every pixel. Turned a different way at each, it would leave a grain along everything it blurs
      for (int i = 1; i < 84; i++) {
        float f = float(i), r = sqrt(f / uTaps) * reach, a = f * 2.39996; if (f > uTaps) break; vec2 at = vec2(cos(a), sin(a)), uv = vUv + at * r * uPx;
        float d = dist(uv), c = blur(d); if (d > d0) c = min(c, c0 * 1.3); float s = before(d, d0), k = smoothstep(r - 1.2, r + 1.2, c) * smoothstep(0.0, 1.5, c); k *= 1.0 - s; lean += at * s; sum += min(textureLod(tDiffuse, uv, 0.0).rgb, vec3(9.0)) * k; w += k;
      }
      // With something nearer and sharper close by, once more without the pixels along its outline. They're partly him, though they lie as deep as the wall, and would leave a faint line of his colour a little way off him
      if (c0 > 0.5 && dot(lean, lean) > 0.01) {
        lean = normalize(lean) * uPx * 1.5; w = w0 * (1.0 - 0.98 * before(dist(vUv + lean), d0)); sum = here * w;
        for (int i = 1; i < 84; i++) {
          float f = float(i), r = sqrt(f / uTaps) * reach, a = f * 2.39996; if (f > uTaps) break; vec2 uv = vUv + vec2(cos(a), sin(a)) * r * uPx;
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

// Shortest time between frames, in ms: no limit in play, about 30 a second for scenes behind a title,
// and a once-a-second touch-up of a frozen picture that is covered by a menu.
export const PLAY = { gap: 0 }, REST = { gap: 29 }, STILL = { gap: 1000 };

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
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(32, 1.6, 0.1, 80);
    this.pmrem = new THREE.PMREMGenerator(r);

    // planar floor reflection
    this.mirrorCam = new THREE.PerspectiveCamera();
    this.mirrorRT = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 0, depthTexture: new THREE.DepthTexture(512, 512) });
    this.mirrorMat = new THREE.Matrix4();
    this.stamp = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType }); // for the rehearsal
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
    this.plain = new RenderPass(this.scene, this.camera);
    this.plain.enabled = false;
    // What glows comes in by degrees. A strip light down the far end of a train is two pixels thick, and with a hard limit a row of it counted wholly or not at all: rocking by half a pixel made the ceiling flicker.
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.35, 0.55, 1.8); this.bloom.highPassUniforms.smoothWidth.value = 0.8;
    // One pixel that is not a number would be spread by the blur over the whole picture, and black it out. The larger of it and nought is nought.
    // The other end is held too, so that a lamp caught in the edge of something doesn't flare up brighter than the lamp.
    const high = this.bloom.materialHighPassFilter, plainly = 'vec4 texel = texture2D( tDiffuse, vUv );'; high.fragmentShader = high.fragmentShader.replace(plainly, `${plainly} texel = min(max(texel, vec4(0.0)), vec4(6.0));`);
    this.grade = new ShaderPass(GRADE); this.lens = new ShaderPass(FOCUS); this.lens.enabled = false; this.focus = { at: 5, amount: 0 };
    this.smaa = new SMAAPass(); this.smaa._materialWeights.defines.SMAA_MAX_SEARCH_STEPS = '24'; // as it comes, it gives up on the long shallow steps of a door frame or a pole, and leaves them looking drawn by hand
    for (const p of [this.ao, this.plain, this.lens, this.bloom, new OutputPass(), this.smaa, this.grade]) this.composer.addPass(p);
    this.fx = this.grade.uniforms;

    this.updaters = [];
    this.tier = 0;
    this.autoQuality = true;
    this.frame = { n: 0, t: 0 };
    this.timeScale = 1;
    this.time = 0;
    this.onResize = this.onLost = this.onBack = () => {};
    this.pace = () => PLAY;
    this.stale = true; // the canvas needs drawing whatever the pace
    this.idle = false; // set by an updater when there's no need to draw this time
    this.cold = null; // while things are being got ready to draw
    addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => { this.stale = true; });
    // A phone short of memory may take the graphics away, and give them back when it can. three.js puts nearly everything back itself.
    canvas.addEventListener('webglcontextlost', () => this.onLost());
    canvas.addEventListener('webglcontextrestored', () => { this.pmrem = new THREE.PMREMGenerator(r); this.keepShaders(); this.stale = true; this.onBack(); });
    this.setTier(Math.min(devicePixelRatio, 2) > 1.5 || innerWidth > 900 ? 0 : 1);
  }

  // `edges` is how many samples each pixel's outlines are drawn with. SMAA can soften a step but can't put back a bevel or a
  // wire that fell between pixels, and these rooms are full of both.
  static TIERS = [
    { dpr: 1.75, ao: true, mirror: 0.6, shadow: 2048, edges: 4 },
    { dpr: 1.35, ao: true, mirror: 0.45, shadow: 2048, edges: 4 },
    { dpr: 1.0, ao: true, mirror: 0.35, shadow: 1024, edges: 2 },
    { dpr: 0.85, ao: false, mirror: 0.25, shadow: 1024, edges: 0 },
  ];

  setTier(i) {
    this.tier = Math.max(0, Math.min(Engine.TIERS.length - 1, i));
    const t = (this.q = Engine.TIERS[this.tier]);
    this.ao.enabled = t.ao;
    this.plain.enabled = !t.ao;
    this.frame = { n: 0, t: 0 };
    this.resize();
  }

  resize() {
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight), d = Math.min(devicePixelRatio, this.q.dpr);
    this.stale = true;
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
    if (w !== this.viewWidth || h !== this.viewHeight) {
      this.viewWidth = w; this.viewHeight = h;
      this.onResize(w, h);
    }
  }

  /** three.js throws a shader away with the last thing that used it, which here is at the end of every round, only to make it again for the next. So each has one more user put down for it. */
  keepShaders() { const all = this.renderer.info.programs, push = all.push; all.push = function (p) { p.usedTimes++; return push.call(this, p); }; held.clear(); }
  /**
   * Has every shader the scene will need made now, hidden things and all, side by side in the background. Left to itself each is made when it's first seen, and the game
   * stops for it. It's done as if drawing to a texture, since that's where the picture goes first and a shader is made to suit where it draws. Nothing is drawn until they're done.
   */
  warm(work = this.cold?.work ?? null) { const r = this.renderer; r.setRenderTarget(this.stamp); r.compile(this.scene, this.camera); r.setRenderTarget(null); this.cold = { since: performance.now(), sent: null, work }; } // `work`: something to get on with meanwhile, so many milliseconds at a time, that has to be finished before anything is drawn. It says whether any is left
  /** Whether everything can be drawn without a stop. Asking moves it along: once the shaders are made there's a rehearsal, and once the graphics card has finished with that, it's ready. */
  warmed() {
    const c = this.cold, gl = this.renderer.getContext(); if (!c) return true;
    const late = performance.now() - c.since > 6000 || gl.isContextLost(); // whatever has gone wrong, it's better to carry on
    gl.getError(); // Chrome only hears how things are getting on when it's made to ask the graphics card something, and with nothing being drawn there's nothing else to ask
    const making = !late && !c.sent && this.renderer.info.programs.some((p) => !p.isReady());
    if (c.work) { if (c.work(late ? Infinity : making ? 30 : 150)) return false; c.work = null; } // in short goes while there are shaders to wait for, and then in long ones
    if (!c.sent) { if (making) return false; this.rehearse(); c.sent = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); return false; }
    if (!late && gl.getSyncParameter(c.sent, gl.SYNC_STATUS) !== gl.SIGNALED) return false;
    gl.deleteSync(c.sent); this.cold = null; return true;
  }
  /** Draws every last thing, hidden or behind the camera, the size of a stamp: what a graphics card only sees to when it first draws something is then out of the way. */
  rehearse() {
    const r = this.renderer, undo = [], set = (o, k, v) => { const was = o[k]; o[k] = v; undo.push(() => { o[k] = was; }); };
    this.scene.traverse((o) => { if (o.isLight) return; if (!o.visible) set(o, 'visible', true); if (o.frustumCulled) set(o, 'frustumCulled', false); if (o.isInstancedMesh && !o.count) set(o, 'count', 1); });
    // Rehearsal samples the floor before its first reflection. After a resize,
    // let the target resize its depth texture before a sampler can upload it
    // using the previous dimensions and leave the framebuffer incomplete.
    r.initRenderTarget(this.mirrorRT);
    r.shadowMap.autoUpdate = true; r.setRenderTarget(this.stamp); r.render(this.scene, this.camera); r.setRenderTarget(null); for (const f of undo) f();
  }

  /** Lets a standard material mirror the room; used by floors and puddles. */
  /** `walk` is for the floor itself: [where it starts to fall into shade towards you, how much of its pattern goes there, how much of its light, and how worn the way along the row is]. */
  reflective(mat, { strength = 0.6, base = 0.08, haze = 1, distort = 0.08, power = 4, wet = false, walk = null } = {}) {
    const u = this.mirrorUniforms;
    // The mirror has the lamps in it already, and shows them as they are. Left alone, each would also be a round white blob with nothing above it to explain it.
    const dull = 'vec3 spot = reflectedLight.directSpecular; outgoingLight += spot * (.3 / (1. + 4. * max(spot.r, max(spot.g, spot.b))) - 1.);';
    const own = { uRStr: { value: strength }, uRBase: { value: base }, uRHaze: { value: haze }, uRDist: { value: distort }, uRPow: { value: power }, ...(walk && { uWalk: { value: new THREE.Vector4(...walk) } }) };
    mat.userData.refl = own;
    mat.onBeforeCompile = (s) => {
      hookLights(s); Object.assign(s.uniforms, u, own);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uReflMat; varying vec4 vRefl;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvRefl = uReflMat * modelMatrix * vec4(transformed, 1.0);');
      if (walk) {
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt;').replace('#include <project_vertex>', '#include <project_vertex>\nvAt = (modelMatrix * vec4(transformed, 1.0)).xz;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
          varying vec2 vAt; uniform vec4 uWalk; float dent(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
          float scuff(vec2 p){ vec2 i = floor(p), f = p - i; f *= f * (3. - 2. * f); return mix(mix(dent(i), dent(i + vec2(1., 0.)), f.x), mix(dent(i + vec2(0., 1.)), dent(i + 1.), f.x), f.y); }`)
          .replace('#include <map_fragment>', `#include <map_fragment>
          float trod = uWalk.w * smoothstep(.35, 1.15, vAt.y) * (1. - smoothstep(1.7, 3.1, vAt.y)) * smoothstep(.22, .78, scuff(vAt * vec2(1.1, 2.3)) * .62 + scuff(vAt * vec2(4.1, 9.) + 7.) * .38), off = smoothstep(uWalk.x, uWalk.x + 3.4, vAt.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * textureLod(map, vMapUv, 12.).rgb, max(off * uWalk.y, trod * .42)) * (1. - uWalk.z * off) * (1. - .09 * trod);`)
          .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor = min(1., roughnessFactor + trod * .16);`);
      }
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform sampler2D uRefl; uniform highp sampler2D uReflZ; uniform vec3 uReflCam; uniform float uReflOn, uRStr, uRBase, uRHaze, uRDist, uRPow; varying vec4 vRefl;
        float beyondAt(vec2 at, float none) { float z = textureLod(uReflZ, at, 0.).r; return z > .9999 ? none : clamp(1. - vRefl.w * (uReflCam.y + uReflCam.z - (z * 2. - 1.) * (uReflCam.z - uReflCam.y)) / (2. * uReflCam.y * uReflCam.z), 0., 1.); }`)
        .replace('#include <opaque_fragment>', `{
          vec3 nW = inverseTransformDirection(normal, viewMatrix);
          vec2 ruv = vRefl.xy / vRefl.w, size = vec2(textureSize(uRefl, 0));
          // Half the angle the floor scatters light over, as a share of the picture's height, and how much of the way there lies beyond the floor: none where something touches it.
          float rg = clamp(roughnessFactor, 0.0, 1.0), cone = (.015 + 2. * rg * rg) * uRHaze * uReflCam.x, here = beyondAt(ruv, 0.), beyond = here * .2;
          for (int i = 0; i < 4; i++) beyond += .2 * beyondAt(ruv + vec2(0., (float(i) - 1.5) * .5 * cone * here), here);
          ruv += nW.xz * uRDist * beyond; // a bump bends it by more the further off it is
          // Seen at a slant it's smeared towards you, a few times as long as it is wide.
          float gap = max(cone * beyond * .25, .32 / size.y), lod = max(.4, log2(gap * size.y) + .35), sum = 0.; vec3 acc = vec3(0.);
          for (int i = 0; i < 9; i++) { float t = float(i) - 4., k = exp(-.14 * t * t); acc += k * min(textureLod(uRefl, ruv + gap * vec2((mod(float(i), 2.) - .5) * 1.5 * size.y / size.x, t), lod).rgb, vec3(6.)); sum += k; }
          acc /= sum;
          ${wet ? '' : dull}
          float fr = uRBase + (1.0 - uRBase) * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), uRPow);
          outgoingLight += acc * fr * uRStr * (1.0 - rg * 0.75) * uReflOn;
        }
        #include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => `reflective${walk ? 'walk' : ''}${wet ? 'wet' : ''}`;
    return mat;
  }

  renderMirror() {
    const c = this.camera, m = this.mirrorCam;
    c.updateMatrixWorld();
    const p = new THREE.Vector3().setFromMatrixPosition(c.matrixWorld);
    const q = new THREE.Vector3(0, 0, -1).transformDirection(c.matrixWorld).add(p);
    const up = new THREE.Vector3(0, 1, 0).transformDirection(c.matrixWorld);
    m.position.set(p.x, -p.y, p.z);
    m.up.set(up.x, -up.y, up.z);
    m.lookAt(q.x, -q.y, q.z);
    m.updateMatrixWorld();
    m.projectionMatrix.copy(c.projectionMatrix);
    m.projectionMatrixInverse.copy(c.projectionMatrixInverse);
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
    let last = performance.now(), was = null;
    const tick = (now) => {
      requestAnimationFrame(tick);
      const pace = this.pace(now), resume = was === STILL && pace !== was, gap = resume ? 0 : now - last;
      if (pace !== was) { was = pace; this.frame = { n: 0, t: 0 }; } // never judge the machine on a deliberate slowdown
      if (!resume && gap < pace.gap && !this.stale) return;
      last = now; this.stale = false;
      this.step(pace === STILL ? 0 : Math.min(gap / 1000, 0.05));
      if (pace === PLAY) this.watchQuality(gap / 1000);
    };
    requestAnimationFrame(tick);
  }

  /** Blurs whatever is far from `focus.at` metres. Needs the AO pass's depth, so it's off on the lowest tier. */
  aim() {
    const { uSpot, uToWorld, tDepth } = this.fx; uSpot.value.z = this.q.ao ? 1 : 0; if (this.q.ao && this.fx.uShame.value > 0.002) { tDepth.value = this.ao.beautyRenderTarget.depthTexture; uToWorld.value.multiplyMatrices(this.camera.matrixWorld, this.camera.projectionMatrixInverse); }
    const u = this.lens.uniforms, a = this.q.ao ? this.focus.amount : 0; this.lens.enabled = a > 0.02; if (!this.lens.enabled) return;
    u.tDepth.value = this.ao.beautyRenderTarget.depthTexture; u.uFocus.value = this.focus.at; u.uTilt.value = this.focus.tilt ?? 0; u.uAmount.value = a; u.uNear.value = this.camera.near; u.uFar.value = this.camera.far;
    const s = this.renderer.getDrawingBufferSize(new THREE.Vector2()); u.uPx.value.set(1 / s.x, 1 / s.y); u.uMax.value = s.y * 0.0115; u.uTaps.value = Math.round(Math.min(80, Math.max(41, u.uMax.value * 3.3)));
  }

  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    this.time += dt; this.idle = false;
    for (const u of this.updaters) u(dt, this.time, dtRaw);
    if (this.idle || !this.warmed()) return; // nothing to see yet: what was last drawn stays up
    this.fx.uTime.value = this.time % 10;
    this.renderer.shadowMap.autoUpdate = true;
    this.renderMirror(); this.aim();
    this.composer.render(dtRaw);
  }

  watchQuality(raw) {
    if (!this.autoQuality || raw > 0.25 || document.hidden) return;
    const f = this.frame;
    f.n++;
    if (f.n < 30) return; // ignore warm-up and shader compiles
    f.t += raw;
    if (f.n === 120) {
      if (f.t / 90 > 1 / 42 && this.tier < Engine.TIERS.length - 1) this.setTier(this.tier + 1);
      else this.frame = { n: 30, t: 0 };
    }
  }

  project(v, out = {}) {
    const p = v.clone().project(this.camera);
    out.x = (p.x * 0.5 + 0.5) * innerWidth;
    out.y = (-p.y * 0.5 + 0.5) * innerHeight;
    return out;
  }
}
