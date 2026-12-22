// The dark patch under a shoe. The room's one shadow-casting lamp is off to the side and the downlights cast nothing, so
// without these people seem to hover. They are painted on the floor in a single draw and cost next to nothing.
import * as THREE from 'three';

const MAX = 14 * 3; // a full row, the man leaving, the one arriving and the player: two shoes and a body each
const { cos, sin, max } = Math;

export class ContactShadows {
  constructor(engine) {
    const geo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2); this.k = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('k', this.k);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      vertexShader: 'attribute float k; varying vec2 p; varying float a; void main(){ p = position.xz; a = k; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 p; varying float a; void main(){ float d = max(0.0, 1.0 - dot(p, p)); gl_FragColor = vec4(0.012, 0.01, 0.02, a * d * d * (1.6 - 0.6 * d)); }',
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.renderOrder = -1; this.mesh.count = 0;
    this.o = new THREE.Object3D(); engine.scene.add(this.mesh); engine.noReflect.add(this.mesh);
  }

  /** One soft oval at a point on the floor, `w` by `l` across, turned by `yaw`. */
  put(x, z, w, l, yaw, k) {
    const i = this.mesh.count; if (i >= MAX || k < 0.01) return; const o = this.o;
    o.position.set(x, 0.003, z); o.rotation.y = yaw; o.scale.set(w, 1, l); o.updateMatrix(); this.mesh.setMatrixAt(i, o.matrix); this.k.array[i] = k; this.mesh.count++;
  }

  update(people) {
    this.mesh.count = 0;
    for (const c of people) {
      if (!c.root.visible) continue;
      const { x, z } = c.root.position, yaw = c.root.rotation.y, s = c.size, hop = max(0, c.root.position.y), fade = 1 / (1 + hop * 9), at = (fx, fz) => [x + (fx * cos(yaw) + fz * sin(yaw)) * s, z + (fz * cos(yaw) - fx * sin(yaw)) * s];
      const mid = [0, 0];
      for (const f of c.f) {
        const up = f.y + hop, near = 1 / (1 + up * 16), grow = 1 + up * 1.6, a = yaw + f.r, [px, pz] = at(f.x, f.z); mid[0] += f.x / 2; mid[1] += f.z / 2;
        this.put(px + sin(a) * 0.055 * s, pz + cos(a) * 0.055 * s, 0.135 * s * grow, 0.225 * s * grow, a, 0.78 * near); // the middle of a shoe is ahead of its ankle
      }
      this.put(...at(mid[0], mid[1] + 0.03), 0.37 * s, 0.33 * s, yaw, 0.34 * fade);
    }
    this.mesh.instanceMatrix.needsUpdate = this.k.needsUpdate = true;
  }
}
