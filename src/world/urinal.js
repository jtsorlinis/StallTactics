// The porcelain. Four sculpted models plus everything that can be wrong with one.
import * as THREE from 'three';
import { meshSDF, cached, box as sBox, ellipsoid, smin, smax, capsule } from '../core/sdf.js';
import { box, cyl, ball, plane, plateMaterial, signTexture, std, glow, drawMan, FONT } from './kit.js';

const MODELS = {
  classic: (x, y, z) => {
    let d = smin(sBox(x, y, z, 0, 0.98, 0.05, 0.215, 0.43, 0.06, 0.055), ellipsoid(x, y, z, 0, 0.7, 0.17, 0.235, 0.24, 0.235), 0.14);
    d = smin(d, sBox(x, y, z, 0, 0.98, 0.1, 0.19, 0.36, 0.1, 0.09), 0.08);
    d = smax(d, -ellipsoid(x, y, z, 0, 0.965, 0.26, 0.158, 0.335, 0.19), 0.04);
    return Math.max(d, -z);
  },
  modern: (x, y, z) => {
    const taper = 0.05 * Math.max(0, 0.95 - y);
    let d = sBox(x, y, z, 0, 0.95, 0.16, 0.2 - taper * 0.6, 0.43, 0.185 - taper, 0.085);
    d = smax(d, -sBox(x, y, z, 0, 1.005, 0.3, 0.148, 0.33, 0.215, 0.11), 0.028);
    return Math.max(d, -z);
  },
  pod: (x, y, z) => {
    let d = ellipsoid(x, y, z, 0, 0.95, 0.14, 0.235, 0.5, 0.255);
    d = smax(d, -ellipsoid(x, y, z, 0, 1.02, 0.29, 0.165, 0.365, 0.2), 0.035);
    return Math.max(d, -z);
  },
};
const geometry = (name) => cached(`urinal-${name}`, () => meshSDF(MODELS[name], [-0.27, 0.4, -0.02, 0.27, 1.5, 0.45], 0.0125));

const bag = () => cached('binbag', () => {
  const n = (x, y, z) => Math.sin(x * 31 + Math.sin(y * 17) * 2) * Math.sin(y * 23 + z * 19) * Math.sin(z * 37 + x * 9);
  return meshSDF((x, y, z) => {
    let d = smin(sBox(x, y, z, 0, 0.95, 0.14, 0.235, 0.46, 0.2, 0.1), ellipsoid(x, y, z, 0, 0.66, 0.19, 0.27, 0.24, 0.25), 0.12);
    d = smin(d, ellipsoid(x, y, z, 0, 1.42, 0.12, 0.1, 0.09, 0.09), 0.1);
    d += n(x, y, z) * 0.016 + Math.sin(x * 55 + y * 12 + Math.sin(y * 30) * 1.4) * 0.006;
    return Math.max(d, -z + 0.005);
  }, [-0.33, 0.36, -0.02, 0.33, 1.56, 0.5], 0.015);
});

const paperSign = () => signTexture('ooo', 384, 288, (c, w, h) => {
  c.fillStyle = '#fbf7e8'; c.fillRect(0, 0, w, h);
  c.strokeStyle = '#d32f23'; c.lineWidth = 12; c.strokeRect(16, 16, w - 32, h - 32);
  c.fillStyle = '#d32f23'; c.textAlign = 'center'; c.font = `900 92px ${FONT}`;
  c.fillText('OUT OF', w / 2, 128); c.fillText('ORDER', w / 2, 222);
});
const juniorSign = () => signTexture('junior', 256, 256, (c, w) => {
  c.fillStyle = '#f25f8b'; c.beginPath(); c.roundRect(6, 6, w - 12, w - 12, 44); c.fill();
  c.strokeStyle = '#fff'; c.lineWidth = 8; c.beginPath(); c.roundRect(20, 20, w - 40, w - 40, 32); c.stroke();
  drawMan(c, 92, 146, 110, '#fff');
  c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = `900 50px ${FONT}`; c.fillText('KIDS', 160, 78);
  c.lineWidth = 8; c.lineCap = 'round'; c.beginPath(); c.moveTo(172, 196); c.lineTo(172, 108); c.moveTo(152, 128); c.lineTo(172, 106); c.lineTo(192, 128); c.stroke();
});
const tape = () => signTexture('tape', 512, 48, (c, w, h) => {
  c.fillStyle = '#ffc400'; c.fillRect(0, 0, w, h); c.fillStyle = '#16181c';
  for (let x = -60; x < w; x += 64) { c.beginPath(); c.moveTo(x, h); c.lineTo(x + 32, h); c.lineTo(x + 64, 0); c.lineTo(x + 32, 0); c.fill(); }
});
let bagMat, paperMat, juniorMat, tapeMat;

// Water running down the back of the bowl, hugging an ellipsoid inside each model's hollow.
const HOLLOW = { classic: [0.965, 0.26, 0.152, 0.325, 0.183], modern: [1.0, 0.3, 0.14, 0.325, 0.206], pod: [1.02, 0.29, 0.158, 0.355, 0.193] };
export function buildWash(model) {
  const [y, z, rx, ry, rz] = HOLLOW[model];
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { k: { value: 1 }, t: { value: 0 }, lit: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vUv; uniform float k, t, lit; float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){ float d = 1. - vUv.y, x = vUv.x + (n(vec2(vUv.x * 9., d * 4. - t * 3.)) - .5) * .05, s = n(vec2(x * 34., d * 3.2 - t * 7.)) * .65 + n(vec2(x * 80., d * 7. - t * 12.)) * .35;
        float front = smoothstep(0., .12, k * 2.6 - d + n(vec2(vUv.x * 14., 3.)) * .25), tail = 1. - smoothstep(0., .5, k * 2.6 - 1.45 - d), edge = smoothstep(0., .1, vUv.x) * smoothstep(1., .9, vUv.x) * smoothstep(.0, .08, d);
        float foam = smoothstep(.42, .75, s); gl_FragColor = vec4(mix(vec3(.45, .72, .86), vec3(1.15), foam) * lit, (.22 + .68 * foam) * front * tail * edge); }`,
  });
  const m = new THREE.Mesh(cached('wash', () => new THREE.SphereGeometry(1, 30, 26, Math.PI * 1.04, Math.PI * 0.92, 0.12, Math.PI - 0.5)), mat); m.position.set(0, y, z); m.scale.set(rx, ry, rz); m.visible = false; return m;
}

/** Builds one fitted urinal. `m` is the venue's material set. */
export function buildUrinal(m, slot) {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const shell = new THREE.Mesh(geometry(m.model), m.porcelain);
  shell.castShadow = shell.receiveShadow = true;
  body.add(shell);

  // drain and the little blue cake
  cyl(body, m.chrome, 0.042, 0.042, 0.012, 0, 0.664, 0.24, { cast: false });
  const cake = cyl(body, m.cake, 0.034, 0.036, 0.022, 0.012, 0.678, 0.25, { cast: false, seg: 20 });
  cake.rotation.z = 0.16;

  if (m.flush === 'valve') {
    cyl(body, m.chrome, 0.02, 0.02, 0.2, 0, 1.47, 0.085);
    cyl(body, m.chrome, 0.034, 0.034, 0.03, 0, 1.395, 0.085);
    const valve = cyl(body, m.chrome, 0.037, 0.037, 0.11, 0, 1.585, 0.085);
    ball(body, m.chrome, 0.037, 0, 1.642, 0.085);
    const lever = cyl(body, m.chrome, 0.009, 0.013, 0.12, 0.07, 1.6, 0.1);
    lever.rotation.z = -1.35;
    g.userData.lever = lever;
    const back = cyl(body, m.chrome, 0.018, 0.018, 0.1, 0, 1.585, 0.04);
    back.rotation.x = Math.PI / 2;
    valve.castShadow = true;
  } else if (m.flush === 'sensor') {
    box(body, m.chrome, 0.15, 0.11, 0.014, 0, 1.53, 0.009, { r: 0.006 });
    box(body, m.black, 0.07, 0.034, 0.006, 0, 1.53, 0.018, { r: 0.003, cast: false });
    ball(body, m.led, 0.006, 0.018, 1.53, 0.022, { cast: false });
  }
  if (m.halo) {
    const ring = new THREE.Mesh(cached('halo', () => new THREE.TorusGeometry(0.3, 0.011, 8, 56)), m.halo);
    ring.scale.y = 1.92; ring.position.set(0, 0.95, 0.02);
    body.add(ring);
  }
  if (m.rim) {
    const rim = new THREE.Mesh(cached('goldrim', () => new THREE.TorusGeometry(0.168, 0.0085, 10, 56)), m.rim);
    rim.scale.y = 2.0; rim.position.set(0, 0.995, 0.197); rim.rotation.x = 0.07;
    rim.castShadow = true;
    body.add(rim);
  }

  if (!slot.broken) { g.userData.wash = buildWash(m.model); body.add(g.userData.wash); }
  if (slot.junior) {
    body.scale.setScalar(0.66);
    body.position.y = -0.12;
    juniorMat ??= plateMaterial(juniorSign());
    juniorMat.userData.shared = true;
    plane(g, juniorMat, 0.3, 0.3, 0, 1.36, 0.014);
  }
  if (slot.broken) {
    bagMat ??= new THREE.MeshPhysicalMaterial({ color: 0x15171a, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.35 });
    paperMat ??= plateMaterial(paperSign(), { rough: 0.9 });
    tapeMat ??= new THREE.MeshStandardMaterial({ map: tape(), roughness: 0.5 });
    for (const x of [bagMat, paperMat, tapeMat]) x.userData.shared = true;
    const b = new THREE.Mesh(bag(), bagMat);
    b.castShadow = b.receiveShadow = true;
    g.add(b);
    const sign = plane(g, paperMat, 0.36, 0.27, 0.005, 1.04, 0.385);
    sign.rotation.set(-0.06, 0, -0.06);
    sign.castShadow = true;
    for (const [y, r] of [[1.28, 0.2], [0.76, -0.14]]) {
      const t = box(g, tapeMat, 0.6, 0.055, 0.004, 0, y, y > 1 ? 0.362 : 0.425, { r: 0.001 });
      t.rotation.z = r;
    }
  }
  return g;
}

const DIV = { out: 0.64, top: 1.66, low: 0.26, bend: 0.17, rail: 0.04 };
const panelGeometry = () => cached('divider-panel', () => {
  const { out, top, low, bend } = DIV, q = new THREE.Shape(); q.moveTo(0, low); q.lineTo(out, low); q.lineTo(out, top - bend); q.absarc(out - bend, top - bend, bend, 0, Math.PI / 2); q.lineTo(0, top); q.closePath();
  const g = new THREE.ExtrudeGeometry(q, { depth: 0.036, bevelEnabled: false, curveSegments: 16 }); g.translate(0, 0, -0.018); g.rotateY(-Math.PI / 2); return g;
});
const railGeometry = () => cached('divider-rail', () => {
  const { out, top, bend, rail } = DIV, P = new THREE.CurvePath(), v = (y, z) => new THREE.Vector3(0, y, z), k = bend * 0.5523;
  P.add(new THREE.LineCurve3(v(top, 0), v(top, out - bend))); P.add(new THREE.CubicBezierCurve3(v(top, out - bend), v(top, out - bend + k), v(top - bend + k, out), v(top - bend, out))); P.add(new THREE.LineCurve3(v(top - bend, out), v(0, out)));
  return new THREE.TubeGeometry(P, 72, rail, 14);
});
/** A partition from floor to head height. The camera sees these edge-on, so the framed edge is what has to read. */
export function buildDivider(panel, rail, { solid = true } = {}) {
  const g = new THREE.Group(); for (const [geo, mat] of [[panelGeometry(), panel], [railGeometry(), rail]]) { const m = new THREE.Mesh(geo, mat); m.castShadow = solid; m.receiveShadow = solid; g.add(m); }
  cyl(g, rail, 0.07, 0.078, 0.022, 0, 0.011, DIV.out, { cast: false }); const f = cyl(g, rail, 0.066, 0.066, 0.02, 0, DIV.top, 0.01, { cast: false }); f.rotation.x = Math.PI / 2; return g;
}
