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
    uIris: { value: 99 }, uIrisAt: { value: new THREE.Vector2(0.5, 0.5) }, uIrisColor: { value: srgb(0x0d1420) },
    uRim: { value: srgb(0xffc400) },
    uLines: { value: 0 }, uLinesAt: { value: new THREE.Vector2(0.5, 0.5) },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */`
    varying vec2 vUv;
    uniform sampler2D tDiffuse;
    uniform float uTime, uAspect, uVignette, uSat, uContrast, uDanger, uShame, uFlash, uDim, uIris, uLines;
    uniform vec3 uShadow, uHigh, uDangerColor, uIrisColor, uRim;
    uniform vec2 uIrisAt, uLinesAt;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float rbox(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
    // the washroom man, one unit tall with his chest at the origin
    float man(vec2 p){
      p.x = abs(p.x); float d = length(p - vec2(0.0, 0.35)) - 0.095;
      d = min(d, rbox(p - vec2(0.0, 0.02), vec2(0.115, 0.17), 0.05)); d = min(d, rbox(p - vec2(0.162, 0.0), vec2(0.037, 0.19), 0.037));
      d = min(d, rbox(p - vec2(0.1, 0.16), vec2(0.099, 0.03), 0.03)); return min(d, rbox(p - vec2(0.059, -0.33), vec2(0.052, 0.31), 0.045));
    }
    void main(){
      vec2 c = vUv - 0.5;
      float r2 = dot(c, c);
      float ab = 0.0009 * r2 * 4.0 + uShame * 0.0024 * r2 * 4.0;
      vec3 col = vec3(texture2D(tDiffuse, vUv + c * ab).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - c * ab).b);
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      // shame: the room goes cold and dark round the edges, and leaves the two of them in the light
      float away = uShame * smoothstep(0.12, 0.5, length(c * vec2(0.8, 0.92)));
      col = mix(vec3(l), col, uSat * (1.0 - away * 0.72));
      col = (col - 0.5) * uContrast + 0.5;
      col = col * uHigh + uShadow * (1.0 - smoothstep(0.0, 0.55, l));
      col *= mix(vec3(1.0), vec3(0.6, 0.68, 0.86), away);
      float v = smoothstep(0.18, 0.86, length(c * vec2(1.0, 0.86)) * 1.28);
      col *= 1.0 - v * (uVignette + uShame * 0.5);
      col *= 1.0 - uDim;
      float edge = smoothstep(0.24, 0.74, length(c * vec2(1.0, 0.9)));
      col = mix(col, uDangerColor, edge * uDanger * 0.55);
      col += uFlash * vec3(1.0, 0.96, 0.86);
      col += (hash(vUv * 913.0 + fract(uTime)) - 0.5) * 0.014;
      if (uLines > 0.002) {
        vec2 q = (vUv - uLinesAt) * vec2(uAspect, 1.0); float a = atan(q.y, q.x) * 15.9, i = floor(a), t = floor(uTime * 14.0), h = hash(vec2(i, t)), w = abs(fract(a) - 0.5), r = length(q);
        float from = 0.34 + h * 0.3 + (1.0 - uLines) * 0.5, l = smoothstep(from, from + 0.06, r) * step(0.45, hash(vec2(t, i + 3.0)));
        col = mix(col, vec3(0.02, 0.02, 0.03), l * smoothstep(0.02, 0.0, w - (r - from) * 0.32) * uLines * 0.85);
      }
      if (uIris < 90.0) {
        vec2 q = (vUv - uIrisAt) * vec2(uAspect, 1.0); float s = max(uIris, 0.001), d = man(q / s) * s, px = fwidth(d) * 1.2;
        float ring = (1.0 - smoothstep(0.016 - px, 0.016 + px, d)) * step(0.02, uIris);
        col = mix(mix(uIrisColor, uRim, ring), col, (1.0 - smoothstep(-px, px, d)) * step(0.02, uIris));
      }
      gl_FragColor = vec4(col, 1.0);
    }`,
};

// Depth of field for close-ups: a golden-angle gather sized by distance from the focal plane.
const FOCUS = {
  uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, uNear: { value: 0.1 }, uFar: { value: 80 }, uFocus: { value: 5 }, uAmount: { value: 0 }, uMax: { value: 12 }, uPx: { value: new THREE.Vector2() } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */`
    varying vec2 vUv; uniform sampler2D tDiffuse, tDepth; uniform float uNear, uFar, uFocus, uAmount, uMax; uniform vec2 uPx;
    float dist(vec2 uv){ float z = texture2D(tDepth, uv).x * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
    float blur(float d){ return clamp((abs(d - uFocus) - 0.45) / d * 2.1, 0.0, 1.0) * uAmount * uMax; }
    void main(){
      float d0 = dist(vUv), c0 = blur(d0); vec3 sum = texture2D(tDiffuse, vUv).rgb; float w = 1.0;
      float spin = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.283;
      for (int i = 1; i < 42; i++) {
        float f = float(i), r = sqrt(f / 41.0) * uMax * uAmount, a = f * 2.39996 + spin; vec2 uv = vUv + vec2(cos(a), sin(a)) * r * uPx;
        float d = dist(uv), c = blur(d); if (d > d0) c = min(c, c0 * 1.5);
        float k = smoothstep(r - 1.2, r + 1.2, c); vec3 s = min(texture2D(tDiffuse, uv).rgb, vec3(9.0)); sum += s * k; w += k;
      }
      gl_FragColor = vec4(sum / w, 1.0);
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
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(32, 1.6, 0.1, 80);
    this.pmrem = new THREE.PMREMGenerator(r);

    // planar floor reflection
    this.mirrorCam = new THREE.PerspectiveCamera();
    this.mirrorRT = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 0 });
    this.mirrorMat = new THREE.Matrix4();
    this.mirrorUniforms = { uRefl: { value: this.mirrorRT.texture }, uReflMat: { value: this.mirrorMat }, uReflOn: { value: 1 } };
    this.noReflect = new Set();

    this.composer = new EffectComposer(r, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }));
    this.ao = new N8AOPass(this.scene, this.camera, 4, 4);
    Object.assign(this.ao.configuration, { aoRadius: 0.75, distanceFalloff: 0.9, intensity: 2.6, gammaCorrection: false, halfRes: true, depthAwareUpsampling: true, transparencyAware: false });
    this.ao.configuration.color = new THREE.Color(0x05070d);
    this.ao.setQualityMode('Medium');
    this.plain = new RenderPass(this.scene, this.camera);
    this.plain.enabled = false;
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.35, 0.55, 2.4);
    this.grade = new ShaderPass(GRADE); this.lens = new ShaderPass(FOCUS); this.lens.enabled = false; this.focus = { at: 5, amount: 0 };
    this.smaa = new SMAAPass();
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
    addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => { this.stale = true; });
    // A phone short of memory may take the graphics away, and give them back when it can. three.js puts nearly everything back itself.
    canvas.addEventListener('webglcontextlost', () => this.onLost());
    canvas.addEventListener('webglcontextrestored', () => { this.pmrem = new THREE.PMREMGenerator(r); this.stale = true; this.onBack(); });
    this.setTier(Math.min(devicePixelRatio, 2) > 1.5 || innerWidth > 900 ? 0 : 1);
  }

  static TIERS = [
    { dpr: 1.75, ao: true, mirror: 0.6, shadow: 2048 },
    { dpr: 1.35, ao: true, mirror: 0.45, shadow: 2048 },
    { dpr: 1.0, ao: true, mirror: 0.35, shadow: 1024 },
    { dpr: 0.85, ao: false, mirror: 0.25, shadow: 1024 },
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
    this.composer.setPixelRatio(d);
    this.composer.setSize(w, h);
    this.mirrorRT.setSize(Math.round(w * d * this.q.mirror), Math.round(h * d * this.q.mirror));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.fx.uAspect.value = w / h;
    this.onResize(w, h);
  }

  /** Lets a standard material mirror the room; used by floors and puddles. */
  reflective(mat, { strength = 0.6, base = 0.08, blur = 3, spread = 0.004, distort = 0.02, power = 4 } = {}) {
    const u = this.mirrorUniforms;
    const own = { uRStr: { value: strength }, uRBase: { value: base }, uRBlur: { value: blur }, uRSpread: { value: spread }, uRDist: { value: distort }, uRPow: { value: power } };
    mat.userData.refl = own;
    mat.onBeforeCompile = (s) => {
      hookLights(s); Object.assign(s.uniforms, u, own);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uReflMat; varying vec4 vRefl;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvRefl = uReflMat * modelMatrix * vec4(transformed, 1.0);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform sampler2D uRefl; uniform float uReflOn, uRStr, uRBase, uRBlur, uRSpread, uRDist, uRPow; varying vec4 vRefl;`)
        .replace('#include <opaque_fragment>', `{
          vec3 nW = inverseTransformDirection(normal, viewMatrix);
          vec2 ruv = vRefl.xy / vRefl.w + nW.xz * uRDist;
          float rg = clamp(roughnessFactor, 0.0, 1.0);
          float lod = uRBlur * (0.35 + rg);
          vec3 acc = vec3(0.0); float a = 0.0;
          for (int i = 0; i < 9; i++) {
            float f = float(i); a = f * 2.39996;
            vec2 o = vec2(cos(a), sin(a) * 2.2) * sqrt(f) * uRSpread * (0.3 + rg);
            acc += min(textureLod(uRefl, ruv + o, lod).rgb, vec3(6.0));
          }
          acc /= 9.0;
          float fr = uRBase + (1.0 - uRBase) * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), uRPow);
          outgoingLight += acc * fr * uRStr * (1.0 - rg * 0.75) * uReflOn;
        }
        #include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => 'reflective';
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
      const pace = this.pace(now), gap = now - last;
      if (pace !== was) { was = pace; this.frame = { n: 0, t: 0 }; } // never judge the machine on a deliberate slowdown
      if (gap < pace.gap && !this.stale) return;
      last = now; this.stale = false;
      this.step(pace === STILL ? 0 : Math.min(gap / 1000, 0.05));
      if (pace === PLAY) this.watchQuality(gap / 1000);
    };
    requestAnimationFrame(tick);
  }

  /** Blurs whatever is far from `focus.at` metres. Needs the AO pass's depth, so it's off on the lowest tier. */
  aim() {
    const u = this.lens.uniforms, a = this.q.ao ? this.focus.amount : 0; this.lens.enabled = a > 0.02; if (!this.lens.enabled) return;
    u.tDepth.value = this.ao.beautyRenderTarget.depthTexture; u.uFocus.value = this.focus.at; u.uAmount.value = a; u.uNear.value = this.camera.near; u.uFar.value = this.camera.far;
    const s = this.renderer.getDrawingBufferSize(new THREE.Vector2()); u.uPx.value.set(1 / s.x, 1 / s.y); u.uMax.value = s.y * 0.0115;
  }

  step(dtRaw) {
    const dt = dtRaw * this.timeScale;
    this.time += dt;
    for (const u of this.updaters) u(dt, this.time, dtRaw);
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
