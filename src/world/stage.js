// Builds one round's room from a venue and a puzzle.
import * as THREE from 'three';
import { VENUES, spread } from './venues.js';
import { makeEnvironment } from './lights.js';
import { buildUrinal } from './urinal.js';
import { buildPuddle, puddleMaterials } from './puddle.js';
import { buildDoor, buildDivider, brushed, dado, drain, fit, skirting } from './fittings.js';
import { box, plane, plateMaterial, numberPlate, std, glow, drawMan, footprints, ringTexture, glowTexture, poolTexture, spillTexture, disposeTree, drop, signTexture, slabs, FONT, ADD } from './kit.js';
import { leak } from './neon.js';
import { bakeSome, bakeNone } from '../core/textures.js';
import { damp } from '../core/tween.js';

export const SLOT = 0.96;
// Number plates: size, growth on hover, and the gap they need from the wall rail (0.045 tall) at full size.
const PLATE = 0.19, PLATE_GROW = 1.35, PLATE_BIG = 1.5, PLATE_NUDGE = 1.12;
/** How far a number plate reaches from its middle at its biggest. On an upright phone, which shows the row small, they're half as big again, and grow less when they're picked. */
const plateReach = (big) => (PLATE * Math.max(PLATE_GROW, big * PLATE_NUDGE)) / 2;
/** How high one hangs. It is never behind the wall rail. */
const plateHeight = (junior, split, big) => { const y = junior ? 1.66 : 1.82, clear = plateReach(big) + 0.0225 + 0.012; return y < split - 0.1 ? Math.min(y, split - clear) : Math.max(y, split + clear); };
const H = 3.25, DEPTH = 46, DOOR_W = 1.0, DOOR_H = 2.12;

/** A venue's surfaces are baked once and kept until another venue replaces them. */
export class VenueCache {
  constructor(engine) { this.engine = engine; this.name = this.next = null; }
  begin(name) { if (this.painting) this.name = null; this.painting = false; bakeNone(); return (this.next = { name, s: VENUES[name].surfaces() }); } // if the one we're in wasn't finished, it no longer will be, so it doesn't count as made
  /** Makes a start on a venue in the gaps between frames, so that getting there isn't a wait in the dark. */
  prepare(name) {
    if (this.name === name || this.next?.name === name) return;
    const next = this.begin(name), more = () => { if (this.next === next && bakeSome(8)) setTimeout(more, 8); }; setTimeout(more, 900);
  }
  /** Gets on with a venue's surfaces for a moment, and says whether they're done. */
  bake(name) { if (this.name === name) return true; if (this.next?.name !== name) this.begin(name); return !bakeSome(40); }
  /** Whatever of the one we're in isn't painted yet has to be before it's drawn: does some of it, for about so many milliseconds, and says whether any is left. */
  paint(ms) { return (this.painting = this.painting && bakeSome(ms)); }
  load(name) {
    if (this.name === name) return this.current;
    if (this.current) {
      for (const m of Object.values(this.current.s)) if (m?.isMaterial) { m.userData.maps?.forEach((t) => t.dispose()); drop(m); }
      this.current.envRT.dispose();
    }
    const v = VENUES[name], { s } = this.next?.name === name ? this.next : this.begin(name); this.next = null; this.painting = true;
    const shine = name === 'casino' || name === 'airport' || name === 'express' ? { strength: 0.85, base: 0.12 } : name === 'stadium' ? { strength: 0.85, base: 0.06, haze: 0.3 } : name === 'orbital' ? { strength: 0.9, base: 0.08, haze: 0.22 } : { strength: 0.8, base: 0.08, haze: 0.45 };
    this.engine.reflective(s.floor, { ...shine, walk: { office: [2, 0.4, 0.16, 0.5], bar: [1.5, 0.45, 0.5, 0.9], airport: [2, 0.4, 0.14, 0.35], stadium: [2, 0.2, 0.3, 0.5], casino: [1.7, 0.3, 0.42, 0.3], orbital: [2, 0.2, 0.3, 0.2] }[name] ?? [2, 0.3, 0.25, 0.5] });
    s.floor.envMapIntensity = 0.35;
    Object.assign(s, { model: v.model, flush: v.flush, black: std(0x0d0f12, 0.25), led: glow(0xff3020, 3), doorMetal: brushed(v.metal) });
    Object.assign(s, puddleMaterials(this.engine));
    for (const m of Object.values(s)) if (m?.isMaterial) m.userData.shared = true;
    this.name = name;
    this.current = { v, s, envRT: makeEnvironment(this.engine.pmrem, v.env) };
    return this.current;
  }
  /** What shiny things reflect is drawn on the graphics card and kept only there, so it has to be drawn again if the card has been taken away. */
  relight() { const c = this.current; if (c) { c.envRT = makeEnvironment(this.engine.pmrem, c.v.env); this.engine.scene.environment = c.envRT.texture; } }
}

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
  const runs = [[left, doorX - DOOR_W / 2 - 0.09], [doorX + DOOR_W / 2 + 0.09, right]].filter(([a, b]) => b - a > 0.02); // the foot of the wall, either side of the door's frame
  const ctx = {
    left, right, H, s, dir, row, rig, mood, runs, split: v.split, quiet: puzzle.quiet, // there's something to read in front of the left half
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
      // A tube on its way out: steady for a while, then it drops out two or three times and struggles back, never so fast that it's a strobe. A function given for `flicker` hears how bright it is.
      if (flicker) { let wait = 2 + Math.random() * 5, drops = 0, dark = 0; tickers.push((dt) => {
        wait -= dt; dark -= dt; if (wait < 0) { drops ||= 2 + Math.floor(Math.random() * 2); dark = 0.06 + Math.random() * 0.1; wait = --drops ? 0.4 + Math.random() * 0.5 : 5 + Math.random() * 7; }
        f = dark > 0 ? 0.2 : Math.min(1, f + dt * 4.5); set(p * f); if (flicker !== true) flicker(f);
      }); }
    },
    emitMesh: (mesh, flicker) => { mesh.receiveShadow = false; ctx.emit(mesh.material, flicker); return mesh; },
    noReflect: (o) => { hiddenFromMirror.push(o); engine.noReflect.add(o); },
    noShadow: (o) => { o.receiveShadow = o.castShadow = false; },
  };

  // ---- shell
  const wall = (mat, y0, y1) => {
    const sh = new THREE.Shape(); const hole = y0 < DOOR_H;
    const a = doorX - DOOR_W / 2, b = doorX + DOOR_W / 2, top = Math.min(y1, DOOR_H), { slab } = mat.userData;
    if (slab && hole && y1 <= DOOR_H) { // slab by slab, to either side of the door
      const geo = new THREE.BufferGeometry(), P = [], N = [], U = [], I = []; for (const r of [[left, y0, a, y1], [b, y0, right, y1]]) for (const [xa, ya, xb, yb, dx, dy] of slabs(r, slab)) { const n = P.length / 3; for (const y of [ya, yb]) for (const x of [xa, xb]) { P.push(x, y, 0); N.push(0, 0, 1); U.push(x + dx, y + dy); } I.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); }
      for (const [k, v, n] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2]]) geo.setAttribute(k, new THREE.Float32BufferAttribute(v, n)); geo.setIndex(I); const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; g.add(m); return;
    }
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
  const beside = (make, y) => { for (const [p, q] of runs) fit(g, make(q - p), make === skirting ? s.skirt ?? s.trim : s.trim, (p + q) / 2, y, 0); };
  beside(skirting, 0); if (v.split < DOOR_H) beside(dado, v.split); else fit(g, dado(width), s.trim, cx, v.split, 0);
  for (const [x, o] of [[left, 1], [right, -1]]) for (const [make, y] of [[skirting, 0], [dado, v.split]]) fit(g, make(DEPTH), y ? s.trim : s.skirt ?? s.trim, x, y, DEPTH / 2, { cast: false }).rotation.y = o * Math.PI / 2;

  // ---- door
  const manTex = signTexture(`door${venueName}`, 256, 256, (c, w) => { c.fillStyle = v.sign.bg; c.beginPath(); c.roundRect(6, 6, w - 12, w - 12, 34); c.fill(); c.strokeStyle = v.sign.fg; c.lineWidth = 7; c.beginPath(); c.roundRect(20, 20, w - 40, w - 40, 24); c.stroke(); drawMan(c, w / 2, w / 2, 176, v.sign.fg); });
  const door = buildDoor(g, doorX, dir, s, { style: v.doorStyle, sign: plateMaterial(manTex), beyond: v.hall });
  const hall = new THREE.Mesh(new THREE.BoxGeometry(DOOR_W + 0.6, DOOR_H + 0.1, 2.4), new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms: { c: { value: new THREE.Color(v.hall) } },
    vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 p; uniform vec3 c; void main(){ float k = 0.55 + 0.7 * smoothstep(-1.2, 1.2, p.y) - 0.25 * smoothstep(0.2, -1.2, p.z); gl_FragColor = vec4(c * k, 1.0); }',
  }));
  hall.position.set(doorX, DOOR_H / 2 + 0.03, -1.24); g.add(hall);
  // The way out: a box of light with a printed face. It is brightest across the middle, where its tube is.
  const exitTex = signTexture('exit', 384, 160, (c, w, h) => {
    c.fillStyle = '#0a9a52'; c.fillRect(0, 0, w, h); const tube = c.createLinearGradient(0, 0, 0, h); tube.addColorStop(0, 'rgba(0,30,14,.5)'); tube.addColorStop(0.5, 'rgba(120,255,176,.24)'); tube.addColorStop(1, 'rgba(0,30,14,.55)'); c.fillStyle = tube; c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff'; c.font = `900 104px ${FONT}`; c.textBaseline = 'middle'; c.textAlign = 'center'; c.fillText('EXIT', w / 2, h / 2 + 8);
  });
  const exitMat = new THREE.MeshBasicMaterial({ map: exitTex, color: new THREE.Color(1.75, 1.9, 1.75) });
  box(g, std(0x20262b, 0.5), 0.56, 0.25, 0.05, doorX, 2.44, 0.06, { r: 0.015 }); plane(g, exitMat, 0.52, 0.215, doorX, 2.44, 0.0865); leak(g, ctx, 'exit', doorX, 2.44, 0.56, 0.25, 0x18e078, 0.05, { reach: 0.34, down: 0.2, lit: { color: new THREE.Color(1, 1, 1) } }); // and it stays on when the lights go

  const spill = plane(g, new THREE.MeshBasicMaterial({ map: spillTexture(), color: new THREE.Color(v.hall).multiplyScalar(0.85), opacity: 0, ...ADD, polygonOffset: true, polygonOffsetFactor: -1 }), 2.4, 2.9, doorX, 0.004, 1.45);
  spill.rotation.x = -Math.PI / 2; spill.receiveShadow = false; ctx.noReflect(spill);

  // ---- the row
  const bigPlates = () => (engine.camera.aspect < 0.85 ? PLATE_BIG : 1);
  const lit = new THREE.Color(v.accent).multiplyScalar(1.45), slots = puzzle.slots.map((slot, i) => {
    const x = (i - (n - 1) / 2) * SLOT;
    const u = buildUrinal(s, slot); u.position.x = x; g.add(u);
    const plate = plane(g, plateMaterial(numberPlate(i + 1, v.sign)), PLATE, PLATE, x, plateHeight(slot.junior, v.split, bigPlates()), 0.012);
    const feet = plane(g, new THREE.MeshBasicMaterial({ map: footprints(), transparent: true, opacity: 0, depthWrite: false, color: lit, polygonOffset: true, polygonOffsetFactor: -4 }), 0.44, 0.66, x, 0.008, 0.84);
    const ring = plane(g, new THREE.MeshBasicMaterial({ map: ringTexture(), transparent: true, opacity: 0, depthWrite: false, color: lit, polygonOffset: true, polygonOffsetFactor: -3 }), 0.84, 1.05, x, 0.007, 0.84); // drawn long, as markings on a road are, to look right from low down
    const halo = plane(g, new THREE.MeshBasicMaterial({ map: glowTexture(), color: v.accent, opacity: 0, ...ADD }), 1.5, 2.3, x, slot.junior ? 0.85 : 1.02, 0.014); // the light that comes up behind it
    const heat = plane(g, new THREE.MeshBasicMaterial({ map: poolTexture(), transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), SLOT * 0.97, 2.1, x, 0.006, 1.1);
    halo.visible = false; ctx.noReflect(halo); for (const f of [feet, ring, heat]) { f.rotation.x = -Math.PI / 2; f.receiveShadow = false; ctx.noReflect(f); }
    if (slot.puddle) {
      const p = buildPuddle(s, i); p.position.set(x, 0.005, 0.7); g.add(p); ctx.noReflect(p);
      const a = new THREE.Group(); const wm = std(0xffffff, 0.45, 0, { map: wetFloorTexture() }), ym = std(0xffc400, 0.45);
      for (const k of [-1, 1]) { const b = new THREE.Group(); box(b, ym, 0.25, 0.42, 0.014, 0, -0.21, 0, { r: 0.006 }); if (k > 0) plane(b, wm, 0.22, 0.34, 0, -0.2, 0.0085); b.position.y = 0.41; b.rotation.x = -k * 0.24; a.add(b); }
      a.position.set(x + SLOT * 0.3, 0, 1.16); a.rotation.y = -0.25; g.add(a);
    }
    return { i, x, group: u, plate, feet, ring, halo, wet: !!slot.puddle, junior: slot.junior, heat, heatK: 0, heatT: 0, heatWait: 0, wash: u.userData.wash, lever: u.userData.lever, washT: 9, hover: 0, targetHover: 0, available: true };
  });
  puzzle.dividers.forEach((on, i) => {
    if (!on) return;
    const x = (i + 1 - n / 2) * SLOT;
    const d = buildDivider(s.divider, s.dividerRail, { solid: v.divider !== 'holo', metal: s.chrome, glowing: s.dividerRail.isMeshBasicMaterial, channel: s.dividerChannel }); d.position.x = x; g.add(d);
  });

  const dry = Array.from({ length: n - 1 }, (_, i) => i + 1).filter((i) => !puzzle.slots[i - 1].puddle && !puzzle.slots[i].puddle).sort((a, b) => Math.abs(a - n / 2) - Math.abs(b - n / 2))[0]; // a drain by the middle of the row, clear of any puddle
  if (dry !== undefined && v.drain !== false) ctx.noReflect(drain(g, s.doorMetal, (dry - n / 2) * SLOT, 1.62));

  v.dress(g, ctx);
  engine.scene.add(g);
  engine.scene.environment = envRT.texture;
  engine.scene.background = new THREE.Color(0x05070b);
  rig.configure(mood ? v.lightFor(mood) : v.light, { left, right, row, down: v.light.down && spread(left, right, v.light.down.every) });
  const f = engine.fx, gr = v.grade;
  f.uSat.value = gr.sat; f.uContrast.value = gr.contrast; f.uVignette.value = gr.vignette; engine.renderer.toneMappingExposure = gr.expose; engine.bloom.strength = gr.bloom ?? 0.24; f.uShadow.value.setHex(gr.shadow, THREE.LinearSRGBColorSpace); f.uHigh.value.setHex(gr.high, THREE.LinearSRGBColorSpace);

  let doorOpen = 0, doorV = 0, doorTarget = 0, time = 0, hung = bigPlates();
  const ray = new THREE.Raycaster(), hit = new THREE.Vector3();
  const wallPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.42), floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  return {
    group: g, venue: v, venueName, mood, puzzle, slots, n, left, right, cx, dir, doorX, width, row,
    frameLeft: Math.min(doorX + dir * 0.75, farWall + dir * 0.55), frameRight: Math.max(doorX + dir * 0.75, farWall + dir * 0.55),
    rowLeft: Math.min(doorX + dir * 0.54, -dir * (row / 2 + 0.24)), rowRight: Math.max(doorX + dir * 0.54, -dir * (row / 2 + 0.24)), // no more than an upright screen needs
    doorIn: new THREE.Vector3(doorX, 0, -1.5), doorOut: new THREE.Vector3(doorX, 0, 0.9),
    standAt: (i) => new THREE.Vector3(slots[i].x, 0, puzzle.slots[i].junior ? 0.72 : 0.79),
    openDoor(open) { doorTarget = open ? 1 : 0; },
    /** Just over the number plates. */
    get overPlates() { return Math.max(...slots.map((q) => q.plate.position.y)) + plateReach(bigPlates()) + 0.007; },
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
      s.puddleDrip.value = time; door.swing(doorOpen * 1.6); spill.material.opacity = Math.min(1, doorOpen) * 0.8;
      const big = bigPlates(), was = hung; hung = big; // the phone may have been turned
      for (const q of slots) {
        q.hover = damp(q.hover, q.targetHover, 16, dt);
        const pulse = 0.85 + 0.15 * Math.sin(time * 7);
        q.feet.material.opacity = Math.max(q.available && !q.wet && this.showFeet ? 0.42 * Math.max(0, rig.power * 1.4 - 0.4) : 0, q.hover * 0.97); q.halo.visible = q.hover > 0.01; q.halo.material.opacity = q.hover * 0.85 * pulse;
        q.ring.material.opacity = q.hover * pulse;
        q.ring.scale.setScalar(1.12 - q.hover * 0.12);
        q.plate.scale.setScalar(big + q.hover * ((2 * plateReach(big)) / PLATE - big)); if (big !== was) q.plate.position.y = plateHeight(q.junior, v.split, big);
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
