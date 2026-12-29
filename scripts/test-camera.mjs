import assert from 'node:assert/strict';
import { PerspectiveCamera, Ray, Vector3 } from 'three';
import { CameraRig } from '../src/game/camera.js';
import { Character } from '../src/world/character.js';
import { PLAYER_HEAD } from '../src/world/faces.js';
import { layOut, SLOT } from '../src/world/row.js';

// A projection test needs the lens and the actor, but no WebGL context.
globalThis.matchMedia = () => ({ matches: false });
globalThis.innerWidth = 1600;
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
function washroom(dir, n, wet = false) {
  const { pitch, row, toDoor } = layOut(n, rig.portrait()), half = row / 2;
  // `wet` puts a warning on the floor at the place furthest from the door, which stands a little past the end of the row.
  const slots = Array.from({ length: n }, (_, i) => ({ sign: wet && i === (dir > 0 ? 0 : n - 1) }));
  return {
    slots, n, row, pitch, dir, cx: dir * 0.2, doorX: dir * toDoor, exitX: dir * (toDoor - (rig.portrait() ? 0.16 : 0)), numbers: 2.16, overPlates: 2.46,
    frameLeft: -half - (dir < 0 ? 1.75 : 1), frameRight: half + (dir > 0 ? 1.75 : 1),
  };
}
// Phones with and without the browser's own bars, a tablet, and the squarest that still counts as upright. Then everything wider.
// Between the timer and the chips an upright screen has this much for the room.
const UPRIGHT = [[360, 640], [390, 664], [375, 553], [390, 844], [412, 915], [360, 900], [768, 1024], [765, 900]];
const WIDE = [[774, 900], [900, 900], [1200, 900], [1600, 900], [2100, 900]];
function screen([w, h]) {
  globalThis.innerWidth = w; globalThis.innerHeight = h; camera.aspect = w / h; camera.updateProjectionMatrix();
  rig.free = () => w > 700 ? [94, h - 118] : h > 760 ? [174, h - 164] : [142, h - 112];
}
const across = (p) => p.clone().project(camera).x * innerWidth / 2, down = (p) => (1 - p.clone().project(camera).y) * innerHeight / 2;

// A finger can pull the camera either way. The waiting player must clear
// what's at the place by the door: on an upright screen the urinal itself,
// and on a wide one the first pair of footprints or, on longer rows, the
// larger no-entry disc. Exercise the full dance and lean.
for (const dir of [-1, 1]) for (let n = 3; n <= 10; n++) {
  for (const size of [...UPRIGHT, ...WIDE]) {
    screen(size);
    const aspect = camera.aspect, room = washroom(dir, n, n % 2 === 0);
    rig.wide(room, { cut: true });
    const spot = rig.waitSpot(room), x = dir * (room.row - room.pitch) / 2;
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
        toes: [hero.L, hero.R].map(leg => leg.toe.localToWorld(new Vector3(0, 0, 0.093))),
      });
    }
    if (rig.portrait()) {
      // The whole row, the exit sign over the door and both his feet, all of them between the timer and the chips
      const [top, low] = rig.free(), far = new Vector3(-dir * room.row / 2, 1, 0.79), sign = new Vector3(room.exitX + dir * 0.28, 2.565, 0.09);
      assert.ok(across(far) * -dir <= innerWidth / 2 + 0.5 && across(sign) * dir < innerWidth / 2, `row off the side at ${size}, ${n} fixtures`);
      assert.ok(down(sign) > top, `exit sign behind the timer at ${size}, ${n} fixtures`);
      if (n % 2 === 0) { const board = new Vector3(-dir * ((room.row - room.pitch) / 2 + 0.38 * room.pitch / SLOT + 0.14), 0.3, 1); assert.ok(across(board) * -dir <= innerWidth / 2, `floor sign off the side at ${size}, ${n} fixtures`); }
      for (const { toes } of poses) for (const toe of toes) assert.ok(down(toe) < low, `feet behind the chips at ${size}, ${n} fixtures`);
      assert.ok(rig.slotPx(room) > (innerWidth < 380 ? 29 : 32), `${n} fixtures too small at ${size}`);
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
      if (rig.portrait()) {
        const china = across(new Vector3(x + dir * 0.19, 0.9, 0.3)) * dir, metre = camera.projectionMatrix.elements[5] * innerHeight / 2 / (rig.pos.z - spot.z);
        for (const { center, shoulders, toes } of poses) for (const [p, wide] of [[center, PLAYER_HEAD], ...shoulders.map((q) => [q, 0.07]), ...toes.map((q) => [q, 0.05])]) {
          assert.ok(across(p) * dir - wide * metre > china, `hidden urinal at ${size}, ${n} fixtures`);
        }
        continue;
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

// A closer look, under a finger. Whatever it points at stays right under it, as the row goes by, and the numbers stay clear of the timer.
for (const dir of [-1, 1]) for (const n of [6, 8, 10]) for (const size of UPRIGHT.slice(0, 5)) {
  screen(size);
  const room = washroom(dir, n), places = Array.from({ length: n }, (_, i) => new Vector3((i - (n - 1) / 2) * room.pitch, 1, 0.42));
  rig.px = rig.py = 0; rig.wide(room, { cut: true }); rig.magnify(1); rig.loupe = 1; rig.update(0, 0);
  const plain = places.map((p) => p.clone().project(camera)), apart = rig.slotPx(room);
  let t = 0; for (const i of [0, 1, n - 1, Math.floor(n / 2)]) {
    for (let f = 0; f < 40; f++) { rig.closer(room, plain[i].x); rig.update(1 / 60, 0); t++; }
    const now = places[i].clone().project(camera), at = rig.plainly(plain[i]);
    assert.ok(Math.hypot(now.x - at.x, now.y - at.y) < 1e-3 && Math.abs(now.x - plain[i].x) < 1e-3, 'the finger lost its place');
    assert.ok(down(places[i].clone().setY(room.numbers).setZ(0)) > rig.free()[0] + 20, 'numbers behind the timer');
    assert.ok(apart * rig.loupe > 55, `still only ${apart * rig.loupe} px at ${size}, ${n} fixtures`);
  }
  rig.magnify(1); for (let f = 0; f < 60; f++) rig.update(1 / 60, 0);
  assert.equal(rig.loupe, 1); places.forEach((p, i) => assert.ok(p.clone().project(camera).distanceTo(plain[i]) < 1e-6, 'the picture came back somewhere else'));
}
hero.headLift = 0;
rig.px = rig.py = 0;
hero.urge = 0.5;
for (const dir of [-1, 1]) for (const n of [3, 10]) {
  for (const size of [[390, 844], [390, 664], [375, 553], [768, 1024], [900, 900], [1600, 900], [2100, 900]]) {
    screen(size);
    const room = washroom(dir, n), half = room.row / 2;
    rig.wide(room, { cut: true });
    rig.update(0, 0);
    const start = rig.waitSpot(room);
    const goal = new Vector3(-dir * (half - room.pitch / 2), 0, 0.79);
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
