// Cinematic camera: named shots blended with critically damped motion.
import * as THREE from 'three';
import { clamp, damp } from '../core/tween.js';

// Leave room for the ceiling beams and for the camera's own motion.
const PORTRAIT_Y = 2.95;
const forward = new THREE.Vector3(), right = new THREE.Vector3(), toFocus = new THREE.Vector3(), subject = new THREE.Vector3();

export class CameraRig {
  constructor(engine) {
    this.e = engine; this.pos = new THREE.Vector3(0, 2, 8); this.look = new THREE.Vector3(0, 1, 0); this.tPos = this.pos.clone(); this.tLook = this.look.clone();
    this.k = 4; this.roll = 0; this.tRoll = 0; this.fov = 32; this.tFov = 32; this.shake = 0; this.mx = 0; this.my = 0; this.px = 0; this.py = 0; this.parallax = 1; this.drift = 0; this.punch = 0; this.tFocus = null; this.tBlur = 0; this.sway = 0;
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.velocity = new Float64Array(8);
    this.focusPoint = new THREE.Vector3();
  }
  get aspect() { return this.e.camera.aspect; }
  portrait() { return this.aspect <= 0.85; }
  /** Holds the shot that `frame` describes, as [position, target, options], and asks for it again whenever the window changes shape. */
  show(frame) { this.frame = frame; this.framed = this.aspect; this.height = innerHeight; this.shot(...frame()); }
  /** Re-frames after a resize or rotation. */
  refit() { if (!this.frame || (this.framed === this.aspect && this.height === innerHeight)) return; this.framed = this.aspect; this.height = innerHeight; const [pos, look, o] = this.frame(); this.shot(pos, look, { ...o, cut: true }); }
  shot(pos, look, { k = 4, roll = 0, fov = 32, parallax = 0.35, cut = false, drift = 0, focus = null, blur = 0, across = 0, track = null } = {}) {
    this.tFocus = focus; this.tBlur = blur; this.across = across; this.punch = 0; this.track = track;
    this.tPos.set(...pos); this.tLook.set(...look); this.k = k; this.tRoll = this.calm ? 0 : roll; this.tFov = fov; this.parallax = parallax; this.drift = drift;
    if (cut) { this.cutFocus = true; this.velocity.fill(0); this.pos.copy(this.tPos); this.look.copy(this.tLook); this.roll = this.tRoll; this.fov = this.tFov; }
  }
  /**
   * The shot that takes in the whole row. An upright screen has height to spare and no width, so there the camera comes closer behind a
   * taller lens and looks down. That puts the row in the upper half, trimmed to the urinals and most of the door, and leaves the floor for him.
   */
  wideFrame(st) {
    const a = this.aspect;
    if (this.portrait()) {
      const compact = st.n <= 4, cx = (st.rowLeft + st.rowRight) / 2;
      // Keep a close shot of the first few puzzles, where he can stand
      // beside the row. As it fills the screen he waits below it instead.
      // This half-height would fit the row at the wall. Pull back a little
      // for the tilt, and leave an aisle above the buttons for his feet.
      const half = (st.rowRight - st.rowLeft) / (2 * a);
      const fov = compact ? 76 : clamp(112 - 3.3 * half, 76, 88);
      const t = Math.tan(fov * Math.PI / 360), d = Math.max(compact ? 6.8 : 7.8, half / t + 0.4);
      const toeRoom = clamp(125 / innerHeight - 0.185, 0, 0.035);
      const foot = compact ? 0.5 : clamp(0.45 + (d - 8) * 0.009, 0.45, 0.5) - toeRoom;
      const tilt = Math.atan(PORTRAIT_Y / d) + Math.atan((1 - 2 * foot) * t);
      return { cx, d, fov, y: PORTRAIT_Y, at: PORTRAIT_Y - d * Math.tan(tilt), compact };
    }
    const fov = 32, w = st.frameRight - st.frameLeft + 0.5, d = Math.max(7.2, w / 2 / (Math.tan((fov * Math.PI) / 360) * a)) + 0.35;
    return { cx: (st.frameLeft + st.frameRight) / 2, d, fov, y: Math.min(3, 2.25 + d * 0.035), at: Math.min(1.3, 1.18 + (d - 7.55) * 0.05) };
  }
  wide(st, { low = 0, readout = false, ...o } = {}) {
    this.show(() => {
      const { cx, d, fov, y, at } = this.wideFrame(st), port = this.portrait();
      // Make space for the verdict again if the phone rotates during the readout.
      const down = port ? 0 : readout && innerHeight > 520 ? d * 0.022 : low;
      // In portrait a strong parallax could put him across a footprint
      // when a finger moves all the way to the first or last slot.
      return [[cx, y - down * 0.3, d], [cx, at - down, 0], { k: 3.6, fov, parallax: port ? 0.08 : 1, ...o }];
    });
  }
  /**
   * Where he waits while he makes up his mind: by the door, a little further back when a short row has brought the camera close, or on an
   * upright screen out in front of the row, big, on the door's side, clear of the footprints.
   */
  waitSpot(st) {
    const { cx, d, fov, compact } = this.wideFrame(st), half = (z) => (d - z) * Math.tan((fov * Math.PI) / 360) * this.aspect;
    if (this.portrait()) {
      // Keep his head below the line of sight to the near edge of the
      // markers, even when he straightens up and leans toward the wall.
      const z = compact ? d * 0.6 : (d + 1) * 0.68;
      const side = compact ? 0.74 + (st.n - 3) * 0.04 : 0.68;
      return new THREE.Vector3(cx + st.dir * half(z) * side, 0, z);
    }
    const z = clamp(d * 0.3 - 0.47, 1.76, 2.35), out = Math.abs(st.doorX - st.dir * 0.25 - cx); return new THREE.Vector3(cx + st.dir * Math.min(out, half(z) - 0.62), 0, z);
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
      const range = half / lens, ahead = half * this.aspect * 0.44;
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
    const { d, fov } = this.wideFrame(st);
    return (st.row / st.n) * innerHeight / (2 * Math.tan(fov * Math.PI / 360) * (d - 0.3));
  }
  /** A quick push towards the subject that eases back. */
  zoom(v) { if (!this.calm) { this.punch = v; this.punchTime = 0; } }
  kick(v) { if (!this.calm) this.shake = Math.max(this.shake, v); }

  /** How far a moving room is tipping, in radians. */
  lean(t) { return this.calm ? 0 : (Math.sin(t * 1.15) * 0.026 + Math.sin(t * 2.7 + 1) * 0.011) * this.sway; }

  update(dt, t) {
    // Closed form of a critically damped spring. A dolly starts from rest, and if
    // the next shot comes early it carries on at the speed it had already reached.
    const w = this.k * 1.82, decay = Math.exp(-w * dt), v = this.velocity;
    const d = (i, a, b) => {
      const delta = a - b, step = (v[i] + w * delta) * dt;
      v[i] = (v[i] - w * step) * decay;
      return b + (delta + step) * decay;
    };
    this.track?.(this.tPos, this.tLook);
    if (this.drift) { this.tPos.x += this.drift * dt; this.tLook.x += this.drift * dt * 0.8; }
    this.pos.set(d(0, this.pos.x, this.tPos.x), d(1, this.pos.y, this.tPos.y), d(2, this.pos.z, this.tPos.z));
    this.look.set(d(3, this.look.x, this.tLook.x), d(4, this.look.y, this.tLook.y), d(5, this.look.z, this.tLook.z));
    this.roll = d(6, this.roll, this.tRoll); this.fov = d(7, this.fov, this.tFov); this.shake = damp(this.shake, 0, 5, dt);
    this.px = damp(this.px, (this.calm ? 0 : this.mx) * this.parallax, 3, dt); this.py = damp(this.py, (this.calm ? 0 : this.my) * this.parallax, 3, dt);
    const c = this.e.camera, s = this.shake, n = (f) => Math.sin(t * f) * Math.sin(t * f * 0.73 + 1);
    const lift = this.calm ? 0 : 0.012 * (Math.sin(t * 0.5) + Math.abs(Math.sin(t * 5.2)) ** 6 * this.sway);
    c.position.set(this.pos.x + this.px * 0.42 + n(51) * s, this.pos.y + this.py * 0.16 + n(57) * s + lift, this.pos.z);
    c.up.set(0, 1, 0); c.lookAt(this.look.x + this.px * 0.1 + n(43) * s * 0.6, this.look.y + n(47) * s * 0.6, this.look.z); c.rotateZ(this.roll + n(39) * s * 0.06 + this.lean(t) * 0.4);
    const beat = this.punch ? (this.punchTime += dt * 9) : 0;
    const fov = this.fov * (1 - this.punch * beat * beat * Math.exp(2 - 2 * beat));
    if (Math.abs(c.fov - fov) > 0.00005) { c.fov = fov; c.updateProjectionMatrix(); }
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
