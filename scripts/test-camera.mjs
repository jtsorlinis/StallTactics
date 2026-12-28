import assert from 'node:assert/strict';
import { PerspectiveCamera, Ray, Vector3 } from 'three';
import { CameraRig } from '../src/game/camera.js';
import { Character } from '../src/world/character.js';
import { PLAYER_HEAD } from '../src/world/faces.js';

// A projection test needs the lens and the actor, but no WebGL context.
globalThis.matchMedia = () => ({ matches: false });
globalThis.innerHeight = 900;
const camera = new PerspectiveCamera(32, 16 / 9, 0.1, 80);
const rig = new CameraRig({ camera, focus: { at: 4, amount: 0 } });

// A step at a different frame rate must reach the same point on the dolly.
const dolly = fps => {
  rig.shot([0, 1, 3], [0, 1, 0], { cut: true });
  rig.shot([2, 2, 8], [1, 1, 1], { fov: 44, k: 3 });
  for (let i = 0; i < fps / 2; i++) rig.update(1 / fps, (i + 1) / fps);
  assert.ok(rig.pos.z > 3 && rig.pos.z < 8);
  return [...rig.pos, ...rig.look, rig.fov];
};
const slow = dolly(30), fast = dolly(144);
slow.forEach((v, i) => assert.ok(Math.abs(v - fast[i]) < 1e-9));

// The focus plane is measured from the live lens, even while it moves.
// With a full tilt the focal plane should pass through both faces,
// either along the wall or in the staggered finale shot.
const eyes = new Vector3(-0.85, 1.57, 0.82);
for (const aspect of [0.46, 1, 16 / 9]) for (const slope of [0, 0.76]) {
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  rig.shot([0, 2.5, 10], [0, 1.15, 0], { cut: true });
  rig.update(0, 0);
  const across = slope ? new Vector3(1, 0, slope) : 1;
  rig.shot([-2, 1.45, 4], [0, 1.3, 0.8], { focus: v => v.copy(eyes), across, blur: 0.7 });
  for (let i = 1; i <= 95; i++) {
    rig.update(1 / 60, i / 60);
    const { at, tilt } = rig.e.focus;
    for (const x of [eyes.x, 0.85]) {
      const p = eyes.clone().setX(x).setZ(eyes.z + (x - eyes.x) * slope);
      const z = -p.clone().applyMatrix4(camera.matrixWorldInverse).z;
      const depth = z * (1 - p.project(camera).x * tilt);
      assert.ok(Math.abs(depth - at) < 1e-6, 'focus slipped off the row');
    }
  }
}

// A short row and the longest row, looking either way across the room.
const hero = new Character(null, { player: true });
const visible = p => {
  const screen = p.project(camera);
  assert.ok(Math.max(Math.abs(screen.x), Math.abs(screen.y), Math.abs(screen.z)) < 1,
    `actor left frame at aspect ${camera.aspect} (${screen.toArray()})`);
};
function washroom(dir, n) {
  const row = n * 0.96, half = row / 2;
  return {
    n, row, dir, cx: dir * 0.2, doorX: dir * (half + 1),
    rowLeft: -half - (dir < 0 ? 1.54 : 0.24), rowRight: half + (dir > 0 ? 1.54 : 0.24),
    frameLeft: -half - (dir < 0 ? 1.75 : 1), frameRight: half + (dir > 0 ? 1.75 : 1),
  };
}

// A finger can pull the camera either way. In portrait the waiting
// player's head must clear the first pair of footprints or, on longer
// rows, the larger no-entry disc. Exercise the full dance and lean.
for (const dir of [-1, 1]) for (let n = 3; n <= 10; n++) {
  for (const aspect of [360 / 900, 390 / 844, 320 / 568, 0.61, 0.71, 3 / 4, 0.85, 0.86, 1, 4 / 3, 16 / 9]) {
    const room = washroom(dir, n);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    rig.wide(room, { cut: true });
    const spot = rig.waitSpot(room), x = dir * (room.row / 2 - 0.48);
    hero.place(spot, Math.PI + dir * (rig.portrait() ? 0.42 : 0.55));
    hero.headLift = rig.waitLift(spot);
    if (aspect === 16 / 9) assert.equal(hero.headLift, 0, 'the regular wide shot needs no correction');
    hero.set('idle');
    hero.set('dance');
    const poses = [];
    rig.px = rig.py = 0;
    rig.update(0, 0);
    for (let i = 0; i < 480; i++) {
      hero.urge = 0.12 + 0.88 * i / 480;
      hero.lookTarget = i > 361 && i < 458 ? camera.position : null;
      hero.update(1 / 60);
      if (i % 4 === 0) poses.push({
        center: hero.headWorld(),
        fold: hero.spine.localToWorld(new Vector3(0, 0.451, 0.07)),
        shoulders: [hero.L, hero.R].map(arm => arm.sh.getWorldPosition(new Vector3())),
      });
    }
    for (const side of [-1, 1]) {
      rig.px = rig.py = rig.parallax * side;
      rig.update(0, 0);
      for (const { center, fold, shoulders } of poses) {
        const clearance = p => new Ray(camera.position, p.clone().sub(camera.position).normalize()).distanceToPoint(center) - PLAYER_HEAD;
        assert.ok(clearance(fold) > 0, `hidden collar at aspect ${aspect}, ${n} fixtures`);
        // At a distance even the far shoulder must leave a pixel of air when he looks back.
        if (rig.pos.z - spot.z > 20) for (const p of shoulders) {
          const pixel = camera.position.distanceTo(center) * 2 * Math.tan(camera.fov * Math.PI / 360) / innerHeight;
          assert.ok(clearance(p) > 0.0675 + pixel, `hidden shoulder at aspect ${aspect}, ${n} fixtures`);
        }
      }
      for (const offset of [-1, -0.5, 0, 0.5, 1]) {
        const edge = n < 5 ? new Vector3(x + offset * 0.22, 0.008, 1.17)
          : new Vector3(x + offset * 0.45, 0.009, 0.8 + 0.54 * Math.sqrt(1 - offset ** 2));
        const ray = new Ray(camera.position, edge.sub(camera.position).normalize());
        for (const { center } of poses) {
          assert.ok(ray.distanceToPoint(center) > PLAYER_HEAD,
            `hidden floor marker at aspect ${aspect}, ${n} fixtures`);
        }
      }
    }
  }
}
hero.headLift = 0;
rig.px = rig.py = 0;
hero.urge = 0.5;
for (const dir of [-1, 1]) for (const n of [3, 10]) {
  const room = washroom(dir, n), half = room.row / 2;
  for (const aspect of [390 / 844, 3 / 4, 1, 16 / 9, 21 / 9]) {
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    rig.wide(room, { cut: true });
    rig.update(0, 0);
    const start = rig.waitSpot(room);
    const goal = new Vector3(-dir * (half - 0.48), 0, 0.79);
    assert.ok(rig.slotPx(room) > 20);
    visible(new Vector3(-half, 1.85, 0.1));
    visible(new Vector3(half, 1.85, 0.1));
    hero.place(start, Math.PI + dir * (rig.portrait() ? 0.42 : 0.55));
    hero.set('dance');
    for (let i = 0; i < 60; i++) hero.update(1 / 60);
    rig.approach(room, hero, goal);
    const lane = new Vector3(goal.x, 0, 1.5);
    const speed = Math.min(7.2, Math.max(2.6, (start.distanceTo(lane) + 1.1) / 1.15));
    const arrived = hero.walk([lane, goal], speed, Math.PI);
    let i = 0;
    while (hero.path) {
      assert.ok(++i < 300);
      hero.update(1 / 60);
      rig.update(1 / 60, i / 60);
      const head = hero.headWorld();
      visible(head.clone().add(new Vector3(0, 0.25, 0)));
      visible(head.clone().add(new Vector3(0.245, 0, 0)));
      visible(head.clone().add(new Vector3(-0.245, 0, 0)));
      for (const leg of [hero.L, hero.R]) visible(leg.toe.localToWorld(new Vector3(0, 0, 0.093)));
    }
    await arrived;
  }
}
hero.dispose();
console.log('ok: camera timing and tracking across phone, tablet and desktop frames');
