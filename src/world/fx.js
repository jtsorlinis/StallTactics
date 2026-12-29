// Particles, smoke, speech bubbles and celebratory confetti.
import * as THREE from 'three';
import { glowTexture, waveTexture, sparkTexture, gloryTexture, drawMan, FONT, ADD, OVER } from './kit.js';
import { cachedCanvas } from '../core/textures.js';
import { clamp, damp, lerp } from '../core/tween.js';
import { PHONE } from '../core/device.js';
import { ROOM } from '../core/plate.js';
import { buildSmoke, readySmoke } from './smoke.js';
import { DROP_LIMIT, liquid, spray } from './splash.js';

const up = new THREE.Vector3(0, 1, 0), tail = new THREE.Vector3(), W = new THREE.Vector3();
const sweat = new THREE.Color(0x6fcfff);

// What people say, and what they'd rather not: over whatever is behind it, but with a place of its own in the room, so that it stays as sharp and as bright as whoever it belongs to.
const POP = { ...OVER, toneMapped: false, depthWrite: true, alphaTest: 0.06, color: new THREE.Color(1.7, 1.7, 1.7) }; // the film curve in engine.js takes white down to a light grey. Mixed this much brighter, they come out in the colours they were drawn in, which are those of the panels round about
const bubbleTexture = (kind) => cachedCanvas(`bubble-${kind}`, 384, 320, (c, w, h) => {
  const bg = kind === 'leave' ? '#18a957' : '#e5352b', fg = '#ffffff';
  c.fillStyle = '#fff'; c.beginPath(); c.roundRect(3, 3, w - 6, 232, 65); c.fill(); // a white edge, like the signs, or a red one is lost over a red cap
  c.beginPath(); c.moveTo(132, 213); c.lineTo(192, 317); c.lineTo(252, 213); c.fill();
  c.fillStyle = bg; c.beginPath(); c.roundRect(14, 14, w - 28, 210, 54); c.fill();
  c.beginPath(); c.moveTo(150, 216); c.lineTo(192, 296); c.lineTo(234, 216); c.fill();
  c.fillStyle = c.strokeStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineCap = c.lineJoin = 'round';
  if (kind === 'alert') { c.font = `900 190px ${FONT}`; c.fillText('!', w / 2, 134); }
  if (kind === 'leave' || kind === 'arrive') {
    drawMan(c, kind === 'leave' ? 112 : 272, 119, 158, fg); c.lineWidth = 24; c.beginPath();
    c.moveTo(kind === 'leave' ? 196 : 76, 120); c.lineTo(kind === 'leave' ? 312 : 192, 120); const x = kind === 'leave' ? 312 : 192; c.moveTo(x - 46, 74); c.lineTo(x, 120); c.lineTo(x - 46, 166); c.stroke();
  }
});

// What he's muttering can't be printed.
const CURSES = ['#', '@', '!', '*', '?', 'spiral', 'bolt'], INKS = ['#ff5238', '#ffc400', '#ffffff'];
const curseTexture = (k, ink) => cachedCanvas(`curse-${k}-${ink}`, 256, 256, (c) => {
  c.scale(2, 2); c.translate(64, 64); c.lineJoin = c.lineCap = 'round'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `900 96px ${FONT}`;
  const path = () => { c.beginPath(); if (k === 'spiral') for (let a = 0; a < 15; a += 0.2) c.lineTo(Math.cos(a) * a * 2.7, Math.sin(a) * a * 2.7); else [[12, -44], [-20, 6], [0, 6], [-12, 44], [22, -8], [2, -8]].forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x, y)); if (k === 'bolt') c.closePath(); };
  for (const [color, fat] of [['#14121a', 20], [ink, 0]]) { c.fillStyle = c.strokeStyle = color; if (k === 'spiral') { c.lineWidth = 11 + fat; path(); c.stroke(); } else if (k === 'bolt') { c.lineWidth = 4 + fat; path(); c.stroke(); c.fill(); } else { if (fat) { c.lineWidth = fat; c.strokeText(k, 0, 6); } c.fillText(k, 0, 6); } }
});

/** A slip of paper with a curl to it, so that it catches the light as it turns. */
const slip = () => { const g = new THREE.PlaneGeometry(0.042, 0.066, 1, 4), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.011 * (1 - (p.getY(i) / 0.033) ** 2)); g.computeVertexNormals(); return g; };
const teardrop = () => { const g = new THREE.SphereGeometry(0.0155, 12, 12), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const y = a.getY(i); if (y > 0) { const k = y / 0.0155; a.setXYZ(i, a.getX(i) * (1 - k * k * 0.55), y * (1 + 0.7 * k), a.getZ(i) * (1 - k * k * 0.55)); } } g.computeVertexNormals(); return g; };

export class Effects {
  constructor(scene, camera, renderer) {
    this.renderer = renderer; readySmoke(renderer);
    this.scene = scene; this.camera = camera; this.group = new THREE.Group(); scene.add(this.group); this.items = []; this.bubbles = []; this.clouds = []; this.bits = []; this.curses = []; this.said = 0; this.corners = []; this.near = 1; this.lid = 1e3; this.doorX = 1e3; // the plates in the corners of the screen, in pixels. How close together the places are, as a share of how far apart they mostly are, and how high up the wall there's nothing but wall. And where the way out is
    const N = 240; this.N = N;
    this.conf = new THREE.InstancedMesh(slip(), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.42 }), N); this.conf.frustumCulled = false; this.conf.count = 0; this.conf.setColorAt(0, new THREE.Color(1, 1, 1)); scene.add(this.conf); this.cp = [];
    this.drops = new THREE.InstancedMesh(teardrop(), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.79, depthWrite: false }), DROP_LIMIT); this.drops.frustumCulled = false; this.drops.count = 0; scene.add(this.drops); this.dp = [];
    this.drops.material.onBeforeCompile = liquid;
    this.drops.setColorAt(0, sweat);
    this.spray = spray(scene); this.smoke = 1;
    this.dummy = new THREE.Object3D();
    const pos = new Float32Array(90 * 3); for (let i = 0; i < 90; i++) pos.set([(Math.random() - 0.5) * 14, Math.random() * 3.1, Math.random() * 5], i * 3);
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dust = new THREE.Points(dg, new THREE.PointsMaterial({ map: glowTexture(), size: 0.022, opacity: 0.35, ...ADD })); if (PHONE) this.dust.layers.set(ROOM); scene.add(this.dust);
    // One of each of the things that only turn up later, never seen themselves, so that they're got ready to draw along with the room
    for (const [o, maps] of [[{ ...ADD, toneMapped: false }, [waveTexture(), sparkTexture()]], [POP, [...['leave', 'arrive', 'alert'].map(bubbleTexture), ...CURSES.flatMap((k) => INKS.map((ink) => curseTexture(k, ink)))]]]) for (const map of maps) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, ...o })); s.visible = false; scene.add(s); }
    this.fans = [{ ...ADD, blendSrc: THREE.DstColorFactor, premultipliedAlpha: true }, ADD].map((how) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: gloryTexture(), ...how, toneMapped: false })); m.renderOrder = 5; m.visible = false; scene.add(m); return m; });
  }

  /** Paper, thrown up from `at` in every direction, or to one side, `lean` being 1 or -1, in a broad fan like a party popper's, some hard and some hardly at all and not all at once. It comes down the way paper does: slowly, and from side to side. Some of it is already on its way when it's first seen, or it would start as a ball. */
  confetti(at, colors, n = 110, lean = null, deep = 1) {
    for (let i = 0; i < n && this.cp.length < this.N; i++) {
      const a = Math.random() * 6.28, s = 0.5 + Math.random() * 1.9, tip = lean * (0.92 * Math.random() ** 0.85 - 0.06), hard = 3 + 5.4 * Math.random() ** 0.7, v = lean == null ? new THREE.Vector3(Math.cos(a) * s * 0.8, 2.6 + Math.random() * 2.8, Math.sin(a) * s * 0.5 + 0.8) : new THREE.Vector3(Math.sin(tip) * hard, Math.cos(tip) * hard, (Math.random() - 0.42) * deep);
      this.cp.push({ wait: lean == null ? 0 : 0.26 * Math.random() ** 2, p: at.clone().addScaledVector(v, Math.random() * 0.09), v, r: new THREE.Vector3(Math.random() * 6, Math.random() * 6, Math.random() * 6), w: (Math.random() < 0.5 ? -1 : 1) * (4 + Math.random() * 7), sway: 2.6 + Math.random() * 2.2, wide: 0.25 + Math.random() * 0.4, fall: 0.85 + Math.random() * 0.55, t: Math.random() * 6.28, life: 3.2 + Math.random() * 1.2, c: new THREE.Color(colors[i % colors.length]) });
    }
  }
  /** Light fanning out over the wall behind somebody's head. `lit` brings up the wall's own colours, which can't look dirty the way yellow does laid over blue, and `air` is the little of it, tinted, that hangs in front. */
  glory(at, [tint, lit, air], size = 3.5) {
    this.fans.forEach((fan, i) => { const m = fan.clone(); m.material = m.material.clone(); m.material.color.set(i ? tint : 0xfff2d8).multiplyScalar(i ? air : lit); m.visible = true; m.position.copy(at); m.scale.setScalar(0.001); this.group.add(m); this.bits.push({ s: m, t: 0, life: 1.7, turn: 0.5, grow: size }); });
  }
  /** A ring and a scatter of sparkles, which come `out` towards you, or stay behind whoever's in front. */
  burst(at, color = 0xffc400, n = 16, out = 1) {
    const add = (map, o) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: new THREE.Color(o.color).multiplyScalar(o.glow ?? 1), ...ADD, toneMapped: false })); s.renderOrder = 6; s.position.copy(at); s.scale.setScalar(0.001); this.group.add(s); this.bits.push({ s, t: 0, ...o }); };
    add(waveTexture(), { color: new THREE.Color(color).lerp(new THREE.Color(0xff8a1e), 0.5), life: 0.6, grow: 2.3, glow: 1.25 }); // more amber than gold: a thin yellow light over something dark looks olive
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + Math.random() * 0.3, v = 1.5 + Math.random() * 1.6; add(sparkTexture(), { color: i % 3 ? color : 0xffffff, glow: 2, life: 0.7 + Math.random() * 0.6, t: -Math.random() * 0.12, size: 0.07 + Math.random() * 0.12, v: new THREE.Vector3(Math.cos(a) * v, Math.sin(a) * v * 0.9 + 0.5, (0.3 + Math.random() * 0.6) * out), spin: (Math.random() - 0.5) * 5 }); }
  }
  /** Drops thrown off a head, first to one side and then to the other. */
  sweat(at) { const s = (this.side = -(this.side ?? 1)); for (let i = 0; i < 2 && this.dp.length < DROP_LIMIT; i++) { const a = 0.15 + Math.random() * 0.75, x = Math.cos(a) * s, y = Math.sin(a), v = 0.75 + Math.random() * 0.5; this.dp.push({ p: at.clone().add(new THREE.Vector3(x * 0.27, y * 0.25, 0.05)), v: new THREE.Vector3(x * v, 0.35 + y * v * 1.3, 0.15), life: 0.8, k: 0.8 + Math.random() * 0.45 }); } }

  /** One muttered symbol boils up from behind a head. They keep to his own bit of wall, so they never reach the next man's number, and out of his face. Two that overlap are at much the same depth
   *  and shake, so if that settled which one is in front they'd keep changing places. So they're drawn one over the other, the newest last, and only then does each leave its depth behind. */
  curse(who) {
    const n = who.said = (who.said ?? (this.said += 5)) + 1, side = n % 2 ? 1 : -1, map = curseTexture(CURSES[(n * 3) % CURSES.length], /* each man keeps his own count, so they leave him left and right by turns and he never says the same thing twice running */ INKS[n % INKS.length]), [s, deep] = [{ depthWrite: false }, { colorWrite: false }].map((o) => new THREE.Sprite(new THREE.SpriteMaterial({ map, ...POP, depthFunc: THREE.AlwaysDepth, ...o })));
    deep.renderOrder = 9.9; s.add(deep); s.scale.setScalar(0.001); who.headWorld(s.position); s.position.x += side * 0.27 * this.near; s.position.y += 0.06 + Math.random() * 0.12; this.group.add(s); // out past his ears and up between the number signs, so that they hide neither those nor what's over them
    this.curses.push({ s, deep, who, t: 0, life: 0.85 + Math.random() * 0.3, size: (0.29 + Math.random() * 0.07 + who.rage * 0.05) * Math.sqrt(this.near), vx: side * (0.34 + Math.random() * 0.2) * this.near, vy: 0.44 + Math.random() * 0.2 + who.rage * 0.16, tilt: side * -(0.1 + Math.random() * 0.4), seed: n });
  }

  bubble(kind, target, dy = 0.55, size = 0.5) {
    // They can stack above a moving head, even above the ceiling line.
    const m = new THREE.SpriteMaterial({ map: bubbleTexture(kind), ...POP, depthFunc: THREE.AlwaysDepth });
    // A coroutine can add a bubble after this frame's effects update.
    // Wait for its head position and size before drawing it.
    const s = new THREE.Sprite(m); s.visible = false; s.center.set(0.5, 0.08); s.renderOrder = 10; this.group.add(s);
    const b = { s, target, dy: Math.max(dy, target.crown + (kind === 'alert' ? 0.33 : 0.26)) /* clear of his hat, which may well be red too */, size, k: 0, kind, t: Math.random() * 5, alive: true, hide: () => { b.alive = false; } }; this.bubbles.push(b); return b;
  }

  /** Brings something `high` metres tall down until all of it is in the picture. */
  within(p, high) {
    const e = this.camera.matrixWorldInverse.elements, f = this.camera.projectionMatrix.elements[5], deep = -(e[2] * p.x + e[6] * p.y + e[10] * p.z + e[14]), over = e[1] * p.x + e[5] * p.y + e[9] * p.z + e[13] + high - (0.94 * deep) / f; if (over > 0 && deep > 0.1) { p.x -= e[1] * over; p.y -= e[5] * over; p.z -= e[9] * over; }
  }

  /**
   * Keeps a bubble `w` by `h` metres clear of the plates in the corners of the screen, `corners`: a little lower or to one side, so long as it still hangs over his head. Where neither will do it
   * has no room, and goes, sooner than show half of itself behind a button.
   */
  tuck(b, w, h, dt) {
    const p = b.s.position, e = this.camera.matrixWorld.elements, q = W.copy(p).applyMatrix4(this.camera.matrixWorldInverse), px = (innerHeight * this.camera.projectionMatrix.elements[5]) / (-2 * q.z); q.copy(p).project(this.camera);
    const x = (0.5 + q.x / 2) * innerWidth, end = (0.5 - q.y / 2) * innerHeight, half = (w * px) / 2 + 9, top = end - h * px - 9; let down = 0, side = 0;
    for (const [l, t, r, u] of this.corners) if (x - half < r && x + half > l && top < u && end > t) { down = Math.max(down, u - top); side = l + r > innerWidth ? Math.min(side, l - x - half) : Math.max(side, r - x + half); }
    const low = down / (0.4 * h * px), wide = Math.abs(side) / (0.36 * w * px), least = Math.min(low, wide); b.room = least < (b.room === false ? 0.85 : 1); if (!b.room) return;
    const to = [wide < low ? side / px : 0, wide < low ? 0 : -down / px]; b.off = b.off ? b.off.map((v, i) => damp(v, to[i], 12, dt)) : to;
    for (let i = 0; i < 3; i++) p.setComponent(i, p.getComponent(i) + e[i] * b.off[0] + e[4 + i] * b.off[1]);
  }

  /** Smoke from the cigar whose lit end is `tip`, hanging over the next `places` on one side of `x`, seen from straight across `mid` on an upright screen. */
  cloud(x, dir, slot, places, mid, tip) { const c = buildSmoke(x, dir, slot, places, mid, tip, this.scene, this.renderer); this.group.add(c.g); this.clouds.push(c); return c; }

  clear() {
    for (const b of this.bubbles) { b.s.material.dispose(); b.s.removeFromParent(); }
    for (const c of this.clouds) c.dispose();
    for (const b of this.bits) { b.s.material.dispose(); b.s.removeFromParent(); }
    for (const q of this.curses) { q.s.material.dispose(); q.deep.material.dispose(); q.s.removeFromParent(); }
    this.bubbles = []; this.clouds = []; this.bits = []; this.curses = []; this.cp = []; this.dp = [];
    this.conf.count = this.drops.count = 0;
    this.spray.clear(); this.smoke = 1;
  }

  update(dt, time, power = 1, men = []) {
    const d = this.dummy;
    this.cp = this.cp.filter((c) => (c.life -= dt) > 0);
    this.cp.forEach((c, i) => {
      // thrown hard, it's soon stopped by the air; then it falls at a pace of its own, sliding to and fro and rocking with each swing
      if (c.wait > 0) c.wait -= dt; else if (!c.down) {
        const air = Math.exp(-(c.v.y > 0 ? 2.3 : 3.2) * dt);
        c.v.x *= air; c.v.z *= air;
        c.v.y = c.v.y > 0 ? c.v.y * air - 3.4 * dt : c.v.y * air - c.fall * (1 - air);
        c.t += dt;
        const calm = c.v.y > 0 ? 0 : clamp(-c.v.y / c.fall), swing = Math.sin(c.t * c.sway);
        c.p.addScaledVector(c.v, dt);
        c.p.x += Math.cos(c.t * c.sway) * c.wide * calm * dt;
        c.p.z = Math.max(0.06, c.p.z);
        if (c.p.y > 0.15 || c.v.y > 0) {
          c.r.x += c.w * (1 - calm * 0.72) * dt;
          c.r.y += c.w * 0.45 * dt;
          c.r.z += (swing * 0.9 - c.r.z) * calm * Math.min(1, dt * 4);
        } else {
          // Settle on the tile. The instance number changes as other pieces
          // expire, so it must never drive the pose of paper already at rest.
          const flat = c.p.y <= 0.004 ? 1 : clamp(-c.v.y * dt * 2.6 / c.p.y);
          const turn = Math.PI * 2;
          c.r.x -= (c.r.x + Math.PI / 2 - turn * Math.round((c.r.x + Math.PI / 2) / turn)) * flat;
          c.r.y -= (c.r.y - turn * Math.round(c.r.y / turn)) * flat;
          if (c.p.y <= 0.004) {
            c.down = true;
            c.p.y = 0.002 + (i % 7) * 0.0005;
          }
        }
      }
      d.position.copy(c.p); d.rotation.set(c.r.x, c.r.y, c.r.z); d.scale.setScalar(c.wait > 0 ? 1e-4 : Math.min(1, c.life * 3)); d.updateMatrix(); this.conf.setMatrixAt(i, d.matrix); this.conf.setColorAt(i, c.c);
    });
    this.conf.count = this.cp.length; this.conf.instanceMatrix.needsUpdate = true; if (this.conf.instanceColor) this.conf.instanceColor.needsUpdate = true;
    this.spray.update(dt);
    this.dp = this.dp.filter((c) => (c.life -= dt) > 0 && c.p.y > -0.004);
    this.dp.forEach((c, i) => {
      const g = c.color ? 9.2 : 6.5;
      c.p.addScaledVector(c.v, dt); c.p.y -= 0.5 * g * dt * dt; c.v.y -= g * dt;
      const stretch = c.color ? 0.68 + 0.2 * c.v.length() : 1;
      const width = c.k / Math.sqrt(stretch);
      d.position.copy(c.p); d.quaternion.setFromUnitVectors(up, tail.copy(c.v).negate().normalize());
      d.scale.set(width, c.k * stretch, width); d.updateMatrix();
      this.drops.setMatrixAt(i, d.matrix); this.drops.setColorAt(i, c.color ?? sweat);
    });
    this.drops.count = this.dp.length;
    if (this.dp.length) this.drops.instanceMatrix.needsUpdate = this.drops.instanceColor.needsUpdate = true;
    this.bits = this.bits.filter((b) => {
      b.t += dt; const k = b.t / b.life; if (k >= 1) { b.s.material.dispose(); b.s.removeFromParent(); return false; } if (k < 0) return true;
      if (b.turn) { b.s.rotation.z += b.turn * dt; b.s.scale.setScalar(b.grow * (0.55 + 0.45 * (1 - (1 - Math.min(1, k * 3.2)) ** 3))); b.s.material.opacity = Math.min(1, k * 9) * (1 - clamp((k - 0.35) / 0.65)) ** 1.5 * 0.9; } else if (b.v) { b.v.multiplyScalar(Math.exp(-2.6 * dt)); b.v.y -= 0.9 * dt; b.s.position.addScaledVector(b.v, dt); b.s.material.rotation += b.spin * dt; b.s.scale.setScalar(Math.max(0.001, b.size * Math.sin(Math.min(1, k * 1.15 + 0.1) * Math.PI) ** 0.6 * (0.75 + 0.25 * Math.sin(b.t * 30)))); } else { b.s.scale.setScalar(b.grow * (1 - (1 - k) ** 3) + 0.001); b.s.material.opacity = (1 - k) ** 1.6; } return true;
    });
    const eye = this.camera.position, tall = this.camera.aspect <= 0.85, loupe = this.camera.projectionMatrix.elements[5] * Math.tan((this.camera.fov * Math.PI) / 360); // how many times the picture is magnified
    this.curses = this.curses.filter((q, i) => {
      q.t += dt; const k = q.t / q.life, p = q.s.position; if (k >= 1) { q.s.material.dispose(); q.deep.material.dispose(); q.s.removeFromParent(); return false; }
      q.s.renderOrder = 9 + i * 0.01; q.vx *= Math.exp(-1.8 * dt); p.x += (q.vx + Math.sin(q.t * 38 + q.seed) * 0.12) * dt; p.y += q.vy * dt * clamp((eye.y - ((eye.y - this.lid) * (eye.z - p.z)) / eye.z - q.size / 2 - p.y) / 0.12) /* where the numbers are too close together to go up between them, they stop short of them */; q.s.material.rotation = q.deep.material.rotation = q.tilt + Math.sin(q.t * 24 + q.seed) * 0.12; const pop = Math.min(1, q.t * 9), gone = clamp((k - 0.72) / 0.28); q.s.scale.setScalar(Math.max(0.001, q.size * pop * (1 + 0.45 * Math.sin(pop * Math.PI)) * (1 - gone ** 3 + 0.22 * Math.sin(gone * Math.PI) * (1 - gone)))); return true; // they go the way they came: fading, they'd let the room show through in full colour where it has gone dark
    });
    const v = new THREE.Vector3(), near = (b) => this.bubbles.some((o) => o !== b && o.kind === 'leave' && o.alive && Math.abs(o.s.position.x - b.s.position.x) < (tall ? 0.62 : 1.15) && Math.abs(o.dy - b.dy) < 0.3); // a man on his way in passes one on his way out: his bubble goes over the other
    this.bubbles = this.bubbles.filter((b) => {
      if (!b.target.root.visible || (b.kind === 'leave' && b.target.root.position.z < 0.36)) b.hide();
      b.t += dt; b.target.headWorld(v);
      const alert = b.kind === 'alert';
      const size = b.size * (alert ? 1 + Math.abs(Math.sin(b.t * 7)) * 0.12 : tall ? 1.15 / Math.sqrt(loupe) /* one over the other, they'd be behind the timer if they grew as much as the row does */ : 1);
      const y = alert ? v.y + b.dy - 0.28 : Math.max(tall ? 2.52 : 2.35, v.y + b.dy - 0.15);
      const far = this.camera.position, z = v.z + 0.05, k = (far.z - z) / (far.z - 0.09), under = !alert && Math.abs(v.x - lerp(far.x, this.doorX, k)) < size / 2 + 0.28 * k + 0.12 ? lerp(far.y, 2.57, k) + 0.07 * size + 0.04 - y : 0; // over the EXIT sign, not in front of it
      b.lift = damp(b.lift ?? 0, Math.max(0, under, b.kind === 'arrive' && near(b) ? size * 0.81 : 0), 12, dt);
      b.s.position.set(v.x, y + b.lift + Math.sin(b.t * 3) * 0.018, z);
      if (alert) { this.within(b.s.position, b.size * 0.833 * 0.92); this.tuck(b, b.size, b.size * 0.833 * 0.92, dt); }
      const step = Math.min(dt, 0.03); b.vk = (b.vk ?? 0) + (((b.alive && b.room !== false ? 1 : 0) - b.k) * 320 - (b.vk ?? 0) * 20) * step; b.k = Math.max(0, b.k + b.vk * step); if (!b.alive && b.k < 0.03) { b.s.material.dispose(); b.s.removeFromParent(); return false; }
      b.s.scale.set(size * b.k, size * 0.833 * b.k, 1);
      b.s.visible = b.k > 0.001;
      return true;
    });
    for (const c of this.clouds) c.update(dt, power, men, this.smoke, this.camera.position);
    const a = this.dust.geometry.attributes.position; for (let i = 0; i < a.count; i++) { a.setY(i, (a.getY(i) + dt * 0.03 + 3.1) % 3.1); a.setX(i, a.getX(i) + Math.sin(time * 0.4 + i) * dt * 0.04); } a.needsUpdate = true; this.dust.material.opacity = 0.35 * power;
  }
}
