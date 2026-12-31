// Cinematic camera: named shots blended with critically damped motion.
import * as THREE from 'three';
import { clamp, damp } from '../core/tween.js';
import { BACK } from '../world/row.js';
import { PHONE, view } from '../core/device.js';

// An upright screen: how high the camera is, which leaves room for the ceiling beams and for its own motion.
// Then how high the exit sign reaches, and the top of what's hung over the numbers, and how far out from the wall he waits by the door, at the least and at the most.
const EYE = 2.95, SIGN = 2.62, HUNG = 3.1, WAIT = [2.7, 5];
const forward = new THREE.Vector3(), right = new THREE.Vector3(), toFocus = new THREE.Vector3(), subject = new THREE.Vector3();

export class CameraRig {
  constructor(engine) {
    this.e = engine; this.pos = new THREE.Vector3(0, 2, 8); this.look = new THREE.Vector3(0, 1, 0); this.tPos = this.pos.clone(); this.tLook = this.look.clone();
    this.k = 4; this.roll = 0; this.tRoll = 0; this.fov = 32; this.tFov = 32; this.shake = 0; this.mx = 0; this.my = 0; this.px = 0; this.py = 0; this.parallax = 1; this.drift = 0; this.punch = 0; this.tFocus = null; this.tBlur = 0; this.sway = 0;
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.velocity = new Float64Array(10); this.rise = this.tRise = 0; this.loupe = this.tLoupe = 1; this.loupeK = 22;
    this.focusPoint = new THREE.Vector3();
  }
  get aspect() { return this.e.camera.aspect; }
  portrait() { return this.aspect <= 0.85; }
  /** Holds the shot that `frame` describes, as [position, target, options], and asks for it again whenever the window changes shape. */
  show(frame) { this.frame = frame; this.framed = this.aspect; this.height = view.h; this.shot(...frame()); }
  /** Re-frames after a resize or rotation. */
  refit() { if (!this.frame || (this.framed === this.aspect && this.height === view.h)) return; this.framed = this.aspect; this.height = view.h; const [pos, look, o] = this.frame(); this.shot(pos, look, { ...o, cut: true }); }
  /** `rise` is how far the picture is shifted up behind the lens, in half screens. */
  shot(pos, look, { k = 4, roll = 0, fov = 32, rise = 0, parallax = 0.35, cut = false, drift = 0, focus = null, blur = 0, across = 0, track = null } = {}) {
    this.tRise = rise; this.tFocus = focus; this.tBlur = blur; this.across = across; this.punch = 0; this.track = track;
    this.tPos.set(...pos); this.tLook.set(...look); this.k = k; this.tRoll = this.calm ? 0 : roll; this.tFov = fov; this.parallax = parallax; this.drift = drift;
    if (cut) { this.cutFocus = true; this.velocity.fill(0); this.pos.copy(this.tPos); this.look.copy(this.tLook); this.roll = this.tRoll; this.fov = this.tFov; this.rise = this.tRise; if (this.tLoupe === 1) this.loupe = 1; }
  }
  /** The shot that takes in the whole row. */
  wideFrame(st) {
    if (this.portrait()) return this.upright(st);
    const a = this.aspect, fov = 32, w = st.frameRight - st.frameLeft + 0.5, d = Math.max(7.2, w / 2 / (Math.tan((fov * Math.PI) / 360) * a)) + 0.35;
    return { cx: (st.frameLeft + st.frameRight) / 2, d, fov, y: Math.min(3, 2.25 + d * 0.035), at: Math.min(1.3, 1.18 + (d - 7.55) * 0.05) };
  }
  /** The part of an upright screen that's free for the room: from and to how many pixels down. The game puts the interface's own answer here. */
  free() { return [view.h * 0.21, view.h * 0.83]; }
  /** And how many pixels to keep clear of at either end of a wide one, on a phone. That's the interface's answer too. */
  side() { return 0; }
  /**
   * An upright screen has height to spare and no width, and a row is all width. So the row gets every bit of that, from the last man's elbow to the end of the exit sign. The camera is square on to
   * the wall and level, so that nobody leans, and it's the picture that's shifted up behind the lens, as it is when a building's photographed. He waits by the door, as far out as there's room for beside the
   * row and above the buttons, and never in front of anything at the next place along. `reading` is for when there's a verdict to read, and he has gone to stand where he chose:
   * then it draws back until what it's about, down to the marks on the floor, can be seen over it, if there's any room for that.
   */
  upright(st, reading = null) {
    const h = view.h, w = h * this.aspect; if (reading === null && this.up?.st === st && this.up.w === w && this.up.h === h) return this.up;
    // With the door on the right. `clear` is how far out the footprints at the last place reach, as seen on the wall behind them, and `deep` how far below the foot of the wall the floor is seen, so many metres out.
    const [top, low] = this.free(), jamb = Math.abs(st.doorX) - 0.5, clear = ((st.row - st.pitch) / 2 + 0.22) * BACK / (BACK - 1), near = Math.max(Math.abs(st.exitX) + 0.35, clear + 0.93), far = st.row / 2 + (st.slots[st.dir > 0 ? 0 : st.n - 1].sign ? 0.17 : 0) /* a warning on the floor stands past its puddle */, deep = (z) => EYE * z / (BACK - z);
    // How many pixels a metre of the wall can be, for the width and for the height. The men are nearer than the wall, and so a little further apart on the screen.
    const k = Math.min(w / (far + near) * (1 - 0.4 / BACK), w * 0.256, reading ? Math.max(w * 0.165, (low - top - 8) / (st.overPlates + deep(1.4))) : (low - top - 8) / (SIGN + deep(WAIT[0]))), half = w / (2 * k * BACK);
    // From the top of the exit sign down, or from higher up the wall if he can still wait far enough out
    const tall = (low - top - 8) / k, first = reading ? st.overPlates : SIGN + clamp(tall - SIGN - deep(3.4), 0, HUNG - SIGN);
    // Any width that's left over goes to the rest of the door first, and then to both sides
    const last = half * (BACK - 0.8) - far, door = jamb + 1.1 - half * BACK, across = door < last ? (door + last) / 2 : last;
    const under = tall - first, beside = (across + half * BACK - clear - 4 / k) / 0.67, z = clamp(BACK * Math.min(under / (EYE + under), 1 - 1 / Math.max(1, beside)), ...WAIT);
    const all = first + deep(reading ? 1.7 : z), horizon = top + 4 + Math.max(0, low - top - 8 - k * all) * (reading ? 0.45 : 0.55) - k * (EYE - first);
    return (this.up = { st, w, h, k, top, cx: across * st.dir, d: BACK, fov: Math.atan(h / (2 * k * BACK)) * 360 / Math.PI, y: EYE, rise: 1 - 2 * horizon / h, spot: [(across + half * (BACK - z) - 0.29 - 4 * (1 - z / BACK) / k) * st.dir, z] });
  }
  wide(st, { low = 0, readout = false, ...o } = {}) {
    this.show(() => {
      if (this.portrait()) { const { cx, d, fov, y, rise } = this.upright(st, readout); return [[cx, y, d], [cx, y, 0], { k: 3.6, fov, rise, parallax: 0.08, ...o }]; }
      const { cx, d, fov, y, at } = this.wideFrame(st);
      // Make space for the verdict again if the phone rotates during the readout.
      const down = readout && view.h > 520 ? d * 0.022 : low;
      return [[cx, y - down * 0.3, d], [cx, at - down, 0], { k: 3.6, fov, parallax: 1, ...o }];
    });
  }
  /**
   * Where he waits while he makes up his mind: by the door, a little further back when a short row has brought the camera close.
   */
  waitSpot(st) {
    if (this.portrait()) { const [x, z] = this.upright(st).spot; return new THREE.Vector3(x, 0, z); }
    const { cx, d, fov } = this.wideFrame(st), half = (z) => (d - z) * Math.tan((fov * Math.PI) / 360) * this.aspect;
    const z = clamp(d * 0.3 - 0.47, 1.76, 2.35), out = Math.abs(st.doorX - st.dir * 0.25 - cx);
    const room = PHONE ? half(z) * (1 - 2 * this.side() / view.w) - 0.34 : Infinity; // with all of his head in sight, and not behind the phone's camera
    return new THREE.Vector3(cx + st.dir * Math.min(out, half(z) - 0.62, room), 0, z);
  }
  // Preserve the space above the collar. In the overhead phone shot the
  // head hides it at close range. In a wide shot it shrinks to a pixel
  // when the camera pulls back to fit a long row on a square screen.
  waitLift(spot) {
    const depth = Math.max(1.82, this.pos.z - spot.z);
    if (this.portrait()) return Math.max(0, 0.36 / (depth + 0.4) - 0.06);
    return clamp((depth - 13) * 0.003, 0, 0.034);
  }
  /** Move in behind the runner, leaving room for the next few strides.
   * A fixed shot of the destination loses him on the way across a long row. */
  approach(st, actor, goal) {
    this.show(() => {
      const port = this.portrait(), { d } = this.wideFrame(st), fov = port ? 58 : 32;
      const lens = Math.tan(fov * Math.PI / 360);
      const half = port ? Math.max(1.85, 1.08 / this.aspect) : Math.max(1.49, 1.65 / this.aspect, Math.min(2.2, d * lens * 0.49));
      const range = half / lens, ahead = half * this.aspect * (port ? 0.28 : 0.44);
      const track = (pos, look) => {
        const p = actor.ahead(0.28), x = p.x + clamp((goal.x - p.x) * 0.62, -ahead, ahead);
        const z = actor.root.position.z;
        pos.set(x * 0.82 + st.cx * 0.18, port ? 2.25 : 1.87, z + range);
        look.set(x, port ? 0.87 : 0.97, z);
      };
      const pos = new THREE.Vector3(), look = new THREE.Vector3();
      track(pos, look);
      return [pos.toArray(), look.toArray(), { k: 2.95, fov, parallax: 0.22, track, focus: (v) => actor.headWorld(v) }];
    });
  }
  /** Width of one urinal slot on screen once the wide shot has settled, in CSS pixels. */
  slotPx(st) {
    const { d, fov } = this.wideFrame(st); // the tangent of half of it is what half the screen's height comes to a metre away
    return (st.row / st.n) * view.h / (2 * Math.tan(fov * Math.PI / 360) * (d - 0.3));
  }
  /** A quick push towards the subject that eases back. */
  zoom(v) { if (!this.calm) { this.punch = v; this.punchTime = 0; } }
  kick(v) { if (!this.calm) this.shake = Math.max(this.shake, v); }

  /** Shows what's round `at`, a place in the picture from -1 to 1 each way, `k` times as large. That place itself stays where it is. */
  magnify(k, at, speed = 22) { this.tLoupe = k; this.loupeK = speed; if (k > 1) this.loupeAt = at; }
  /**
   * A closer look at a tight row, at whatever is `x` across an upright screen while a finger's held there: near enough to tell one place from the next. Slide the finger and the row goes by under it, from one end
   * to the other. The numbers come up to where there's still room over them for who's coming and who's going, which gets what's pointed at out from under the finger.
   */
  closer(st, x) {
    const o = this.upright(st), k = clamp(62 / this.slotPx(st), 1, 1.85); if (k < 1.12) { this.magnify(1); return; }
    const from = (1 - o.rise) * o.h / 2 + o.k * (EYE - st.numbers), to = clamp(o.top + 82, from - o.h * 0.14, from); this.magnify(k, { x, y: 1 - 2 * (k * from - to) / ((k - 1) * o.h) });
  }
  /** The place in the picture that `p` would be if nothing were magnified, so that a finger points at the same thing whether it is or not. */
  plainly(p) { const k = this.loupe; return k === 1 ? p : { x: k * p.x + (1 - k) * this.loupeAt.x, y: k * p.y + (1 - k) * this.loupeAt.y }; }
  /** Everything about the lens: how much it takes in, how far the picture is shifted behind it, and which part of that is magnified. */
  aimLens(c, fov, rise, k) {
    const plain = !rise && k === 1; if (Math.abs(c.fov - fov) < 0.00005 && plain && this.plain) return;
    c.fov = fov; c.updateProjectionMatrix(); this.plain = plain; if (plain) return;
    const e = c.projectionMatrix.elements; e[9] = -rise;
    if (k !== 1) { const { x, y } = this.loupeAt; for (let j = 0; j < 16; j += 4) { e[j] = k * e[j] + (1 - k) * x * e[j + 3]; e[j + 1] = k * e[j + 1] + (1 - k) * y * e[j + 3]; } }
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
  }

  /** How far a moving room is tipping, in radians. */
  lean(t) { return this.calm ? 0 : (Math.sin(t * 1.15) * 0.026 + Math.sin(t * 2.7 + 1) * 0.011) * this.sway; }

  update(dt, t) {
    // Closed form of a critically damped spring. A dolly starts from rest, and if
    // the next shot comes early it carries on at the speed it had already reached.
    const v = this.velocity, d = (i, a, b, w = this.k * 1.82) => {
      const decay = Math.exp(-w * dt), delta = a - b, step = (v[i] + w * delta) * dt;
      v[i] = (v[i] - w * step) * decay; const left = (delta + step) * decay;
      if (PHONE && Math.abs(left) < 3e-4 && Math.abs(v[i]) < 1e-3) { v[i] = 0; return b; } // there, as near as anyone can see: a phone has much less to draw once the camera is quite still
      return b + left;
    }, near = (a, b, k) => { const x = damp(a, b, k, dt); return PHONE && Math.abs(x - b) < 1e-3 ? b : x; };
    this.track?.(this.tPos, this.tLook);
    if (this.drift) { this.tPos.x += this.drift * dt; this.tLook.x += this.drift * dt * 0.8; }
    this.pos.set(d(0, this.pos.x, this.tPos.x), d(1, this.pos.y, this.tPos.y), d(2, this.pos.z, this.tPos.z));
    this.look.set(d(3, this.look.x, this.tLook.x), d(4, this.look.y, this.tLook.y), d(5, this.look.z, this.tLook.z));
    this.roll = d(6, this.roll, this.tRoll); this.fov = d(7, this.fov, this.tFov); this.rise = d(8, this.rise, this.tRise); this.shake = near(this.shake, 0, 5);
    this.px = near(this.px, (this.calm ? 0 : this.mx) * this.parallax, 3); this.py = near(this.py, (this.calm ? 0 : this.my) * this.parallax, 3);
    const c = this.e.camera, s = this.shake, n = (f) => Math.sin(t * f) * Math.sin(t * f * 0.73 + 1);
    const tip = this.lean(t) * 0.4, lift = this.calm || PHONE /* from so far off it comes to a fifth of a dot */ ? 0 : 0.012 * (Math.sin(t * 0.5) + Math.abs(Math.sin(t * 5.2)) ** 6 * this.sway);
    c.position.set(this.pos.x + this.px * 0.42 + n(51) * s, this.pos.y + this.py * 0.16 + n(57) * s + lift, this.pos.z);
    c.up.set(0, 1, 0); c.lookAt(this.look.x + this.px * 0.1 + n(43) * s * 0.6, this.look.y + n(47) * s * 0.6, this.look.z); c.rotateZ(this.roll + n(39) * s * 0.06 + tip); if (PHONE) { const { lean } = this.e; lean.roll = tip; lean.rocks = !this.calm && this.sway > 0; }
    const beat = this.punch ? (this.punchTime += dt * 9) : 0; if (beat > 14) this.punch = 0;
    const fov = this.fov * (1 - this.punch * beat * beat * Math.exp(2 - 2 * beat));
    this.loupe = this.calm || Math.abs(this.loupe - this.tLoupe) < 0.001 && Math.abs(v[9]) < 0.05 ? this.tLoupe : d(9, this.loupe, this.tLoupe, this.loupeK);
    this.aimLens(c, fov, Math.abs(this.rise) < 1e-5 ? 0 : this.rise, this.loupe);
    c.updateMatrixWorld(); // hit testing and labels use this pose before the renderer runs
    // Pull focus between subjects in world space. The lens must follow a dolly
    // exactly, even while it is still opening up or closing down.
    const f = this.e.focus, p = this.tFocus, amount = p ? this.tBlur : 0;
    if (p) {
      const point = typeof p === 'function' ? p(subject) : p;
      this.focusPoint.lerp(point, this.cutFocus || f.amount < 0.02 ? 1 : 1 - Math.exp(-12 * dt));
    }
    if (p || f.amount > 0) {
      // In a two-shot the far face can be a metre behind the near one.
      // Swing the focal plane along the row while keeping it on the lead.
      forward.set(0, 0, -1).applyQuaternion(c.quaternion);
      right.set(1, 0, 0).applyQuaternion(c.quaternion);
      const a = this.across;
      const slope = a?.isVector3 ? forward.dot(a) / Math.max(0.55, right.dot(a))
        : a * forward.x / Math.max(0.55, right.x);
      toFocus.subVectors(this.focusPoint, c.position);
      f.at = toFocus.dot(forward) - slope * toFocus.dot(right);
      f.tilt = slope / c.projectionMatrix.elements[0];
    }
    f.amount = this.cutFocus ? amount : damp(f.amount, amount, 6, dt);
    this.cutFocus = false;
  }
}
