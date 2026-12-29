// Across the room on a phone a man is about ninety dots tall, and made of forty thousand triangles. Every dot he covers would be coloured several times over, for nothing anyone could see, and that was
// near enough half of all the work there was. So there whatever is dense gets a second outline, nowhere more than a hair's breadth off the first, to be drawn with whenever it's small: in the wide view,
// in what the floor mirrors and in its own shadow. Both lie one after the other in the same list of triangles, and which of them is drawn is settled each time.
import { BufferAttribute, BufferGeometry, Mesh } from 'three';
import { MeshoptSimplifier as simplifier } from 'three/addons/libs/meshopt_simplifier.module.js';
import { PHONE } from './device.js';

const OFF = 0.0025, SEEN = 0.4, DENSE = 400; // how far off it may be, in metres; how much of a dot that may come to; how many triangles make it worth the trouble
const TURN = 0.1, TONE = 0.02; // how much the way it faces, or a colour painted on it, may change where the outline doesn't
let ready = false; simplifier.ready?.then(() => { ready = PHONE; }, () => {}); // where it isn't allowed to run, everything is drawn in full as it always was

function outline(o) {
  const g = o.geometry, { position: P, normal: N, color: C } = g.attributes, all = g.index.array; o.updateWorldMatrix(true, false); const off = OFF / o.matrixWorld.getMaxScaleOnAxis();
  g.computeBoundingBox(); const { min, max } = g.boundingBox, wide = Math.max(max.x - min.x, max.y - min.y, max.z - min.z), s = C ? 6 : 3, A = new Float32Array(P.count * s), w = off / wide;
  for (let i = 0; i < P.count; i++) { A[i * s] = N.getX(i); A[i * s + 1] = N.getY(i); A[i * s + 2] = N.getZ(i); if (C) { A[i * s + 3] = C.getX(i); A[i * s + 4] = C.getY(i); A[i * s + 5] = C.getZ(i); } }
  const hair = !!g.attributes.flow, most = off * (hair ? (g.userData.sparse ? 0.7 : 1.6) : 1), turn = w / (hair ? 1 : TURN), tone = w / (hair ? 0.5 : TONE); // strands face every way there is, and nobody can tell where one ends
  const [few] = simplifier.simplifyWithAttributes(Uint32Array.from(all), Float32Array.from(P.array), 3, A, s, [turn, turn, turn, ...(C ? [tone, tone, tone] : [])], null, 0, most, ['ErrorAbsolute']);
  if (few.length > all.length * 0.8) return; const both = new all.constructor(all.length + few.length); both.set(all); both.set(few, all.length);
  g.setIndex(new BufferAttribute(both, 1)); g.setDrawRange(0, all.length); g.far = { full: all.length, few: few.length, off, mid: [(min.x + max.x) / 2, (min.y + max.y) / 2, (min.z + max.z) / 2], half: [(max.x - min.x) / 2, (max.y - min.y) / 2, (max.z - min.z) / 2] };
}
/** Gives a second outline to whatever is dense in `scene` and hasn't got one yet. It's called with how many milliseconds it may take, until it says there's no more to do. */
export function thinner(scene) {
  const todo = new Map(); if (ready) scene.traverse((o) => { const g = o.geometry; if (o.isMesh && !o.isInstancedMesh && g.index && !g.weighed && !g.groups.length && g.attributes.normal && !g.attributes.position.isInterleavedBufferAttribute && g.index.count > DENSE * 3) todo.set(g, o); }); const list = [...todo.values()];
  return (ms) => { const till = performance.now() + ms; while (list.length && performance.now() < till) { const o = list.pop(); o.geometry.weighed = true; outline(o); } return list.length > 0; };
}
/** How many dots what's off about the second outline comes to, at the very most: where the nearest corner of the box it's in would be. Everyone in it can lean and stretch by half a metre. */
function dots(o, far, camera, tall) {
  const v = camera.matrixWorldInverse.elements, m = o.matrixWorld.elements, row = (i) => v[2] * m[i] + v[6] * m[i + 1] + v[10] * m[i + 2], x = row(0), y = row(4), z = row(8), { mid, half } = far;
  const near = -(x * mid[0] + y * mid[1] + z * mid[2] + row(12) + v[14]) - Math.abs(x) * half[0] - Math.abs(y) * half[1] - Math.abs(z) * half[2] - 0.5;
  return near > 0 ? (far.off * Math.hypot(m[4], m[5], m[6]) * tall * camera.projectionMatrix.elements[5]) / (2 * near) : Infinity;
}
// A copy starts without one: it's usually made to be changed.
const copy = BufferGeometry.prototype.copy; BufferGeometry.prototype.copy = function (from) { copy.call(this, from); if (from.far) { this.setIndex(new BufferAttribute(this.index.array.slice(0, from.far.full), 1)); this.setDrawRange(0, Infinity); } return this; };
const use = (g, far, few) => { g.drawRange.start = few ? far.full : 0; g.drawRange.count = few ? far.few : far.full; };
if (PHONE) {
  Mesh.prototype.onBeforeRender = function (r, scene, camera, g) { const { far } = g; if (far) use(g, far, dots(this, far, camera, (r.getRenderTarget() ?? r.domElement).height) < SEEN); };
  Mesh.prototype.onBeforeShadow = function (r, o, camera, light, g) { if (g.far) use(g, g.far, true); };
}
