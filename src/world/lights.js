// One fixed light rig, re-aimed per venue. Keeping the light count constant
// means shaders never recompile when the scene changes.
import * as THREE from 'three';

// A row of ceiling downlights shared by every standard material. Only the three
// nearest to each pixel are evaluated, so a room can have any number of them.
const DOWN = { uDown: { value: new THREE.Vector4(0, 1, 3, 1) }, uDownN: { value: new THREE.Vector4(0, 4, 9, 0) }, uDownC: { value: new THREE.Color(0, 0, 0) } };
export const hookLights = (shader) => Object.assign(shader.uniforms, DOWN);
THREE.Material.prototype.onBeforeCompile = function (shader) { hookLights(shader); };
// Smooth normals tip away from the camera at silhouettes, which the clearcoat turns into black specks.
THREE.ShaderChunk.normal_fragment_begin = THREE.ShaderChunk.normal_fragment_begin.replace('vec3 nonPerturbedNormal = normal;', `
#ifdef STANDARD
  { vec3 toEye = normalize( vViewPosition ); float facing = dot( normal, toEye ); if ( facing < 0.06 ) normal = normalize( normal + toEye * ( 0.06 - facing ) ); }
#endif
vec3 nonPerturbedNormal = normal;`);
THREE.ShaderChunk.lights_pars_begin += `
  uniform vec4 uDown, uDownN; // first x, spacing, height, depth / count, focus, range
  uniform vec3 uDownC;`;
THREE.ShaderChunk.lights_fragment_begin += `
#if defined( STANDARD ) && defined( RE_Direct )
  if ( uDownN.x > 0.5 ) {
    vec3 wP = cameraPosition + geometryPosition * mat3( viewMatrix ); float near = floor( ( wP.x - uDown.x ) / uDown.y + 0.5 );
    for ( int i = -1; i <= 1; i ++ ) {
      float n = near + float( i ); if ( n < -0.5 || n > uDownN.x - 0.5 ) continue;
      vec3 toL = vec3( uDown.x + n * uDown.y, uDown.z, uDown.w ) - wP; float d2 = dot( toL, toL ); vec3 L = toL / sqrt( d2 );
      float cone = pow( max( L.y, 0.0 ), uDownN.y ) / max(d2, 3.2) * ( 1.0 - smoothstep( uDownN.z * 0.5, uDownN.z, d2 ) );
      if ( cone < 0.004 ) continue;
      IncidentLight down; down.visible = true; down.color = uDownC * cone; down.direction = normalize( ( viewMatrix * vec4( L, 0.0 ) ).xyz );
      RE_Direct( down, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
    }
  }
#endif
`;

export class LightRig {
  constructor(scene, shadowSize) {
    this.scene = scene;
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
    this.key = new THREE.DirectionalLight(0xffffff, 2);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(shadowSize, shadowSize);
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.022;
    this.key.shadow.radius = 5;
    this.points = Array.from({ length: 4 }, () => new THREE.PointLight(0xffffff, 0, 9, 1.8));
    this.torch = new THREE.SpotLight(0xfff1d0, 0, 22, 0.15, 0.55, 1.1);
    scene.add(this.hemi, this.key, this.key.target, ...this.points, this.torch, this.torch.target);
    this.power = 1;
    this.base = null;
    this.flickerers = [];
  }

  configure(cfg, bounds) {
    const { left, right } = bounds, cx = (left + right) / 2, half = (right - left) / 2;
    this.base = cfg;
    this.hemi.color.set(cfg.hemi[0]); this.hemi.groundColor.set(cfg.hemi[1]);
    this.key.color.set(cfg.key[0]);
    const dir = cfg.keyFrom ?? [2.2, 5.2, 4.6];
    this.key.target.position.set(cx, 0, 0.7);
    this.from = new THREE.Vector3(dir[0], dir[1], dir[2] - 0.7); this.half = half; this.reach(2.4);
    this.points.forEach((p, i) => {
      const c = cfg.points?.[i];
      p.userData.base = c ? c.i : 0;
      if (!c) { p.intensity = 0; p.position.set(0, -50, 0); return; }
      p.color.set(c.color); p.distance = c.dist ?? 8;
      p.position.set(c.x < 0.5 ? left + (right - left) * c.x : right - (right - left) * (1 - c.x), c.y, c.z);
    });
    const d = cfg.down, at = bounds.down;
    if (d && at?.length) { const step = at.length > 1 ? at[1] - at[0] : 99; DOWN.uDown.value.set(at[0], step, d.y ?? 3.1, d.z ?? 0.62); DOWN.uDownN.value.set(at.length, d.focus ?? 5, d.range ?? 16, 0); } else DOWN.uDownN.value.x = 0;
    this.setPower(1);
  }

  /** Has the lamp that casts shadows take in the floor as far out as `z`. On an upright screen he waits a long way from the wall, and would lose his. */
  reach(z) {
    const { key, from } = this, s = key.shadow.camera, near = from.length(), { x, y, z: b } = from.clone().normalize(), flat = Math.hypot(x, b), out = Math.max(0, z - 0.1), across = (-x / flat) * out;
    const back = Math.max(near, out * b + 2 * y + 1.1); key.position.copy(key.target.position).addScaledVector(from, back / near); // further up the same slope lights the room just the same
    s.left = Math.min(-this.half - 1.5, across - 2); s.right = Math.max(this.half + 1.5, across + 2); s.top = 4.2; s.bottom = -Math.max(4.2, out * ((y * b) / flat) + 0.3); s.near = 0.5; s.far = 16 + back - near; s.updateProjectionMatrix();
  }

  /** Backs any lamp away from a man at `p` who is close enough for it to burn out his face, until the next room is set up. */
  spare(p, room = 1.35) { for (const l of this.points) { const d = l.position.distanceTo(p); if (d > 0 && d < room) l.position.sub(p).multiplyScalar(room / d).add(p); } }

  setPower(p) {
    this.power = p;
    const c = this.base;
    if (!c) return;
    this.hemi.intensity = c.hemi[2] * (0.035 + 0.965 * p);
    this.key.intensity = c.key[1] * p;
    this.scene.environmentIntensity = (c.env ?? 0.6) * (0.03 + 0.97 * p);
    this.points.forEach((l) => { l.intensity = l.userData.base * (0.02 + 0.98 * p); });
    if (c.down) DOWN.uDownC.value.set(c.down.color).multiplyScalar(c.down.i * p);
  }
}

/** Small studio made of light panels, prefiltered so porcelain has something to reflect. */
export function makeEnvironment(pmrem, cfg) {
  const s = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.BoxGeometry(12, 6, 12), new THREE.MeshBasicMaterial({ color: cfg.room, side: THREE.BackSide }));
  s.add(room);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.MeshBasicMaterial({ color: cfg.floor }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -2.9; s.add(floor);
  for (const [color, k, w, h, x, y, z] of cfg.panels) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
    p.position.set(x, y, z); p.lookAt(0, 0, 0); s.add(p);
  }
  const rt = pmrem.fromScene(s, 0.035);
  s.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  return rt;
}
