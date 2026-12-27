import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { topGeo, trousersGeo } from '../src/world/body.js';
import { Character } from '../src/world/character.js';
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

const at = (x, z) => new Vector3(x, 0, z);
const hero = new Character(null, { player: true });
let soles;
hero.root.traverse(m => { if (m.geometry === pairGeo('hero', 'sole')) soles = m; });
assert.ok(soles, 'the shoes have no soles');
// Both are one skinned mesh: the points of the left one, then the right.
const { position, skinIndex } = soles.geometry.attributes, left = skinIndex.getX(0);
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
hero.dispose();
console.log('ok: clothing, foot contact and arrival at 30 and 120 fps');
