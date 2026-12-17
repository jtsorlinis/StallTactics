// Cinematic camera: named shots blended with critically damped motion.
import * as THREE from 'three';
import { damp } from '../core/tween.js';
import { SLOT } from '../world/stage.js';

export class CameraRig {
  constructor(engine) {
    this.e = engine; this.pos = new THREE.Vector3(0, 2, 8); this.look = new THREE.Vector3(0, 1, 0); this.tPos = this.pos.clone(); this.tLook = this.look.clone();
    this.k = 4; this.roll = 0; this.tRoll = 0; this.fov = 32; this.tFov = 32; this.shake = 0; this.mx = 0; this.my = 0; this.px = 0; this.py = 0; this.parallax = 1; this.drift = 0; this.punch = 0; this.tFocus = null; this.tBlur = 0; this.sway = 0;
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  portrait() { return this.e.camera.aspect < 0.85; }
  /** Re-derives the framing after a resize or rotation. */
  refit() { if (this.isWide) this.wide(...this.isWide); }
  shot(pos, look, { k = 4, roll = 0, fov = 32, parallax = 0.35, cut = false, drift = 0, focus = null, blur = 0 } = {}) {
    this.isWide = null; this.tFocus = focus; this.tBlur = blur; this.punch = 0;
    this.tPos.set(...pos); this.tLook.set(...look); this.k = k; this.tRoll = this.calm ? 0 : roll; this.tFov = fov; this.parallax = parallax; this.drift = drift;
    if (cut) { this.cutFocus = true; this.pos.copy(this.tPos); this.look.copy(this.tLook); this.roll = this.tRoll; this.fov = this.tFov; }
  }
  wideFrame(st) {
    const a = this.e.camera.aspect, fov = this.portrait() ? 46 : 32, w = st.frameRight - st.frameLeft + 0.5, cx = (st.frameLeft + st.frameRight) / 2;
    const d = Math.max(7.2, w / 2 / (Math.tan((fov * Math.PI) / 360) * a)) + 0.35;
    return { cx, d, fov };
  }
  wide(st, { low = 0, ...o } = {}) { const { cx, d, fov } = this.wideFrame(st); this.shot([cx, Math.min(3, 2.25 + d * 0.035) - low * 0.3, d], [cx, 1.3 - low, 0], { k: 3.6, fov, parallax: 1, ...o }); this.isWide = [st, { low, ...o, cut: false }]; }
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
