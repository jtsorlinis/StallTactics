// One fixed light rig, re-aimed per venue. Keeping the light count constant
// means shaders never recompile when the scene changes.
import * as THREE from 'three';
import { PHONE } from '../core/device.js';
import { ROOM } from '../core/plate.js';

// A row of ceiling downlights shared by every standard material. Only the three
// nearest to each pixel are evaluated, so a room can have any number of them.
const DOWN = { uDown: { value: new THREE.Vector4(0, 1, 3, 1) }, uDownN: { value: new THREE.Vector4(0, 4, 9, 0) }, uDownC: { value: new THREE.Color(0, 0, 0) } };
const windowLight = new THREE.Vector4();
const WINDOWS = {
  uWindowLight: { value: windowLight },
  uPanes: { value: new THREE.Vector4(0, 1, 0, 0) },
  uOutside: { value: new THREE.Color(0, 0, 0) },
};
export const hookLights = (shader) => Object.assign(shader.uniforms, DOWN, WINDOWS);
THREE.Material.prototype.onBeforeCompile = function (shader) { hookLights(shader); };
// Smooth normals tip away from the camera at silhouettes, which the clearcoat turns into black specks.
THREE.ShaderChunk.normal_fragment_begin = THREE.ShaderChunk.normal_fragment_begin.replace('vec3 nonPerturbedNormal = normal;', `
#ifdef STANDARD
  { vec3 toEye = normalize( vViewPosition ); float facing = dot( normal, toEye ); if ( facing < 0.06 ) normal = normalize( normal + toEye * ( 0.06 - facing ) ); }
#endif
vec3 nonPerturbedNormal = normal;`);
// A pixel is shaded once, from its middle, even where a shape only touches its corner. On an edge thinner than a pixel the way it faces is then read off somewhere past the end of it, and the
// bead along a gilt moulding breaks up into bright dots. This has it read inside the part that's covered.
for (const chunk of ['normal_pars_vertex', 'normal_pars_fragment']) THREE.ShaderChunk[chunk] = THREE.ShaderChunk[chunk].replace('varying vec3 vNormal;', 'centroid varying vec3 vNormal;');
// From across a room the steps of a rail along a wall are thinner than a pixel, light and dark by turns, and crawl along it as the camera moves. A material with a MOULD, which is the way its
// shape faces taken as a whole, there takes the light as one piece, much as an eye would blend it. How many metres a pixel spans is the same all over the shape, whichever way each part of it is turned.
// MOULDED is how much of its own shape it gives up: less for something as broad as a door frame, which would come out as flat as paint.
THREE.ShaderChunk.normalmap_pars_fragment += `
#ifdef MOULD
  uniform mat3 normalMatrix;
  #ifndef MOULDED
    #define MOULDED 0.7
  #endif
#endif`;
THREE.ShaderChunk.normal_fragment_maps += `
#ifdef MOULD
  { float span = abs( vViewPosition.z * dFdy( vViewPosition.y / vViewPosition.z ) ), whole = smoothstep( 0.003, 0.0075, span );
    normal = nonPerturbedNormal = normalize( mix( normal, normalize( normalMatrix * MOULD ), MOULDED * whole ) ); roughnessFactor = mix( roughnessFactor, max( roughnessFactor, 0.5 ), whole ); diffuseColor.rgb *= 1.0 - 0.43 * MOULDED * whole; }
#endif`;
// Brushed metal draws its highlights out along two directions read off the texture coordinates. Where those are squashed, as on the thin edge of a plate, one direction comes out next to nothing
// long and the highlight blows up into a lone green pixel. So for a material defined as SQUARED they're made square to each other and of full length, whatever the coordinates are like.
THREE.ShaderChunk.lights_physical_fragment = THREE.ShaderChunk.lights_physical_fragment.replace('material.anisotropyB = tbn[ 1 ] * anisotropyV.x - tbn[ 0 ] * anisotropyV.y;', `$&
  #ifdef SQUARED
  {
    vec3 t = material.anisotropyT - normal * dot( material.anisotropyT, normal ); float l = dot( t, t );
    material.anisotropyT = l > 1e-8 ? t * inversesqrt( l ) : normalize( cross( normal, abs( normal.y ) < 0.9 ? vec3( 0.0, 1.0, 0.0 ) : vec3( 1.0, 0.0, 0.0 ) ) ); material.anisotropyB = cross( normal, material.anisotropyT );
  }
  #endif`);
// A pixel on the rim of a thin triangle is shaded from a point just past its edge, where a painted colour can come out below nought. That made black specks that came and went.
THREE.ShaderChunk.color_fragment = THREE.ShaderChunk.color_fragment.replace(/\bvColor\b/g, 'clamp( vColor, 0.0, 2.0 )');
// Whatever is matt only ever gets as bright as a sheet of paper under a lamp: from some point on it gains less and less, and stays below where the glare begins. A white cap's peak used to glow.
THREE.ShaderChunk.transmission_fragment = `
  { float peak = max( totalDiffuse.r, max( totalDiffuse.g, totalDiffuse.b ) ); if ( peak > 1.4 ) totalDiffuse *= ( 1.95 - 0.55 * exp( ( 1.4 - peak ) / 0.55 ) ) / peak; }
` + THREE.ShaderChunk.transmission_fragment;
// And no glint is brighter than it needs to be to look white, or one the size of a pixel flares and dies as things move. A material with a GLINT of its own stops there, still in its own colour:
// along an edge thinner than a pixel, white-hot metal is a row of dots, as even a quarter of a pixel of it is blinding.
THREE.ShaderChunk.opaque_fragment = `
#ifdef GLINT
  outgoingLight *= min( 1.0, GLINT / max( 0.001, max( outgoingLight.r, max( outgoingLight.g, outgoingLight.b ) ) ) );
#endif
  outgoingLight = clamp( outgoingLight, 0.0, 7.0 );
` + THREE.ShaderChunk.opaque_fragment;
// What shines by itself takes no contact shading, which goes by the picture's alpha. Nothing solid is drawn unlit but lamps, lit signs and the view through the door.
THREE.ShaderLib.basic.fragmentShader = THREE.ShaderLib.basic.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n#ifdef OPAQUE\n\tgl_FragColor.a = 0.0;\n#endif');
// Seen edge on, glaze is a mirror and hides the china under it. What it mirrors there is mostly the rest of the same bowl, but this one only knows the room, and in a dark room the lip was drawn round in
// black dashes. So it never hides more than a sixth.
const coat = THREE.ShaderLib.physical; { const was = coat.fragmentShader; coat.fragmentShader = was.replace('saturate( dot( geometryClearcoatNormal, geometryViewDir ) )', 'max( 0.35, dot( geometryClearcoatNormal, geometryViewDir ) )'); if (coat.fragmentShader === was) console.warn('The glaze was not replaced'); }
THREE.ShaderChunk.lights_pars_begin += `
  uniform vec4 uWindowLight, uPanes;
  uniform vec3 uOutside;
  uniform vec4 uDown, uDownN; // first x, spacing, height, depth / count, focus, range, how hard an edge the beam has
  uniform vec3 uDownC;`;
// Project the high windows onto the room *and* the actors. Modulating the key
// here keeps the shafts behind anything that casts a shadow.
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', `$&
  if (uWindowLight.w > 0.0) {
    vec3 at = cameraPosition + geometryPosition * mat3(viewMatrix);
    float d = max(0.0, at.x - uWindowLight.x);
    vec2 hit = at.yz + d * uWindowLight.yz;
    float penumbra = 0.055 + 0.068 * d;
    vec2 pane = 1.0 - smoothstep(vec2(0.485, 1.80) - penumbra, vec2(0.485, 1.80) + penumbra, abs(hit - vec2(2.59, 2.34)));
    float bar = abs(fract((hit.x - 2.59) / 0.485 + 0.5) - 0.5) * 0.485;
    float slat = abs(fract((hit.y - 2.34) / 0.9 + 0.5) - 0.5) * 0.9;
    float crosspiece = 1.0 - 0.23 * (1.0 - smoothstep(0.0, penumbra * 0.8, bar)) - 0.37 * (1.0 - smoothstep(0.01, penumbra, slat));
    directLight.color *= mix(1.0, 0.43 + 1.42 * pane.x * pane.y * crosspiece, uWindowLight.w);
  }`);
// A lamp isn't worked out for what gets nothing from it: when it's off, as the torch nearly always is, or too far away, or behind. Nor does anything facing away from the light need to know what else is in
// front of it. It comes out the same to the last digit, for a good deal less work.
const LIT = 'max( dot( geometryNormal, directLight.direction ), dot( geometryClearcoatNormal, directLight.direction ) ) > 0.0';
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replaceAll('RE_Direct( directLight,', `if ( directLight.visible && ${LIT} ) RE_Direct( directLight,`)
  .replace(/directLight\.color \*= \( directLight\.visible && receiveShadow \) \? (getShadow\( directionalShadowMap[^;]*\)) : 1\.0;/, `if ( receiveShadow && ${LIT} ) { directLight.color *= $1; directLight.visible = directLight.color != vec3( 0.0 ); }`);
if (!THREE.ShaderChunk.lights_fragment_begin.includes(`receiveShadow && ${LIT}`)) console.warn('Lamps have changed in three.js: every one is worked out for everything again');
THREE.ShaderChunk.lights_fragment_begin += `
#if defined( STANDARD ) && defined( RE_Direct )
  // Diffuse light from a bank of windows. The frames cast soft bands
  // close to the glass. Further into the room the windows blend together.
  if ( uPanes.z > 0.5 ) {
    vec3 p = cameraPosition + geometryPosition * mat3( viewMatrix );
    float pane = (p.x - uPanes.x) / uPanes.y;
    float u = clamp(pane, 0.0, uPanes.z - 1.0);
    float bar = abs(fract(pane + 0.5) - 0.5);
    float shade = smoothstep(0.28, 0.49, bar) * (1.0 - smoothstep(0.0, 1.8, p.z));
    vec3 ray = vec3((u - pane) * uPanes.y, uPanes.w - p.y, -p.z - 0.32);
    float r2 = max(0.08, dot(ray, ray));
    float facing = dot(geometryNormal, mat3(viewMatrix) * ray) * inversesqrt(r2);
    float span = (1.0 - 0.57 * shade) / (1.0 + 0.31 * r2);
    reflectedLight.directDiffuse += uOutside * BRDF_Lambert(material.diffuseColor)
      * (span * saturate((facing + 0.24) * 0.81));
  }
  if ( uDownN.x > 0.5 ) {
    vec3 wP = cameraPosition + geometryPosition * mat3( viewMatrix ); float near = floor( ( wP.x - uDown.x ) / uDown.y + 0.5 );
    for ( int i = -1; i <= 1; i ++ ) {
      float n = near + float( i ); if ( n < -0.5 || n > uDownN.x - 0.5 ) continue;
      vec3 toL = vec3( uDown.x + n * uDown.y, uDown.z, uDown.w ) - wP; float d2 = dot( toL, toL ); vec3 L = toL / sqrt( d2 );
      float cone = pow( max( L.y, 0.0 ), uDownN.y ) / max(d2, 3.2) * ( 1.0 - smoothstep( uDownN.z * 0.5, uDownN.z, d2 ) ) * mix( 1.0, smoothstep( 0.62, 0.78, L.y ), uDownN.w );
      if ( cone < 0.004 ) continue;
      IncidentLight down; down.visible = true; down.color = uDownC * cone; down.direction = normalize( ( viewMatrix * vec4( L, 0.0 ) ).xyz );
      RE_Direct( down, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
    }
  }
#endif
`;

// The stock shadow filter takes five samples spun round by a random angle, which leaves a weave of dots on anything smooth. Here eight samples that never move say
// whether a point is wholly in the light or wholly out of it: five round the outside, and three nearer the middle for a shadow thin enough to pass between them, like that
// of a cuff on the arm below it. Only where they disagree, along the edge of a shadow, is it looked at properly: all of the ten by ten squares of the map around it, four
// to a sample, and each weighed by how near it is. Any fewer show as streaks wherever a shadow falls along a surface rather than on it, as in the hollow of a bowl.
// A phone has a map half as fine, so there three by three samples cover as much of the wall, and it takes those everywhere rather than ask first.
const TAPS = Array.from({ length: 8 }, (_, i) => { const r = i < 5 ? 1.1 : 0.42, a = i < 5 ? 0.2 + i * 1.2566371 : 0.85 + i * 2.0943951; return [Math.cos(a) * r, Math.sin(a) * r]; }), stock = THREE.ShaderChunk.shadowmap_pars_fragment;
const K = Array.from({ length: PHONE ? 3 : 5 }, (_, k) => k), from = (k) => (2 * k + 1 - K.length), share = (k) => `max( vec2( 0.0 ), 1.0 - ${PHONE ? 0.16 : 0.04} * ( ${k.toFixed(1)} - pastIt ) * ( ${k.toFixed(1)} - pastIt ) )`;
const CLOSER = `
    vec2 atSquare = shadowCoord.xy * shadowMapSize - 0.5, onSquare = floor( atSquare ), pastIt = atSquare - onSquare;
    ${K.map((k) => `vec2 a${k} = ${share(from(k))}, b${k} = ${share(from(k) + 1)}, w${k} = a${k} + b${k}, p${k} = ( onSquare + ${(from(k) + 0.5).toFixed(1)} + b${k} / w${k} ) / shadowMapSize;`).join('\n    ')}
    vec2 allOfIt = ${K.map((k) => `w${k}`).join(' + ')};
    float closer = ( ${K.map((j) => `w${j}.y * ( ${K.map((i) => `w${i}.x * textureLod( shadowMap, vec3( p${i}.x, p${j}.y, shadowCoord.z ), 0.0 )`).join(' + ')} )`).join('\n      + ')} ) / ( allOfIt.x * allOfIt.y );`;
THREE.ShaderChunk.shadowmap_pars_fragment = stock.replace(/float phi = interleavedGradientNoise[\s\S]*?\* 0\.2;/, PHONE ? `
  {${CLOSER}
    shadow = closer;
  }` : `
  shadow = ( ${TAPS.map(([x, y]) => `textureLod( shadowMap, vec3( shadowCoord.xy + vec2( ${x.toFixed(4)}, ${y.toFixed(4)} ) * radius, shadowCoord.z ), 0.0 )`).join(' + ')} ) / 8.0;
  if ( shadow > 0.001 && shadow < 0.999 ) {${CLOSER}
    shadow = mix( step( 0.5, shadow ), closer, min( 1.0, 12.0 * min( shadow, 1.0 - shadow ) ) );
  }`);
if (THREE.ShaderChunk.shadowmap_pars_fragment === stock) console.warn('The shadow filter was not replaced');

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
    for (const o of [this.hemi, this.key, ...this.points, this.torch, this.key.shadow.camera]) o.layers.enable(ROOM); // whichever part of the picture is being drawn, it's in the same light, and in the shadow of all the rest
    this.power = 1;
    this.sky = new THREE.Color(0, 0, 0);
    this.base = null;
    this.flickerers = [];
  }

  configure(cfg, bounds) {
    const { left, right } = bounds, cx = (left + right) / 2, half = (right - left) / 2;
    this.base = cfg;
    WINDOWS.uPanes.value.z = 0;
    this.hemi.color.set(cfg.hemi[0]); this.hemi.groundColor.set(cfg.hemi[1]);
    this.key.color.set(cfg.key[0]);
    const dir = cfg.keyFrom ?? [2.2, 5.2, 4.6];
    if (cfg.window) windowLight.set(left, dir[1] / -dir[0], (dir[2] - 0.7) / -dir[0], cfg.window);
    else windowLight.w = 0;
    this.key.target.position.set(cx, 0, 0.7);
    this.from = new THREE.Vector3(dir[0], dir[1], dir[2] - 0.7); this.half = half; this.reach(2.4);
    this.points.forEach((p, i) => {
      const c = cfg.points?.[i];
      p.userData.base = c ? c.i : 0;
      if (!c) { p.intensity = 0; p.position.set(0, -50, 0); return; }
      p.color.set(c.color); p.distance = c.dist ?? 8;
      p.position.set(c.mid !== undefined ? c.mid * bounds.row : c.x < 0.5 ? left + (right - left) * c.x : right - (right - left) * (1 - c.x), c.y, c.z); // `mid` is for one that goes with something hung over the row
    });
    const d = cfg.down, at = bounds.down;
    if (d && at?.length) { const step = at.length > 1 ? at[1] - at[0] : 99; DOWN.uDown.value.set(at[0], step, d.y ?? 3.1, d.z ?? 0.62); DOWN.uDownN.value.set(at.length, d.focus ?? 5, d.range ?? 16, d.edge ?? 0); } else DOWN.uDownN.value.x = 0;
    this.setPower(1);
  }

  /** Has the lamp that casts shadows take in the floor as far out as `z`. On an upright screen he waits a long way from the wall, and would lose his. It always takes in the wall right up to the
   *  corner furthest from it, or the shadow of the ceiling stops short there in a slanting line. */
  reach(z) {
    const { key, from } = this, s = key.shadow.camera, near = from.length(), { x, y, z: b } = from.clone().normalize(), flat = Math.hypot(x, b), out = Math.max(0, z - 0.1), across = (-x / flat) * out;
    const back = Math.max(near, out * b + 2 * y + 1.1); key.position.copy(key.target.position).addScaledVector(from, back / near); // further up the same slope lights the room just the same
    s.left = Math.min(-this.half - 1.5, across - 2); s.right = Math.max(this.half + 1.5, across + 2); s.top = Math.max(4.2, (this.half * Math.abs(x) + 0.7 * b) * (y / flat) + 3.25 * flat + 0.05); s.bottom = -Math.max(4.2, out * ((y * b) / flat) + 0.3); s.near = 0.5; s.far = 16 + back - near; s.updateProjectionMatrix();
  }

  /** Backs any lamp away from a man at `p` who is close enough for it to burn out his face, until the next room is set up. */
  spare(p, room = 1.35) { for (const l of this.points) { const d = l.position.distanceTo(p); if (d > 0 && d < room) l.position.sub(p).multiplyScalar(room / d).add(p); } }

  throughGlass(first, spacing, count, height, color) {
    WINDOWS.uPanes.value.set(first, spacing, count, height);
    this.sky.copy(color);
    this.dimGlass();
  }

  // Leave a little light on silhouettes without giving away the floor
  // markings in the flashlight rounds.
  dimGlass() {
    WINDOWS.uOutside.value.copy(this.sky).multiplyScalar(0.14 + 0.86 * this.power);
  }

  setPower(p) {
    this.power = p;
    this.dimGlass();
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
  const panel = (color, k, w, h, x, y, z) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
    p.position.set(x, y, z); p.lookAt(0, 0, 0); s.add(p);
  };
  for (const args of cfg.panels) panel(...args);
  // Alternating dark and light returns give small round objects, especially
  // valves and the rims of basins, a readable profile at the scale of a pixel.
  const lamp = cfg.panels[0][0];
  for (const d of [-1, 1]) {
    panel(cfg.room, 0.16, 2.6, 3.9, d * 3.82, -0.53, -3.76);
    panel(lamp, 2.7, 0.46, 2.81, d * 4.8, 0.45, -2.22);
    panel(cfg.floor, 0.3, 0.92, 4.3, d * 3.8, 0.2, 0.33);
    panel(cfg.room, 0.27, 0.73, 3.29, d * 2.87, -0.42, 3.63);
    panel(lamp, 4.2, 0.22, 2.66, d * 2.33, 0.48, 3.72);
  }
  panel(cfg.floor, 0.21, 10.5, 0.97, 0, -0.67, 4.58);
  panel(cfg.room, 0.14, 9.6, 0.39, 0, -0.9, -4.64);
  panel(lamp, 3, 7.65, 0.16, 0, 1.98, -4.61);
  const rt = pmrem.fromScene(s, 0.026);
  s.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  return rt;
}
