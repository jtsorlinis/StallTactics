// Particles, smoke, speech bubbles and celebratory confetti.
import * as THREE from 'three';
import { glowTexture, puffTexture, waveTexture, sparkTexture, drawMan, FONT } from './kit.js';
import { cachedCanvas } from '../core/textures.js';
import { damp } from '../core/tween.js';

const bubbleTexture = (kind) => cachedCanvas(`bubble-${kind}`, 384, 320, (c, w, h) => {
  const bg = { leave: '#18a957', arrive: '#e8462e', alert: '#e8462e' }[kind], fg = '#ffffff';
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
const curseTexture = (k, ink) => cachedCanvas(`curse-${k}-${ink}`, 128, 128, (c, w) => {
  c.translate(w / 2, w / 2); c.lineJoin = c.lineCap = 'round'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `900 96px ${FONT}`;
  const path = () => { c.beginPath(); if (k === 'spiral') for (let a = 0; a < 15; a += 0.2) c.lineTo(Math.cos(a) * a * 2.7, Math.sin(a) * a * 2.7); else [[12, -44], [-20, 6], [0, 6], [-12, 44], [22, -8], [2, -8]].forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x, y)); if (k === 'bolt') c.closePath(); };
  for (const [color, fat] of [['#14121a', 20], [ink, 0]]) { c.fillStyle = c.strokeStyle = color; if (k === 'spiral') { c.lineWidth = 11 + fat; path(); c.stroke(); } else if (k === 'bolt') { c.lineWidth = 4 + fat; path(); c.stroke(); c.fill(); } else { if (fat) { c.lineWidth = fat; c.strokeText(k, 0, 6); } c.fillText(k, 0, 6); } }
});

const teardrop = () => { const g = new THREE.SphereGeometry(0.0155, 12, 12), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const y = a.getY(i); if (y > 0) { const k = y / 0.0155; a.setXYZ(i, a.getX(i) * (1 - k * 0.75), y * 2.1, a.getZ(i) * (1 - k * 0.75)); } } g.computeVertexNormals(); return g; };

export class Effects {
  constructor(scene) {
    this.scene = scene; this.group = new THREE.Group(); scene.add(this.group); this.items = []; this.bubbles = []; this.clouds = []; this.bits = []; this.curses = []; this.said = 0;
    const N = 240; this.N = N;
    this.conf = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.045, 0.07), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.4 }), N); this.conf.frustumCulled = false; this.conf.count = 0; scene.add(this.conf); this.cp = [];
    this.drops = new THREE.InstancedMesh(teardrop(), new THREE.MeshPhysicalMaterial({ color: 0x6fcfff, roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.8 }), 120); this.drops.frustumCulled = false; this.drops.count = 0; scene.add(this.drops); this.dp = [];
    this.dummy = new THREE.Object3D();
    const pos = new Float32Array(90 * 3); for (let i = 0; i < 90; i++) pos.set([(Math.random() - 0.5) * 14, Math.random() * 3.1, Math.random() * 5], i * 3);
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dust = new THREE.Points(dg, new THREE.PointsMaterial({ map: glowTexture(), size: 0.022, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending })); scene.add(this.dust);
  }

  confetti(at, colors, n = 110) {
    for (let i = 0; i < n && this.cp.length < this.N; i++) { const a = Math.random() * 6.28, s = 0.5 + Math.random() * 1.9; this.cp.push({ p: at.clone(), v: new THREE.Vector3(Math.cos(a) * s * 0.7, 2.2 + Math.random() * 2.6, Math.sin(a) * s * 0.5 + 0.8), r: new THREE.Vector3(Math.random() * 6, Math.random() * 6, Math.random() * 6), w: (Math.random() - 0.5) * 14, life: 2.2 + Math.random(), c: new THREE.Color(colors[i % colors.length]) }); }
  }
  /** A ring and a scatter of sparkles for a perfect pick. */
  burst(at, color = 0xffc400, n = 16) {
    const add = (map, o) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: new THREE.Color(o.color).multiplyScalar(o.glow ?? 1), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); s.renderOrder = 6; s.position.copy(at); s.scale.setScalar(0.001); this.group.add(s); this.bits.push({ s, t: 0, ...o }); };
    add(waveTexture(), { color, life: 0.6, grow: 2.3, glow: 1.1 }); add(waveTexture(), { color: 0xffffff, life: 0.7, grow: 3, t: -0.1, glow: 0.4 });
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + Math.random() * 0.3, v = 1.5 + Math.random() * 1.6; add(sparkTexture(), { color: i % 3 ? color : 0xffffff, glow: 2, life: 0.7 + Math.random() * 0.6, t: -Math.random() * 0.12, size: 0.07 + Math.random() * 0.12, v: new THREE.Vector3(Math.cos(a) * v, Math.sin(a) * v * 0.9 + 0.5, 0.3 + Math.random() * 0.6), spin: (Math.random() - 0.5) * 5 }); }
  }
  splash(at, n = 26, color = 0x6fcfff, up = 1.7) { this.drops.material.color.set(color); for (let i = 0; i < n && this.dp.length < 120; i++) { const a = Math.random() * 6.28, s = 0.3 + Math.random() * 0.9; this.dp.push({ p: at.clone(), v: new THREE.Vector3(Math.cos(a) * s, up * (0.5 + Math.random() * 0.8), Math.sin(a) * s), life: 1.2, k: 0.6 + Math.random() * 0.9 }); } }
  sweat(at) { this.drops.material.color.set(0x6fcfff); for (const s of [-1, 1]) this.dp.push({ p: at.clone().add(new THREE.Vector3(s * 0.17, 0.12, 0.05)), v: new THREE.Vector3(s * (0.5 + Math.random() * 0.4), 1.1 + Math.random() * 0.5, 0.2), life: 0.8, k: 1.1 }); }

  /** One muttered symbol pops out beside a head. They stay low and close, so they never reach the next man's number. */
  curse(who) {
    const n = this.said++, side = n % 2 ? 1 : -1, s = new THREE.Sprite(new THREE.SpriteMaterial({ map: curseTexture(CURSES[(n * 3 + (n >> 2)) % CURSES.length], INKS[n % INKS.length]), transparent: true, depthWrite: false, toneMapped: false }));
    s.renderOrder = 9; s.scale.setScalar(0.001); who.headWorld(s.position); s.position.x += side * 0.2; s.position.y -= 0.03; s.position.z += 0.12; this.group.add(s);
    this.curses.push({ s, t: 0, life: 0.85 + Math.random() * 0.3, size: 0.2 + Math.random() * 0.06 + who.rage * 0.05, vx: side * (0.16 + Math.random() * 0.16), vy: 0.12 + Math.random() * 0.3, tilt: side * -(0.1 + Math.random() * 0.4), seed: n });
  }

  bubble(kind, target, dy = 0.55, size = 0.5) {
    const m = new THREE.SpriteMaterial({ map: bubbleTexture(kind), transparent: true, depthWrite: false, depthTest: kind !== 'alert', toneMapped: false });
    const s = new THREE.Sprite(m); s.center.set(0.5, 0.08); s.renderOrder = 10; this.group.add(s);
    const b = { s, target, dy, size, k: 0, kind, t: Math.random() * 5, alive: true, hide: () => { b.alive = false; } }; this.bubbles.push(b); return b;
  }

  /** Cigar smoke hanging over the two urinals on one side of `x`. */
  cloud(x, dir, slot) {
    const N = 30, parts = []; const mat = () => new THREE.SpriteMaterial({ map: puffTexture(), transparent: true, depthWrite: false, color: 0x9fb58c, opacity: 0 });
    for (let i = 0; i < N; i++) { const s = new THREE.Sprite(mat()); s.material.rotation = Math.random() * 6; s.renderOrder = 5; this.group.add(s); parts.push({ s, o: i / N, y: Math.random(), z: Math.random(), r: (Math.random() - 0.5) * 0.4 }); }
    this.clouds.push({ x, dir, slot, parts, t: Math.random() * 10 });
  }

  clear() {
    for (const b of this.bubbles) { b.s.material.dispose(); b.s.removeFromParent(); }
    for (const c of this.clouds) for (const p of c.parts) { p.s.material.dispose(); p.s.removeFromParent(); }
    for (const b of this.bits) { b.s.material.dispose(); b.s.removeFromParent(); }
    for (const q of this.curses) { q.s.material.dispose(); q.s.removeFromParent(); }
    this.bubbles = []; this.clouds = []; this.bits = []; this.curses = []; this.cp = []; this.dp = [];
  }

  update(dt, time, power = 1) {
    const d = this.dummy;
    this.cp = this.cp.filter((c) => (c.life -= dt) > 0);
    this.cp.forEach((c, i) => {
      c.v.y -= 5.2 * dt; c.v.multiplyScalar(Math.exp(-1.5 * dt)); c.p.addScaledVector(c.v, dt); c.p.x += Math.sin(time * 6 + i) * 0.0035; if (c.p.y < 0.012) { c.p.y = 0.012; c.v.set(0, 0, 0); c.r.x = Math.PI / 2; c.r.z = i; } else { c.r.x += c.w * dt; c.r.y += c.w * 0.6 * dt; }
      d.position.copy(c.p); d.rotation.set(c.r.x, c.p.y <= 0.0121 ? 0 : c.r.y, c.r.z); d.scale.setScalar(Math.min(1, c.life * 3)); d.updateMatrix(); this.conf.setMatrixAt(i, d.matrix); this.conf.setColorAt(i, c.c);
    });
    this.conf.count = this.cp.length; this.conf.instanceMatrix.needsUpdate = true; if (this.conf.instanceColor) this.conf.instanceColor.needsUpdate = true;
    this.dp = this.dp.filter((c) => (c.life -= dt) > 0 && c.p.y > -0.02);
    this.dp.forEach((c, i) => { c.v.y -= 6.5 * dt; c.p.addScaledVector(c.v, dt); d.position.copy(c.p); d.rotation.set(0, 0, Math.atan2(c.v.x, -c.v.y)); d.scale.setScalar(c.k); d.updateMatrix(); this.drops.setMatrixAt(i, d.matrix); });
    this.drops.count = this.dp.length; this.drops.instanceMatrix.needsUpdate = true;
    this.bits = this.bits.filter((b) => {
      b.t += dt; const k = b.t / b.life; if (k >= 1) { b.s.material.dispose(); b.s.removeFromParent(); return false; } if (k < 0) return true;
      if (b.v) { b.v.multiplyScalar(Math.exp(-2.6 * dt)); b.v.y -= 0.9 * dt; b.s.position.addScaledVector(b.v, dt); b.s.material.rotation += b.spin * dt; b.s.scale.setScalar(Math.max(0.001, b.size * Math.sin(Math.min(1, k * 1.15 + 0.1) * Math.PI) ** 0.6 * (0.75 + 0.25 * Math.sin(b.t * 30)))); } else { b.s.scale.setScalar(b.grow * (1 - (1 - k) ** 3) + 0.001); b.s.material.opacity = (1 - k) ** 1.6; } return true;
    });
    this.curses = this.curses.filter((q) => {
      q.t += dt; const k = q.t / q.life, p = q.s.position; if (k >= 1) { q.s.material.dispose(); q.s.removeFromParent(); return false; }
      q.vx *= Math.exp(-1.8 * dt); p.x += (q.vx + Math.sin(q.t * 38 + q.seed) * 0.12) * dt; p.y += q.vy * dt; q.s.material.rotation = q.tilt + Math.sin(q.t * 24 + q.seed) * 0.12; const pop = Math.min(1, q.t * 9); q.s.scale.setScalar(Math.max(0.001, q.size * pop * (1 + 0.45 * Math.sin(pop * Math.PI)))); q.s.material.opacity = Math.min(1, (1 - k) * 3.2); return true;
    });
    const v = new THREE.Vector3();
    this.bubbles = this.bubbles.filter((b) => {
      b.t += dt; b.vk = (b.vk ?? 0) + (((b.alive ? 1 : 0) - b.k) * 320 - (b.vk ?? 0) * 20) * Math.min(dt, 0.03); b.k = Math.max(0, b.k + b.vk * Math.min(dt, 0.03)); if (!b.alive && b.k < 0.03) { b.s.material.dispose(); b.s.removeFromParent(); return false; }
      b.target.headWorld(v); const wob = b.kind === 'alert' ? 1 + Math.abs(Math.sin(b.t * 7)) * 0.12 : 1;
      b.s.position.set(v.x, v.y + b.dy - 0.28 + Math.sin(b.t * 3) * 0.018, v.z + 0.05); b.s.scale.set(b.size * b.k * wob, b.size * 0.833 * b.k * wob, 1); b.s.material.rotation = 0; return true;
    });
    for (const c of this.clouds) {
      c.t += dt;
      for (const p of c.parts) {
        const q = (c.t * 0.085 + p.o) % 1, reach = c.slot * 2.35;
        p.s.position.set(c.x + c.dir * (0.28 + q * reach), 1.0 + (p.y - 0.4) * 0.95 * Math.min(1, q * 2.6 + 0.1) + Math.sin(c.t + p.o * 20) * 0.05, 0.35 + p.z * 0.75); p.s.scale.setScalar(0.3 + Math.min(1, q * 2.4) * 0.85); p.s.material.rotation += p.r * dt;
        p.s.material.opacity = Math.min(1, q * 7) * Math.min(1, (1 - q) * 4) * 0.62; p.s.material.color.setRGB(0.5 * power + 0.02, 0.62 * power + 0.025, 0.4 * power + 0.02);
      }
    }
    const a = this.dust.geometry.attributes.position; for (let i = 0; i < a.count; i++) { a.setY(i, (a.getY(i) + dt * 0.03 + 3.1) % 3.1); a.setX(i, a.getX(i) + Math.sin(time * 0.4 + i) * dt * 0.04); } a.needsUpdate = true; this.dust.material.opacity = 0.35 * power;
  }
}
