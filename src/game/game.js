// The run: venues, rounds, verdicts and everything the player sees happen.
import * as THREE from 'three';
import { LEVELS, ENDLESS, endlessRound, carriageSign } from './levels.js';
import { generate, judge, makeRng, awkwardness, inCloud, isAvailable, whyWorse } from './rules.js';
import { buildStage, SLOT } from '../world/stage.js';
import { VENUES } from '../world/venues.js';
import { Character, randomLook, agitate, setRim, dimRim, tidyWardrobe } from '../world/character.js';
import { ContactShadows } from '../world/shadows.js';
import { Scope, clamp, damp, ease, lerp } from '../core/tween.js';
import { heatColor, full } from '../ui/ui.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const BACK = Math.PI; // facing the wall
const RIM = { office: [0xbfe2ff, 0.4], bar: [0xff6fb0, 0.5], airport: [0xdcebff, 0.45], stadium: [0xfff1c4, 0.4], casino: [0xffc46a, 0.5], orbital: [0x6fe4ff, 0.6], express: [0xffd9a8, 0.45] };

const HEADS = { perfect: ['Textbook', 'Immaculate', 'Well spaced', 'A true gentleman', 'Flawless', 'Perfect form'], fine: ['Acceptable', 'It’ll do', 'Close enough'], bad: ['Violation', 'Oh no', 'Awkward', 'Not like this', 'Bold choice'] };
const WHY = {
  adjacent: ['You’re touching elbows with a stranger.', 'All that space, and you stood next to him.'],
  adjacentWall: ['There’s only a panel between you. He can hear you thinking.'],
  stance: ['He was muttering to himself. Now he’s muttering about you.', 'You stood by the twitchy one. He needed a lot more room.'],
  oneGap: ['One gap is polite. There was a spot with more.', 'A bit close. There was more room elsewhere.'],
  between: ['You’ve boxed yourself in, with a man close on each side.', 'Company on both sides. You could have had less of it.'],
  room: ['Not close, exactly. Just closer than you had to be.', 'Plenty of room, but there was a spot with more.'],
  spare: ['There was a spot with more room around it.', 'A little more elbow room was on offer.'],
  puddle: ['You’re standing in it.', 'That puddle was not water.'],
  junior: ['That one’s for children. Everyone saw you crouch.'],
  cloud: ['You walked straight into the smoke.'],
  door: ['Too near the door. Everyone who walks in meets you first.'],
};
const RULE_OF = { adjacent: 'gap', adjacentWall: 'divider', stance: 'stance', oneGap: 'gap', puddle: 'puddle', junior: 'junior', cloud: 'cloud', door: 'door' };
const RANKS = [[0, 'Bathroom menace'], [800, 'Nervous first-timer'], [2500, 'Respectful citizen'], [5000, 'Seasoned regular'], [8500, 'Master of the buffer'], [12500, 'Porcelain grandmaster']];
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export class Game {
  constructor({ engine, rig, venues, fx, ui, audio, cam, save, persist, scores }) {
    Object.assign(this, { engine, rig, venues, fx, ui, audio, cam, save, persist, scores });
    this.scope = new Scope(); this.chars = []; this.phase = 'idle'; this.hover = -1; this.pointer = new THREE.Vector2(0, 0); this.paused = false; this.power = 1; this.powerT = 1; this.rng = makeRng((Math.random() * 1e9) | 0);
    this.player = new Character(null, { player: true }); engine.scene.add(this.player.root); this.player.root.visible = false;
    this.ghost = new Character(null, { player: true, ghost: true }); this.ghost.set('pee'); this.ghost.setGhost(0); engine.scene.add(this.ghost.root); engine.noReflect.add(this.ghost.root);
    this.mark = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, color: 0xff4a30, polygonOffset: true, polygonOffsetFactor: -5 })); this.mark.rotation.x = -Math.PI / 2; this.mark.visible = false; engine.scene.add(this.mark); engine.noReflect.add(this.mark);
    this.shadows = new ContactShadows(engine); this.accident = null; this.torchAt = V(0, 1, 0); this.footT = 0;
  }

  // ------------------------------------------------------------ scene setup
  teardown() { this.chars.forEach((c) => c.dispose()); this.chars = []; tidyWardrobe(); this.fx.clear(); this.ui.clearLabels(); this.ui.hideVerdict(); this.mark.visible = false; if (this.accident) { this.accident.removeFromParent(); this.engine.noReflect.delete(this.accident); this.accident = null; } this.stage?.dispose(); this.stage = null; }

  mount(venueName, puzzle) {
    this.teardown();
    const st = (this.stage = buildStage(this.engine, this.rig, this.venues, venueName, puzzle)); this.puzzle = puzzle; setRim(...RIM[venueName]); this.ui.theme(venueName);
    const crowd = st.venue.crowd?.(st.mood); this.cam.sway = st.mood?.sway ?? 0; this.audio.rush = st.mood?.rush ?? 0; this.audio.room(venueName);
    this.power = this.powerT = 1; st.setPower(1); this.rig.torch.intensity = 0;
    const used = new Set();
    puzzle.slots.forEach((s, i) => {
      st.slots[i].available = isAvailable(puzzle, i);
      const o = s.occupant; if (!o) return;
      let look; for (let k = 0; k < 6; k++) { look = randomLook(crowd ? this.rng.pick(crowd) : venueName, this.rng); const id = `${look.shirt}${look.hair}${look.hat}`; if (!used.has(id)) { used.add(id); break; } }
      if (o.kind === 'smoker') look.headphones = false;
      if (o.kind === 'stance') look = agitate(look);
      const c = new Character(look); c.slot = i; c.kind = o.kind; c.at = st.standAt(i); this.engine.scene.add(c.root); this.chars.push(c);
      if (o.kind === 'incoming') { c.place(V(st.doorX - st.dir * 0.75, 0, 1.75), -st.dir * Math.PI / 2); c.set('idle'); } else c.place(c.at, BACK);
      if (o.kind === 'normal') c.set('pee');
      if (o.kind === 'stance') c.set('stance');
      if (o.kind === 'smoker') { c.smokeSide = -o.dir; c.set('smoke'); c.hold('cigar', o.dir < 0 ? 'R' : 'L'); this.fx.cloud(st.slots[i].x, o.dir, SLOT); }
      if (o.kind === 'leaver') c.set('pee');
      for (let k = 0; k < 40; k++) c.update(0.05); // settle into the pose
    });
    this.seat = null;
    return st;
  }

  // ---------------------------------------------------------------- title
  async toTitle() {
    this.scope.cancel(); this.sweating = false; this.phase = 'title'; this.ui.close(); this.ui.showHud(false); this.ui.leave(); this.ui.hideVerdict(); this.engine.fx.uDanger.value = this.engine.fx.uShame.value = this.engine.fx.uDim.value = 0; this.danger = this.shame = 0; this.audio.tension = 0;
    const venue = this.save.unlocked >= LEVELS.length ? ENDLESS.venue : LEVELS[this.save.unlocked].venue;
    const spec = { office: { n: 6, occ: 3 }, bar: { n: 6, occ: 3 }, airport: { n: 6, occ: 3, dividers: 0.3 }, stadium: { n: 6, occ: 3 }, casino: { n: 6, occ: 3, smoker: 1 }, orbital: { n: 7, occ: 3 }, express: { n: 6, occ: 3, dividers: 0.3 } }[venue];
    const st = this.mount(venue, generate({ ...spec, door: 'right' }, this.rng)); this.audio.play('title', venue);
    this.player.root.visible = true; this.player.urgent = false; this.player.mood = 'calm'; this.player.stop(); this.player.lookTarget = null; this.player.urge = 0.55; this.player.place(V(st.cx + 1.35, 0, 2.5), 0.16); this.player.yawTarget = null; this.player.set('dance');
    // The wider the window, the further to the right he stands, clear of the buttons. On an upright one he's between them and the name.
    this.cam.show(() => { const port = this.cam.portrait(), o = { k: 1.4, parallax: 0.8, cut: true, focus: V(st.cx + 1.35, 1.2, 2.5), blur: 0.45 }; return port ? [[st.cx + 1.85, 1.28, 7.8], [st.cx + 0.56, 0.97, 1.2], { ...o, fov: 41 }] : [[st.cx + 2.9, 1.2, 6.9], [st.cx - 0.25 - clamp((this.cam.aspect - 1.5) * 2.1, 0, 1.9), 1.17, 1.0], { ...o, fov: 32 }]; });
    this.ui.title(this.save, { play: () => this.start(this.save.unlocked % LEVELS.length), endless: () => this.start('endless'), venues: () => this.ui.venues(this.save, (i) => this.start(i)), ...(this.scores.online && { board: () => this.ui.board(() => this.scores.top()) }), book: () => this.ui.handbook(new Set(this.save.known), () => {}), settings: () => this.openSettings(() => {}), mute: () => { this.toggleMute(); this.toTitleButtons(); } });
    this.irisOpen(V(st.cx + 1.35, 1.2, 2.5));
    const wander = () => this.scope.after(3 + Math.random() * 4, () => { const c = pick(this.chars); c.lookTarget = this.player.headWorld(); c.mood = 'judge'; this.scope.after(2.2, () => { c.lookTarget = null; c.mood = 'calm'; wander(); }); }); wander();
  }
  toTitleButtons() { const b = document.querySelector('.title [data-a=mute]'); if (b) b.innerHTML = this.ui.q('[data-a=mute]').innerHTML; }

  openSettings(done) { this.ui.settings(this.save.settings, (k, v) => { this.save.settings[k] = v; if (k === 'quality') this.applyQuality(); else { this.save.muted = false; this.applyVolume(); } this.persist(); }, done); }
  applyVolume() { const s = this.save.settings; this.audio.setVolumes(this.save.muted ? 0 : s.music, this.save.muted ? 0 : s.sfx); this.ui.muted(this.save.muted); }
  applyQuality() { const q = this.save.settings.quality; this.engine.autoQuality = q === 'auto'; this.engine.setTier(q === 'low' ? 3 : q === 'high' ? 0 : 1); }
  toggleMute() { this.save.muted = !this.save.muted; this.applyVolume(); this.persist(); }

  // --------------------------------------------------------------- staging
  /** Drops to slow motion for `sec` real seconds, then eases back to speed. */
  slowmo(sec, scale = 0.25) { if (!this.cam.calm) { this.slow = sec; this.engine.timeScale = scale; } }
  /** Comic-book speed lines closing in on a point in the room. */
  impact(p, k = 1) { if (this.cam.calm) return; const f = this.engine.fx, q = this.engine.project(p); f.uLinesAt.value.set(clamp(q.x / innerWidth), clamp(1 - q.y / innerHeight)); this.linesFrom = p; this.lines = k; }
  /** Somebody glances over, then goes back to minding his own business. */
  glance(c, sec = 1.1, mood = 'calm') { if (!c || c.state === 'walk') return; c.lookTarget = this.player.headWorld(); c.mood = mood; c.glanceUntil = c.t + sec; }

  // ------------------------------------------------------------------ iris
  irisAt(p) { const q = this.engine.project(p), f = this.engine.fx; f.uIrisAt.value.set(clamp(q.x / innerWidth, 0.05, 0.95), clamp(1 - q.y / innerHeight, 0.1, 0.9)); }
  /** Size of the man-shaped window: pops up, holds for a beat, then rushes past the camera. */
  irisSize(k) { return k >= 1 ? 99 : k < 0.34 ? 0.4 * ease.outBack(k / 0.34) : k < 0.46 ? 0.4 : 0.4 * Math.exp(3.7 * ((k - 0.46) / 0.54) ** 1.35); }
  irisOpen(p, d = 0.8) {
    const f = this.engine.fx; this.cam.update(0, 0); this.engine.camera.updateMatrixWorld(); this.irisAt(p);
    if (this.cam.calm) { f.uIris.value = 99; f.uDim.value = 1; return this.scope.tween(0.3, (k) => { f.uDim.value = 1 - k; }, ease.linear); }
    f.uIris.value = 0; return this.scope.tween(d, (k) => { f.uIris.value = this.irisSize(k); }, ease.linear);
  }
  irisClose(p, d = 0.62) {
    const f = this.engine.fx; this.irisAt(p); this.audio.fx('whoosh');
    if (this.cam.calm) return this.scope.tween(0.25, (k) => { f.uDim.value = k; }, ease.linear);
    return this.scope.tween(d, (k) => { f.uIris.value = Math.max(0, this.irisSize(Math.min(0.999, 1 - k))); }, ease.linear);
  }

  // ------------------------------------------------------------------- run
  /** Begins a run at one of the six washrooms, or on the endless train. */
  start(where) {
    const endless = where === 'endless', level = endless ? -1 : where;
    this.scope.cancel(); this.ui.close(); this.ui.hideTitle(); this.hold(false); this.shame = 0; this.sweating = false; this.skip = null;
    this.run = { endless, level, record: this.save.endless ?? 0, round: 0, lives: 3, score: 0, streak: 0, best: 0, perfect: 0, rounds: 0, time: 0, results: [] };
    this.ui.setScore(0, false); this.ui.shown = -1; this.ui.streak(0); this.ui.lives(3);
    this.phase = 'busy'; this.flow();
  }
  /** Which carriage of the train this round is in, from 0. */
  get carriage() { return Math.floor(this.run.round / ENDLESS.stops); }
  showPlace() { const r = this.run; this.ui.place(r.endless ? `Carriage ${this.carriage + 1}` : LEVELS[r.level].name, r.endless ? 0 : LEVELS[r.level].rounds.length, r.round, r.results, r.endless); }

  async flow() {
    const r = this.run;
    await this.irisClose(this.player.root.position.clone().setY(1.2));
    for (;;) {
      if (r.endless) {
        this.scores.checkIn(r); const c = this.carriage; if (r.round % ENDLESS.stops === 0) await this.arrive({ venue: ENDLESS.venue, name: c ? `Carriage ${c + 1}` : ENDLESS.name, place: carriageSign(c) }, { n: 7, carriage: c });
        this.save.endless = Math.max(this.save.endless ?? 0, r.round + 1); this.persist(); // counts even if he walks out
        if (!(await this.round({ ...endlessRound(r.round, this.rng), carriage: c }, ENDLESS.venue))) return this.gameOver();
        r.round++;
      } else {
        const L = LEVELS[r.level]; if (r.round === 0) { r.results = []; await this.arrive(L, { n: Math.min(7, L.rounds[1].n), stars: this.save.stars[r.level] }); }
        const ok = await this.round(L.rounds[r.round], L.venue); if (!ok) return this.gameOver();
        if (++r.round >= L.rounds.length) return this.clearVenue();
      }
    }
  }

  async arrive(L, { n, stars = 0, carriage }) {
    const st = this.mount(L.venue, { ...generate({ n, occ: Math.max(1, Math.floor(n / 2.6)), door: 'right' }, this.rng), carriage }); this.audio.play(L.venue); this.player.root.visible = false; this.ui.showHud(false);
    const x0 = st.cx - st.width * 0.16; this.cam.show(() => (this.cam.portrait() ? [[x0 - 1.1, 1.3, 7.2], [x0 + 0.5, 1.2, 0], { k: 2, fov: 46, cut: true, drift: 0.6, parallax: 0.3 }] : [[x0 - 1.7, 1.15, 5.2], [x0 + 0.4, 1.6, 0], { k: 2, cut: true, drift: 0.75, parallax: 0.3 }])); this.phase = 'arrive';
    this.ui.arrive(L, stars); this.irisOpen(V(st.cx, 1.4, 0.4));
    await this.skippable(3.1); this.ui.leave(); this.phase = 'busy'; await this.irisClose(V(st.cx + 1, 1.3, 0.4));
  }
  /** Waits, unless a tap or a key cuts it short, and says which. */
  skippable(d) { return new Promise((res) => { let done = false; const f = (cut) => { if (!done) { done = true; this.skip = null; res(cut); } }; this.skip = () => f(true); this.scope.after(d, () => f(false)); }); }

  async round(spec, venue) {
    const r = this.run, p = generate(spec, this.rng, this.lastBest); this.lastBest = p.best; p.carriage = spec.carriage; const st = this.mount(venue, p), P = this.player;
    this.showPlace(); this.ui.inPlay([]); this.ui.bladder(0, spec.time);
    P.root.visible = true; P.urgent = false; P.mood = 'calm'; P.lookTarget = null; P.urge = 0.15; P.yawTarget = null; P.stop(); P.place(st.doorIn, 0); P.set('idle'); this.hover = -1; this.choice = null; this.danger = this.shame = 0;
    this.cam.show(() => [[st.doorX - st.dir * 1.5, 1.55, 4.4], [st.doorX + st.dir * 0.1, 1.15, 0], { k: 3, cut: true }]);
    this.phase = 'busy';
    if (spec.rule && !this.save.known.includes(spec.rule)) { this.engine.fx.uIris.value = 99; await this.ui.ruleCard(spec.rule); this.save.known.push(spec.rule); this.persist(); }
    const total = r.endless ? 0 : LEVELS[r.level].rounds.length, half = !r.endless && r.round * 2 === total, mend = half && r.lives < 3; if (mend) r.lives++; // half way through a washroom, one Dignity back
    this.ui.showHud(true); this.scope.after(0.5, () => this.ui.callout(r.endless ? (r.record && r.round === r.record ? 'New best' : `Round ${r.round + 1}`) : r.round === total - 1 ? 'Last round' : half ? `Halfway${mend ? '<small>One Dignity back</small>' : ''}` : `Round ${r.round + 1}`));
    if (mend) this.scope.after(1.0, () => { this.ui.lives(r.lives, true); this.audio.fx('star', 2); }); // once the sign is on screen to see him get up
    this.irisOpen(V(st.doorX, 1.1, 0)); st.openDoor(true); this.audio.fx('door');
    const heads = [...this.chars].filter((c) => c.kind !== 'leaver' && c.kind !== 'incoming').sort((a, b) => Math.abs(a.root.position.x - st.doorX) - Math.abs(b.root.position.x - st.doorX)); heads.slice(0, 2).forEach((c, n) => this.scope.after(0.75 + n * 0.4, () => this.glance(c, 0.9 + n * 0.3)));
    const spot = this.cam.waitSpot(st), walkIn = P.walk([st.doorOut, spot], clamp((2.4 + spot.distanceTo(st.doorOut)) / 1.75, 2.5, 5.6), this.waitYaw()); this.rig.reach(spot.z); // further to go on an upright screen, so he jogs
    await this.scope.wait(0.55); this.cam.wide(st, { k: 2.6 }); await walkIn; this.takePlace(); st.openDoor(false); this.scope.after(0.25, () => this.audio.fx('shut'));
    this.ui.inPlay(this.rulesInPlay(p, spec));

    // ---- go
    for (const c of this.chars) {
      if (c.kind === 'leaver') { this.fx.bubble('leave', c, 0.62, 0.48); this.leaveScene(c); }
      if (c.kind === 'incoming') { c.bubble = this.fx.bubble('arrive', c, 0.62, 0.48); this.mark.material.map = st.slots[0].ring.material.map; this.mark.visible = true; this.mark.position.set(c.at.x, 0.009, 0.8); c.walk([V(c.at.x, 0, 1.75), c.at], 1.15, BACK).then(() => { c.set('pee'); c.bubble.hide(); }); }
    }
    st.showFeet = true; P.set('dance'); this.phase = 'choose'; this.ui.choosing(true, this.tip(st)); this.clock = 0; this.limit = spec.time; this.blackout = spec.blackout ? { next: Math.min(2.4, spec.time * 0.4), on: true } : null; this.lastTick = 0;
    const i = await new Promise((res) => { this.resolvePick = res; }); P.lookTarget = null;
    r.time += this.clock; r.rounds++; st.showFeet = false; st.setHover(-1); this.ui.choosing(false); this.blackout = null; this.powerT = 1; this.audio.tension = 0;
    const res = i < 0 ? null : judge(p, i);
    if (res && res.verdict !== 'violation') await this.goWell(i, res, spec); else await this.goBadly(i, res, spec);
    const alive = r.lives > 0; await this.irisClose(P.headWorld()); this.ui.hideVerdict(); this.ui.clearLabels(); return alive;
  }

  /** Which way he faces while he waits: along the row, or if he's out in front of it, towards it. */
  waitYaw() { return Math.PI + this.stage.dir * (this.cam.portrait() ? 0.42 : 0.55); }
  /** Puts him where this shape of window wants him, if he isn't there already. */
  takePlace() { const at = this.cam.waitSpot(this.stage); this.rig.reach(at.z); if (at.distanceTo(this.player.root.position) > 0.05) this.player.place(at, this.waitYaw()); }
  /** The graphics have been taken away. The clock stops, and if they aren't back soon there's only loading the page again. */
  lost() {
    if (this.phase === 'choose') this.pause(); clearTimeout(this.gone);
    this.gone = setTimeout(() => { if (document.hidden) { this.lost(); return; } this.gone = 0; this.ui.menu('Lights out', '<p>The browser has switched the graphics off, most likely to save memory. The washrooms you’ve cleared are saved.</p>', [['Switch them back on', () => location.reload()]]); }, 4000);
  }
  back() { this.venues.relight(); if (this.gone) { clearTimeout(this.gone); return; } this.ui.close(); if (this.paused) { this.hold(false); this.pause(); } }
  /** The window has changed shape, or the phone has been turned. */
  resized() { this.cam.refit(); if (this.phase === 'choose') this.takePlace(); }

  /** Whether to suggest turning the phone. Once is enough. */
  tip(st) { if (this.save.turned || st.n < 8 || !this.cam.portrait() || !matchMedia('(pointer: coarse)').matches) return false; this.save.turned = true; this.persist(); return true; }

  rulesInPlay(p, spec) {
    const k = ['gap', 'door'], has = (f) => p.slots.some(f);
    if (has((s) => s.broken)) k.push('broken'); if (has((s) => s.puddle)) k.push('puddle'); if (p.dividers.some(Boolean)) k.push('divider'); if (has((s) => s.junior)) k.push('junior');
    for (const [kind, rule] of [['leaver', 'leaver'], ['incoming', 'incoming'], ['stance', 'stance'], ['smoker', 'cloud']]) if (has((s) => s.occupant?.kind === kind)) k.push(rule);
    if (spec.blackout) k.push('blackout'); return k.filter((x) => this.save.known.includes(x));
  }

  async leaveScene(c) { const st = this.stage; await this.scope.wait(0.35); c.set('zip'); this.scope.after(0.3, () => { if (this.stage === st) { st.flush(c.slot); this.audio.fx('flush'); } }); await this.scope.wait(0.75); this.scope.after(1.1, () => { if (this.stage === st) st.openDoor(true); }); await c.walk([V(c.at.x, 0, 1.4), V(st.doorX - st.dir * 0.1, 0, 1.4), V(st.doorX, 0, 0.5), V(st.doorX, 0, -1.7)], 2.3); c.root.visible = false; if (this.stage === st) st.openDoor(false); }

  async approach(i) {
    const P = this.player, st = this.stage, goal = st.standAt(i), lane = V(goal.x, 0, 1.5), from = P.root.position, dist = Math.hypot(goal.x - from.x, from.z - lane.z) + 1.1; P.urgent = true; this.audio.fx('pick');
    this.cam.show(() => { const { d, fov } = this.cam.wideFrame(st), port = this.cam.portrait(); return [[lerp(goal.x, st.cx, 0.35), 1.95, Math.max(5.4, d * 0.66)], [goal.x * 0.8 + st.cx * 0.2, port ? 0.7 : 1.1, 0], { k: 2.2, fov: port ? 58 : fov, parallax: 0.3 }]; });
    await P.walk([lane, goal], clamp(dist / 1.15, 2.6, 7.2), BACK); P.urgent = false; this.audio.fx('step', 1.4);
  }

  async goWell(i, res, spec) {
    const r = this.run, P = this.player, st = this.stage, perfect = res.verdict === 'perfect'; this.phase = 'busy'; await this.approach(i);
    const left = clamp(1 - this.clock / spec.time), speed = Math.round(left * 20) * 5; let gain, parts = null;
    if (perfect) { r.streak++; r.perfect++; r.best = Math.max(r.best, r.streak); const mult = this.mult(); gain = Math.round((100 + speed) * mult); parts = [['Perfect', 100], ['Speed', speed], ...(mult > 1 ? [['Streak', `×${mult}`]] : [])]; } else { r.streak = 0; gain = 40; }
    r.score += gain; r.results[r.round] = perfect ? 'perfect' : 'fine'; P.mood = 'bliss'; P.set('relief'); if (perfect) this.scope.after(1.0, () => { P.lookTarget = V(st.standAt(i).x + (Math.sign(st.cx - st.standAt(i).x) || 1) * 3, 1.45, 1.9); }); // a smug look over the shoulder
    this.audio.fx('trickle'); this.audio.fx(perfect ? 'perfect' : 'fine', perfect ? Math.min(7, r.streak - 1) : 0);
    const goal = st.standAt(i), sg = Math.sign(st.cx - goal.x) || 1;
    this.cam.show(() => { const port = this.cam.portrait(); return [[goal.x + sg * 1.5, 1.6, port ? 5.4 : 4.0], [goal.x + sg * 0.15, port ? 0.95 : 0.86, 0.2], { k: 3.4, fov: port ? 40 : 32, focus: V(goal.x, 1.2, goal.z), blur: 0.8 }]; });
    this.scope.after(0.85, () => { if (this.stage === st) { st.flush(i); this.audio.fx('flush'); } });
    if (perfect) {
      this.engine.fx.uFlash.value = 0.14; this.cam.zoom(0.06); this.fx.burst(V(goal.x, 1.35, 1.0), st.venue.accent); this.fx.confetti(V(goal.x, 1.5, 1.15), [st.venue.sign.bg, '#ffc400', '#ffffff', '#18a957'], 120);
      this.chars.filter((c) => c.kind === 'normal').sort((p, q) => Math.abs(p.slot - i) - Math.abs(q.slot - i)).slice(0, 2).forEach((c, n) => this.scope.after(0.7 + n * 0.25, () => { this.glance(c, 1.3); c.nod(); }));
    }
    this.scope.after(1.15, () => this.ui.setScore(r.score, false)); this.ui.streak(r.streak, this.mult()); this.showPlace();
    const s = res.me; let text;
    if (perfect) text = s.buffer > 90 ? 'Nobody near you, and well away from the door.' : s.buffer >= 4 ? 'Loads of room, and nothing to complain about.' : s.buffer >= 2 ? 'The most breathing room on offer.' : 'A tight squeeze, but nothing better was open.'; else text = `Close. Number ${res.ev.best.i + 1} was slightly better.`;
    this.ui.verdict({ kind: res.verdict, head: pick(HEADS[res.verdict]), text, gain, parts }, () => this.skip?.()); this.phase = 'result';
    await this.skippable(1.15); this.cam.wide(st, { k: 3, low: this.lowBy(st) }); this.readout(res, i); await this.skippable(perfect ? 1.75 : 2.7); this.phase = 'busy';
  }
  /** How far to tip the camera down so the verdict sits below the row. */
  lowBy(st) { return this.cam.portrait() ? 0 : (innerHeight < 520 ? 0.012 : 0.058) * this.cam.wideFrame(st).d; }
  mult() { return Math.min(3, 1 + Math.max(0, this.run.streak - 1) * 0.25); }

  async goBadly(i, res, spec) {
    const r = this.run, P = this.player, st = this.stage, late = i < 0, alerts = []; this.phase = 'busy'; r.streak = 0; r.lives--; r.results[r.round] = 'bad'; let text, head, keys = [];
    const here = this.chars.filter((c) => c.root.visible && c.kind !== 'leaver');
    if (late) {
      P.set('shame'); this.audio.dip(2.6); this.audio.fx('scratch'); const at = P.root.position; this.cam.show(() => { const port = this.cam.portrait(), o = { k: 4, roll: 0.05, focus: V(at.x, 1, at.z), blur: 0.7 }; return port ? [[at.x - st.dir * 1.3, 1.45, at.z + 4.4], [at.x - st.dir * 0.1, 0.5, at.z], { ...o, fov: 44 }] : [[at.x - st.dir * 0.9, 1.35, at.z + 4.2], [at.x - st.dir * 0.35, 0.76, at.z], o]; }); this.slowmo(0.5, 0.35); this.impact(V(at.x, 1.3, at.z), 0.8);
      const m = new THREE.Mesh(new THREE.CircleGeometry(0.5, 48), this.venues.current.s.puddle); m.rotation.x = -Math.PI / 2; m.position.set(at.x, 0.006, at.z + 0.08); m.scale.setScalar(0.01); this.engine.scene.add(m); this.engine.noReflect.add(m); this.accident = m; this.audio.fx('trickle');
      this.scope.tween(1.9, (k) => m.scale.set(0.01 + k * 1.05, 0.01 + k * 0.8, 1), ease.out); here.forEach((c, n) => this.scope.after(0.35 + n * 0.09, () => { c.lookTarget = P.headWorld(); c.mood = 'shock'; if (c.state === 'pee') c.set('stare'); }));
      head = 'Too late'; text = 'You ran out of time. Let us never speak of this.'; await this.scope.wait(0.7); this.audio.fx('trombone');
    } else {
      await this.approach(i); const top = res.me.reasons[0].key, said = whyWorse(res.me, res.ev.best), why = [said, top].find((k) => k === 'cloud' || k === 'puddle'); keys = res.me.reasons.filter((x) => x.c > 20).map((x) => RULE_OF[x.key]); if (!keys.length) keys = [RULE_OF[top]];
      head = pick(HEADS.bad); text = `${pick(WHY[said])} Number ${res.ev.best.i + 1} was the one.`; // said: what the best spot spared you, not merely your biggest penalty. why: the gag to play
      const goal = st.standAt(i), near = [...here].sort((a, b) => Math.abs(a.slot - i) - Math.abs(b.slot - i)), first = near.find((c) => Math.abs(c.slot - i) <= 3), sg = first ? Math.sign(first.slot - i) : Math.sign(st.cx - goal.x) || 1, off = first ? Math.min(1.3, Math.abs(first.slot - i) * SLOT * 0.5) : 0.3;
      this.audio.dip(2.4); this.audio.fx('scratch'); this.cam.kick(0.05); this.engine.fx.uFlash.value = 0.1;
      this.cam.show(() => { const port = this.cam.portrait(); return [[goal.x + sg * off + sg * 0.35, 1.55, port ? 5.4 : 3.6 + off * 0.6], [goal.x + sg * off, port ? 0.85 : 1.06, 0.5], { k: 6, roll: sg * 0.055, fov: port ? 42 : 30, focus: V(goal.x + sg * off * 0.5, 1.4, goal.z), blur: 0.85 }]; }); this.cam.zoom(0.1); this.slowmo(0.6, 0.22); this.impact(V(goal.x + sg * off * 0.5, 1.4, goal.z));
      P.set(why === 'cloud' ? 'cough' : why === 'puddle' ? 'yikes' : 'shame'); P.mood = 'strain'; P.lookTarget = first ? first.headWorld() : null; if (why === 'cloud') { this.audio.fx('cough'); this.scope.after(0.8, () => this.audio.fx('cough')); } if (why === 'puddle') { this.audio.fx('splash'); this.fx.splash(V(goal.x, 0.05, goal.z), 34, 0xf0d860); }
      near.forEach((c, n) => { if (Math.abs(c.slot - i) > 4) return; this.scope.after(0.22 + n * 0.16, () => { c.lookTarget = P.headWorld(); c.mood = n === 0 && why !== 'puddle' ? 'judge' : n % 2 ? 'shock' : 'judge'; if (c.state !== 'stance' && c.state !== 'walk') c.set('stare'); if (n < 2) { alerts.push(this.fx.bubble('alert', c, 0.6, 0.4)); this.audio.fx('alert'); } }); });
      this.sweating = true; await this.scope.wait(0.75); this.audio.fx('trombone');
    }
    this.shame = 0.75; this.ui.lives(r.lives); this.ui.streak(0); this.showPlace(); this.ui.broke(keys); this.audio.fx('stamp'); this.cam.kick(0.04);
    this.ui.verdict({ kind: 'bad', head, text, button: 'Continue' }, () => { this.audio.fx('click'); this.skip?.(); }); this.phase = 'result'; this.minRead = 0.5;
    const ev = res ?? judge(this.puzzle, this.puzzle.best); await this.skippable(1.9); this.shame = 0.25; for (const b of alerts) b.hide(); this.cam.wide(st, { k: 3, low: this.lowBy(st) }); this.readout(ev, i); st.setHover(this.puzzle.best, 1);
    await new Promise((f) => { this.skip = () => { this.skip = null; f(); }; }); this.sweating = false; this.shame = 0; this.phase = 'busy';
  }

  readout(res, you) {
    const st = this.stage; this.audio.fx('coin'); const slots = res.ev.slots.map((s) => ({ ...s, pct: s.available ? awkwardness(s.cost) : 0 })), top = new THREE.Vector3(); st.setHeat(slots.map((s) => (s.available ? heatColor(s.pct, s.i === res.ev.best.i) : null)), Math.max(0, you));
    this.ui.showAwkwardness(slots, res.ev.best.i, you, (i) => this.engine.project(top.set(st.slots[i].x, 2.2, 0.3)), this.cam.slotPx(st));
  }

  /** Him on one side of the picture, and room for a sign on the other (or below him, on an upright screen). */
  besidePanel(st) { this.rig.spare(V(st.cx, 1.62, 2.65)); this.cam.show(() => { const o = { k: 2, cut: true, focus: V(st.cx, 1.2, 2.65), blur: 0.75 }; return this.cam.portrait() ? [[st.cx + 0.3, 1.3, 7.6], [st.cx, 0.35, 2.6], { ...o, fov: 46 }] : [[st.cx + 1.0, 1.3, 7.6], [st.cx + 1.25 + clamp((this.cam.aspect - 1.6) * 1.6, 0, 0.95), 1.15, 1], { ...o, fov: 32 }]; }); }

  async clearVenue() {
    const r = this.run, L = LEVELS[r.level], good = r.results.filter((x) => x === 'perfect').length, bad = r.results.filter((x) => x === 'bad').length, stars = good === L.rounds.length ? 3 : good >= L.rounds.length * 0.6 && bad <= 1 ? 2 : 1, last = r.level === LEVELS.length - 1, healed = r.lives < 3 && !last, first = this.save.unlocked < LEVELS.length;
    if (healed) r.lives++; this.save.stars[r.level] = Math.max(this.save.stars[r.level] ?? 0, stars); this.save.unlocked = Math.max(this.save.unlocked, r.level + 1); this.save.best = Math.max(this.save.best, r.score); this.persist();
    this.engine.fx.uIris.value = 99; this.ui.lives(r.lives); const st = this.mount(L.venue, generate({ n: 5, occ: last ? 0 : 2, door: 'right' }, this.rng)), P = this.player; P.stop(); P.root.visible = true; P.lookTarget = null; P.mood = 'calm'; P.place(V(st.cx, 0, 2.6), 0.1); P.yawTarget = null; this.ui.showHud(false);
    if (last) await this.ovation(st); else {
      P.set('cheer'); this.phase = 'menu'; this.besidePanel(st); this.fx.confetti(V(st.cx, 2, 2.6), [st.venue.sign.bg, '#ffc400', '#ffffff'], 140); this.audio.fx('fanfare'); this.irisOpen(V(st.cx, 1.2, 2.6));
      this.fx.burst(V(st.cx, 1.5, 2.3), 0xffc400, 22); await this.scope.wait(1.1);
    }
    this.ui.menu(last ? 'All six beaten' : `${L.name} cleared`, this.ui.results(r.results) + this.ui.summary([...(healed ? [['Dignity', 'One back']] : []), ...(last ? [['Stars', `${this.save.stars.reduce((q, s) => q + (s ?? 0), 0)} of ${LEVELS.length * 3}`]] : []), ['Score', r.score, true]]) + (last ? `<p class="rank">${first ? '<b>Endless unlocked</b>' : ''}One night train, no stops. It only gets harder.</p>` : ''),
      [last ? ['Play Endless', () => this.start('endless')] : [`On to ${LEVELS[r.level + 1].name}`, () => { this.ui.close(); r.level++; r.round = 0; r.results = []; this.phase = 'busy'; this.flow(); }], ['Back to title', () => this.leaveToTitle(), 'quiet']], { stars, side: true });
    this.venues.prepare(last ? ENDLESS.venue : LEVELS[r.level + 1].venue); // while he reads it
  }

  /**
   * The end of the last washroom. One regular from each of the six stands and looks at him, as they have all night. Then somebody starts to
   * clap. A tap goes straight to the cheering.
   */
  async ovation(st) {
    const P = this.player, SPOTS = [[-0.8, 2.05], [0.84, 2.0], [-1.42, 1.45], [1.46, 1.4], [-0.58, 0.95], [0.62, 0.9]], TYPICAL = { office: (l) => l.tie, bar: (l) => l.fabric?.[0] === 'plaid', airport: (l) => l.hat, casino: (l) => l.hat, orbital: (l) => l.alien };
    const cast = LEVELS.map(({ venue }, i) => {
      let look; for (let k = 0; k < 40; k++) { look = randomLook(venue, this.rng); if (!TYPICAL[venue] || TYPICAL[venue](look)) break; }
      const [x, z] = SPOTS[i], c = new Character({ ...look, headphones: false }); c.place(V(st.cx + x, 0, z), Math.atan2(-x, 2.6 - z) * 0.5); c.lookTarget = P.headWorld(); c.mood = 'judge'; c.roomy = !['cowboy', 'tophat', 'bucket'].includes(look.hat); // his arms clear his hat
      this.engine.scene.add(c.root); this.chars.push(c); for (let k = 0; k < 40; k++) c.update(0.05); return c;
    });
    const [first, ...rest] = cast, colors = [...LEVELS.map((L) => VENUES[L.venue].sign.bg), '#ffc400', '#ffffff']; let cut = false, clapping = false; const beat = async (d) => { if (!cut) cut = await this.skippable(d); }, applaud = () => { if (!clapping) this.audio.fx('applause'); clapping = true; };
    this.audio.clapping(); this.audio.dip(4.2); this.phase = 'finale'; P.set('idle'); P.urgent = true; P.urge = 0.62; this.rig.spare(V(st.cx, 1.62, 2.6));
    this.cam.show(() => { const o = { k: 1.5, cut: true, focus: V(st.cx, 1.2, 2.4), blur: 0.35 }; return this.cam.portrait() ? [[st.cx + 0.2, 1.4, 11.2], [st.cx, 1.0, 1.8], { ...o, fov: 46 }] : [[st.cx + 0.3, 1.35, 7.1], [st.cx, 1.12, 1.6], { ...o, fov: 36 }]; });
    this.irisOpen(V(st.cx, 1.2, 2.6));
    const glance = (s) => V(st.cx + s * 1.6, 1.5, 3.7); // out of the corner of his eye: turned right round to them, he'd have no face
    await beat(1.2); P.lookTarget = glance(-1); await beat(0.75); P.lookTarget = glance(1); await beat(0.8); P.lookTarget = null;
    first.tempo = 1.55; first.set('clap'); await beat(0.7); P.lookTarget = glance(-1); await beat(1.25);
    if (!cut) { applaud(); rest.forEach((c, k) => this.scope.after(k * 0.2, () => { if (c.state !== 'idle') return; c.tempo = 3.7 + Math.random() * 0.9; c.mood = 'joy'; c.set('clap'); })); first.mood = 'joy'; first.tempo = 4; P.lookTarget = null; }
    await beat(1.3); applaud();
    P.lookTarget = null; P.urgent = false; P.set('cheer'); this.audio.fx('fanfare'); this.fx.burst(V(st.cx, 1.5, 2.3), 0xffc400, 22);
    for (const [k, c] of cast.entries()) { c.mood = 'joy'; c.lookTarget = null; c.tempo = 4 + Math.random() * 0.8; if (c.state === 'idle') c.set('clap'); if (c.roomy && k) this.scope.after(0.1 + Math.random() * 0.5, () => c.set('cheer')); }
    for (let k = 0; k < 9; k++) this.scope.after(k * 0.42, () => this.fx.confetti(V(st.cx + (k % 2 ? 1.25 : -1.25), 1.9, 2.2), colors, k < 2 ? 70 : 34));
    await this.scope.wait(cut ? 0.9 : 1.7);
    this.phase = 'menu'; this.cam.show(() => { // the sign covers more of a short screen, so there they stand further out of its way
      const o = { k: 2.2, focus: V(st.cx, 1.2, 2.4), blur: 0.35 }, a = clamp((this.cam.aspect - 1.6) / 0.6), tight = innerHeight < 520 ? 1 : 0;
      return this.cam.portrait() ? [[st.cx + 0.2, 1.5, 11.2], [st.cx, innerHeight < 720 ? -1.1 : -0.62, 2.6], { ...o, fov: 46 }] : [[st.cx + 1.3 + a + tight * 0.5, 1.4, 8.4], [st.cx + 1.4 + a * 1.1 + tight * 0.6, 1.1, 1.6], { ...o, fov: 34 + tight * 6 }];
    });
    await this.scope.wait(0.35);
  }

  gameOver() {
    const r = this.run, at = r.round + 1, record = r.endless ? r.record > 0 && at > r.record : r.score > this.save.best; if (!r.endless) this.save.best = Math.max(this.save.best, r.score); this.persist();
    const rank = RANKS.filter(([s]) => r.score >= s).pop()[1], st = this.stage, P = this.player; this.engine.fx.uIris.value = 99; this.chars.forEach((c) => { if (c.kind !== 'leaver') { c.lookTarget = P.headWorld(); c.mood = 'judge'; } }); this.ui.showHud(false); this.phase = 'menu'; this.audio.fx('over'); this.audio.play('lost'); this.shame = 0.5;
    P.stop(); P.lookTarget = null; P.place(V(st.cx, 0, 2.7), 0.15); P.yawTarget = null; P.set('facepalm'); this.mark.visible = false; this.besidePanel(st); this.irisOpen(V(st.cx, 1.2, 2.7));
    this.ending = { record, rank }; this.showEnding();
  }
  /** The sign at the end of a run. Shown again after a look at the scoreboard. */
  showEnding() {
    const r = this.run, { record, rank } = this.ending, perfect = ['Perfect picks', `${r.perfect} of ${r.rounds}`], pace = ['Average decision', `${(r.time / Math.max(1, r.rounds)).toFixed(1)} s`];
    const again = () => { this.shame = 0; this.start(r.endless ? 'endless' : r.level); }, out = ['Back to title', () => this.leaveToTitle(), 'quiet'], side = true;
    if (!r.endless) return this.ui.menu('Dignity lost', `<p class="rank">You leave as a<b>${rank}</b></p>` + this.ui.summary([perfect, ['Longest run', r.best], pace, [record ? 'New best score' : 'Score', r.score, true]]), [[`Retry ${LEVELS[r.level].name}`, again], out], { side });

    const rows = [perfect, pace, ['Score', r.score], ...(r.record && !record ? [['Your best', `Round ${r.record}`]] : []), [record ? 'New best round' : 'Round reached', r.round + 1, true]], body = `<p class="rank">You made it to<b>Carriage ${this.carriage + 1}</b></p>` + this.ui.summary(rows);
    const look = (load) => this.ui.board(load, r.posted?.me, () => this.showEnding()), retry = ['Retry Endless', again];
    if (!this.scores.online) return this.ui.menu('Dignity lost', body, [retry, out], { side });
    if (r.posted) return this.ui.menu('Dignity lost', body + this.ui.posted(r.posted), [retry, ['Scoreboard', () => look(() => this.scores.top()), 'alt'], out], { side, again: true });
    this.ui.menu('Dignity lost', body + this.ui.nameForm(this.save.name), [[...retry, 'alt'], out], { side, onKey: () => {} });
    this.ui.onName(async (name) => { r.posted = await this.scores.post(name, r); this.audio.fx('coin'); if (this.run === r && this.phase === 'menu') look(async () => r.posted.top); });
  }
  async leaveToTitle() { this.ui.close(); this.shame = 0; this.phase = 'busy'; this.scope.cancel(); await this.irisClose(this.player.headWorld()); this.toTitle(); }

  // ----------------------------------------------------------------- input
  choose(i) {
    if (this.phase !== 'choose' || this.paused || i < 0 || i >= this.stage.n) return;
    if (!isAvailable(this.puzzle, i)) { this.audio.fx('blocked'); this.cam.kick(0.02); const c = this.chars.find((q) => q.slot === i && q.kind !== 'leaver'); if (c && c.state !== 'walk') { c.lookTarget = this.player.headWorld(); c.mood = 'judge'; this.scope.after(0.9, () => { if (this.phase === 'choose') { c.lookTarget = null; c.mood = 'calm'; } }); } return; }
    this.phase = 'busy'; this.resolvePick(i);
  }
  setHover(i) { if (this.phase !== 'choose' || this.paused) return; if (i !== this.hover) { this.hover = i; if (i >= 0) this.audio.fx('hover'); } const ok = i >= 0 && isAvailable(this.puzzle, i); this.stage.setHover(ok ? i : -1); this.engine.canvas.style.cursor = ok ? 'pointer' : i >= 0 ? 'not-allowed' : ''; }
  pointerMove(nx, ny) { this.pointer.set(nx, ny); this.cam.mx = nx; this.cam.my = ny; this.usePointer = true; if (this.phase === 'choose') this.setHover(this.stage.pick(this.pointer, this.engine.camera)); else this.engine.canvas.style.cursor = ''; }
  advance() { if (this.skip && (this.phase !== 'result' || !(this.minRead > 0))) { this.skip(); return true; } return false; }
  tap(nx, ny) { this.pointerMove(nx, ny); if (this.phase === 'choose') this.choose(this.hover); else if (this.phase === 'arrive' || this.phase === 'result' || this.phase === 'finale') this.advance(); }

  key(e) {
    const k = e.key.length > 1 ? e.key : e.key.toLowerCase(); if (this.ui.modal) { if (k === 'Escape' || ((k === ' ' || k === 'Enter') && !document.activeElement?.closest?.('.veil'))) { e.preventDefault(); this.ui.modal.onKey?.(); } return; }
    if (k === 'm') { this.toggleMute(); this.toTitleButtons(); return; }
    if (k === 'f') { if (full.can()) full.set(!full.on); return; }
    if (this.phase === 'title') { if ((k === 'Enter' || k === ' ') && !document.activeElement?.matches?.('.title :focus-visible')) { e.preventDefault(); this.ui.play(); } return; } // straight in, unless he's tabbed to something else
    if (k === 'Escape' || k === 'p') { e.preventDefault(); this.pause(); return; }
    if (this.phase === 'choose') {
      if (/^[0-9]$/.test(k)) this.choose(k === '0' ? 9 : +k - 1);
      const d = k === 'ArrowLeft' || k === 'a' ? -1 : k === 'ArrowRight' || k === 'd' ? 1 : 0;
      if (d) { e.preventDefault(); this.usePointer = false; let i = this.hover < 0 ? (d > 0 ? -1 : this.stage.n) : this.hover; do i += d; while (i >= 0 && i < this.stage.n && !isAvailable(this.puzzle, i)); if (i >= 0 && i < this.stage.n) this.setHover(i); }
      if (k === 'Enter' || k === ' ') { e.preventDefault(); if (document.activeElement?.closest?.('#ui')) document.activeElement.blur(); this.choose(this.hover); }
    } else if ((k === 'Enter' || k === ' ') && this.advance()) e.preventDefault();
  }
  tool(a) { document.activeElement?.blur?.(); if (a === 'mute') this.toggleMute(); if (a === 'pause') this.pause(); if (a === 'book' && !this.ui.modal) { this.hold(true); this.ui.handbook(new Set(this.save.known), () => this.hold(false)); } }
  /** The loose cannon keeps up a stream of unprintable symbols, and can be heard when he really gets going. */
  mutter(c, dt) {
    if ((c.spit = (c.spit ?? 0) - dt) <= 0) { c.spit = c.rage > 0.5 ? 0.14 : 0.36; this.fx.curse(c); }
    const loud = c.rage > 0.5; if (loud && !c.loud && this.phase !== 'title' && this.phase !== 'menu') this.audio.fx('mutter'); c.loud = loud;
  }
  hold(on) { this.paused = on; this.audio.muffle(on); }
  pause() {
    if (this.ui.modal || this.phase === 'title' || this.phase === 'menu') return; this.hold(true);
    const back = () => { this.ui.close(); this.hold(false); };
    this.ui.menu('Paused', '', [['Keep going', back], ['Handbook', () => this.ui.handbook(new Set(this.save.known), () => { this.hold(false); this.pause(); }), 'alt'], ['Settings', () => this.openSettings(() => { this.hold(false); this.pause(); }), 'alt'], ['Quit to title', () => { this.hold(false); this.leaveToTitle(); }, 'quiet']]);
  }

  // ---------------------------------------------------------------- update
  update(dtRaw, t, real = dtRaw) {
    const dt = this.paused ? 0 : dtRaw, f = this.engine.fx, e = this.engine;
    if (this.slow > 0) this.slow -= real; else e.timeScale = e.timeScale > 0.98 ? 1 : damp(e.timeScale, 1, 5, real);
    if (this.lines > 0.001 || f.uLines.value > 0.001) { this.lines = damp(this.lines ?? 0, 0, 1.7, real); f.uLines.value = this.lines < 0.02 ? 0 : this.lines; if (this.linesFrom) { const q = e.project(this.linesFrom); f.uLinesAt.value.set(clamp(q.x / innerWidth), clamp(1 - q.y / innerHeight)); } }
    this.minRead = Math.max(0, (this.minRead ?? 0) - dt);
    this.scope.update(dt); if (!this.stage) return; this.stage.update(dt);
    if (this.phase === 'choose' && !this.paused) {
      this.clock += dt; const k = this.clock / this.limit; this.ui.bladder(Math.min(1, k), this.limit - this.clock); this.player.urge = 0.12 + k * 0.88; this.player.mood = k > 0.7 ? 'strain' : 'calm'; this.audio.tension = k > 0.6 ? (k - 0.6) * 2.5 : 0; this.danger = clamp((k - 0.62) / 0.38) * (0.55 + 0.45 * Math.sin(t * (6 + k * 7)));
      const left = this.limit - this.clock, gap = left < 1.6 ? 0.2 : left < 3.2 ? 0.4 : 1; if (left < 5 && this.clock - this.lastTick > gap) { this.lastTick = this.clock; this.audio.fx('tick', clamp(1 - left / 5)); if (left < 3.2 && !(left < 1.6 && (this.beat = !this.beat))) this.audio.fx('heart'); if (left < 3) this.fx.sweat(this.player.headWorld()); }
      const b = this.blackout; if (b && this.clock > b.next) { b.on = !b.on; this.powerT = b.on ? 1 : 0; this.audio.fx(b.on ? 'buzz' : 'power'); b.next = this.clock + (b.on ? 0.5 : 2.7); }
      if (k >= 1) { this.phase = 'busy'; this.resolvePick(-1); }
    } else this.danger = damp(this.danger ?? 0, 0, 6, dt);
    if (this.sweating && Math.random() < dt * 3) this.fx.sweat(this.player.headWorld());

    // lights
    const prev = this.power; this.power = this.powerT > this.power ? (Math.random() < 0.25 && this.power < 0.9 ? this.power * 0.6 : damp(this.power, 1, 16, dt)) : damp(this.power, this.powerT, 20, dt); if (Math.abs(prev - this.power) > 1e-4) { this.stage.setPower(this.power); dimRim(this.power); }
    const torch = this.rig.torch, dark = 1 - this.power; if (dark > 0.02 || torch.intensity > 0) {
      const ray = new THREE.Raycaster(); if (this.usePointer !== false) { ray.setFromCamera(this.pointer, this.engine.camera); const hit = ray.ray.intersectPlane(new THREE.Plane(V(0, 0, 1), -0.3), V(0, 0, 0)); if (hit) { hit.y = Math.max(0.4, hit.y); this.torchAt.lerp(hit, 1 - Math.exp(-16 * dt)); } } else if (this.hover >= 0) this.torchAt.lerp(V(this.stage.slots[this.hover].x, 1.05, 0.3), 1 - Math.exp(-10 * dt));
      const c = this.engine.camera.position, d = c.distanceTo(this.torchAt); torch.position.set(c.x, c.y - 0.4, c.z); torch.target.position.copy(this.torchAt); torch.angle = Math.atan(1.12 / d); torch.distance = d + 8; torch.intensity = dark * (16 + d * 3.2);
    }
    if (this.mark.visible) { const p = 0.5 + 0.5 * Math.sin(t * 6); this.mark.material.opacity = 0.55 + p * 0.45; this.mark.scale.setScalar(0.94 + p * 0.1); if (this.phase !== 'choose') this.mark.visible = false; }

    // where he'd be standing
    const on = this.phase === 'choose' && this.hover >= 0 && isAvailable(this.puzzle, this.hover), g = this.ghost, st = this.stage;
    if (on && (this.ghostAt !== this.hover || !g.root.visible)) { this.ghostAt = this.hover; g.place(st.standAt(this.hover), BACK); g.setGhost(0.02); }
    g.setGhost(damp(g.ghostK ?? 0, on ? (0.52 + 0.08 * Math.sin(t * 5)) * (0.25 + 0.75 * this.power) : 0, on ? 14 : 22, dt)); if (g.root.visible) g.update(dt);
    if (this.phase === 'choose') this.player.lookTarget = on ? V(st.slots[this.hover].x, 1.1, 0.2) : null;
    for (const c of this.chars) if (c.glanceUntil && c.t > c.glanceUntil) { c.glanceUntil = 0; if (this.phase !== 'result' || c.state === 'pee' || c.state === 'stance' || c.state === 'smoke') { c.lookTarget = null; c.mood = 'calm'; } }

    // feet
    const lean = -this.cam.lean(t); for (const c of [...this.chars, this.player, g]) c.leanBy(lean);
    for (const c of [...this.chars, this.player]) { if (!c.root.visible) continue; c.update(dt); if (c.wild && dt > 0) this.mutter(c, dt); if (c.state === 'clap' && c.tempo < 2) { const n = Math.floor(c.claps); if (n > (c.clapN ?? 0)) { c.clapN = n; this.audio.fx('clap'); } } if (c.state === 'walk') { const n = Math.floor(c.phase / Math.PI); if (n !== c.stepN) { c.stepN = n; this.audio.fx('step', c === this.player ? 1 : 0.35); } } }
    this.shadows.update([...this.chars, this.player]); this.fx.update(dt, t, this.power); this.cam.update(dt, t); this.ui.track(); this.ui.update(dtRaw, t);
    f.uDanger.value = Math.max(0, this.danger ?? 0); f.uShame.value = damp(f.uShame.value, this.shame ?? 0, 5, dt); f.uFlash.value = damp(f.uFlash.value, 0, 7, dt); f.uDim.value = damp(f.uDim.value, 0, 6, dt);
  }
}
