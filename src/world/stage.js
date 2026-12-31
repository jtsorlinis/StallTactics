// Builds one round's room from a venue and a puzzle.
import * as THREE from 'three';
import { VENUES, spread } from './venues.js';
import { makeEnvironment } from './lights.js';
import { ContactMap, roomMaterials } from './architecture.js';
import { buildUrinal } from './urinal.js';
import { corridor } from './corridor.js';
import { buildPuddle, puddleMaterials, caution } from './puddle.js';
import { buildDoor, buildDivider, brushed, dado, drain, fit, moulded, skirting } from './fittings.js';
import { box, plane, plateMaterial, numberPlate, std, glow, drawMan, footprints, ringTexture, glowTexture, poolTexture, spillTexture, disposeTree, drop, signTexture, slabs, FONT, ADD } from './kit.js';
import { leak } from './neon.js';
import { bakeSome, bakeNone } from '../core/textures.js';
import { damp } from '../core/tween.js';
import { PHONE } from '../core/device.js';
import { sortOut, loosen } from '../core/plate.js';
import { SLOT, layOut } from './row.js';

// A row of enamel signs just clear of the hats. They stand proud of the
// wall rail and enlarge a little more on a phone.
const PLATE = 0.27;
const plateReach = (big) => PLATE * (big + 0.48) / 2;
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
    const shine = name === 'airport' ? { strength: 0.85, base: 0.12, fade: 1 } : name === 'casino' || name === 'express' ? { strength: 0.85, base: 0.12 } : name === 'stadium' ? { strength: 0.5, base: 0.05, haze: 0.42 } : name === 'orbital' ? { strength: 0.9, base: 0.08, haze: 0.22 } : { strength: 0.8, base: 0.08, haze: 0.45, fade: name === 'office' ? 0.6 : 0 };
    this.engine.reflective(s.floor, { ...shine, walk: { office: [2, 0.4, 0.16, 0.5], bar: [1.5, 0.45, 0.5, 0.9], airport: [1.6, 0.4, 0.3, 0.35], stadium: [2, 0.2, 0.3, 0.5], casino: [1.7, 0.3, 0.42, 0.3], orbital: [2, 0.2, 0.3, 0.2] }[name] ?? [2, 0.3, 0.25, 0.5] });
    s.floor.envMapIntensity = 0.35;
    s.porcelain.vertexColors = true;
    Object.assign(s, { model: v.model, flush: v.flush, black: std(0x0d0f12, 0.25), led: glow(0xff3020, 3), doorMetal: brushed(v.metal) });
    Object.assign(s, puddleMaterials(this.engine, v.murk));
    for (const m of Object.values(s)) if (m?.isMaterial) m.userData.shared = true;
    this.name = name;
    this.current = { v, s, envRT: makeEnvironment(this.engine.pmrem, v.env), room: roomMaterials(s) };
    return this.current;
  }
  /** What shiny things reflect is drawn on the graphics card and kept only there, so it has to be drawn again if the card has been taken away. */
  relight() { const c = this.current; if (c) { c.envRT = makeEnvironment(this.engine.pmrem, c.v.env); this.engine.scene.environment = c.envRT.texture; } }
}

export function buildStage(engine, rig, venues, venueName, puzzle) {
  const { v, s, envRT, room } = venues.load(venueName), mood = v.mood?.(puzzle.carriage ?? 0) ?? null;
  const g = new THREE.Group();
  const upright = puzzle.played && engine.camera.aspect <= 0.85, n = puzzle.n, { pitch, row, toDoor } = layOut(n, upright), near = pitch / SLOT, dir = puzzle.doorSide === 'left' ? -1 : 1;
  const doorX = dir * toDoor, exitX = doorX - (upright ? dir * 0.16 : 0); // an upright phone sees only the near side of the door, so what's over it goes on that side
  const past = row / 2 + (upright ? 0.48 : 0.28), doorWall = doorX + dir * 0.95, farWall = -dir * (past + 1.27); // it sees nothing beyond the last man either, and what's there is moved out of the picture rather than have half of it show
  const left = Math.min(doorWall, farWall), right = Math.max(doorWall, farWall), width = right - left, cx = (left + right) / 2;

  const tickers = [], powered = [], hiddenFromMirror = []; let stirred = false, tall = [];
  const marked = puzzle.slots.flatMap((q, i) => (['leaver', 'incoming'].includes(q.occupant?.kind) ? [[(i - (n - 1) / 2) * pitch * 1.09, 0.5]] : [])), worded = [[exitX, 0.7]]; // where bubbles are seen against the wall from out in the room, and [where, how wide] whatever has words on it
  const runs = [[left, doorX - DOOR_W / 2 - 0.09], [doorX + DOOR_W / 2 + 0.09, right]].filter(([a, b]) => b - a > 0.02); // the foot of the wall, either side of the door's frame
  const ctx = {
    left, right, H, s, dir, row, rig, mood, runs, split: v.split, quiet: puzzle.quiet, // there's something to read in front of the left half
    mid: (t) => t * row,
    far: (t) => -dir * (past + (1 - t) * 1.0),
    /** What's in the picture of the wall between the way out and the far end of the row, measured from the middle: how far it goes towards the door, and how far the other way. And where the way out is. */
    upright, clear: !upright || (innerHeight - 262) / Math.min(innerWidth * 0.256, innerWidth / (Math.abs(exitX) + 0.35 + row / 2)) > 3.84 /* whether there's room in the picture for what's over the numbers, or it'd be cut off by the timer */, near: Math.abs(exitX) - 0.28, end: upright ? row / 2 + 0.08 : -dir * farWall, exitX,
    /** Somewhere near `x` on the wall for words `w` wide, where they can be read: clear of the bubbles over a man on his way out or in, of the way out, and of any others. */
    legible: (x, w) => {
      const over = (q, [at, wide], gap) => Math.max(0, (w + wide) / 2 + gap - Math.abs(q - at)), lo = upright && dir > 0 ? -ctx.end : left + 0.2, hi = upright && dir < 0 ? ctx.end : right - 0.2; let best = x, least = 1e9;
      for (let k = -14; k <= 14; k++) {
        const q = x + k * 0.08, cost = marked.reduce((s, m) => s + over(q, m, 0.04), 0) + worded.reduce((s, m) => s + 9 * over(q, m, 0.25), 0) + 9 * Math.max(0, lo - (q - w / 2), q + w / 2 - hi) + Math.abs(k) * 0.004; if (cost < least) { least = cost; best = q; }
      }
      worded.push([best, w]); return best;
    },
    tick: (f) => tickers.push(f),
    /** Something that never keeps still, so on a phone it's no good drawing it with the rest of the room. */
    live: (o) => { o.userData.live = true; return o; },
    /** For something that keeps still but is lit otherwise than it was a moment ago: says so, each time. */
    stir: () => { stirred = true; },
    /** A lamp for the floor to draw out into a streak: where it hangs, half how long it is, its colour and how bright. What comes back dims it, by a share. */
    streak: (x, y, z, half, color, k = 1) => {
      const u = s.floor.userData.refl, i = u.uLampAt.value.findIndex((q) => q.y === 0), own = new THREE.Color(color).multiplyScalar(k); if (i < 0) return () => {};
      u.uLampAt.value[i].set(x, y, z, half); let on = 1, share = 1; const set = () => u.uLampC.value[i].copy(own).multiplyScalar(on * share); powered.push((p) => { on = p; set(); }); set(); return (f) => { share = f; set(); };
    },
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
        const was = f; f = dark > 0 ? 0.2 : Math.min(1, f + dt * 4.5); if (f < was) engine.plate?.spoil(); else if (f > was) stirred = true; set(p * f); if (flicker !== true) flicker(f);
      }); }
    },
    emitMesh: (mesh, flicker) => { mesh.receiveShadow = false; ctx.emit(mesh.material, flicker); return mesh; },
    noReflect: (o) => { hiddenFromMirror.push(o); engine.noReflect.add(o); },
    noShadow: (o) => { o.receiveShadow = o.castShadow = false; },
  };

  for (const q of s.floor.userData.refl.uLampAt.value) q.set(0, 0, 0, 0);

  // ---- shell
  const shade = g.shade = new ContactMap(ctx, room);
  const [glaze, strength] = v.glaze ?? [v.env.panels[0][0], 0.061];
  ctx.onPower((p) => room.uGlaze.value.set(glaze).multiplyScalar(strength * p));
  const wall = (mat, y0, y1) => {
    const sh = new THREE.Shape(); const hole = y0 < DOOR_H;
    const a = doorX - DOOR_W / 2, b = doorX + DOOR_W / 2, top = Math.min(y1, DOOR_H), { slab } = mat.userData;
    if (slab && hole && y1 <= DOOR_H) { // slab by slab, to either side of the door
      const geo = new THREE.BufferGeometry(), P = [], N = [], U = [], I = []; for (const r of [[left, y0, a, y1], [b, y0, right, y1]]) for (const [xa, ya, xb, yb, kx, dx, ky, dy] of slabs(r, slab)) { const n = P.length / 3; for (const y of [ya, yb]) for (const x of [xa, xb]) { P.push(x, y, 0); N.push(0, 0, 1); U.push(x * kx + dx, y * ky + dy); } I.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); }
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
  const rail = moulded(s.trim), foot = s.skirt ?? s.trim, beside = (make, y) => { for (const [p, q] of runs) fit(g, make(q - p), make === skirting ? foot : rail, (p + q) / 2, y, 0); };
  beside(skirting, 0); if (v.split < DOOR_H) beside(dado, v.split); else fit(g, dado(width), rail, cx, v.split, 0);
  for (const [x, o] of [[left, 1], [right, -1]]) for (const [make, y] of [[skirting, 0], [dado, v.split]]) fit(g, make(DEPTH), y ? rail : foot, x, y, DEPTH / 2, { cast: false }).rotation.y = o * Math.PI / 2;

  // ---- door
  shade.wall(doorX, DOOR_H / 2, DOOR_W + 0.17, DOOR_H + 0.17, 0.008, 0.064);
  shade.wall(exitX, 2.44, 0.56, 0.25, 0.01, 0.066);
  const manTex = signTexture(`door${venueName}`, 256, 256, (c, w) => { c.fillStyle = v.sign.bg; c.beginPath(); c.roundRect(6, 6, w - 12, w - 12, 34); c.fill(); c.strokeStyle = v.sign.fg; c.lineWidth = 7; c.beginPath(); c.roundRect(20, 20, w - 40, w - 40, 24); c.stroke(); drawMan(c, w / 2, w / 2, 176, v.sign.fg); });
  const door = buildDoor(g, doorX, dir, s, { style: v.doorStyle, sign: plateMaterial(manTex), beyond: v.hall });
  const hall = corridor(g, venueName, doorX, dir, s.doorMetal);
  // The way out: a box of light with a printed face. It is brightest across the middle, where its tube is.
  const exitTex = signTexture('exit', 384, 160, (c, w, h) => {
    c.fillStyle = '#0a9a52'; c.fillRect(0, 0, w, h); const tube = c.createLinearGradient(0, 0, 0, h); tube.addColorStop(0, 'rgba(0,30,14,.5)'); tube.addColorStop(0.5, 'rgba(120,255,176,.24)'); tube.addColorStop(1, 'rgba(0,30,14,.55)'); c.fillStyle = tube; c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff'; c.font = `900 104px ${FONT}`; c.textBaseline = 'middle'; c.textAlign = 'center'; c.fillText('EXIT', w / 2, h / 2 + 8);
  });
  const exitMat = new THREE.MeshBasicMaterial({ map: exitTex, color: new THREE.Color(1.75, 1.9, 1.75) });
  box(g, std(0x20262b, 0.5), 0.56, 0.25, 0.05, exitX, 2.44, 0.06, { r: 0.015 }); plane(g, exitMat, 0.52, 0.215, exitX, 2.44, 0.0865); leak(g, ctx, 'exit', exitX, 2.44, 0.56, 0.25, 0x18e078, 0.05, { reach: 0.34, down: 0.2, lit: { color: new THREE.Color(1, 1, 1) } }); // and it stays on when the lights go

  const spill = plane(g, new THREE.MeshBasicMaterial({ map: spillTexture(), color: new THREE.Color(v.hall).multiplyScalar(0.85), opacity: 0, ...ADD, polygonOffset: true, polygonOffsetFactor: -1 }), 2.4, 2.9, doorX, 0.004, 1.45);
  spill.rotation.x = -Math.PI / 2; spill.receiveShadow = false; ctx.noReflect(spill);

  // ---- the row
  const plateY = puzzle.quiet ? 1.805 : venueName === 'express' ? 2.04 : 2.1;
  const back = puzzle.quiet ? 0 : ({ airport: 0.123, orbital: 0.115, express: 0.075 })[venueName] ?? 0.041;
  const bigPlates = () => puzzle.quiet ? 0.77 : engine.camera.aspect <= 0.85 ? Math.min(1.83, Math.max(1.12, (row + 0.9) * 96 / innerWidth)) : PHONE ? Math.min(1.4, Math.max(1, (row + 3.25) * 82 / innerWidth)) : 1;
  const loose = new Set(), free = (what, parts, on) => { if (on === loose.has(what)) return; if (on) loose.add(what); else loose.delete(what); loosen(engine, parts, on); }; // what's moving just now, of what doesn't as a rule
  const hangAt = (big) => plateY + (Math.max(0, big - 1) - (engine.camera.aspect <= 0.85 ? 0 : 2 * Math.max(0, bigPlates() - 1)) /* on a phone's wide screen the bigger ones reach further down, since what's on the wall is just over them */) * PLATE / 2;
  const darkFeet = venueName === 'office' || venueName === 'airport';
  const print = new THREE.Color(darkFeet ? 0x123465 : v.accent);
  const lit = new THREE.Color(v.accent).multiplyScalar(1.45), slots = puzzle.slots.map((slot, i) => {
    const x = (i - (n - 1) / 2) * pitch;
    const u = buildUrinal(s, slot, near); u.position.x = x; g.add(u);
    if (u.userData.hiddenWaste) ctx.noReflect(u.userData.hiddenWaste);
    shade.fixture(x, slot.junior, s.model, s.flush === 'valve', slot.broken);
    shade.wall(x, plateY, PLATE * 0.98, PLATE * 0.98, 0.033, 0.032);
    const plate = numberPlate(i + 1, v.sign, PLATE, back);
    plate.position.set(x, hangAt(bigPlates()), back + 0.001); g.add(plate); ctx.emit(plate.material);
    const feet = plane(g, new THREE.MeshBasicMaterial({ map: footprints(upright && !darkFeet ? 42 : 22), transparent: true, opacity: 0, depthWrite: false, color: lit, polygonOffset: true, polygonOffsetFactor: -4 }), 0.44, 0.66, x, 0.008, 0.84);
    const ring = plane(g, new THREE.MeshBasicMaterial({ map: ringTexture(), transparent: true, opacity: 0, depthWrite: false, color: lit, polygonOffset: true, polygonOffsetFactor: -3 }), 0.84, 1.05, x, 0.007, 0.84); // drawn long, as markings on a road are, to look right from low down
    const halo = plane(g, new THREE.MeshBasicMaterial({ map: glowTexture(), color: v.accent, opacity: 0, ...ADD }), 1.5, 2.3, x, slot.junior ? 0.85 : 1.02, 0.014); // the light that comes up behind it
    const heat = plane(g, new THREE.MeshBasicMaterial({ map: poolTexture(), transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), pitch * 0.97, 2.1, x, 0.006, 1.1);
    halo.visible = false; ctx.noReflect(halo); for (const f of [feet, ring, heat]) { f.rotation.x = -Math.PI / 2; f.receiveShadow = false; ctx.noReflect(f); }
    let sign, pool; if (slot.puddle) {
      const p = (pool = buildPuddle(s, i)); p.position.set(x, 0.005, 0.7); p.scale.x = near; g.add(p); ctx.noReflect(p);
      // Past the puddle as seen from the door. Leave room to turn in on
      // the near side, and keep the other aisle clear for the next man.
      sign = caution(g, x - dir * 0.38 * near, 1, dir); sign.userData.tall = 0.36;
    }
    return { i, x, group: u, plate, feet, ring, halo, sign, pool, wet: !!slot.puddle, junior: slot.junior, heat, heatK: 0, heatT: 0, heatWait: 0, wash: u.userData.wash, lever: u.userData.lever, washT: 9, hover: 0, targetHover: 0, available: true };
  });
  puzzle.dividers.forEach((on, i) => {
    if (!on) return;
    const x = (i + 1 - n / 2) * pitch;
    shade.wall(x, 0.95, 0.067, 1.27, 0.02, 0.1);
    shade.base(x, 0.575, 0.105);
    shade.stamp(x, -0.28, 0.17, 0.64, 0.08, 0.24, 0.28);
    const d = buildDivider(s.divider, s.dividerRail, { solid: v.divider !== 'holo', metal: s.chrome, glowing: s.dividerRail.isMeshBasicMaterial, channel: s.dividerChannel }); d.position.x = x; d.scale.x = near ** -1.5; g.add(d); // the further off it's seen from, the broader, or it'd be no more than a pole
  });

  const dry = Array.from({ length: n - 1 }, (_, i) => i + 1).filter((i) => !puzzle.slots[i - 1].puddle && !puzzle.slots[i].puddle).sort((a, b) => Math.abs(a - n / 2) - Math.abs(b - n / 2))[0]; // a drain by the middle of the row, clear of any puddle
  if (dry !== undefined && v.drain !== false) ctx.noReflect(drain(g, s.doorMetal, (dry - n / 2) * pitch, 1.62));

  v.dress(g, ctx);
  for (const q of slots) for (const o of [q.plate, q.feet, q.ring, q.halo, q.heat, q.wash, q.pool]) if (o) ctx.live(o);
  engine.scene.add(g); if (PHONE) { const at = hangAt(bigPlates()), far = plateReach(bigPlates()); tall = sortOut(g, at - far, at + far); engine.plate.spoil(); }
  engine.scene.environment = envRT.texture;
  engine.scene.background = new THREE.Color(0x05070b);
  // Low sun would lay his shadow right across an upright screen and out of the other side of it
  const lamps = mood ? v.lightFor(mood) : v.light, sun = upright && lamps.window ? { ...lamps, keyFrom: [lamps.keyFrom[0] * 0.58, ...lamps.keyFrom.slice(1)], key: [lamps.key[0], lamps.key[1] * 0.81] } : lamps;
  rig.configure(sun, { left, right, row, down: v.light.down && spread(left, right, v.light.down.every) });
  const f = engine.fx, gr = v.grade;
  f.uSat.value = gr.sat; f.uContrast.value = gr.contrast; f.uVignette.value = gr.vignette; engine.renderer.toneMappingExposure = gr.expose; engine.bloom.strength = gr.bloom ?? 0.24; f.uShadow.value.setHex(gr.shadow, THREE.LinearSRGBColorSpace); f.uHigh.value.setHex(gr.high, THREE.LinearSRGBColorSpace);

  let doorOpen = 0, doorV = 0, doorTarget = 0, time = 0;
  for (const ripple of s.steps) ripple.z = -2;
  const ray = new THREE.Raycaster(), hit = new THREE.Vector3();
  const wallPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.42), floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  return {
    group: g, venue: v, venueName, mood, puzzle, slots, n, pitch, upright, mid: (exitX + dir * (0.35 - row / 2)) / 2 /* roughly what's in the middle of an upright screen */, plate: PLATE, left, right, cx, dir, doorX, exitX, width, row,
    frameLeft: Math.min(doorX + dir * 0.75, farWall + dir * 0.55), frameRight: Math.max(doorX + dir * 0.75, farWall + dir * 0.55),
    doorIn: new THREE.Vector3(doorX, 0, -1.5), doorOut: new THREE.Vector3(doorX, 0, 0.9),
    standAt: (i) => new THREE.Vector3(slots[i].x + (slots[i].wet ? dir * 0.1 : 0), 0, slots[i].junior ? 0.72 : 0.79),
    openDoor(open) { doorTarget = open ? 1 : 0; },
    ajar: 0,
    ripple(foot, at) { s.steps[foot].set(at.x, at.z, time); },
    /** How high up the middle of a number is, and what's just over them. */
    get numbers() { return hangAt(bigPlates()); },
    get underPlates() { return plateY - PLATE / 2; },
    get overPlates() { return hangAt(bigPlates()) + plateReach(bigPlates()) + 0.007; },
    setPower(p) { rig.setPower(p); powered.forEach((fn) => fn(p)); },
    setHover(i, strength = 1) { slots.forEach((q) => { q.targetHover = q.i === i ? strength : 0; }); },
    /** Colours the floor by awkwardness; `null` clears it. */
    setHeat(list, from = 0) { slots.forEach((q) => { const c = list?.[q.i]; q.heatT = c ? 1 : 0; q.heatWait = c && from !== null ? Math.abs(q.i - from) * 0.06 : 0; if (c) q.heat.material.color.set(c); }); },
    flush(i) { const q = slots[i]; if (q?.wash) q.washT = 0; },
    /** Which slot is under a pointer given in normalised device coordinates? `px` is how far apart they are on the screen: a fingertip is wider than a place in a long row, so there one that's free gets a little of what belongs to whoever is next to it. */
    pick(ndc, camera, px = 99) {
      ray.setFromCamera(ndc, camera);
      let p = ray.ray.intersectPlane(wallPlane, hit);
      if (p && p.y < 0) { p = ray.ray.intersectPlane(floorPlane, hit); if (p && p.z > (camera.aspect <= 0.85 ? 4.5 : 2.3)) p = null; }
      if (!p || p.y > 2.57) return -1;
      const at = p.x / pitch + n / 2, i = Math.floor(at), next = at - i < 0.5 ? i - 1 : i + 1, off = Math.min(at - i, i + 1 - at);
      if (off < (44 - px) / 2 / px && slots[next]?.available && !slots[i]?.available) return next;
      return i >= 0 && i < n ? i : -1;
    },
    update(dt) {
      time += dt; stirred = false;
      // hung on a spring: it swings a touch past open, and knocks against its frame on the way back
      const opening = Math.max(doorTarget, this.ajar);
      for (let left = Math.min(dt, 0.1); left > 1e-5; left -= 0.016) { const h = Math.min(left, 0.016); doorV += ((opening - doorOpen) * 62 - doorV * 8.6) * h; doorOpen += doorV * h; if (doorOpen < 0) { doorOpen = 0; doorV *= -0.35; } }
      if (PHONE) free(door, [...door.parts, hall, spill], Math.abs(doorV) > 0.004 || Math.abs(opening - doorOpen) > 0.002);
      s.puddleDrip.value = time; door.swing(doorOpen * 1.6); hall.visible = doorOpen > 0.001; spill.material.opacity = Math.min(1, doorOpen) * 0.8; spill.visible = doorOpen > 0.001;
      const big = bigPlates(), small = Math.max(0, big - 1); // the phone may have been turned
      for (const q of slots) {
        q.hover = damp(q.hover, q.targetHover, 16, dt);
        const pulse = 0.85 + 0.15 * Math.sin(time * 7);
        q.feet.scale.set(1 + small * 0.22, upright ? 1.6 : 1 + small * 0.26, 1); // seen from so low down, they'd be squashed flat
        q.free = damp(q.free ?? +!q.busy, +!q.busy, 9, dt);
        q.feet.material.color.copy(print).lerp(lit, q.hover);
        q.feet.material.opacity = Math.max(q.available && !q.wet && this.showFeet ? (darkFeet ? 0.85 : 0.82) * Math.max(0, rig.power * 1.4 - 0.4) * q.free : 0, q.hover * 0.97);
        q.halo.scale.x = near; q.halo.visible = q.hover > 0.01; q.halo.material.opacity = q.hover * 0.85 * pulse;
        q.ring.material.opacity = q.hover * pulse;
        q.ring.scale.set(near * (1.12 - q.hover * 0.12), (upright ? 1.36 : 1) * (1.12 - q.hover * 0.12), 1);
        const scale = big + q.hover * 0.24;
        q.plate.position.y = hangAt(scale);
        q.plate.scale.set(scale, scale, 1);
        if ((q.heatWait -= dt) <= 0) q.heatK = damp(q.heatK, q.heatT, 8, dt); q.heat.material.opacity = q.heatK * 0.9; for (const o of [q.feet, q.ring, q.heat]) o.visible = o.material.opacity > 0.002; // what can't be seen would still be coloured in, dot by dot
        if (PHONE && q.lever) free(q, [q.lever], q.washT < 0.6);
        if (q.washT < 3) {
          q.washT += dt; const w = q.washT; q.wash.visible = w > 0.18 && w < 2.5; q.wash.material.uniforms.k.value = Math.max(0, w - 0.18) / 2.3; q.wash.material.uniforms.t.value = w; q.wash.material.uniforms.lit.value = 0.15 + 0.85 * rig.power;
          if (q.lever) q.lever.rotation.z = -1.35 - 0.5 * Math.max(0, Math.sin(Math.min(1, w / 0.5) * Math.PI));
        }
      }
      tickers.forEach((fn) => fn(dt, time));
    },
    showFeet: false,
    /** Whether something that's part of the room is moving, the door or the handle of whatever has just been flushed, or a lamp in it is on the blink. */
    get moving() { return stirred || loose.size > 0; },
    /** What moves in it that goes up higher than a man does: how high, and how far out from the wall. */
    get tall() { return tall; },
    dispose() {
      shade.texture.dispose();
      engine.scene.remove(g);
      hiddenFromMirror.forEach((o) => engine.noReflect.delete(o));
      disposeTree(g);
    },
  };
}
