// Across the room on a phone a man is about ninety dots tall, and made of forty thousand triangles. Every dot he covers would be coloured several times over, for nothing anyone could see, and that was
// near enough half of all the work there was. So there whatever is dense gets a second outline, nowhere more than a hair's breadth off the first, to be drawn with whenever it's small: in the wide view and
// in what the floor mirrors. It gets a third for when it's smaller still, and one more, with nothing to it but the shape, that casts its shadow, which is coarser than either. They all lie one after the
// other in the same list of triangles, and which of them is drawn is settled each time.
// A computer draws the picture itself, and the shadows in it, with everything there is. It's only for the floor to mirror that it makes do with less, as that is smaller, and blurred: there, what's really heavy has one other outline.
import { BufferAttribute, BufferGeometry, Matrix4, Mesh, Vector3 } from 'three';
import { MeshoptSimplifier as simplifier } from 'three/addons/libs/meshopt_simplifier.module.js';
import { PHONE } from './device.js';

const OFF = PHONE ? 0.0025 : 0.0012, FAR = 0.005, SHADE = 0.008, SEEN = 0.4, DENSE = PHONE ? 400 : 2000, MANY = PHONE ? 1200 : 20000; // how far off it may be, in metres, near and far and for a shadow; how much of a dot that may come to; how many triangles make it worth the trouble, in one thing or in a lot of the same
const TURN = 0.1, TONE = 0.02; // how much the way it faces, or a colour painted on it, may change where the outline doesn't
let ready = false; simplifier.ready?.then(() => { ready = true; }, () => {}); // where it isn't allowed to run, everything is drawn in full as it always was

const one = new Matrix4(), eye = new Vector3();
/** The most that anything about it is enlarged, itself or, if it's a lot of the same, any one of them. */
const enlarged = (o) => { let k = 1; if (o.isInstancedMesh) { k = 0; for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, one); k = Math.max(k, one.getMaxScaleOnAxis()); } } return k * o.matrixWorld.getMaxScaleOnAxis(); };
/** Whether anything is printed on it, which has to stay where it is. */
const printed = (o) => [o.material].flat().some((m) => Object.values(m).some((v) => v?.isTexture));

/** The list of triangles for something that came without one, every corner written out by itself: which of them are one and the same. */
function listed(g) {
  const all = Object.values(g.attributes), n = g.attributes.position.count, seen = new Map(), list = new Uint32Array(n);
  for (let i = 0; i < n; i++) { let key = ''; for (const { array, itemSize: k } of all) for (let j = i * k; j < (i + 1) * k; j++) key += Math.round(array[j] * 1e5) + ','; if (!seen.has(key)) seen.set(key, i); list[i] = seen.get(key); }
  return list;
}

function outline(o) {
  const g = o.geometry, { position: P, normal: N, color: C } = g.attributes, bare = !g.index, all = bare ? listed(g) : Uint32Array.from(g.index.array); o.updateWorldMatrix(true, false); const scale = enlarged(o) || 1;
  g.computeBoundingBox(); const { min, max } = g.boundingBox, wide = Math.max(max.x - min.x, max.y - min.y, max.z - min.z), s = C ? 6 : 3, A = new Float32Array(P.count * s), at = Float32Array.from(P.array);
  for (let i = 0; i < P.count; i++) { A[i * s] = N.getX(i); A[i * s + 1] = N.getY(i); A[i * s + 2] = N.getZ(i); if (C) { A[i * s + 3] = C.getX(i); A[i * s + 4] = C.getY(i); A[i * s + 5] = C.getZ(i); } }
  const hair = !!g.attributes.flow, how = printed(o) ? ['ErrorAbsolute'] : ['ErrorAbsolute', 'Permissive']; // where nothing's printed on it, the corners of a small thing may go as well
  const thin = (from, off, loose = 1) => { const most = (off / scale) * loose * (hair ? (g.userData.sparse ? 0.7 : 1.6) : 1), w = (off / scale) * loose / wide, turn = w / (hair ? 1 : TURN), tone = w / (hair ? 0.5 : TONE); // strands face every way there is, and nobody can tell where one ends
    return simplifier.simplifyWithAttributes(from, at, 3, A, s, [turn, turn, turn, ...(C ? [tone, tone, tone] : [])], null, 0, most, off === OFF ? ['ErrorAbsolute'] : how)[0]; };
  const lists = [all], add = (list, off) => { const was = lists.at(-1).length; if (list.length > was * 0.8) return null; lists.push(list); return { off: off / scale, list }; };
  let few = thin(all, OFF); if (hair && few.length > 2e4) few = thin(all, OFF, 2); // a thousand little curls: nobody can tell one of those from the next either
  const lots = [add(few, OFF), hair || !PHONE ? null : add(thin(few, FAR), FAR)].filter(Boolean) /* any less hair than that, and the skin under it shows through */, shade = PHONE && add(simplifier.simplify(lists.at(-1), at, 3, 0, (SHADE / scale) * (hair ? 1.6 : 1), ['ErrorAbsolute', 'Permissive', 'Prune'])[0], SHADE); if (lists.length === 1) return;
  const both = new (bare ? (P.count > 65535 ? Uint32Array : Uint16Array) : g.index.array.constructor)(lists.reduce((n, l) => n + l.length, 0)); let n = 0; for (const l of lists) { both.set(l, n); l.from = n; n += l.length; } const part = (l) => ({ start: l.from, count: l.length });
  g.setIndex(new BufferAttribute(both, 1)); g.setDrawRange(0, all.length); g.far = { full: all.length, bare, lots: lots.map((q) => ({ off: q.off, ...part(q.list) })).reverse(), shade: part(lists.at(-1)), ...bounds(g.boundingBox) };
}
const bounds = ({ min, max }) => ({ mid: [(min.x + max.x) / 2, (min.y + max.y) / 2, (min.z + max.z) / 2], half: [(max.x - min.x) / 2, (max.y - min.y) / 2, (max.z - min.z) / 2] });
/** Gives more outlines to whatever is dense in `scene` and hasn't got them yet. It's called with how many milliseconds it may take, until it says there's no more to do. */
export function thinner(scene) {
  const todo = new Map(), heavy = (o, n) => n > DENSE * 3 || (o.isInstancedMesh && n > 90 && n * o.count > MANY * 3);
  if (ready) scene.traverse((o) => { const g = o.geometry; if (o.isMesh && !g.weighed && !Array.isArray(o.material) && g.attributes.normal && !g.attributes.position.isInterleavedBufferAttribute && heavy(o, (g.index ?? g.attributes.position).count)) todo.set(g, o); }); const list = [...todo.values()];
  return (ms) => { const till = performance.now() + ms; while (list.length && performance.now() < till) { const o = list.pop(); o.geometry.weighed = true; outline(o); } return list.length > 0; };
}
/** How many dots a metre of it comes to, at the very most: where the nearest corner of the box it's in would be. Everyone in it can lean and stretch by half a metre. */
function dots(o, far, camera, tall) {
  const v = camera.matrixWorldInverse.elements, m = o.matrixWorld.elements, row = (i) => v[2] * m[i] + v[6] * m[i + 1] + v[10] * m[i + 2], x = row(0), y = row(4), z = row(8), { mid, half } = o.isInstancedMesh ? (o.userData.bounds ??= (o.computeBoundingBox(), bounds(o.boundingBox))) : far;
  let near = -(x * mid[0] + y * mid[1] + z * mid[2] + row(12) + v[14]) - Math.abs(x) * half[0] - Math.abs(y) * half[1] - Math.abs(z) * half[2] - 0.5;
  // A long row of things that starts behind you comes out as no distance at all by that. But whatever of it is in the picture is at least as far off as the nearest bit of the box, and that's never seen further off the middle than the corner of the picture.
  if (!PHONE && near < 1 && o.isInstancedMesh) { const p = eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(one.copy(o.matrixWorld).invert()), out = (q, i) => Math.max(0, Math.abs(q - mid[i]) - half[i]), e = camera.projectionMatrix.elements; near = Math.max(near, (Math.hypot(out(p.x, 0), out(p.y, 1), out(p.z, 2)) * o.matrixWorld.getMaxScaleOnAxis()) / Math.hypot(1, (1 + Math.abs(e[8])) / e[0], (1 + Math.abs(e[9])) / e[5]) - 0.5); }
  return near > 0 ? (Math.hypot(m[4], m[5], m[6]) * (o.isInstancedMesh ? far.most ??= enlarged(o) / o.matrixWorld.getMaxScaleOnAxis() : 1) * tall * camera.projectionMatrix.elements[5]) / (2 * near) : Infinity;
}
// A copy starts without them: it's usually made to be changed.
const copy = BufferGeometry.prototype.copy; BufferGeometry.prototype.copy = function (from) { copy.call(this, from); if (from.far) { this.setIndex(from.far.bare ? null : new BufferAttribute(this.index.array.slice(0, from.far.full), 1)); this.setDrawRange(0, Infinity); } return this; };
const use = (g, start, count) => { g.drawRange.start = start; g.drawRange.count = count; };
if (PHONE) {
  Mesh.prototype.onBeforeRender = function (r, scene, camera, g) { const { far } = g; if (!far) return; const k = dots(this, far, camera, (r.getRenderTarget() ?? r.domElement).height), q = far.lots.find((l) => l.off * k < SEEN); if (q) use(g, q.start, q.count); else use(g, 0, far.full); };
  Mesh.prototype.onBeforeShadow = function (r, o, camera, light, g) { if (g.far) use(g, g.far.shade.start, g.far.shade.count); };
} else {
  /* A whole dot of the mirror is let go by, since the floor never shows it any sharper than that. */ Mesh.prototype.onBeforeRender = function (r, scene, camera, g) { const { far } = g; if (!far) return; const q = camera.mirrors && far.lots[0]; if (q && q.off * dots(this, far, camera, r.getRenderTarget().height) < 1) use(g, q.start, q.count); else use(g, 0, far.full); };
  Mesh.prototype.onBeforeShadow = function (r, o, camera, light, g) { if (g.far) use(g, 0, g.far.full); };
}
