// Cinematic camera: named shots blended with critically damped motion.
import * as THREE from 'three';
import { clamp, damp } from '../core/tween.js';
import { SLOT } from '../world/stage.js';

// An upright screen: how wide its lens is, how high it is held, and how far down the picture the foot of the wall comes.
const TALL = { fov: 76, y: 2.95, foot: 0.5, near: 8.8 };

export class CameraRig {
  constructor(engine) {
    this.e = engine; this.pos = new THREE.Vector3(0, 2, 8); this.look = new THREE.Vector3(0, 1, 0); this.tPos = this.pos.clone(); this.tLook = this.look.clone();
    this.k = 4; this.roll = 0; this.tRoll = 0; this.fov = 32; this.tFov = 32; this.shake = 0; this.mx = 0; this.my = 0; this.px = 0; this.py = 0; this.parallax = 1; this.drift = 0; this.punch = 0; this.tFocus = null; this.tBlur = 0; this.sway = 0;
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  get aspect() { return this.e.camera.aspect; }
  portrait() { return this.aspect < 0.85; }
  /** Holds the shot that `frame` describes, as [position, target, options], and asks for it again whenever the window changes shape. */
  show(frame) { this.frame = frame; this.framed = this.aspect; this.shot(...frame()); }
  /** Re-frames after a resize or rotation. */
  refit() { if (!this.frame || this.framed === this.aspect) return; this.framed = this.aspect; const [pos, look, o] = this.frame(); this.shot(pos, look, { ...o, cut: true }); }
  shot(pos, look, { k = 4, roll = 0, fov = 32, parallax = 0.35, cut = false, drift = 0, focus = null, blur = 0 } = {}) {
    this.tFocus = focus; this.tBlur = blur; this.punch = 0;
    this.tPos.set(...pos); this.tLook.set(...look); this.k = k; this.tRoll = this.calm ? 0 : roll; this.tFov = fov; this.parallax = parallax; this.drift = drift;
    if (cut) { this.cutFocus = true; this.pos.copy(this.tPos); this.look.copy(this.tLook); this.roll = this.tRoll; this.fov = this.tFov; }
  }
  /**
   * The shot that takes in the whole row. An upright screen has height to spare and no width, so there the camera comes closer behind a
   * taller lens and looks down. That puts the row in the upper half, trimmed to the urinals and most of the door, and leaves the floor for him.
   */
  wideFrame(st) {
    const a = this.aspect;
    if (this.portrait()) {
      const t = Math.tan((TALL.fov * Math.PI) / 360), cx = (st.rowLeft + st.rowRight) / 2, d = Math.max(TALL.near, (st.rowRight - st.rowLeft) / 2 / (t * a));
      return { cx, d, fov: TALL.fov, y: TALL.y, at: TALL.y - d * Math.tan(Math.atan(TALL.y / d) + Math.atan((1 - 2 * TALL.foot) * t)) };
    }
    const fov = 32, w = st.frameRight - st.frameLeft + 0.5, d = Math.max(7.2, w / 2 / (Math.tan((fov * Math.PI) / 360) * a)) + 0.35;
    return { cx: (st.frameLeft + st.frameRight) / 2, d, fov, y: Math.min(3, 2.25 + d * 0.035), at: 1.3 };
  }
  wide(st, { low = 0, ...o } = {}) { this.show(() => { const { cx, d, fov, y, at } = this.wideFrame(st); return [[cx, y - low * 0.3, d], [cx, at - low, 0], { k: 3.6, fov, parallax: 1, ...o }]; }); }
  /**
   * Where he waits while he makes up his mind: by the door, a little further back when a short row has brought the camera close, or on an
   * upright screen out in front of the row, big, on the door's side, with his head no higher than its floor.
   */
  waitSpot(st) {
    const { cx, d, fov } = this.wideFrame(st), half = (z) => (d - z) * Math.tan((fov * Math.PI) / 360) * this.aspect;
    if (this.portrait()) { const z = d * 0.6; return new THREE.Vector3(cx + st.dir * half(z) * 0.62, 0, z); }
    const z = clamp(d * 0.3 - 0.4, 1.8, 2.35), out = Math.abs(st.doorX - st.dir * 0.25 - cx); return new THREE.Vector3(cx + st.dir * Math.min(out, half(z) - 0.62), 0, z);
  }
  /** Width of one urinal slot on screen once the wide shot has settled, in CSS pixels. */
  slotPx(st) { const { d, fov } = this.wideFrame(st); return (SLOT * innerHeight) / (2 * Math.tan((fov * Math.PI) / 360) * (d - 0.3)); }
  /** A quick push towards the subject that eases back. */
  zoom(v) { if (!this.calm) this.punch = v; }
  kick(v) { if (!this.calm) this.shake = Math.max(this.shake, v); }

  /** How far a moving room is tipping, in radians. */
  lean(t) { return this.calm ? 0 : (Math.sin(t * 1.15) * 0.026 + Math.sin(t * 2.7 + 1) * 0.011) * this.sway; }

  update(dt, t) {
    const k = this.k, d = (a, b) => damp(a, b, k, dt);
    if (this.drift) { this.tPos.x += this.drift * dt; this.tLook.x += this.drift * dt * 0.8; }
    this.pos.set(d(this.pos.x, this.tPos.x), d(this.pos.y, this.tPos.y), d(this.pos.z, this.tPos.z));
    this.look.set(d(this.look.x, this.tLook.x), d(this.look.y, this.tLook.y), d(this.look.z, this.tLook.z));
    this.roll = d(this.roll, this.tRoll); this.fov = d(this.fov, this.tFov); this.shake = damp(this.shake, 0, 5, dt);
    this.px = damp(this.px, this.mx * this.parallax, 3, dt); this.py = damp(this.py, this.my * this.parallax, 3, dt);
    const c = this.e.camera, s = this.shake, n = (f) => Math.sin(t * f) * Math.sin(t * f * 0.73 + 1);
    c.position.set(this.pos.x + this.px * 0.42 + n(51) * s, this.pos.y + this.py * 0.16 + n(57) * s + Math.sin(t * 0.5) * 0.012 + (this.calm ? 0 : Math.abs(Math.sin(t * 5.2)) ** 6 * 0.012 * this.sway), this.pos.z);
    c.up.set(0, 1, 0); c.lookAt(this.look.x + this.px * 0.1 + n(43) * s * 0.6, this.look.y + n(47) * s * 0.6, this.look.z); c.rotateZ(this.roll + n(39) * s * 0.06 + this.lean(t) * 0.4);
    this.punch = damp(this.punch, 0, 4.5, dt); const fov = this.fov * (1 - this.punch); if (Math.abs(c.fov - fov) > 0.005) { c.fov = fov; c.updateProjectionMatrix(); }
    const f = this.e.focus, p = this.tFocus, at = p ? Math.hypot(p.x - c.position.x, p.y - c.position.y, p.z - c.position.z) : f.at, q = this.cutFocus ? 60 : 6; this.cutFocus = false;
    f.at = damp(f.at, at, q, dt || 1); f.amount = damp(f.amount, p ? this.tBlur : 0, q, dt || 1);
  }
}
