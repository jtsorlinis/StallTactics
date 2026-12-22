// Builds one round's room from a venue and a puzzle.
import * as THREE from 'three';
import { VENUES, spread } from './venues.js';
import { makeEnvironment } from './lights.js';
import { buildUrinal, buildDivider } from './urinal.js';
import { box, cyl, ball, plane, plateMaterial, numberPlate, std, glow, drawMan, footprints, ringTexture, poolTexture, spillTexture, disposeTree, signTexture, FONT } from './kit.js';
import { canvasTexture, bakeSome, bakeNone } from '../core/textures.js';
import { meshSDF, cached, box as sBox } from '../core/sdf.js';
import { damp } from '../core/tween.js';

export const SLOT = 0.96;
// Number plates: size, growth on hover, and the gap they need from the wall rail (0.045 tall) at full size.
const PLATE = 0.19, PLATE_GROW = 1.35, PLATE_CLEAR = (PLATE * PLATE_GROW) / 2 + 0.0225 + 0.012;
const H = 3.25, DEPTH = 46, DOOR_W = 1.0, DOOR_H = 2.12;

/** A venue's surfaces are baked once and kept until another venue replaces them. */
export class VenueCache {
  constructor(engine) { this.engine = engine; this.name = this.next = null; }
  begin(name) { bakeNone(); return (this.next = { name, s: VENUES[name].surfaces() }); }
  /** Makes a start on a venue in the gaps between frames, so that getting there isn't a wait in the dark. `load` does whatever is left. */
  prepare(name) {
    if (this.name === name || this.next?.name === name) return;
    const next = this.begin(name), more = () => { if (this.next === next && bakeSome(8)) setTimeout(more, 8); }; setTimeout(more, 900);
  }
  load(name) {
    if (this.name === name) return this.current;
    if (this.current) {
      for (const m of Object.values(this.current.s)) if (m?.isMaterial) { m.userData.maps?.forEach((t) => t.dispose()); m.dispose(); }
      this.current.envRT.dispose();
    }
    const v = VENUES[name], { s } = this.next?.name === name ? this.next : this.begin(name); this.next = null; bakeSome();
    this.engine.reflective(s.floor, name === 'casino' || name === 'airport' || name === 'express' ? { strength: 0.85, base: 0.12, blur: 2.2 } : name === 'stadium' ? { strength: 0.8, base: 0.06, blur: 3.4 } : { strength: 0.75, base: 0.08, blur: 3 });
    s.floor.envMapIntensity = 0.35;
    Object.assign(s, { model: v.model, flush: v.flush, black: std(0x0d0f12, 0.25), led: glow(0xff3020, 3) });
    s.puddle = this.engine.reflective(new THREE.MeshStandardMaterial({ color: 0xe8c93a, roughness: 0.03, transparent: true, opacity: 0.66, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), { strength: 1.0, base: 0.3, blur: 0.6, spread: 0.001, distort: 0.05, power: 3 });
    for (const m of Object.values(s)) if (m?.isMaterial) m.userData.shared = true;
    this.name = name;
    this.current = { v, s, envRT: makeEnvironment(this.engine.pmrem, v.env) };
    return this.current;
  }
  /** What shiny things reflect is drawn on the graphics card and kept only there, so it has to be drawn again if the card has been taken away. */
  relight() { const c = this.current; if (c) { c.envRT = makeEnvironment(this.engine.pmrem, c.v.env); this.engine.scene.environment = c.envRT.texture; } }
}

const puddleGeometry = (seed) => cached(`puddle${seed}`, () => {
  const shape = new THREE.Shape(), n = 40;
  const pts = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const r = 0.36 + 0.06 * Math.sin(a * 3 + seed) + 0.045 * Math.sin(a * 5 + seed * 2.3) + 0.02 * Math.sin(a * 8 + seed);
    return new THREE.Vector2(Math.cos(a) * r * 1.12, Math.sin(a) * r * 1.2);
  });
  shape.setFromPoints(pts);
  return new THREE.ShapeGeometry(shape, 24);
});

const wetFloorTexture = () => signTexture('wet', 256, 384, (c, w, h) => {
  c.fillStyle = '#ffc400'; c.fillRect(0, 0, w, h);
  c.fillStyle = '#15181d'; c.textAlign = 'center'; c.font = `900 50px ${FONT}`; c.fillText('CAUTION', w / 2, 66); c.fillText('WET', w / 2, h - 34);
  c.save(); c.translate(w / 2 + 8, h / 2 + 14); c.rotate(0.62); drawMan(c, 0, 0, 178, '#15181d'); c.restore();
  c.fillRect(44, h - 96, w - 88, 8);
});

export function buildStage(engine, rig, venues, venueName, puzzle) {
  const { v, s, envRT } = venues.load(venueName), mood = v.mood?.(puzzle.carriage ?? 0) ?? null;
  const g = new THREE.Group();
  const n = puzzle.n, row = n * SLOT, dir = puzzle.doorSide === 'left' ? -1 : 1;
  const doorX = dir * (row / 2 + 1.0);
  const doorWall = doorX + dir * 0.95, farWall = -dir * (row / 2 + 1.55);
  const left = Math.min(doorWall, farWall), right = Math.max(doorWall, farWall), width = right - left, cx = (left + right) / 2;

  const tickers = [], powered = [], hiddenFromMirror = [];
  const ctx = {
    left, right, H, s, dir, row, rig, mood,
    mid: (t) => t * row,
    far: (t) => -dir * (row / 2 + 0.28 + (1 - t) * 1.0),
    tick: (f) => tickers.push(f),
    onPower: (f) => powered.push(f),
    emit: (m, flicker) => {
      m.userData.base ??= m.emissiveIntensity !== undefined && m.emissiveMap ? { e: m.emissiveIntensity } : m.emissive ? { e: m.emissiveIntensity } : { c: m.color.clone() };
      const b = m.userData.base;
      const set = (p) => { if (b.c) m.color.copy(b.c).multiplyScalar(p); else m.emissiveIntensity = b.e * p; };
      let f = 1, p = 1;
      powered.push((x) => { p = x; set(p * f); });
      if (flicker) tickers.push((_, t) => { const z = Math.sin(t * 2.1) + Math.sin(t * 5.3) * 0.6; f = z > 1.18 ? (Math.sin(t * 70) > 0 ? 0.25 : 0.9) : 1; set(p * f); });
    },
    emitMesh: (mesh, flicker) => { mesh.receiveShadow = false; ctx.emit(mesh.material, flicker); return mesh; },
    noReflect: (o) => { hiddenFromMirror.push(o); engine.noReflect.add(o); },
    noShadow: (o) => { o.receiveShadow = o.castShadow = false; },
  };

  // ---- shell
  const wall = (mat, y0, y1) => {
    const sh = new THREE.Shape(); const hole = y0 < DOOR_H;
    const a = doorX - DOOR_W / 2, b = doorX + DOOR_W / 2, top = Math.min(y1, DOOR_H);
    if (!hole) { sh.moveTo(left, y0); sh.lineTo(right, y0); sh.lineTo(right, y1); sh.lineTo(left, y1); } else {
      sh.moveTo(left, y0); sh.lineTo(a, y0); sh.lineTo(a, top);
      if (y1 > DOOR_H) { sh.lineTo(b, top); sh.lineTo(b, y0); sh.lineTo(right, y0); sh.lineTo(right, y1); sh.lineTo(left, y1); } else {
        sh.lineTo(left, top); const s2 = new THREE.Shape([[b, y0], [right, y0], [right, top], [b, top]].map((p) => new THREE.Vector2(...p)));
        const m2 = new THREE.Mesh(new THREE.ShapeGeometry(s2), mat); m2.receiveShadow = true; g.add(m2);
      }
    }
    const m = new THREE.Mesh(new THREE.ShapeGeometry(sh), mat); m.receiveShadow = true; g.add(m);
  };
  wall(s.low, 0, v.split); wall(s.high, v.split, H);
  for (const [x, ry] of [[left, Math.PI / 2], [right, -Math.PI / 2]]) for (const [mat, y0, y1] of [[s.low, 0, v.split], [s.high, v.split, H]]) {
    const geo = new THREE.PlaneGeometry(DEPTH, y1 - y0); const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * DEPTH, y0 + uv.getY(i) * (y1 - y0));
    const m = new THREE.Mesh(geo, mat); m.position.set(x, (y0 + y1) / 2, DEPTH / 2); m.rotation.y = ry; m.receiveShadow = true; g.add(m);
  }
  const flat = (mat, y, up) => {
    const geo = new THREE.PlaneGeometry(width, DEPTH); const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, left + uv.getX(i) * width, uv.getY(i) * DEPTH);
    const m = new THREE.Mesh(geo, mat); m.rotation.x = up ? -Math.PI / 2 : Math.PI / 2; m.position.set(cx, y, DEPTH / 2); m.receiveShadow = up; g.add(m); return m;
  };
  ctx.noReflect(flat(s.floor, 0, true)); flat(s.ceil, H, false); ctx.emit(s.ceil);
  const seg = (y, h, d) => { const a = doorX - DOOR_W / 2 - 0.09, b = doorX + DOOR_W / 2 + 0.09; for (const [p, q] of [[left, a], [b, right]]) if (q - p > 0.02) box(g, s.trim, q - p, h, d, (p + q) / 2, y, d / 2, { r: 0.006 }); };
  seg(0.055, 0.11, 0.025); if (v.split < DOOR_H) seg(v.split, 0.045, 0.035); else box(g, s.trim, width, 0.045, 0.035, cx, v.split, 0.0175, { r: 0.006 });
  for (const [x, o] of [[left, 1], [right, -1]]) { box(g, s.trim, 0.025, 0.11, DEPTH, x + o * 0.0125, 0.055, DEPTH / 2, { r: 0.004, cast: false }); box(g, s.trim, 0.035, 0.045, DEPTH, x + o * 0.0175, v.split, DEPTH / 2, { r: 0.004, cast: false }); }

  // ---- door
  const leaf = new THREE.Group(); leaf.position.set(doorX + dir * (DOOR_W / 2 - 0.02), 0, -0.03); g.add(leaf);
  const lx = -dir * (DOOR_W / 2 - 0.02);
  box(leaf, s.door, DOOR_W - 0.05, DOOR_H - 0.03, 0.05, lx, DOOR_H / 2, 0, { r: 0.008 });
  box(leaf, s.chrome, DOOR_W - 0.14, 0.2, 0.008, lx, 0.16, 0.028, { r: 0.003 });
  box(leaf, s.chrome, 0.09, 0.3, 0.01, lx - dir * 0.36, 1.06, 0.028, { r: 0.004 });
  const manTex = signTexture(`door${venueName}`, 256, 256, (c, w) => { c.fillStyle = v.sign.bg; c.beginPath(); c.roundRect(6, 6, w - 12, w - 12, 34); c.fill(); c.strokeStyle = v.sign.fg; c.lineWidth = 7; c.beginPath(); c.roundRect(20, 20, w - 40, w - 40, 24); c.stroke(); drawMan(c, w / 2, w / 2, 176, v.sign.fg); });
  plane(leaf, plateMaterial(manTex), 0.34, 0.34, lx, 1.56, 0.0285);
  for (const x of [-1, 1]) box(g, s.frame, 0.09, DOOR_H + 0.09, 0.16, doorX + x * (DOOR_W / 2 + 0.045), (DOOR_H + 0.09) / 2, 0, { r: 0.01 });
  box(g, s.frame, DOOR_W + 0.18, 0.09, 0.16, doorX, DOOR_H + 0.045, 0, { r: 0.01 });
  const hall = new THREE.Mesh(new THREE.BoxGeometry(DOOR_W + 0.6, DOOR_H + 0.1, 2.4), new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms: { c: { value: new THREE.Color(v.hall) } },
    vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 p; uniform vec3 c; void main(){ float k = 0.55 + 0.7 * smoothstep(-1.2, 1.2, p.y) - 0.25 * smoothstep(0.2, -1.2, p.z); gl_FragColor = vec4(c * k, 1.0); }',
  }));
  hall.position.set(doorX, DOOR_H / 2 + 0.03, -1.24); g.add(hall);
  const exitTex = signTexture('exit', 384, 160, (c, w, h) => { c.fillStyle = '#0a8f4e'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = `900 104px ${FONT}`; c.textBaseline = 'middle'; c.textAlign = 'center'; c.fillText('EXIT', w / 2, h / 2 + 8); });
  const exitMat = new THREE.MeshBasicMaterial({ map: exitTex, color: new THREE.Color(1.5, 1.5, 1.5) });
  box(g, std(0x20262b, 0.5), 0.56, 0.25, 0.07, doorX, 2.44, 0.05, { r: 0.015 }); plane(g, exitMat, 0.52, 0.215, doorX, 2.44, 0.0865);

  const spill = plane(g, new THREE.MeshBasicMaterial({ map: spillTexture(), color: new THREE.Color(v.hall).multiplyScalar(0.85), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -1 }), 2.4, 2.9, doorX, 0.004, 1.45);
  spill.rotation.x = -Math.PI / 2; spill.receiveShadow = false; ctx.noReflect(spill);

  // ---- the row
  const slots = puzzle.slots.map((slot, i) => {
    const x = (i - (n - 1) / 2) * SLOT;
    const u = buildUrinal(s, slot); u.position.x = x; g.add(u);
    let plateY = slot.junior ? 1.66 : 1.82;
    if (Math.abs(plateY - v.split) < PLATE_CLEAR) plateY = v.split + PLATE_CLEAR; // never behind the wall rail
    const plate = plane(g, plateMaterial(numberPlate(i + 1, v.sign)), PLATE, PLATE, x, plateY, 0.012);
    const feet = plane(g, new THREE.MeshBasicMaterial({ map: footprints(), transparent: true, opacity: 0, depthWrite: false, color: v.accent, polygonOffset: true, polygonOffsetFactor: -4 }), 0.44, 0.44, x, 0.008, 0.8);
    const ring = plane(g, new THREE.MeshBasicMaterial({ map: ringTexture(), transparent: true, opacity: 0, depthWrite: false, color: v.accent, polygonOffset: true, polygonOffsetFactor: -3 }), 0.82, 0.82, x, 0.007, 0.8);
    const heat = plane(g, new THREE.MeshBasicMaterial({ map: poolTexture(), transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), SLOT * 0.97, 2.1, x, 0.006, 1.1);
    for (const f of [feet, ring, heat]) { f.rotation.x = -Math.PI / 2; f.receiveShadow = false; ctx.noReflect(f); }
    if (slot.puddle) {
      const p = new THREE.Mesh(puddleGeometry(1 + (i % 3)), s.puddle); p.rotation.x = -Math.PI / 2; p.position.set(x, 0.005, 0.66); p.receiveShadow = true; g.add(p); ctx.noReflect(p);
      const a = new THREE.Group(); const wm = std(0xffffff, 0.45, 0, { map: wetFloorTexture() }), ym = std(0xffc400, 0.45);
      for (const k of [-1, 1]) { const b = new THREE.Group(); box(b, ym, 0.25, 0.42, 0.014, 0, -0.21, 0, { r: 0.006 }); if (k > 0) plane(b, wm, 0.22, 0.34, 0, -0.2, 0.0085); b.position.y = 0.41; b.rotation.x = -k * 0.24; a.add(b); }
      a.position.set(x + SLOT * 0.3, 0, 1.16); a.rotation.y = -0.25; g.add(a);
    }
    return { i, x, group: u, plate, feet, ring, heat, heatK: 0, heatT: 0, heatWait: 0, wash: u.userData.wash, lever: u.userData.lever, washT: 9, hover: 0, targetHover: 0, available: true };
  });
  puzzle.dividers.forEach((on, i) => {
    if (!on) return;
    const x = (i + 1 - n / 2) * SLOT;
    const d = buildDivider(s.divider, s.dividerRail, { solid: v.divider !== 'holo' }); d.position.x = x; g.add(d);
  });

  v.dress(g, ctx);
  engine.scene.add(g);
  engine.scene.environment = envRT.texture;
  engine.scene.background = new THREE.Color(0x05070b);
  rig.configure(mood ? v.lightFor(mood) : v.light, { left, right, down: v.light.down && spread(left, right, v.light.down.every) });
  const f = engine.fx, gr = v.grade;
  f.uSat.value = gr.sat; f.uContrast.value = gr.contrast; f.uVignette.value = gr.vignette; engine.renderer.toneMappingExposure = gr.expose; f.uShadow.value.setHex(gr.shadow, THREE.LinearSRGBColorSpace); f.uHigh.value.setHex(gr.high, THREE.LinearSRGBColorSpace);

  let doorOpen = 0, doorV = 0, doorTarget = 0, time = 0;
  const ray = new THREE.Raycaster(), hit = new THREE.Vector3();
  const wallPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.42), floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  return {
    group: g, venue: v, venueName, mood, puzzle, slots, n, left, right, cx, dir, doorX, width, row,
    frameLeft: Math.min(doorX + dir * 0.75, farWall + dir * 0.55), frameRight: Math.max(doorX + dir * 0.75, farWall + dir * 0.55),
    rowLeft: Math.min(doorX + dir * 0.42, -dir * (row / 2 + 0.3)), rowRight: Math.max(doorX + dir * 0.42, -dir * (row / 2 + 0.3)), // no more than an upright screen needs
    doorIn: new THREE.Vector3(doorX, 0, -1.5), doorOut: new THREE.Vector3(doorX, 0, 0.9),
    standAt: (i) => new THREE.Vector3(slots[i].x, 0, puzzle.slots[i].junior ? 0.72 : 0.79),
    openDoor(open) { doorTarget = open ? 1 : 0; },
    setPower(p) { rig.setPower(p); powered.forEach((fn) => fn(p)); },
    setHover(i, strength = 1) { slots.forEach((q) => { q.targetHover = q.i === i ? strength : 0; }); },
    /** Colours the floor by awkwardness; `null` clears it. */
    setHeat(list, from = 0) { slots.forEach((q) => { const c = list?.[q.i]; q.heatT = c ? 1 : 0; q.heatWait = c ? Math.abs(q.i - from) * 0.06 : 0; if (c) q.heat.material.color.set(c); }); },
    flush(i) { const q = slots[i]; if (q?.wash) q.washT = 0; },
    /** Which slot is under a pointer given in normalised device coordinates? */
    pick(ndc, camera) {
      ray.setFromCamera(ndc, camera);
      let p = ray.ray.intersectPlane(wallPlane, hit);
      if (p && p.y < 0) { p = ray.ray.intersectPlane(floorPlane, hit); if (p && p.z > 2.3) p = null; }
      if (!p || p.y > 2.35) return -1;
      const i = Math.floor(p.x / SLOT + n / 2);
      return i >= 0 && i < n ? i : -1;
    },
    update(dt) {
      time += dt;
      // hung on a spring: it swings a touch past open, and knocks against its frame on the way back
      for (let left = Math.min(dt, 0.1); left > 1e-5; left -= 0.016) { const h = Math.min(left, 0.016); doorV += ((doorTarget - doorOpen) * 62 - doorV * 8.6) * h; doorOpen += doorV * h; if (doorOpen < 0) { doorOpen = 0; doorV *= -0.35; } }
      leaf.rotation.y = -dir * doorOpen * 1.6; spill.material.opacity = Math.min(1, doorOpen) * 0.8;
      for (const q of slots) {
        q.hover = damp(q.hover, q.targetHover, 16, dt);
        const pulse = 0.85 + 0.15 * Math.sin(time * 7);
        q.feet.material.opacity = (q.available && this.showFeet ? 0.2 * Math.max(0, rig.power * 1.4 - 0.4) : 0) + q.hover * 0.95;
        q.ring.material.opacity = q.hover * pulse;
        q.ring.scale.setScalar(1.12 - q.hover * 0.12);
        q.plate.scale.setScalar(1 + q.hover * (PLATE_GROW - 1));
        if ((q.heatWait -= dt) <= 0) q.heatK = damp(q.heatK, q.heatT, 8, dt); q.heat.material.opacity = q.heatK * 0.9;
        if (q.washT < 3) {
          q.washT += dt; const w = q.washT; q.wash.visible = w > 0.18 && w < 2.5; q.wash.material.uniforms.k.value = Math.max(0, w - 0.18) / 2.3; q.wash.material.uniforms.t.value = w; q.wash.material.uniforms.lit.value = 0.15 + 0.85 * rig.power;
          if (q.lever) q.lever.rotation.z = -1.35 - 0.5 * Math.max(0, Math.sin(Math.min(1, w / 0.5) * Math.PI));
        }
      }
      tickers.forEach((fn) => fn(dt, time));
    },
    showFeet: false,
    dispose() {
      engine.scene.remove(g);
      hiddenFromMirror.forEach((o) => engine.noReflect.delete(o));
      disposeTree(g);
    },
  };
}
