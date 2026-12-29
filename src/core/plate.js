// How a phone gets by on less. Most of what there is to draw is the room, and from one frame to the next hardly any of it changes. So once the camera has come to rest the room is drawn on a
// plate, lit and shaded and mirrored in its own floor exactly as it always was, and that's what each frame starts from: only people, smoke and whatever else moves are drawn over it afresh.
// How far off every dot of the room is goes on the plate too, so that they still pass behind what they'd pass behind. The plate is made again a dozen times a second, or thirty when somebody's on the move, for the shadows and the
// reflections in it. While the camera is moving there's no plate, and everything is drawn every time.
// What's drawn afresh is nearly all in a band across the middle of the screen, from the ceiling down to the nearest pair of shoes. In play only that much of it is, and the rest comes straight off the plate.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

/** What a thing is drawn with: afresh every time, on the plate, or neither, being the plate itself. */
export const LIVE = 0, ROOM = 1, SHOWN = 2;
const ALL = 1 << LIVE | 1 << ROOM;

/** What there is to do besides the picture itself, a frame at a time, so that no frame has much more to do than the next: shadows, mirror, room and glow. */
const ROUNDS = {
  calm: ['s', 'm', 'r', 'g', '-'], // nobody's doing more than shifting his weight
  brisk: ['sg', 'mr'], // somebody's on the move, and has his shadow and his reflection with him
  slow: ['sm', 'rg'], // at half the pace, behind a title
};

const box = new THREE.Box3(), at = new THREE.Vector3(), turn = new THREE.Matrix4(), kept = new THREE.Matrix4();
/** Whether people, or the numbers over the row (from `low` to `high`), can be seen through it: a beam of light or a sheet of glass that stands out in the room. */
const veils = (o, low, high) => { const m = o.material; if (!m.transparent || m.depthWrite) return false; box.setFromObject(o); const { min, max } = box; return (max.z > 0.45 && max.y > 0.1 && min.y < 2.3) || (max.z > 0.1 && max.y > low && min.y < high); };
/** Sorts out what in a room goes on the plate: all of it but what moves by itself (`userData.live`), along with whatever is part of that, and what's seen through, unless that's been ruled out (`userData.live` is false). Says how high up the highest of the rest goes, and how far out from the wall: a list of the two for each. */
export function sortOut(room, low, high) {
  room.updateMatrixWorld(true); const tall = [];
  const visit = (o, live) => { live = o.userData.live ?? live; if (o.material) { const on = live ?? veils(o, low, high); o.layers.set(on ? LIVE : ROOM); if (on) { const { max } = box.setFromObject(o); if (max.y > 2.4) tall.push([max.y, max.z]); } } for (const c of o.children) visit(c, live); }; visit(room); return tall;
}
/** Takes something off the plate while it's moving, or puts it back. */
export const loosen = (engine, parts, on) => { for (const p of parts) p.traverse((o) => { if (o.material) o.layers.set(on ? LIVE : ROOM); }); engine.plate.spoil(); };
/** What's see-through is drawn from the back to the front, but all of the room's before any of the rest, as it has to be when it comes off the plate. So nothing changes when the camera comes to rest. */
const roomFirst = (a, b) => a.groupOrder - b.groupOrder || (b.object.layers.mask === 1 << ROOM) - (a.object.layers.mask === 1 << ROOM) || a.renderOrder - b.renderOrder || b.z - a.z || a.id - b.id;

export class Plate {
  constructor(engine) {
    this.e = engine; this.cam = new THREE.PerspectiveCamera(); this.cam.matrixAutoUpdate = this.cam.matrixWorldAutoUpdate = false; this.cam.layers.set(ROOM);
    this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
    this.strip = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.band = null;
    this.pad = 0; this.was = new Float64Array(32); this.rounds = null; this.at = 0; this.made = false;
    // On a train the camera rocks, and the plate is only turned a little to go with it. Then its dots fall between those of the screen, and it's read with a filter that keeps it sharp.
    this.show = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: { tRoom: { value: this.target.texture }, tDeep: { value: this.target.depthTexture }, uTurn: { value: new THREE.Vector2(1, 0) }, uFrom: { value: new THREE.Vector2() }, uTo: { value: new THREE.Vector2() }, uSquare: { value: true } }, depthFunc: THREE.AlwaysDepth, toneMapped: false,
      vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */`
        uniform sampler2D tRoom; uniform highp sampler2D tDeep; uniform vec2 uTurn, uFrom, uTo; uniform bool uSquare;
        void main() {
          vec2 q = gl_FragCoord.xy - uFrom, at = uTo + vec2(q.x * uTurn.x - q.y * uTurn.y, q.x * uTurn.y + q.y * uTurn.x);
          gl_FragDepth = texelFetch(tDeep, ivec2(at), 0).r;
          if (uSquare) { gl_FragColor = texelFetch(tRoom, ivec2(at), 0); return; }
          vec2 one = 1.0 / vec2(textureSize(tRoom, 0)), s = at - 0.5, i = floor(s), f = s - i, a = f * (-0.5 + f * (1.0 - 0.5 * f)), b = 1.0 + f * f * (1.5 * f - 2.5), c = f * (0.5 + f * (2.0 - 1.5 * f)), d = f * f * (0.5 * f - 0.5), m = b + c;
          vec2 l = (i - 0.5) * one, h = (i + 0.5 + c / m) * one, r = (i + 2.5) * one;
          vec4 o = textureLod(tRoom, h, 0.0) * m.x * m.y + textureLod(tRoom, vec2(h.x, l.y), 0.0) * m.x * a.y + textureLod(tRoom, vec2(l.x, h.y), 0.0) * a.x * m.y + textureLod(tRoom, vec2(r.x, h.y), 0.0) * d.x * m.y + textureLod(tRoom, vec2(h.x, r.y), 0.0) * m.x * d.y;
          gl_FragColor = max(o / (m.x * m.y + m.x * a.y + a.x * m.y + d.x * m.y + m.x * d.y), 0.0);
        }`,
    }));
    this.show.frustumCulled = false; this.show.renderOrder = -1e9; this.show.layers.set(SHOWN); engine.scene.add(this.show); engine.camera.layers.mask = engine.mirrorCam.layers.mask = ALL; engine.renderer.setTransparentSort(roomFirst);
  }

  /** The next one has to be made from scratch. */
  spoil() { this.made = false; }
  /** Back to drawing everything but the plate itself. */
  rest() { this.e.camera.layers.mask = ALL; }

  /**
   * What to do for this frame, as the letters in ROUNDS, or null if there's no plate to be had: the camera has moved, or the light's changing too fast for one. `lean` is how the camera
   * rocks along with the room, which it can do without having moved: how far it's turned just now, and whether it rocks at all.
   */
  plan(c, lean, astir, slow) {
    const { cam, was } = this, m = cam.matrixWorld.copy(c.matrixWorld), p = cam.projectionMatrix.copy(c.projectionMatrix); if (lean.roll) m.multiply(turn.makeRotationZ(-lean.roll));
    let far = 0; for (let i = 0; i < 16; i++) { far += Math.abs(m.elements[i] - was[i]) + Math.abs(p.elements[i] - was[16 + i]); was[i] = m.elements[i]; was[16 + i] = p.elements[i]; }
    if (far > 1e-7 || astir > 1) { this.made = false; return null; }
    cam.matrixWorldInverse.copy(m).invert(); cam.projectionMatrixInverse.copy(p).invert(); cam.near = c.near; cam.far = c.far;
    const rounds = slow ? ROUNDS.slow : astir ? ROUNDS.brisk : ROUNDS.calm; if (this.rounds !== rounds) { this.rounds = rounds; this.at = 0; }
    if (!this.made || !!lean.rocks !== this.pad > 0) { this.at = 0; return this.e.fresh ? 'smrg' : 'srg'; /* the floor can't be drawn before there's anything for it to mirror */ } return rounds[this.at++ % rounds.length];
  }

  /** Draws the room on it, with a little to spare all round if it's going to be turned. */
  make(rocks) {
    const { e, target, cam } = this, beauty = e.ao.beautyRenderTarget, r = e.renderer, { width: w, height: h } = beauty, pad = (this.pad = rocks ? Math.ceil(h * 0.012) + 4 : 0), W = w + 2 * pad, H = h + 2 * pad, p = cam.projectionMatrix.elements;
    if (target.samples !== beauty.samples) { target.samples = beauty.samples; target.dispose(); } if (target.width !== W || target.height !== H) target.setSize(W, H);
    if (pad) { p[0] *= w / W; p[8] *= w / W; p[5] *= h / H; p[9] *= h / H; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); }
    r.setRenderTarget(target); r.render(e.scene, cam); r.setRenderTarget(null); r.shadowMap.autoUpdate = false; this.made = true;
  }

  /** Which rows of the screen there's any need to draw afresh, `from` one and `to` another, if all that moves is on the floor within `reach.z` of the wall and no higher than `reach.top`, but for a few things that go higher, in `reach.tall`. It's kept for as long as it'll do. */
  span(c, reach) {
    const { height: h } = this.e.ao.beautyRenderTarget, was = this.band; let low = 1, high = -1; for (const y of [0, reach.top]) for (const z of [0, reach.z]) { at.set(c.position.x, y, z).project(c); low = Math.min(low, at.y); high = Math.max(high, at.y); }
    for (const [y, z] of reach.tall) high = Math.max(high, at.set(c.position.x, y, z).project(c).y);
    const a = Math.max(0, Math.floor((low + 1) * h / 2 - 8)), b = Math.min(h, Math.ceil((high + 1) * h / 2 + 8)); if (was?.h === h && a >= was.from && b <= was.to) return was;
    const from = Math.floor(a / 16) * 16, to = Math.min(h, from + Math.ceil((b - from) / 64) * 64); return (this.band = to - from > h * 0.85 ? { h, from: 0, to: h } : { h, from, to });
  }

  /** Draws what moves over what's on it, in just that `band` of the screen if there is one. */
  over(lean, band) {
    const { e, pad, strip } = this, c = e.camera, r = e.renderer, beauty = e.ao.beautyRenderTarget, u = this.show.material.uniforms, p = c.projectionMatrix.elements, x = (beauty.width / 2) * (1 - p[8]), y = (beauty.height / 2) * (1 - p[9]);
    u.uSquare.value = !lean.roll; u.uTurn.value.set(Math.cos(lean.roll), Math.sin(lean.roll)); u.uFrom.value.set(x, y); u.uTo.value.set(x + pad, y + pad + (band?.from ?? 0));
    if (band) { // the same view through the same lens, with the top and bottom of the picture left out
      const { width: w, height: h } = beauty, tall = band.to - band.from, k = h / tall, o = (h - 2 * band.from) / tall - 1; if (strip.samples !== beauty.samples) { strip.samples = beauty.samples; strip.dispose(); } if (strip.width !== w || strip.height !== tall) strip.setSize(w, tall);
      kept.copy(c.projectionMatrix); for (let i = 0; i < 16; i += 4) p[i + 1] = k * p[i + 1] + o * p[i + 3]; c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    }
    c.layers.mask = 1 << LIVE | 1 << SHOWN; r.setRenderTarget(band ? strip : beauty); r.render(e.scene, c); r.setRenderTarget(null); c.layers.mask = ALL; if (band) { c.projectionMatrix.copy(kept); c.projectionMatrixInverse.copy(kept).invert(); }
  }
}

/** The last of it: the glow round the lamps, the film curve and the grade. It comes to the same as the passes a computer takes one after another, but on a phone every pass over the whole screen is all of it written out to memory and read back in, so there are as few as can be. */
export class Finish {
  constructor(engine, grade) {
    this.e = engine; const glow = { value: engine.bloom.renderTargetsHorizontal[0].texture }, k = { value: 1 }, vertexShader = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }';
    // The picture may be in two parts: `uBand` is where the one goes that was drawn afresh, from and to, and one over how much that is. All round it there's only the plate.
    const pick = 'uniform sampler2D tRoom; uniform vec3 uBand; vec4 pick(sampler2D t, vec2 p){ float v = (p.y - uBand.x) * uBand.z; return v > 0.0 && v < 1.0 ? textureLod(t, vec2(p.x, v), 0.0) : textureLod(tRoom, p, 0.0); }', band = (this.band = { tRoom: { value: engine.plate.target.texture }, uBand: { value: new THREE.Vector3(0, 1, 1) } });
    const FILM = '#include <tonemapping_pars_fragment>\nuniform sampler2D tGlow; vec3 developed(vec3 c){ return sRGBTransferOETF(vec4(CustomToneMapping(c + texture2D(tGlow, vUv).rgb), 1.0)).rgb; }';
    const quad = (uniforms, fragmentShader) => new FullScreenQuad(new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false })), own = () => ({ tDiffuse: { value: null }, tGlow: glow, toneMappingExposure: k });
    this.k = k; this.film = quad(own(), `varying vec2 vUv; uniform sampler2D tDiffuse;\n${FILM} void main(){ gl_FragColor = vec4(developed(texture2D(tDiffuse, vUv).rgb), 1.0); }`);
    // The colours only come apart towards the corners when somebody has been caught out. The rest of the time it's by less than a dot.
    const start = 'void main(){\n      vec2 c = vUv - 0.5;', apart = 'vec3 col = vec3(texture2D(tDiffuse, vUv + c * ab).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - c * ab).b);'; if (![start, apart].every((x) => grade.includes(x))) console.warn('the grade has changed: phones will miss the film curve');
    this.both = quad({ ...engine.fx, ...own(), ...band }, grade.replace(start, `\n${pick}\n${FILM}\n    ${start}`).replace(apart, 'vec3 raw = pick(tDiffuse, vUv).rgb; if (uShame > 0.002) { raw.r = texture2D(tDiffuse, vUv + c * ab).r; raw.b = texture2D(tDiffuse, vUv - c * ab).b; } vec3 col = developed(raw);'));
    const lamps = engine.bloom.materialHighPassFilter, had = 'texture2D( tDiffuse, vUv )'; if (!lamps.fragmentShader.includes(had)) console.warn('three.js picks out what glows in another way now: phones will miss it'); this.lamps = lamps.clone(); Object.assign(this.lamps.uniforms, band); this.lamps.fragmentShader = `${pick}\n${lamps.fragmentShader.replace(had, 'pick( tDiffuse, vUv )')}`;
  }
  /** Whatever is bright enough to glow, spread round about it. */
  glow(from) {
    const { bloom: b, renderer: r } = this.e, q = b._fsQuad, go = (m, to) => { q.material = m; r.setRenderTarget(to); q.render(r); };
    const { lamps } = this; lamps.uniforms.tDiffuse.value = from; lamps.uniforms.luminosityThreshold.value = b.threshold; go(lamps, b.renderTargetBright); let last = b.renderTargetBright;
    for (let i = 0; i < b.nMips; i++) {
      const m = b.separableBlurMaterials[i], u = m.uniforms, across = b.renderTargetsHorizontal[i], down = b.renderTargetsVertical[i];
      u.colorTexture.value = last.texture; u.direction.value = UnrealBloomPass.BlurDirectionX; go(m, across); u.colorTexture.value = across.texture; u.direction.value = UnrealBloomPass.BlurDirectionY; go(m, last = down);
    }
    const u = b.compositeMaterial.uniforms; u.bloomStrength.value = b.strength; u.bloomRadius.value = b.radius; u.bloomTintColors.value = b.bloomTintColors; go(b.compositeMaterial, b.renderTargetsHorizontal[0]);
  }
  /** Has its shaders made along with everybody else's. */
  warm() { const r = this.e.renderer, none = new THREE.OrthographicCamera(); for (const [m, to] of [[this.both.material, null], [this.film.material, this.e.composer.renderTarget1], [this.lamps, this.e.bloom.renderTargetBright]]) { r.setRenderTarget(to); r.compile(new THREE.Mesh(this.both._mesh.geometry, m), none); } r.setRenderTarget(null); }
  /** From the room and everyone in it to the screen. `glow` is whether to work out what glows again, or make do with the last. `band` is the part of it that was drawn afresh, if it's not all of it. */
  render(glow, band) {
    const { e, film, both } = this, r = e.renderer, { renderTarget1: one, renderTarget2: two } = e.composer; let from = band ? e.plate.strip : e.ao.beautyRenderTarget, to = one; this.band.uBand.value.set(...(band ? [band.from / band.h, band.to / band.h, band.h / (band.to - band.from)] : [0, 1, 1])); const next = () => { from = to; to = to === one ? two : one; };
    this.k.value = r.toneMappingExposure; if (e.q.ao) { e.ao.render(r, to); next(); } if (e.softer.enabled) { e.softer.render(r, to, from); next(); } if (glow) this.glow(from.texture);
    if (e.smaa.enabled) {
      film.material.uniforms.tDiffuse.value = from.texture; r.setRenderTarget(to); film.render(r); next(); e.smaa.renderToScreen = false; e.smaa.render(r, to, from); next(); e.grade.renderToScreen = true; e.grade.render(r, to, from);
    } else { both.material.uniforms.tDiffuse.value = from.texture; r.setRenderTarget(null); both.render(r); }
  }
}
