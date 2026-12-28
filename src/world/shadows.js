// The dark patch under a shoe. The room's one shadow-casting lamp is off to the side and the downlights cast nothing, so
// without these people seem to hover. They are painted on the floor in a single draw and cost next to nothing.
import * as THREE from 'three';
import { BALL } from './shoes.js';

const EDGE = 0.17; // how far round a shoe it reaches
const MAX = 14 * 3; // a full row, the man leaving, the one arriving and the player: two shoes and a body each
const AHEAD = 0.064; // the middle of a shoe is this far ahead of its ankle
const { cos, sin, max } = Math;

export class ContactShadows {
  constructor(engine) {
    const geo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2); this.k = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('k', this.k);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      vertexShader: 'attribute vec3 k; varying vec2 p, h; varying vec3 a; void main(){ h = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz)); p = position.xz * h; a = k; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      // Under a shoe it is darkest along the edge of the sole, a line you can see him stand on, and soft from there out. `a.y` is a metre more than how high the sole is off the floor, or 0 for the wide
      // one under all of him, and `a.z` how steeply it's tipped, heel up or toe up. Where there's a gap the light gets in under the edges, further the wider it is.
      fragmentShader: `varying vec2 p, h; varying vec3 a; void main(){ float d;
        if (a.y > 0.0) {
          vec2 q = abs(p) - (h - ${EDGE + 0.066}); float e = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.066, out_ = max(e, 0.0), gap = a.y - 1.0 + (a.z > 0.0 ? a.z * max(0.0, ${(BALL - AHEAD).toFixed(3)} - p.y) : -a.z * max(0.0, p.y + 0.1));
          float down = (0.52 * exp(-out_ / 0.013) + 0.48 * exp(-out_ * out_ / 0.0046)) * (1.0 - smoothstep(0.5, 1.0, out_ / ${EDGE})), wide = gap * 1.7 + 0.004, up = (0.5 - 0.5 * e / sqrt(e * e + wide * wide)) * (1.0 - smoothstep(0.6, 1.0, out_ / ${EDGE}));
          d = mix(down, up, smoothstep(0.0, 0.022, gap)) / (1.0 + gap * 11.0);
        }
        else { vec2 q = p / h; d = max(0.0, 1.0 - dot(q, q)); d *= d * (1.6 - 0.6 * d); }
        gl_FragColor = vec4(0.012, 0.01, 0.02, a.x * d); }`,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.renderOrder = -1; this.mesh.count = 0;
    this.o = new THREE.Object3D(); engine.scene.add(this.mesh); engine.noReflect.add(this.mesh);
  }

  /** One dark patch at a point on the floor, `w` by `l` from the middle to its edges, turned by `yaw`. For a shoe, `up` is how high it is and `tip` how far its heel is over its toe. */
  put(x, z, w, l, yaw, k, up = -1, tip = 0) {
    const i = this.mesh.count; if (i >= MAX || k < 0.01) return; const o = this.o;
    o.position.set(x, 0.003, z); o.rotation.y = yaw; o.scale.set(w, 1, l); o.updateMatrix(); this.mesh.setMatrixAt(i, o.matrix); this.k.setXYZ(i, k, up + 1, tip); this.mesh.count++;
  }

  update(people) {
    this.mesh.count = 0;
    for (const c of people) {
      if (!c.root.visible) continue;
      const { x, z } = c.root.position, yaw = c.root.rotation.y, s = c.size, hop = max(0, c.root.position.y), fade = 1 / (1 + hop * 9), at = (fx, fz) => [x + (fx * cos(yaw) + fz * sin(yaw)) * s, z + (fz * cos(yaw) - fx * sin(yaw)) * s];
      const mid = [0, 0], wide = c.player ? 0.087 : 0.075;
      for (const f of c.f) {
        const a = yaw + f.r, [px, pz] = at(f.x, f.z); mid[0] += f.x / 2; mid[1] += f.z / 2;
        this.put(px + sin(a) * AHEAD * s, pz + cos(a) * AHEAD * s, wide * s + EDGE, 0.163 * s + EDGE, a, 0.9, max(0, f.y) + hop, sin(f.p));
      }
      this.put(...at(mid[0], mid[1] + 0.03), 0.52 * s, 0.46 * s, yaw, 0.5 * fade);
    }
    this.mesh.instanceMatrix.needsUpdate = this.k.needsUpdate = true;
  }
}
