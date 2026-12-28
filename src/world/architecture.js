// Static contacts that a screen-space pass can't see through people or round corners.
// The wall and first two metres of floor share one unfolded, single-channel map. It is
// made with the room, not with the venue, since the fixtures move from round to round.
import * as THREE from 'three';

const SCALE = 96, FRONT = 2;

export class ContactMap {
  constructor({ left, right, H, split }, uniforms) {
    this.left = left;
    this.width = Math.ceil((right - left) * SCALE);
    this.height = Math.ceil((H + FRONT) * SCALE);
    this.data = new Uint8Array(this.width * this.height).fill(255);
    const t = this.texture = new THREE.DataTexture(this.data, this.width, this.height, THREE.RedFormat);
    t.generateMipmaps = true; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true;
    uniforms.uRoom.value.set(left, right, H, split);
    uniforms.uContact.value = t;
  }

  // A rounded foot or back plate with penumbra extending either side of its edge.
  stamp(x, y, w, h, radius, blur, depth) {
    const { width, height, data } = this;
    const cx = (x - this.left) * SCALE - 0.5, cy = (y + FRONT) * SCALE - 0.5;
    const a = w * SCALE * 0.5, b = h * SCALE * 0.5, r = Math.min(radius * SCALE, a, b), f = blur * SCALE;
    const left = Math.max(0, Math.floor(cx - a - f)), end = Math.min(width, cx + a + f);
    const bottom = Math.max(0, Math.floor(cy - b - f)), top = Math.min(height, cy + b + f);
    for (let j = bottom; j < top; j++) {
      const dy = Math.abs(j - cy) - b + r;
      for (let i = left; i < end; i++) {
        const dx = Math.abs(i - cx) - a + r;
        const d = (dx > 0 && dy > 0 ? Math.sqrt(dx * dx + dy * dy) : Math.max(dx, dy)) - r;
        if (d >= f) continue;
        const t = Math.min(1, 0.5 - 0.5 * d / f), k = j * width + i;
        data[k] = Math.round(data[k] * (1 - depth * t * t * (3 - 2 * t)));
      }
    }
  }

  wall(x, y, w, h, r = 0.025, reach = 0.05) {
    this.stamp(x, y - 0.005, w, h, r, 0.032, 0.53);
    this.stamp(x, y - reach * 0.42, w + reach * 0.38, h + reach * 0.32, r + reach * 0.25, reach * 1.75, 0.34);
  }

  base(x, z, diameter) {
    this.stamp(x, -z, diameter + 0.014, diameter + 0.014, diameter, 0.035, 0.84);
    this.stamp(x, -z, diameter * 1.47, diameter * 1.35, diameter, diameter * 0.66, 0.46);
    this.stamp(x, 0.17, diameter * 1.5, 0.6, diameter, 0.3, 0.22);
  }

  fixture(x, junior, shape, valve, broken) {
    const k = junior ? 0.66 : 1, y = junior ? -0.12 : 0;
    const pod = shape === 'pod', w = (pod ? 0.391 : shape === 'modern' ? 0.385 : 0.433) * k;
    this.wall(x, y + 0.955 * k, w, (pod ? 0.82 : 0.88) * k, (pod ? 0.195 : 0.075) * k, 0.13 * k);
    this.stamp(x, y + 0.64 * k, 0.49 * k, 0.51 * k, 0.22 * k, 0.24 * k, 0.34);
    if (valve) this.wall(x, y + 1.571 * k, 0.064 * k, 0.123 * k, 0.031, 0.091);
    else this.wall(x, y + (pod ? 1.605 : 1.53) * k, 0.15 * k, 0.11 * k, 0.012, 0.028);
    if (junior) this.wall(x, 1.36, 0.27, 0.27, 0.04, 0.028);
    if (broken) this.stamp(x, 0.92, 0.54, 1.02, 0.14, 0.18, 0.38);
    this.stamp(x, -0.16, 0.56 * k, 0.47 * k, 0.24 * k, junior ? 0.19 : 0.36, junior ? 0.49 : 0.37);
  }
}

// P is measured in room coordinates. Using a real surface normal here, rather than the
// bevelled, glazed normal, keeps the shade continuous across individual tiles.
const shell = {
  wall: `
    float side = abs(inverseTransformDirection(nonPerturbedNormal, viewMatrix).x);
    float edge = side > 0.5 ? pRoom.z : across;
    float toTrim = min(abs(pRoom.y - uRoom.w), abs(pRoom.y - 0.11));
    shade *= (1.0 - 0.34 * exp2(-3.6 * edge) - 0.24 * exp2(-32.0 * edge))
           * (1.0 - 0.46 * exp2(-3.7 * pRoom.y) - 0.28 * exp2(-4.8 * (uRoom.z - pRoom.y)))
           * (1.0 - 0.27 * exp2(-30.0 * max(0.0, toTrim - 0.024)));
    float contact = texture2D(uContact, (pRoom.xy - vec2(uRoom.x, -${FRONT.toFixed(1)})) * uvScale).r;
    shade *= mix(contact, 1.0, step(0.5, side));

    // The lamps are points, and a polished wall would throw each of them back as a white-hot blot. What hangs there is a shade, so it's a soft patch of light that the veins show through.
    vec3 lamp = reflectedLight.directSpecular;
    outgoingLight += lamp * (0.62 / (1.0 + 1.55 * max(lamp.r, max(lamp.g, lamp.b))) - 1.0);

    // A bank of light opposite the glazed tiles. Intersect the reflection ray
    // with it so the highlights slide over the uneven faces as the camera moves.
    float glazed = 1.0 - smoothstep(0.14, 0.46, roughnessFactor);
    if (glazed > 0.0) {
      vec3 wn = inverseTransformDirection(normalize(mix(nonPerturbedNormal, normal, 0.58)), viewMatrix);
      vec3 eye = normalize(cameraPosition - pRoom);
      vec3 dir = reflect(-eye, wn);
      vec2 hit = pRoom.xy + dir.xy * (3.85 / max(dir.z, 0.28));
      float blur = 0.104 + 3.2 * roughnessFactor * roughnessFactor;
      vec2 q = vec2(abs(fract((hit.x + .21) / 2.4) - .5) * 2.4, abs(hit.y - 1.29));
      vec2 panes = 1.0 - smoothstep(vec2(0.935, 0.63) - blur, vec2(0.935, 0.63) + blur, q);
      float mullion = smoothstep(0.0, blur + 0.026, q.x);
      float lip = (1.0 - smoothstep(0.01, blur + 0.067, abs(hit.y - 0.55))) * 0.56;
      float stripe = smoothstep(0.61, 0.62 + blur * 1.9, q.x) * (1.0 - smoothstep(0.89, 0.9 + blur, q.x));
      float shine = (0.65 + 0.52 * stripe) * panes.x * panes.y * mullion + lip * panes.x;
      outgoingLight += uGlaze * shine * glazed * smoothstep(0.31, 0.67, dir.z);
    }`,
  floor: `
    float edge = min(across, pRoom.z);
    shade *= (1.0 - 0.34 * exp2(-3.7 * edge) - 0.49 * exp2(-36.0 * max(0.0, edge - 0.025)));
    shade *= texture2D(uContact, vec2(pRoom.x - uRoom.x, ${FRONT.toFixed(1)} - pRoom.z) * uvScale).r;`,
  ceil: `
    float edge = min(across, pRoom.z);
    shade *= 1.0 - 0.38 * exp2(-3.0 * edge) - 0.16 * exp2(-22.0 * edge);
`,
  // The lamps that stand in for all the light in the room hang a little way below, where nobody sees a lamp. In an evenly lit ceiling each would burn a spot with nothing there to explain it.
  even: `
    vec3 burn = reflectedLight.directDiffuse + reflectedLight.directSpecular;
    outgoingLight = reflectedLight.indirectDiffuse + reflectedLight.indirectSpecular + totalEmissiveRadiance + burn * (0.5 / (1.0 + 5.0 * max(burn.r, max(burn.g, burn.b))));`,
};

export function roomMaterials(s) {
  const uniforms = { uRoom: { value: new THREE.Vector4() }, uContact: { value: null }, uGlaze: { value: new THREE.Color() } };
  for (const [mat, part] of [[s.low, 'wall'], [s.high, 'wall'], [s.floor, 'floor'], [s.ceil, 'ceil']]) {
    const before = mat.onBeforeCompile, key = mat.customProgramCacheKey(), { even } = mat.userData;
    mat.customProgramCacheKey = () => key + part + (even ? 'even' : '');
    mat.onBeforeCompile = function (shader, renderer) {
      before.call(this, shader, renderer);
      Object.assign(shader.uniforms, uniforms);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
        uniform vec4 uRoom;
        uniform vec3 uGlaze;
        uniform sampler2D uContact;`).replace('#include <opaque_fragment>', `{
        vec3 pRoom = cameraPosition + geometryPosition * mat3(viewMatrix);
        vec2 uvScale = ${SCALE.toFixed(1)} / vec2(textureSize(uContact, 0));
        float across = max(0.0, min(pRoom.x - uRoom.x, uRoom.y - pRoom.x)), shade = 1.0;
        ${shell[part]}${even ? shell.even : ''}
        outgoingLight *= mix(vec3(0.0, 0.023, 0.062), vec3(1.0), clamp(shade, 0.0, 1.0));
      }
      #include <opaque_fragment>`);
    };
  }
  return uniforms;
}
