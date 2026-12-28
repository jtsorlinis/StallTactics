import assert from 'node:assert/strict';
import { Box3, Matrix4, Scene, Vector3 } from 'three';
import { heroGeo, trunk } from '../src/world/hero.js';
import { SP, topGeo, trousersGeo } from '../src/world/body.js';
import { PLAYER_HEAD } from '../src/world/faces.js';
import { Character } from '../src/world/character.js';
import { beardGeo, browGeo, hairGeo } from '../src/world/hair.js';
import { DROP_LIMIT, spray } from '../src/world/splash.js';
import { pairGeo } from '../src/world/shoes.js';

// The clothing shader needs both the fabric coordinates and the baked tint.
for (const geo of [topGeo('shirt', 'mid', false), topGeo('tee', 'big', true), trousersGeo('mid', false)]) {
  const { position, color, fab } = geo.attributes;
  for (const attr of [color, fab]) {
    assert.equal(attr.count, position.count);
    assert.ok(attr.array.every(Number.isFinite));
  }
  assert.ok(color.array.every(v => v > 0));
}

// Each ridge tapers into the underlying surface. A short lock clipped
// by a hat must still have a finite tangent and normal for the highlights.
for (const geo of [browGeo(), beardGeo('full'), hairGeo('ring'), hairGeo('slick'), hairGeo('ponytail', 0.29)]) {
  const { position, normal, flow, color, uv } = geo.attributes;
  for (const attr of [position, normal, flow, color, uv]) {
    assert.equal(attr.count, position.count);
    assert.ok(attr.array.every(Number.isFinite));
  }
  assert.ok(geo.index.array.every(i => i < position.count));
}

const at = (x, z) => new Vector3(x, 0, z);
const hero = new Character(null, { player: true });
// Keep the door pictogram's gap even at the bottom of a bounce. Work in
// chest space so leaning forward doesn't hide a collision with the collar.
const top = geo => new Box3().setFromBufferAttribute(geo.attributes.position).max.y;
const shoulder = Math.max(top(heroGeo()) - SP, top(hero.tie.geometry) - SP,
  ...hero.spine.children.filter(o => o.isMesh).map(o => top(o.geometry) + o.position.y));
const head = new Matrix4();
function checkGap() {
  const m = head.copy(hero.spine.matrixWorld).invert().multiply(hero.ball.matrixWorld).elements;
  // Support of the tilted, squashed sphere along the spine's vertical axis.
  const gap = m[13] - PLAYER_HEAD * Math.hypot(m[1], m[5], m[9]) - shoulder;
  // Allow the head to spring up in motion, then settle close to the tie.
  const settled = hero.state === 'idle' && hero.stateT > 1;
  assert.ok(gap > 0.02 && gap < (settled ? 0.04 : 0.11), `head gap of ${gap} m during ${hero.state}`);
}

let soles;
hero.root.traverse(m => { if (m.geometry === pairGeo('hero', 'sole')) soles = m; });
assert.ok(soles, 'the shoes have no soles');
// Both are one skinned mesh: the points of the left one, then the right.
const { position, normal: soleNormal, skinIndex } = soles.geometry.attributes, left = skinIndex.getX(0);
// Where the tread converges to a point, a zero normal leaves a black speck on the rubber.
const n = new Vector3();
for (let i = 0; i < position.count; i++) {
  assert.ok(Math.abs(n.fromBufferAttribute(soleNormal, i).lengthSq() - 1) < 1e-5, 'invalid sole normal');
}
const rubber = [0, 1].map(i => [...Array(position.count).keys()].filter(n => (skinIndex.getX(n) !== left) === !!i && position.getY(n) < 0.05));

async function walk(points, speed, yaw, endYaw, fps) {
  hero.place(at(0, 0), yaw);
  hero.urgent = speed > 2.5;
  for (let i = 0; i < 30; i++) hero.update(1 / 30);
  const done = hero.walk(points, speed, endYaw);
  const v = new Vector3(), planted = [null, null];
  let checks = 0, frames = 0;
  while (hero.state === 'walk') {
    assert.ok(++frames < 10 * fps, 'walk never finished');
    hero.update(1 / fps);
    if (!hero.gait) break;
    hero.root.updateMatrixWorld(true);
    checkGap();
    for (const [i, leg] of [hero.L, hero.R].entries()) {
      const f = hero.f[i];
      if (f.y > 0 || hero.stateT < 0.1) { planted[i] = null; continue; }
      // Measure the shoe itself, including heel strike and toe-off.
      let height = Infinity;
      for (const index of rubber[i]) height = Math.min(height, soles.getVertexPosition(index, v).applyMatrix4(soles.matrixWorld).y);
      assert.ok(Math.abs(height) < 0.005, `sole missed the floor by ${height} m`);
      if (f.p !== 0) { planted[i] = null; continue; }
      const ankle = leg.ft.getWorldPosition(new Vector3());
      if (planted[i]) {
        assert.ok(ankle.distanceTo(planted[i]) < 0.001, 'flat foot slid during stance');
        checks++;
      }
      planted[i] = ankle;
    }
  }
  await done;
  assert.ok(checks > 0);
  assert.ok(hero.root.position.distanceTo(points.at(-1)) < 1e-6);
  assert.ok(Math.cos(hero.root.rotation.y - endYaw) > 0.99999);
  return frames / fps;
}

for (const [points, speed, yaw, end] of [
  [[at(2.8, 0), at(2.8, -0.96)], 1.15, Math.PI / 2, Math.PI],
  [[at(0, 2.4), at(-0.25, 3.85)], 2.5, 0, Math.PI + 0.55],
  [[at(0, 0.61), at(-3, 0.61), at(-3, -1.7)], 2.3, Math.PI, Math.PI],
  [[at(8, -0.85), at(8, -1.56)], 7.2, 2.59, Math.PI],
  // On an upright phone he waits well out in front of the row, so there is further to go each way: in and out again, for rows of four and of ten.
  [[at(0, 2.4), at(-1.9, 7.1)], 4.3, 0, Math.PI + 0.42],
  [[at(0, 2.4), at(-5, 11.5)], 5.6, 0, Math.PI + 0.42],
  [[at(-1.6, -4.1), at(-1.6, -4.99)], 5.2, Math.PI + 0.42, Math.PI],
  [[at(-5, -8.5), at(-5, -9.39)], 7.2, Math.PI + 0.42, Math.PI],
]) {
  const slow = await walk(points, speed, yaw, end, 30);
  const fast = await walk(points, speed, yaw, end, 120);
  assert.ok(Math.abs(slow - fast) <= 1 / 30 + 1e-6, 'arrival time depends on frame rate');
}
// A crossing pedestrian can stop to watch a verdict. Predicting his
// position for another pedestrian must not advance his walk.
hero.place(at(0, 0), Math.PI / 2);
const crossing = hero.way([at(5, 0)], 2.3);
assert.ok(crossing.halt(1.4));
const stop = crossing.ahead(5);
assert.equal(crossing.time, 0);
for (let i = 0; i < 300; i++) crossing.update(1 / 60);
const waiting = crossing.update(1 / 60);
assert.ok(Math.abs(waiting.root.x - stop.x) < 0.001 && stop.x > 0 && stop.x < 5);
assert.ok(waiting.feet.every(f => f.y < 1e-5 && Math.abs(f.p) < 1e-5));
crossing.go();
for (let i = 0; i < 180; i++) crossing.update(1 / 60);
assert.ok(crossing.stride().done);
assert.equal(crossing.stride().root.x, 5);
const turn = hero.way([at(0, 0)], 2.3, Math.PI);
assert.equal(turn.halt(0), false);
assert.ok(Number.isFinite(turn.update(1 / 60).root.yaw));

// The same skin should curl and release. Check the paths of the actual
// vertices in wrist space, including the first few frames after a cut.
const hand = hero.R.hand, geo = hand.geometry, tip = new Vector3();
const fingers = geo.attributes.position;
let index = 0;
for (let i = 1; i < fingers.count; i++) if (fingers.getY(i) < fingers.getY(index)) index = i;
let previous = hand.getVertexPosition(index, tip).clone();
const rest = previous.clone();
for (const state of ['cheer', 'idle']) {
  hero.set(state);
  for (let i = 0; i < 40; i++) {
    hero.update(1 / 60);
    hand.getVertexPosition(index, tip);
    assert.ok(tip.distanceTo(previous) < 0.018, 'fingers snapped between poses');
    previous.copy(tip);
  }
  if (state === 'cheer') assert.ok(tip.distanceTo(rest) > 0.025);
}
assert.ok(tip.distanceTo(rest) < 1e-5);

// The outer edge used to disappear into his back at the end of a run.
// Check both sides of the actual swinging ribbon in chest coordinates.
const tie = hero.tie, points = tie.geometry.attributes, local = new Matrix4();
const tail = Array.from({ length: points.position.count }, (_, i) => i).filter(i => points.skinWeight.getX(i) < 0.01);
assert.ok(tail.length);
// It turns towards whoever is looking, so look from either side and from behind.
for (const x of [0, -3, 3]) for (const state of ['idle', 'dance', 'yikes', 'cough', 'shame', 'facepalm', 'relief', 'cheer']) {
  hero.watched = hero.root.localToWorld(new Vector3(x, 1.5, -1));
  hero.set(state);
  for (let i = 0; i < 90; i++) {
    hero.update(1 / 60);
    hero.root.updateMatrixWorld(true);
    checkGap();
    local.copy(hero.spine.matrixWorld).invert().multiply(tie.matrixWorld);
    for (const k of tail) {
      tie.getVertexPosition(k, tip).applyMatrix4(local);
      assert.ok(trunk(tip.x, tip.y, tip.z) > 0, `tie crossed his back during ${state}, seen from ${x}`);
    }
  }
}
hero.watched = null;
hero.dispose();

// The heel and toe can lift water at the same time. Test the moving
// vertices at several frame rates and share the drop pool with sweat.
{
  const scene = new Scene(), water = spray(scene), [left, right] = scene.children;
  for (const fps of [30, 60, 120]) {
    const drops = Array.from({ length: 18 }, () => ({ sweat: true }));
    water.kick(at(-0.1, 0.69), 0, drops);
    water.update(1 / fps);
    assert.ok(left.visible && !right.visible);
    water.kick(at(0.1, 0.81), 1, drops);
    assert.equal(drops.length, DROP_LIMIT);
    assert.ok(drops.slice(0, 18).every(d => d.sweat));
    assert.ok(drops.slice(18).every(d => d.p.y > 0 && d.v.y > 0 && Number.isFinite(d.v.length())));
    let lift = 0;
    for (let i = 0; i < fps * 0.4; i++) {
      water.update(1 / fps);
      for (const sheet of [left, right]) {
        if (!sheet.visible) continue;
        const { position, color, normal } = sheet.geometry.attributes;
        assert.ok(position.array.every(Number.isFinite) && normal.array.every(Number.isFinite));
        for (let j = 0; j < position.count; j++) {
          assert.ok(color.getW(j) >= 0 && color.getW(j) <= 1);
          lift = Math.max(lift, position.getY(j));
        }
      }
    }
    assert.ok(lift > 0.04 && lift < 0.12, 'splash rim should stay at shoe height');
    assert.ok(!left.visible && !right.visible);
    water.kick(at(0, 0), 1, drops);
    assert.equal(drops.length, DROP_LIMIT);
    water.clear();
    assert.ok(!left.visible && !right.visible);
  }
}
console.log('ok: clothing, planted steps, arrival, stops, hands, floating head, tie and splashes');
