// The dark patch under a shoe. The room's one shadow-casting lamp is off to the side and the downlights cast nothing, so
// without these people seem to hover. They are painted on the floor in a single draw and cost next to nothing.
import * as THREE from 'three';

const EDGE = 0.1; // how far round a shoe it reaches
const MAX = 14 * 3; // a full row, the man leaving, the one arriving and the player: two shoes and a body each
const { cos, sin, max } = Math;

export class ContactShadows {
  constructor(engine) {
    const geo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2); this.k = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('k', this.k);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      vertexShader: 'attribute vec2 k; varying vec2 p, h, a; void main(){ h = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz)); p = position.xz * h; a = k; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      // Under a shoe it is darkest along the edge of the sole, a line you can see him stand on, and soft from there out. `a.y` is how much softer it is with the foot off the floor, or 0 for the wide one under all of him.
      fragmentShader: `varying vec2 p, h, a; void main(){ float d;
        if (a.y > 0.0) { float e = max(0.0, length(max(abs(p) - (h - ${EDGE + 0.066}), 0.0)) - 0.066); d = (0.6 * exp(-e / (0.011 * a.y)) + 0.4 * exp(-e * e / (0.0014 * a.y))) * (1.0 - smoothstep(0.6, 1.0, e / ${EDGE})); }
        else { vec2 q = p / h; d = max(0.0, 1.0 - dot(q, q)); d *= d * (1.6 - 0.6 * d); }
        gl_FragColor = vec4(0.012, 0.01, 0.02, a.x * d); }`,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.renderOrder = -1; this.mesh.count = 0;
    this.o = new THREE.Object3D(); engine.scene.add(this.mesh); engine.noReflect.add(this.mesh);
  }

  /** One dark patch at a point on the floor, `w` by `l` from the middle to its edges, turned by `yaw`. */
  put(x, z, w, l, yaw, k, soft = 0) {
    const i = this.mesh.count; if (i >= MAX || k < 0.01) return; const o = this.o;
    o.position.set(x, 0.003, z); o.rotation.y = yaw; o.scale.set(w, 1, l); o.updateMatrix(); this.mesh.setMatrixAt(i, o.matrix); this.k.setXY(i, k, soft); this.mesh.count++;
  }

  update(people) {
    this.mesh.count = 0;
    for (const c of people) {
      if (!c.root.visible) continue;
      const { x, z } = c.root.position, yaw = c.root.rotation.y, s = c.size, hop = max(0, c.root.position.y), fade = 1 / (1 + hop * 9), at = (fx, fz) => [x + (fx * cos(yaw) + fz * sin(yaw)) * s, z + (fz * cos(yaw) - fx * sin(yaw)) * s];
      const mid = [0, 0], wide = c.player ? 0.087 : 0.075;
      for (const f of c.f) {
        const up = f.y + hop, near = 1 / (1 + up * 16), a = yaw + f.r, [px, pz] = at(f.x, f.z); mid[0] += f.x / 2; mid[1] += f.z / 2;
        this.put(px + sin(a) * 0.064 * s, pz + cos(a) * 0.064 * s, wide * s + EDGE, 0.163 * s + EDGE, a, 0.9 * near, 1 + up * 14); // the middle of a shoe is ahead of its ankle
      }
      this.put(...at(mid[0], mid[1] + 0.03), 0.37 * s, 0.33 * s, yaw, 0.34 * fade);
    }
    this.mesh.instanceMatrix.needsUpdate = this.k.needsUpdate = true;
  }
}
