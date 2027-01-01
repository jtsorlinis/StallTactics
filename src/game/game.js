// The run: venues, rounds, verdicts and everything the player sees happen.
import * as THREE from 'three';
import { LEVELS, ENDLESS, Playlist, endlessRound, carriageSign } from './levels.js';
import { generate, judge, makeRng, awkwardness, inCloud, isAvailable, whyWorse } from './rules.js';
import { buildStage } from '../world/stage.js';
import { SLOT } from '../world/row.js';
import { PHONE, TOUCH, view } from '../core/device.js';
import { buildPuddle, inPuddle } from '../world/puddle.js';
import { VENUES } from '../world/venues.js';
import { reservedTexture } from '../world/kit.js';
import { Character, randomLook, agitate, setRim, setBounce, dimRim, tidyWardrobe } from '../world/character.js';
import { ContactShadows } from '../world/shadows.js';
import { PLAYER_HEAD } from '../world/faces.js';
import { Scope, clamp, damp, ease, lerp } from '../core/tween.js';
import { heatColor, full } from '../ui/ui.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const BACK = Math.PI; // facing the wall
const TITLE = 1.14; // how far right of the middle he stands on the title, in the gap between two men
const LANES = { out: 1.46, in: 2.1 }; // how far from the wall people walk, so that those on their way out don't meet those on their way in
const CALLER = { near: 0.12, far: 1.3 }; // how far in from the wall he stops, who only looked round the door: on the sill, or clear of the row if we're looking along it
const WAYS = [[2.1, 1], [2.1, 1.2], [2.6, 1], [2.1, 0.82], [2.6, 1.2], [1.5, 1.25], [1.5, 0.8], [2.6, 0.82], [2.1, 1.45], [2.6, 1.45], [2.1, 0.66], [2.6, 0.66], [1.5, 0.62], [2.1, 0.52]]; // for him: which lane, and how much faster than usual
const BOUNCE = { office: [0xd9cfc4, 0.62], bar: [0x9a5a44, 0.3], airport: [0xc3cad0, 0.56], stadium: [0xb5b1a2, 0.5], casino: [0xcf9a68, 0.46], orbital: [0x6f8fd0, 0.5], express: [0x9fb0ae, 0.46] };
const RIM = { office: [0xbfe2ff, 0.4], bar: [0xff6fb0, 0.5], airport: [0xdcebff, 0.45], stadium: [0xfff1c4, 0.4], casino: [0xffc46a, 0.5], orbital: [0x6fe4ff, 0.6] };
// The light behind him when he gets it right: its colour, how much it brings up the wall, and how much of it hangs in the air. Dark stone needs more of the last.
const RAYS = { office: [0xe2fff4, 2.4, 0.26], bar: [0xffb060, 3, 0.34], airport: [0xdcebff, 3, 0.42], stadium: [0xffe2ae, 2.2, 0.24], casino: [0xffc25e, 3, 0.46], orbital: [0x86f0ff, 3, 0.36], train: [0xffd296, 2.6, 0.34] };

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
  view: ['In plain view of the door. There was a spot further in.'],
};
const RULE_OF = { room: 'gap', spare: 'gap', between: 'gap', adjacent: 'gap', adjacentWall: 'divider', stance: 'stance', oneGap: 'gap', puddle: 'puddle', junior: 'junior', cloud: 'cloud', door: 'door' };
const RANKS = [[0, 'Bathroom menace'], [800, 'Nervous first-timer'], [2500, 'Respectful citizen'], [5000, 'Seasoned regular'], [8500, 'Master of the buffer'], [12500, 'Porcelain grandmaster']];
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export class Game {
  constructor({ engine, rig, venues, fx, ui, audio, cam, save, persist, scores }) {
    Object.assign(this, { engine, rig, venues, fx, ui, audio, cam, save, persist, scores });
    this.scope = new Scope(); this.chars = []; this.phase = 'idle'; this.hover = -1; this.pointer = new THREE.Vector2(0, 0); this.paused = false; this.power = 1; this.powerT = 1; this.rng = makeRng((Math.random() * 1e9) | 0); this.songs = new Playlist(this.rng);
    this.player = new Character(null, { player: true }); engine.scene.add(this.player.root); this.player.root.visible = false; this.player.watched = engine.camera.position;
    this.ghost = new Character(null, { player: true, ghost: true }); this.ghost.set('pee'); this.ghost.setGhost(0); engine.scene.add(this.ghost.root); engine.noReflect.add(this.ghost.root);
    this.mark = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.08), new THREE.MeshBasicMaterial({ map: reservedTexture(), transparent: true, opacity: 0.97, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5 })); this.mark.rotation.x = -Math.PI / 2; this.mark.visible = false; engine.scene.add(this.mark); engine.noReflect.add(this.mark);
    this.upright = cam.portrait(); cam.free = () => ui.free(); cam.side = () => ui.side(); this.shadows = new ContactShadows(engine); this.accident = null; this.torchAt = V(0, 1, 0); this.torchWas = V(0, 1, 0); this.footT = 0;
  }

  // ------------------------------------------------------------ scene setup
  teardown() { this.lit = this.engine.lit = []; this.engine.haze = this.engine.said = []; this.engine.also = null; this.engine.fx.uShame.value = 0; /* or whoever was caught out here would be lit in the next room too, when he and the smoke are gone */ this.chars.forEach((c) => c.dispose()); this.chars = []; this.outside?.dispose(); this.outside = null; tidyWardrobe(); this.fx.clear(); this.wading = null; this.ui.clearLabels(); this.ui.hideVerdict(); this.mark.visible = false; if (this.accident) { this.accident.removeFromParent(); this.engine.noReflect.delete(this.accident); this.accident = null; } this.stage?.dispose(); this.stage = null; }

  mount(venueName, puzzle) {
    this.press = null;
    this.engine.fx.uTitleScale.value = this.phase === 'title' ? 1 : 0;
    this.teardown();
    const st = (this.stage = buildStage(this.engine, this.rig, this.venues, venueName, puzzle));
    this.puzzle = puzzle; this.venueName = venueName;
    this.fx.near = st.pitch / SLOT; this.fx.lid = st.upright ? st.underPlates : 1e3;
    if (st.mood) setRim(st.mood.tint, 0.79);
    else setRim(...RIM[venueName]);
    setBounce(...BOUNCE[venueName]);
    this.ui.theme(venueName);
    const crowd = st.venue.crowd?.(st.mood); this.cam.sway = st.mood?.sway ?? 0; this.audio.rush = st.mood?.rush ?? 0; this.audio.room(venueName);
    this.power = this.powerT = 1; st.setPower(1); this.rig.torch.intensity = 0;
    this.crowd = crowd; this.worn = new Set();
    puzzle.slots.forEach((s, i) => {
      st.slots[i].available = isAvailable(puzzle, i);
      const o = s.occupant; if (!o) return;
      const look = this.dress(o.kind);
      if (o.kind === 'smoker') look.headphones = false;
      const c = new Character(look);
      if (!puzzle.quiet) c.fitUnder(1.9); c.snug = clamp((SLOT - st.pitch) / 0.28);
      c.slot = i; c.kind = o.kind; c.at = st.standAt(i); this.engine.scene.add(c.root); this.chars.push(c);
      if (o.kind === 'incoming') { c.place(V(st.doorX - st.dir * 0.9, 0, LANES.in), -st.dir * Math.PI / 2); c.set('idle'); } else c.place(c.at, BACK);
      if (o.kind === 'normal') c.set('pee');
      if (o.kind === 'stance') c.set('stance');
      if (o.kind === 'smoker') { c.smokeSide = -o.dir; c.tucked = !!puzzle.dividers?.[o.dir < 0 ? i - 1 : i]; c.set('smoke'); c.hold('cigar', o.dir < 0 ? 'R' : 'L'); c.cloud = this.fx.cloud(st.slots[i].x, o.dir, st.pitch, st.upright ? Math.min(2, o.dir < 0 ? i : st.n - 1 - i) : 2 /* on an upright phone the way out is close by the row, and smoke over that would only look like a rule there isn't */, st.upright ? st.mid : null, c.tip); }
      if (o.kind === 'leaver') { c.set('pee'); st.slots[i].busy = st.upright; } // seen from low down, the footprints he's standing on would look like slippers
      for (let k = 0; k < 40; k++) c.update(0.05); // settle into the pose
    });
    const m = (this.accident = buildPuddle(this.venues.current.s, 3)); m.visible = false; this.engine.scene.add(m); this.engine.noReflect.add(m); // in case he leaves it too late
    if (puzzle.played && puzzle.slots.some((_, i) => { const res = judge(puzzle, i); return res.verdict === 'violation' && this.blame(res) === 'door'; })) this.outside = this.passerBy();
    this.seat = null; this.engine.warm((ms) => this.venues.paint(ms));
    return st;
  }

  /** Another man for this room: nobody with the same clothes, hat or head of hair as somebody else, or as near to that as there is a wardrobe for. */
  dress(kind) {
    const used = this.worn; let look;
    for (let k = 0; k < 18; k++) {
      look = randomLook(this.crowd ? this.rng.pick(this.crowd) : this.venueName, this.rng); if (kind === 'stance') look = agitate(look); const top = `top ${look.fabric ?? look.shirt}`, head = look.hat ? `hat ${look.hat}${look.hatColor}` : `hair ${look.hair}${look.hairColor}${look.wild ? '' : look.skin}`; if (used.has(top) || (k < 12 && used.has(head)) || (k < 6 && !look.hat && used.has(`cut ${look.hair}`))) continue;
      for (const id of [top, head, `cut ${look.hat ? '' : look.hair}`]) used.add(id); break;
    }
    return look;
  }

  // ---------------------------------------------------------------- title
  async toTitle() {
    this.scope.cancel(); this.sweating = false; this.phase = 'title'; this.ui.close(); this.ui.showHud(false); this.ui.leave(); this.ui.hideVerdict(); this.engine.fx.uDanger.value = this.engine.fx.uShame.value = this.engine.fx.uDim.value = 0; this.danger = this.shame = 0; this.audio.tension = 0;
    const venue = this.save.unlocked >= LEVELS.length ? ENDLESS.venue : LEVELS[this.save.unlocked].venue;
    const p = generate({ n: 6, occ: 3, door: 'right' }, this.rng), men = p.slots.map((s) => s.occupant).filter(Boolean); for (const s of p.slots) s.occupant = null; for (const k of [2, 4, 5]) p.slots[k].occupant = men.pop() ?? null; p.quiet = true; // nobody behind the name, and nobody right behind him
    const st = this.mount(venue, p); this.audio.play('title', venue, { next: venue === ENDLESS.venue ? this.songs.next : venue });
    this.player.root.visible = true; this.player.urgent = false; this.player.mood = 'calm'; this.player.stop(); this.player.lookTarget = null; this.player.urge = 0.55; this.player.place(V(st.cx + TITLE, 0, 2.5), 0.2); this.player.yawTarget = null; this.player.set('dance');
    this.ui.title(this.save, { play: () => this.start(this.save.unlocked % LEVELS.length), endless: () => this.start('endless'), venues: () => this.ui.venues(this.save, (i) => this.start(i)), ...(this.scores.online && { board: () => this.ui.board(() => this.scores.top()) }), book: () => this.ui.handbook(new Set(this.save.known), () => {}), settings: () => this.openSettings(() => {}), mute: () => { this.toggleMute(); this.toTitleButtons(); } });
    this.cam.show(() => {
      const x = st.cx + TITLE, o = { k: 1.4, cut: true, focus: V(x, 1.2, 2.5), blur: 0.45 };
      if (this.cam.portrait()) {
        // Keep both his head and his shoes in the gap between the words and the buttons.
        const [above, below] = this.ui.titleGap(), fov = 48, lens = Math.tan(fov * Math.PI / 360);
        const d = clamp(1.05 / (lens * (below - above)), 5.15, 10);
        const y = 0.89 + (below + above - 1) * lens * d;
        return [[x + d * 0.34, 1.26, 2.5 + d * 0.94], [x - d * this.cam.aspect * 0.18, y, 2.5], { ...o, parallax: 0.45, fov }];
      }
      // Clear the controls on wide screens and in small, low windows, and keep the
      // last letters of the name off the man at 3 when the window is squarer.
      const off = clamp((this.cam.aspect - 1.5) * 2.1, 0.42, 1.9) + clamp((800 - view.w) / 160, 0, 1.5) * 0.68;
      return [[st.cx + 2.9, 1.2, 6.9], [st.cx - 0.36 - off, 1.14, 1], { ...o, parallax: 0.76, fov: 32 }];
    });
    this.dark().then(() => this.irisOpen(V(st.cx + TITLE, 1.2, 2.5)));
    const wander = () => this.scope.after(3 + Math.random() * 4, () => { const c = pick(this.chars); c.lookTarget = this.player.headWorld(); c.mood = 'judge'; this.scope.after(2.2, () => { c.lookTarget = null; c.mood = 'calm'; wander(); }); }); wander();
  }
  toTitleButtons() { const b = document.querySelector('.title [data-a=mute]'); if (b) b.innerHTML = this.ui.q('[data-a=mute]').innerHTML; }

  openSettings(done) { this.ui.settings(this.save.settings, (k, v) => { this.save.settings[k] = v; if (k === 'saver') this.applyQuality(); else { this.save.muted = false; this.applyVolume(); } this.persist(); }, done); }
  applyVolume() { const s = this.save.settings; this.audio.setVolumes(this.save.muted ? 0 : s.music, this.save.muted ? 0 : s.sfx); this.ui.muted(this.save.muted); }
  /** Left to itself it starts with what this machine could manage last time, so that it doesn't stutter through the title again to find out. On another day it tries for one better: it may only have been hot, or busy. */
  applyQuality() {
    const e = this.engine, { saver } = this.save.settings, was = this.save.eased, today = new Date().toDateString(), last = e.constructor.TIERS.length - 1; e.saver = saver; e.onEase = (tier) => { this.save.eased = { tier, day: today }; this.persist(); };
    e.setTier(saver ? last : was ? clamp(was.tier - (was.day === today ? 0 : 1), 0, last) : 0);
  }
  toggleMute() { this.save.muted = !this.save.muted; this.applyVolume(); this.persist(); }

  // --------------------------------------------------------------- staging
  /** Drops to slow motion for `sec` real seconds, then eases back to speed. */
  slowmo(sec, scale = 0.25) { if (!this.cam.calm) { this.slow = sec; this.engine.timeScale = scale; } }
  /** Comic-book speed lines closing in on a point in the room. */
  impact(p, k = 1) { if (!this.cam.calm) { this.linesFrom = p; this.lines = k; } }
  /** Somebody glances over, then goes back to minding his own business. */
  glance(c, sec = 1.1, mood = 'calm') { if (!c || c.state === 'walk') return; c.lookTarget = this.player.headWorld(); c.mood = mood; c.glanceUntil = c.t + sec; }

  // ------------------------------------------------------------------ iris
  irisAt(p) { const q = this.engine.project(p), f = this.engine.fx; f.uIrisAt.value.set(clamp(q.x / view.w, 0.05, 0.95), clamp(1 - q.y / view.h, 0.1, 0.9)); }
  /** Size of the man-shaped window: pops up, holds for a beat, then rushes past the camera. */
  irisSize(k) { return k >= 1 ? 99 : k < 0.34 ? 0.4 * ease.outBack(k / 0.34) : k < 0.46 ? 0.4 : 0.4 * Math.exp(3.7 * ((k - 0.46) / 0.54) ** 1.35); }
  irisOpen(p, d = 0.8) {
    const f = this.engine.fx; this.cam.update(0, 0); this.engine.camera.updateMatrixWorld(); this.irisAt(p);
    if (this.cam.calm) { f.uIris.value = 99; f.uDim.value = 1; return this.scope.tween(0.3, (k) => { f.uDim.value = 1 - k; }, ease.linear); }
    f.uIris.value = 0; return this.scope.tween(d, (k) => { f.uIris.value = this.irisSize(k); }, ease.linear);
  }
  irisClose(p, d = 0.62) {
    const f = this.engine.fx; this.irisAt(p); this.audio.fx('whoosh');
    if (this.cam.calm) { const from = f.uDim.value; return this.scope.tween(0.25, (k) => { f.uDim.value = from + (1 - from) * k; }, ease.linear); }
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

  /** Waits, in the dark, until `done` says so. */
  dark(done = () => this.engine.warmed()) { const f = this.engine.fx; return this.scope.until(() => { if (this.cam.calm) f.uDim.value = 1; else f.uIris.value = 0; return !(this.engine.idle = !done()); }); }

  async arrive(L, { n, stars = 0, carriage }) {
    this.ui.showHud(false); this.ui.theme(L.venue); this.ui.arrive(L, stars); await this.dark(() => this.venues.bake(L.venue)); // the sign goes up first, so there's something to look at while the room's got ready
    // Somebody's at the middle of the row, or just past it, to look round as you come in.
    const seat = Math.ceil(n / 2); let p; for (let k = 0; k < 24 && !p?.slots[seat].occupant; k++) p = generate({ n, occ: Math.max(1, Math.floor(n / 2.6)), door: 'right' }, this.rng);
    const st = this.mount(L.venue, { ...p, carriage }), him = this.chars.find((c) => c.slot === seat) ?? this.chars[0]; this.player.root.visible = false;
    if (this.run.endless) this.audio.play(this.songs.take(), L.venue, { next: this.songs.next, top: true }); else this.audio.play(L.venue);
    // He stands on the right, clear of the sign, or above it on an upright screen.
    this.cam.show(() => {
      const tall = this.cam.portrait(), [back, lead, fov, side] = tall ? [6.1, 1.5, 46, 0.12] : [4.85, 1.95, 32, 0.62], across = side * Math.tan(fov * Math.PI / 360) * this.cam.aspect;
      const x = him.at.x - (back - him.at.z) * (lead + back * across) / (back - lead * across);
      return [[x, tall ? 1.35 : 1.2, back], [x + lead, tall ? 0.8 : 1.16, 0], { k: 2, fov, cut: true, drift: tall ? 0.3 : 0.15, parallax: 0.3 }];
    }); this.phase = 'arrive';
    await this.dark(); this.irisOpen(him.headWorld());
    this.scope.after(0.95, () => { him.lookTarget = this.engine.camera.position.clone(); him.glanceUntil = him.t + 1.75; }); this.scope.after(1.55, () => him.nod());
    await this.skippable(3.1); this.ui.leave(); this.phase = 'busy'; await this.irisClose(him.headWorld());
  }
  /** Waits, unless a tap or a key cuts it short, and says which. */
  skippable(d) { return new Promise((res) => { let done = false; const f = (cut) => { if (!done) { done = true; this.skip = null; res(cut); } }; this.skip = () => f(true); this.scope.after(d, () => f(false)); }); }

  async round(spec, venue) {
    const r = this.run, p = generate(spec, this.rng, this.lastBest); this.lastBest = p.best; p.carriage = spec.carriage; p.played = true; const st = this.mount(venue, p), P = this.player;
    this.showPlace(); this.ui.inPlay([]); this.ui.bladder(0, spec.time);
    P.root.visible = true; P.urgent = false; P.mood = 'calm'; P.lookTarget = null; P.urge = 0.15; P.yawTarget = null; P.stop(); P.place(st.doorIn, 0); P.set('idle'); this.hover = -1; this.choice = null; this.danger = this.shame = 0;
    this.cam.show(() => [[st.doorX - st.dir * 1.5, 1.55, 4.4], [st.doorX + st.dir * 0.1, 1.1, 0], { k: 3, cut: true, focus: P.root.position, blur: 0.62 }]); // whatever is beyond the door is only there to be somewhere else
    this.phase = 'busy'; await this.dark();
    if (spec.rule && !this.save.known.includes(spec.rule)) { this.engine.fx.uIris.value = 99; this.engine.fx.uDim.value = 0; await this.ui.ruleCard(spec.rule); this.save.known.push(spec.rule); this.persist(); }
    const total = r.endless ? 0 : LEVELS[r.level].rounds.length, half = !r.endless && r.round * 2 === total, mend = half && r.lives < 3; if (mend) r.lives++; // half way through a washroom, one Dignity back
    this.ui.showHud(true); this.scope.after(0.5, () => this.ui.callout(r.endless ? (r.record && r.round === r.record ? 'New best' : `Round ${r.round + 1}`) : r.round === total - 1 ? 'Last round' : half ? `Halfway${mend ? '<small>One Dignity back</small>' : ''}` : `Round ${r.round + 1}`));
    if (mend) this.scope.after(1.0, () => { this.ui.lives(r.lives, true); this.audio.fx('star', 2); }); // once the sign is on screen to see him get up
    // The opening follows the figure behind the door. Clear his face before he crosses the sill.
    this.irisOpen(V(st.doorX, 1.04, -0.66), 0.61); st.openDoor(true); this.audio.fx('door');
    const heads = [...this.chars].filter((c) => c.kind !== 'leaver' && c.kind !== 'incoming').sort((a, b) => Math.abs(a.root.position.x - st.doorX) - Math.abs(b.root.position.x - st.doorX)); heads.slice(0, 2).forEach((c, n) => this.scope.after(0.75 + n * 0.4, () => this.glance(c, 0.9 + n * 0.3)));
    const spot = this.cam.waitSpot(st); for (const c of this.chars) if (c.kind === 'incoming') c.place(V(st.dir * Math.min(st.dir * st.doorX - 0.9, st.dir * spot.x - 0.75), 0, LANES.in), -st.dir * Math.PI / 2); // clear of where he'll be waiting
    const walkIn = P.walk([st.doorOut, spot], clamp((2.4 + spot.distanceTo(st.doorOut)) / 1.75, 2.5, 5.6), this.waitYaw()); this.rig.reach(spot.z); // further to go on an upright screen, so he jogs
    await this.scope.wait(0.48);
    this.cam.wide(st, { k: 2.85, low: 0.14, focus: P.root.position, blur: this.cam.portrait() ? 0 : 0.55 }); // on an upright screen he's a small part of the picture, and the row is what there is to look at
    await walkIn; this.takePlace(); this.cam.wide(st); st.openDoor(false); this.scope.after(0.25, () => this.audio.fx('shut'));
    this.ui.inPlay(this.rulesInPlay(p, spec));

    // ---- go
    this.fx.doorX = st.doorX; for (const c of this.chars) if (c.kind === 'leaver') { this.fx.bubble('leave', c, 0.62, 0.48); this.leaveScene(c); }
    for (const c of this.chars) {
      if (c.kind === 'incoming') { c.bubble = this.fx.bubble('arrive', c, 0.62, 0.48); this.mark.visible = true; this.mark.position.set(c.at.x, 0.009, 0.8); this.mark.scale.x = st.pitch / SLOT; c.walk(...this.clearWay(c, [1.15, 1.35, 1, 1.6, 0.85, 1.9].map((v) => [[V(c.at.x, 0, LANES.in), c.at], v, BACK]))).then(() => { c.set('pee'); c.bubble.hide(); }); }
    }
    st.showFeet = true; P.set('dance'); this.phase = 'choose'; this.ui.choosing(true, this.tip(st)); this.clock = 0; this.limit = spec.time; this.blackout = spec.blackout ? { next: Math.min(2.4, spec.time * 0.4), on: true } : null; this.lastTick = 0;
    const i = await new Promise((res) => { this.resolvePick = res; }); P.lookTarget = null; for (const b of this.fx.bubbles) b.hide(); // who's coming and who's going has done its job
    this.pointerAway(); r.time += this.clock; r.rounds++; st.showFeet = false; st.setHover(-1); this.ui.choosing(false); this.blackout = null; this.powerT = 1; this.audio.tension = 0;
    const res = i < 0 ? null : judge(p, i);
    if (res && res.verdict !== 'violation') await this.goWell(i, res, spec); else await this.goBadly(i, res, spec);
    const alive = r.lives > 0; this.ui.inPlay([]); this.ui.hideVerdict(); this.ui.clearLabels(true); await this.irisClose(P.headWorld()); return alive;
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
  /** The window has changed shape. If that's a phone being turned over while somebody's choosing, the clock stops until he says he's ready. The room keeps the layout it was built with, and the next one gets the new one. */
  resized() {
    this.pointerCancel(); const upright = this.cam.portrait(); if (PHONE && upright !== this.upright && this.phase === 'choose') this.pause(); this.upright = upright;
    this.cam.refit(); this.fx.corners = this.ui.corners();
    if (this.phase === 'choose') this.takePlace();
    if (this.ui.marks) this.ui.sizePins(this.cam.slotPx(this.stage));
  }

  /** Whether to show the gesture hint. Once is enough. */
  tip(st) { if (this.save.turned || !this.cam.portrait() || this.cam.slotPx(st) > 48 || !TOUCH) return false; this.save.turned = true; this.persist(); return true; }

  rulesInPlay(p, spec) {
    const k = ['gap', 'door'], has = (f) => p.slots.some(f);
    if (has((s) => s.broken)) k.push('broken'); if (has((s) => s.puddle)) k.push('puddle'); if (p.dividers.some(Boolean)) k.push('divider'); if (has((s) => s.junior)) k.push('junior');
    for (const [kind, rule] of [['leaver', 'leaver'], ['incoming', 'incoming'], ['stance', 'stance'], ['smoker', 'cloud']]) if (has((s) => s.occupant?.kind === kind)) k.push(rule);
    if (spec.blackout) k.push('blackout'); return k.filter((x) => this.save.known.includes(x));
  }

  async leaveScene(c) {
    const st = this.stage, out = [[V(c.at.x, 0, LANES.out), V(st.doorX - st.dir * 0.92, 0, LANES.out - 0.04), V(st.doorX, 0, 0.55), V(st.doorX, 0, -1.7)], 2.3]; c.expect(1.1, ...out); await this.scope.wait(0.35); c.set('zip'); this.scope.after(0.3, () => { if (this.stage === st) { st.flush(c.slot); this.audio.fx('flush'); } }); await this.scope.wait(0.75); if (c.waits) await this.scope.until(() => !c.waits); this.scope.until(() => Math.hypot(c.root.position.x - st.doorX, c.root.position.z - 0.55) < 1.25).then(() => { if (this.stage === st) st.openDoor(true); }); const gone = c.walk(...out); c.path.rush = c.due.path.rush; this.scope.until(() => Math.hypot(c.root.position.x - c.at.x, c.root.position.z - c.at.z) > 0.5).then(() => { st.slots[c.slot].busy = false; }); await gone; c.root.visible = false; if (this.stage === st) st.openDoor(false);
  }

  /** Out of some walks `c` might take, the first that keeps him clear of anybody else on the move, or failing that the one that comes nearest to it. */
  clearWay(c, ways) {
    const movers = this.chars.filter((o) => o !== c && o.root.visible && (o.path || o.due)); let best = ways[0], room = 0; if (!movers.length) return best;
    for (const w of ways) { const way = c.way(...w); let near = 9; for (let t = 0; t < way.length + 0.4; t += 0.05) { const a = way.ahead(t); for (const o of movers) { const b = o.ahead(t); near = Math.min(near, Math.hypot(a.x - b.x, a.z - b.z)); } } if (near > room + 0.02) { room = near; best = w; } if (near > 0.7) break; }
    return best;
  }
  /** The way to `goal`: straight there, unless somebody's coming or going, and then whichever way round and whatever pace suits. */
  wayTo(goal) {
    const from = this.player.root.position, side = Math.sign(goal.x - from.x), far = Math.abs(goal.x - from.x), on = (z, k) => [[...(far > 0.9 && Math.abs(z - from.z) > 0.2 ? [V(from.x + side * Math.min(0.6, far * 0.4), 0, z)] : []), V(goal.x, 0, z), goal], clamp((Math.hypot(goal.x - from.x, from.z - z) + 1.1) / 1.15, 2.6, 7.2) * k, BACK];
    // Straighten up a pace earlier to go through the gap by a warning sign.
    const turn = this.stage.slots?.some((s) => s.wet && Math.abs(s.x - goal.x) < this.stage.pitch / 2) ? 1.94 : 1.5;
    return this.clearWay(this.player, [[[V(goal.x, 0, turn), goal], on(turn, 1)[1], BACK], ...WAYS.map(([z, k]) => on(Math.max(z, turn), k))]);
  }

  /**
   * Keeps a close-up clear of anybody still walking. Whoever would cross it stops short and looks, and whoever is in it already gets a move on. `cam` is where the camera will
   * be, `a` and `b` the ends of what it's there to see, `whom` the man he'll be standing next to, who's welcome in it, and `due` how many seconds until it starts. A man whose
   * urinal he's taking (`i`) can't wait there. Along the row the lines of sight run nearly level with the wall: there `deep` is how far out from it the man at `b` stands, and
   * the gap to keep is measured square to them.
   */
  clearShot(i, { cam: [cx, , cz], a, b, whom, deep }, due) {
    const off = (x, z, px, pz) => ((px - cx) * (z - cz) - (pz - cz) * (x - cx)) / Math.hypot(px - cx, pz - cz), turn = Math.sign(b - a);
    const inShot = deep ? ({ x, z }) => z > 1.12 && (x - b) * turn < 0 && off(x, z, a, 0.8) * turn > -0.4 && off(x, z, b, deep) * turn < 0.4
      : ({ x, z }) => { const s = (cz - z) / (cz - 0.8); return z > 1.12 && z < cz && x > lerp(cx, Math.min(a, b), s) - 0.36 && x < lerp(cx, Math.max(a, b), s) + 0.36; };
    for (const c of this.chars) {
      if (!c.root.visible || !(c.path || c.due)) continue; let into = -1, out = -1; for (let t = 0; t < due + 3 && out < 0; t += 0.05) { const q = inShot(c.ahead(t)); if (q && into < 0) into = t; if (!q && into >= 0) out = t; }
      if (into < 0 || (out > 0 && out < due - 0.15)) continue; const quick = clamp((out > 0 ? out : 3) / Math.max(0.3, due - 0.15), 1, 1.75);
      if (c === whom) { if (c.path) c.path.rush = quick; } else if (!c.path) { if (c.slot === i) c.due.path.rush = quick; else c.waits = true; } else if (into < 0.35 || !c.path.halt(into - 0.05)) c.path.rush = quick; else c.lookTarget = V((a + b) / 2, 1.5, 0.8);
    }
  }
  /**
   * Him from over one shoulder, so that he can look round at you: [position, target, options]. `sg` is the side the next man is on and `off` how far away he is; he's beyond him from
   * here, looking this way too, which gets both their faces in. From nearer the wall on an upright screen, which has less room to put them side by side.
   */
  shoulderShot(goal, sg, off, o = {}) {
    const st = this.stage, port = this.cam.portrait(), a = port ? 0.84 : 0.66, fov = o.fov ?? (port ? 45 : 30);
    // The end wall can force us to look almost square on. Allow for the
    // actual width of the pair there, including a little room for the flinch.
    const lens = Math.tan(fov * Math.PI / 360) * this.cam.aspect;
    const room = sg > 0 ? goal.x - st.left - 0.35 : st.right - 0.35 - goal.x;
    const side = Math.min(Math.sin(a), room * lens / (off * 0.55 + 0.47));
    const far = Math.max(o.near ?? 3.5, (off * 0.55 * Math.sqrt(1 - side * side) + 0.47) / lens);
    const x = clamp(goal.x - sg * Math.sin(a) * far, st.left + 0.35, st.right - 0.35), z = goal.z + Math.sqrt(far * far - (x - goal.x) ** 2); // no further than the end wall
    const focus = (v) => { this.player.headWorld(v); v.x += sg * off * 0.1; return v; };
    return [[x, 1.5, z], [goal.x + sg * off * 0.45, o.at ?? (port ? 0.92 : 1.22), goal.z], { k: 6, focus, blur: 0.6, ...o, fov }];
  }

  /** Back along the same line until all of him is in it, down to his shoes and what they're standing in, with the warning beside them and the verdict below. */
  wetShot(goal, sg, off) {
    const { dir, left, right } = this.stage, port = this.cam.portrait(), fov = port ? 50 : 30, lens = Math.tan(fov * Math.PI / 360);
    const d = Math.max(port ? 3.4 : 4.9, (off * 0.5 + 0.62) / (lens * this.cam.aspect));
    return [[clamp(goal.x + dir * 0.43 * d, left + 0.35, right - 0.35), port ? 2.1 : 1.95, goal.z + d * 0.9], [goal.x + sg * off * 0.3, port ? 0.62 : 0.87, goal.z + 0.1],
      { k: 6, fov, cut: !this.cam.calm, roll: dir * 0.02, focus: V(goal.x, 0.9, goal.z + 0.1), blur: 0.3 }];
  }

  /** The hinge is on the outside jamb. Watch from that end too, so that
   * the open door reveals the hall and he turns towards us in one move. */
  doorShot(goal, sg) {
    const { doorX, left, right } = this.stage, port = this.cam.portrait();
    if (this.farDoor(goal)) return this.rowShot(goal, sg);
    const span = Math.abs(doorX - goal.x), fov = port ? 45 : 30;
    const d = Math.max(3.18, (span * 0.5 + 0.68) / (Math.tan(fov * Math.PI / 360) * this.cam.aspect));
    const x = clamp(doorX + sg * 0.3, left + 0.35, right - 0.35);
    return [[x, 1.48, goal.z + d], [goal.x + sg * span * 0.48, port ? 0.92 : 1.22, goal.z * 0.5],
      { k: 6, fov, roll: -sg * 0.045, focus: (v) => this.player.headWorld(v), blur: 0.34, across: 0.65 }];
  }

  /** Is the door too far along to have him and it side by side at a decent size? */
  farDoor(goal) { return Math.abs(this.stage.doorX - goal.x) > (this.cam.portrait() ? 1.5 : 3.3); }
  /**
   * Then we stand behind him and look down the row, with him large at one side and whoever walks in at the far end, by the other. On an upright screen the lens takes in just
   * the two of them, an arm's width past either, and tips down until his shoes are clear of the verdict. A man at his other side would have his head across the shot, so then we
   * stand further out and less far behind.
   */
  rowShot(goal, sg) {
    const { doorX, left, right, slots } = this.stage, port = this.cam.portrait(), beside = this.staying().find((c) => Math.abs(slots[c.slot]?.x - goal.x + sg * this.stage.pitch) < 0.1), aside = !beside ? 0 : beside.kind === 'stance' ? 1 : 0.75;
    const out = (port ? 2.1 : 2.3) + aside * 0.8, back = Math.min((port ? 3.7 : 3) - aside * (port ? 0.7 : 1), (sg > 0 ? goal.x - left : right - goal.x) - 0.35), to = back + Math.abs(doorX - goal.x), deep = CALLER.far - goal.z;
    const near = Math.hypot(back, out), far = Math.hypot(to, out - deep), a = Math.atan2(out, back) + (0.45 + aside * 0.08) / near, b = Math.atan2(out - deep, to) - 0.44 / far;
    const fov = clamp(Math.atan(Math.tan((a - b) / 2) / this.cam.aspect) * 360 / Math.PI, port ? 52 : 30, port ? 70 : 66), tip = port ? Math.atan(1.5 / near) - Math.atan(0.2 * Math.tan(fov * Math.PI / 360)) : 0.05, m = (a + b) / 2;
    const x = goal.x - sg * back, z = goal.z + out;
    return [[x, 1.5, z], [x + sg * 4 * Math.cos(m), 1.5 - 4 * Math.tan(tip), z - 4 * Math.sin(m)],
      { k: 6, fov, roll: -sg * 0.03, focus: (v) => this.player.headWorld(v), blur: 0.34, across: V(to - back, 0, sg * deep) }];
  }

  /** Cut to the warning he missed just before the first foot hits.
   * Keep the sign, the shoes and the edge of the water together. */
  puddleShot(x) {
    const { dir } = this.stage;
    this.cam.show(() => {
      const { aspect } = this.cam, tall = this.cam.portrait(), fov = tall ? 50 : 31;
      // A tall frame includes his full stride. Raise the lens so the
      // number clears his head, even when he springs back off the floor.
      const half = tall ? 1.56 : view.h <= 520 ? 0.53 : 0.42;
      const range = Math.max(half, 0.69 / aspect) / Math.tan(fov * Math.PI / 360);
      return [[x + dir * 0.32, tall ? 1.89 : 0.49, 1 + range], [x - dir * 0.04, tall ? 1.18 : 0.21, 1],
        { cut: true, fov, roll: dir * 0.046, focus: V(x, 0.16, 0.98), blur: 0.48, parallax: 0 }];
    });
  }

  /** While `shame` darkens the room, it leaves alone these men (him, and whoever he went and stood by) and the floor for `reach` either side of `x` and a little way round. `props` are lit along with them. If one of them is somewhere else altogether (`also`), the floor's lit at his feet too, wherever he goes. */
  spotlight(men, x, reach, z, props = [], haze = [], also = null) { const s = this.engine.fx.uSpot.value; s.x = x; s.y = reach; s.w = z; this.engine.haze = haze; this.engine.also = also?.root ?? null; this.lit = men.filter(Boolean); this.engine.lit = [...this.lit.map((c) => c.root), ...props.filter(Boolean)]; }
  /** Whatever the two of them have got to say, in a bubble or in symbols, stays in the light with them. */
  keepLit() { this.engine.said = this.lit?.length ? [...this.fx.curses, ...this.fx.bubbles].filter((q) => this.lit.includes(q.who ?? q.target)).map((q) => q.deep ?? q.s) : []; }

  /** Everybody who isn't on his way out, nearest to urinal `i` first. */
  staying(i = 0) { return this.chars.filter((c) => c.root.visible && c.kind !== 'leaver').sort((a, b) => Math.abs(a.slot - i) - Math.abs(b.slot - i)); }
  nextTo(i) { return this.staying(i).find((c) => Math.abs(c.slot - i) <= 3); }

  /** What's wrong with the place he chose, if it's one of the things with a shot of its own. */
  blame({ me, ev }) { return [whyWorse(me, ev.best), me.reasons[0]?.key].find((k) => k === 'cloud' || k === 'puddle' || k === 'door'); }

  /** Somebody on the other side of the door with his hand out for it. He's dressed along with everybody else, before the round begins, if there's any place that would have him walk in: left until he's wanted, he'd hold up the picture just as a choice is made. */
  passerBy() {
    const st = this.stage, c = new Character({ ...this.dress(), applaud: true /* with his hands open, for what he's about to do with them */ }); c.fitUnder(1.9); c.kind = 'caller'; c.slot = 99; c.place(V(st.doorX, 0, -1.4), 0); c.set('idle');
    c.root.visible = false; this.engine.scene.add(c.root); for (let k = 0; k < 40; k++) c.update(0.05); return c;
  }
  /** Brings him into it, while there's still a door in front of him. */
  caller() { const c = this.outside ?? this.passerBy(); this.outside = null; c.root.visible = true; this.chars.push(c); return c; }
  /** He gets as far as the sill, sees who's there, and finds that it can wait. */
  async walkIn(c, alerts) {
    const st = this.stage, P = this.player, far = this.farDoor(P.root.position), gone = () => this.stage !== st, walk = c.walk([V(st.doorX, 0, far ? CALLER.far : CALLER.near)], far ? 3.4 : 2.5, st.dir * (far ? -0.7 : -0.3));
    this.scope.after(c.path.length - 0.36, () => { if (!gone()) { c.lookTarget = P.headWorld(); c.mood = 'shock'; } }); await walk; if (gone()) return; // it's what he sees that stops him
    c.set('sorry'); const oh = this.fx.bubble('alert', c, 0.57, 0.4); alerts.push(oh); this.audio.fx('alert');
    await this.scope.wait(1.45); if (gone()) return; oh.hide(); c.lookTarget = null; c.mood = 'calm';
    this.scope.until(() => gone() || c.root.position.z < -1.05).then(() => { if (gone()) return; st.ajar = 0; this.scope.after(0.31, () => this.audio.fx('shut')); });
    await c.walk([V(st.doorX, 0, -1.7)], 2.3); c.root.visible = false;
  }

  /** The close-up's over: anybody who stopped for it goes on his way. */
  carryOn() { for (const c of this.chars) { c.waits = false; if (c.path) { if (c.path.stopAt != null) { c.lookTarget = null; c.mood = 'calm'; } c.path.go(); } } }

  async approach(i, shot, comparison = null, insert = false) {
    const P = this.player, st = this.stage, goal = st.standAt(i); P.urgent = true; this.audio.fx('pick'); this.clearShot(i, shot, P.way(...this.wayTo(goal)).length);
    this.fx.smoke = 0.13;
    if (st.slots?.[i]?.wet) this.wading = { slot: st.slots[i], wet: [false, false], heard: false };
    const walk = P.walk(...this.wayTo(goal));
    if (comparison) {
      // Use the first strides for the comparison, without delaying a pick.
      const { ev, me, verdict } = comparison, best = ev.best.i;
      const rule = RULE_OF[whyWorse(me, ev.best)];
      const show = this.ui.compare(i, best, rule, verdict === 'fine');
      const wide = Math.min(0.43, P.path.length * 0.58);
      this.cam.wide(st, { low: 0.16, parallax: 0.36 }); // keep the front lane in frame
      const at = (j) => this.engine.project(V(st.slots[j].x, st.overPlates, st.slots[j].plate.position.z));
      st.setHeat(st.slots.map((q) => q.i === best ? '#18a957' : q.i === i ? '#ffc400' : null), null);
      this.scope.tween(wide + 0.16, (k) => show(k, at, this.cam.slotPx(st)), ease.linear);
      this.scope.after(wide, () => {
        st.setHeat(null);
        if (P.path) this.cam.approach(st, P, goal);
      });
      if (insert) this.scope.after(Math.max(wide + 0.13, P.path.length - 0.41), () => this.puddleShot(st.slots[i].x));
    } else this.cam.approach(st, P, goal);
    await walk; P.urgent = false; this.wading = null; this.audio.fx('step', 1.4);
  }

  /** Test the point rolling along each sole as it comes down. A foot
   * that's still in the air over the puddle shouldn't set it off. */
  footfalls() {
    const { slot, wet } = this.wading, P = this.player;
    if (P.root.position.z > 1.9 || Math.abs(P.root.position.x - slot.x) > 0.98) return;
    for (const [i, f] of P.f.entries()) {
      if (wet[i] || f.y > 0.014) continue;
      const along = clamp(0.035 + 0.36 * f.p, -0.052, 0.115);
      const p = P.root.localToWorld(V(f.x + along * Math.sin(f.r), 0, f.z + along * Math.cos(f.r)));
      if (!inPuddle(slot.i, (p.x - slot.x) * SLOT / this.stage.pitch, p.z - 0.7)) continue;
      wet[i] = true; this.stage.ripple(i, p); this.fx.spray.kick(p, i, this.fx.dp);
      if (!this.wading.heard) { this.audio.fx('splash'); this.wading.heard = true; }
    }
  }

  async goWell(i, res, spec) {
    const r = this.run, P = this.player, st = this.stage, perfect = res.verdict === 'perfect', goal = st.standAt(i), next = this.nextTo(i), sg = next ? Math.sign(next.slot - i) : Math.sign(st.cx - goal.x) || 1; this.phase = 'busy';
    const shot = () => this.shoulderShot(goal, sg, 0.3, { k: 3.6, near: 3.7, at: this.cam.portrait() ? 0.92 : 1.12, blur: 0.8 });
    await this.approach(i, { cam: shot()[0], a: goal.x - 0.25, b: goal.x + 0.25 }, perfect ? null : res);
    const left = clamp(1 - this.clock / spec.time), speed = Math.round(left * 20) * 5; let gain, parts = null;
    if (perfect) { r.streak++; r.perfect++; r.best = Math.max(r.best, r.streak); const mult = this.mult(); gain = Math.round((100 + speed) * mult); parts = [['Perfect', 100], ['Speed', speed], ...(mult > 1 ? [['Streak', `×${mult}`]] : [])]; } else { r.streak = 0; gain = 40; }
    r.score += gain; r.results[r.round] = perfect ? 'perfect' : 'fine'; P.mood = 'bliss'; P.proud = perfect; P.set('relief'); this.scope.after(0.25, () => { P.lookTarget = V(...shot()[0]); if (perfect) P.yawTarget = BACK + sg * 0.42; }); // round over his shoulder, to share it with you, and a little further round when he's proud of it
    this.audio.fx('trickle'); this.audio.fx(perfect ? 'perfect' : 'fine', perfect ? Math.min(7, r.streak - 1) : 0);
    this.cam.show(shot);
    this.scope.after(0.85, () => { if (this.stage === st) { st.flush(i); this.audio.fx('flush'); } });
    if (perfect) {
      this.engine.fx.uFlash.value = this.cam.calm ? 0 : 0.052; this.cam.zoom(0.055); const far = shot()[0], back = (z) => V(goal.x - ((far[0] - goal.x) / (far[2] - goal.z)) * (goal.z - z), 1.42, z); this.fx.glory(back(0.016), RAYS[this.venueName] ?? RAYS.office); this.fx.burst(back(0.5), 0xffd45a, 12); // behind his head, as the camera has it
      this.scope.after(0.42, () => { for (const s of [-1, 1]) this.fx.confetti(V(goal.x + s * 0.42, 0.5, 0.56), [st.venue.sign.bg, '#ffc400', '#ffffff', '#18a957'], 64, s, 0.5); }); // from either side, and from behind, so that it frames his face and doesn't cover it
      this.chars.filter((c) => c.kind === 'normal').sort((p, q) => Math.abs(p.slot - i) - Math.abs(q.slot - i)).slice(0, 2).forEach((c, n) => this.scope.after(0.7 + n * 0.25, () => { this.glance(c, 1.3); c.nod(); }));
    }
    this.showPlace(); await this.scope.wait(0.4); // him first, and then the sign
    this.scope.after(1.15, () => this.ui.setScore(r.score, false)); this.ui.streak(r.streak, this.mult());
    const s = res.me; let text;
    if (perfect) text = s.buffer > 90 ? 'Nobody near you, and well away from the door.' : s.buffer >= 4 ? 'Loads of room, and nothing to complain about.' : s.buffer >= 2 ? 'The most breathing room on offer.' : 'A tight squeeze, but nothing better was open.'; else text = 'A respectable choice. Just shy of perfect.';
    this.ui.verdict({ kind: res.verdict, head: pick(HEADS[res.verdict]), text, gain, parts }, () => this.skip?.()); this.phase = 'result';
    await this.skippable(1.3); this.carryOn(); P.yawTarget = BACK; this.readout(res, i); this.cam.wide(st, { k: 3, readout: true }); await this.skippable(perfect ? 1.75 : 2.7); this.phase = 'busy';
  }
  mult() { return Math.min(3, 1 + Math.max(0, this.run.streak - 1) * 0.25); }

  async goBadly(i, res, spec) {
    const r = this.run, P = this.player, st = this.stage, late = i < 0, alerts = []; this.phase = 'busy'; r.streak = 0; r.lives--; r.results[r.round] = 'bad'; let text, head, keys = [];
    if (late) {
      const here = this.staying(); P.set('shame'); this.audio.dip(2.6); this.audio.fx('scratch'); const at = P.root.position, to = -st.dir; this.spotlight([P], at.x, 0.1, at.z); P.yawTarget = to * 0.55; // he turns his back on them, which is worse
      const shot = () => { const port = this.cam.portrait(), o = { k: 4, roll: 0.04 * to, focus: V(at.x, 1.3, at.z), blur: 0.7 }; return port ? [[at.x + to * 0.5, 1.45, at.z + 4.2], [at.x + to * 0.25, 0.62, at.z], { ...o, fov: 44 }] : [[at.x - to * 0.5, 1.4, at.z + 3.9], [at.x + to * 0.72, 0.98, at.z], o]; }; this.cam.show(shot); P.lookTarget = V(...shot()[0]); this.slowmo(0.5, 0.35); this.impact(V(at.x, 1.3, at.z), 0.8);
      const m = this.accident; m.visible = true; m.position.set(at.x, 0.006, at.z + 0.08); m.scale.setScalar(0.01); this.audio.fx('trickle');
      this.scope.tween(1.9, (k) => m.scale.set(0.01 + k * 1.05, 0.01 + k * 0.8, 1), ease.out); here.forEach((c, n) => this.scope.after(0.35 + n * 0.09, () => { c.lookTarget = P.headWorld(); c.mood = 'shock'; if (c.state === 'pee') c.set('stare'); }));
      head = 'Too late'; text = 'You ran out of time. Let us never speak of this.'; await this.scope.wait(0.7); this.audio.fx('trombone');
    } else {
      const said = whyWorse(res.me, res.ev.best), why = this.blame(res);
      const goal = st.standAt(i), near = this.staying(i), door = why === 'door', first = door ? null : this.nextTo(i);
      const sg = door ? st.dir : first ? Math.sign(first.slot - i) : Math.sign(st.cx - goal.x) || 1;
      const off = door ? Math.min(2.44, Math.abs(st.doorX - goal.x)) : first ? Math.abs(goal.x - st.slots[first.slot].x) : 0.3;
      const insert = why === 'puddle' && !this.cam.calm;
      const close = { roll: -sg * 0.045, across: first ? 0.85 : 0, cut: insert };
      const shot = () => door ? this.doorShot(goal, sg) : why === 'puddle' ? this.wetShot(goal, sg, off) : this.shoulderShot(goal, sg, off, close);
      const caller = door && !this.chars.some((c) => c.kind === 'leaver' && c.root.visible) ? this.caller() : null; // unless somebody's on his way out through it as it is
      await this.approach(i, { cam: shot()[0], a: goal.x, b: door ? st.doorX : first ? st.slots[first.slot].x : goal.x, whom: first, deep: door && this.farDoor(goal) ? CALLER.far : 0 }, res, insert);
      keys = [...new Set([RULE_OF[said], ...res.me.reasons.filter((x) => x.c > 20).map((x) => RULE_OF[x.key])])];
      head = pick(HEADS.bad); text = pick(WHY[said === 'door' && (res.me.fromDoor > 2 || near.some((c) => (c.slot - i) * st.dir > 0)) ? 'view' : said]); // or somebody else would be met first
      this.audio.dip(2.4); this.audio.fx('scratch'); this.cam.kick(0.038); this.engine.fx.uFlash.value = this.cam.calm ? 0 : 0.045;
      const reaction = () => {
        this.cam.show(shot); this.cam.zoom(0.1);
        this.impact(V(goal.x + sg * off * 0.4, 1.5, goal.z), insert ? 0.42 : 1);
      };
      if (why === 'puddle') this.scope.after(0.24, reaction); else reaction();
      const smoker = why === 'cloud' && near.find((c) => c.cloud?.over(goal.x));
      if (why === 'cloud') this.fx.smoke = 1.35;
      if (smoker) this.scope.after(0.34, () => smoker.cloud.blow(smoker, P)); // as if it weren't bad enough
      if (door) {
        st.ajar = 1; this.audio.fx('door');
        this.scope.after(!caller ? 0.23 : this.farDoor(goal) ? 1 : 1.25, () => { P.lookTarget = V(...shot()[0]); }); // at whoever it is, and then at you
        if (caller) this.walkIn(caller, alerts);
        else { this.scope.after(1.45, () => { st.ajar = 0; }); this.scope.after(1.76, () => this.audio.fx('shut')); }
      }
      this.spotlight([P, first, caller], goal.x + (door ? 0 : sg * off * 0.5), door ? 0.1 : off * 0.5, goal.z, [why === 'puddle' && st.slots[i].sign] /* he can't say he wasn't told */, this.fx.clouds.filter((c) => c.over(goal.x)).flatMap((c) => c.veils), caller); this.slowmo(0.6, 0.22);
      P.set(why === 'cloud' ? 'cough' : why === 'puddle' ? 'yikes' : 'shame'); P.mood = 'strain'; P.lookTarget = why === 'puddle' ? V(goal.x + st.dir * 1.1, 0.5, goal.z + 1.3) : V(...shot()[0]); // caught out, he looks round at you, or down at what he's standing in
      if (door) P.lookTarget = V(st.doorX, 1.6, 0.4);
      if (why === 'cloud') for (const t of [0.3, 1.1]) this.scope.after(t, () => this.audio.fx('cough'));
      this.fx.corners = this.ui.corners(); near.forEach((c, n) => { if (Math.abs(c.slot - i) > 4) return; this.scope.after(0.22 + n * 0.16, () => { c.lookTarget = P.headWorld(); c.mood = n === 0 && why !== 'puddle' ? 'judge' : n % 2 ? 'shock' : 'judge'; if (c.state !== 'stance' && c.state !== 'walk') c.set('stare'); if (n < 2 && c.state !== 'stance') { alerts.push(this.fx.bubble('alert', c, 0.57, 0.4)); this.audio.fx('alert'); } }); });
      this.sweating = true; await this.scope.wait(0.75); this.audio.fx('trombone');
    }
    this.shame = 0.75; this.ui.lives(r.lives); this.ui.streak(0); this.showPlace(); this.audio.fx('stamp'); this.cam.kick(0.04);
    this.ui.verdict({ kind: 'bad', head, text, late, broke: keys, button: 'Continue' }, () => { this.audio.fx('click'); this.skip?.(); }); this.phase = 'result'; this.minRead = 0.5;
    const ev = res ?? judge(this.puzzle, this.puzzle.best); await this.skippable(1.9); this.shame = 0.25; for (const b of alerts) b.hide(); this.carryOn(); this.readout(ev, i); this.cam.wide(st, { k: 3, readout: true }); st.setHover(this.puzzle.best, 1);
    await new Promise((f) => { this.skip = () => { this.skip = null; f(); }; }); this.sweating = false; this.shame = 0; this.phase = 'busy';
  }

  readout(res, you) {
    this.fx.smoke = 1;
    if (you >= 0 && you !== res.ev.best.i) this.ui.recommendation(res.ev.best.i);
    const st = this.stage, best = awkwardness(res.ev.best.cost), top = new THREE.Vector3(); this.audio.fx('coin');
    // Near the top of the scale two different places can round to the same figure. Whatever isn't the best is worse, so it always says so.
    const slots = res.ev.slots.map((s) => ({ ...s, pct: !s.available ? 0 : s.i === res.ev.best.i ? best : Math.max(best + 1, awkwardness(s.cost)) })); st.setHeat(slots.map((s) => (s.available ? heatColor(s.pct, s.i === res.ev.best.i) : null)), Math.max(0, you));
    this.ui.showAwkwardness(slots, res.ev.best.i, you, (i) => this.engine.project(top.set(st.slots[i].x, st.overPlates, 0.012)), this.cam.slotPx(st)); // just over the number plates, where they cover nothing on the wall
  }

  /**
   * Where he stands for a close-up on his own: near the middle, but with nobody by the wall looking out from behind his head. `side` is
   * how far to his right the camera is, and `z` how far out. It's settled once, so he doesn't slide across when the sign goes up.
   */
  aside(st, side, z) {
    const tall = this.cam.portrait(), he = this.player.root.position.z;
    if (st.aside?.tall === tall) return st.aside.x;
    const men = this.chars.filter((c) => c.root.visible && c.root.position.z < 1.2).map((c) => c.root.position);
    const far = Math.min(30, Math.floor(st.n * 10 - 10)); // twentieths of a place
    let x = st.cx, most = -1;
    for (let k = -far; k <= far; k++) {
      const at = st.cx + (k * st.pitch) / 20;
      const room = Math.min(0.78, ...men.map((m) => Math.abs(at + side * (1 - (z - m.z) / (z - he)) - m.x))) - 0.004 * Math.abs(k);
      if (room > most) { most = room; x = at; }
    }
    st.aside = { tall, x };
    return x;
  }
  /** Frame the celebration in the space beside the scorecard (above it on a phone). */
  besidePanel(st, group = false, cut = false) {
    this.cam.show(() => {
      const tall = this.cam.portrait(), sign = this.ui.modal?.side && this.ui.modal.v.querySelector('.sign');
      if (group) this.placeCast(st);
      const middle = (side, z) => (group ? st.cx : (this.engine.fx.uSpot.value.x = this.player.root.position.x = this.aside(st, side, z)));
      const fov = tall ? 46 : 34, t = Math.tan(fov * Math.PI / 360), w = t * this.cam.aspect;
      const o = { k: 2.2, cut, fov, focus: V(st.cx, 1.2, group && !tall ? 2.1 : 2.65), blur: group ? 0.32 : 0.75 };
      if (tall) {
        const free = sign ? clamp(sign.offsetTop / view.h, 0.19, 0.72) : 0.45;
        // A wide tablet runs out of headroom before it runs out of width.
        const room = (group ? 1.5 : 1.27) / (free * t);
        const z = group ? Math.max(3.6 + room, 1.59 + 2.73 / w) : 2.65 + Math.max(4.8, room);
        const y = group ? 2.97 : 1.52, d = z - (group ? 3.2 : 2.6), down = Math.atan2(y - 1.17, d) + Math.atan((1 - free) * t);
        const x = middle(0.12, z);
        return [[x + 0.12, y, z], [x, y - d * Math.tan(down), z - d], o];
      }
      const free = sign ? clamp(sign.offsetLeft / view.w, 0.35, 0.8) : 0.57;
      const z = group ? Math.max(7.3, 1.36 + 2.96 / (w * free)) : 7.6;
      const at = group ? 1.55 : 2.65, dx = (z - at) * w * (1 - free);
      const side = Math.min(dx * 0.87, 3.52), x = middle(side, z);
      return [[x + side, 1.4, z], [x + dx, 1.15, at], o];
    });
  }
  async clearVenue() {
    const r = this.run, L = LEVELS[r.level], good = r.results.filter((x) => x === 'perfect').length, bad = r.results.filter((x) => x === 'bad').length, stars = good === L.rounds.length ? 3 : good >= L.rounds.length * 0.6 && bad <= 1 ? 2 : 1, last = r.level === LEVELS.length - 1, healed = r.lives < 3 && !last, first = this.save.unlocked < LEVELS.length;
    if (healed) r.lives++; this.save.stars[r.level] = Math.max(this.save.stars[r.level] ?? 0, stars); this.save.unlocked = Math.max(this.save.unlocked, r.level + 1); this.save.best = Math.max(this.save.best, r.score); this.persist();
    this.engine.fx.uIris.value = 99; this.ui.lives(r.lives); const st = this.mount(L.venue, generate({ n: 5, occ: last ? 0 : 2, door: 'right' }, this.rng)), P = this.player; P.stop(); P.root.visible = true; P.lookTarget = null; P.mood = 'calm'; P.place(V(st.cx, 0, 2.6), 0.1); P.yawTarget = null; this.ui.showHud(false);
    if (last) await this.ovation(st); else {
      P.set('cheer'); this.besidePanel(st, false, true); const { x } = P.root.position; this.rig.spare(V(x, 1.62, 2.65)); await this.dark(); this.phase = 'menu'; this.fx.confetti(V(x, 2, 2.6), [st.venue.sign.bg, '#ffc400', '#ffffff'], 140); this.audio.fx('fanfare'); this.irisOpen(V(x, 1.2, 2.6));
      this.fx.burst(V(x, 1.5, P.root.position.z - 0.3), 0xffc400, 22, 0); await this.scope.wait(1.1);
    }
    this.ui.menu(last ? 'All six beaten' : `${L.name} cleared`, this.ui.results(r.results) + this.ui.summary([...(healed ? [['Dignity', 'One back']] : []), ...(last ? [['Stars', `${this.save.stars.reduce((q, s) => q + (s ?? 0), 0)} of ${LEVELS.length * 3}`]] : []), ['Score', r.score, true]]) + (last ? `<p class="rank">${first ? '<b>Endless unlocked</b>' : ''}One night train, no stops. It only gets harder.</p>` : ''),
      [last ? ['Play Endless', () => this.start('endless')] : [`On to ${LEVELS[r.level + 1].name}`, () => { this.ui.close(); r.level++; r.round = 0; r.results = []; this.phase = 'busy'; this.flow(); }], ['Back to title', () => this.leaveToTitle(), 'quiet']], { stars, side: true });
    this.besidePanel(st, last);
    this.venues.prepare(last ? ENDLESS.venue : LEVELS[r.level + 1].venue); // while he reads it
  }

  /** A shallow arc for the wide shot, two staggered rows on a phone.
   * A rotation is a cut. Preserve every pose and the timing of the applause. */
  placeCast(st) {
    const tall = this.cam.portrait();
    if (st.twoRows === tall) return;
    st.twoRows = tall;
    const z = tall ? 3.6 : 2.6, P = this.player;
    if (P.lookTarget) P.lookTarget.z += z - P.root.position.z;
    P.root.position.z = z;
    const spots = tall
      ? [[-1.31, 2.47], [1.32, 2.38], [-2.1, 1.06], [2.1, 1.09], [-1.01, 1.03], [1.01, 1.01]]
      : [[-0.943, 2.09], [0.93, 2], [-2.51, 1.14], [2.56, 1.17], [-1.727, 1.52], [1.695, 1.44]];
    this.chars.forEach((c, i) => {
      const [x, back] = spots[i];
      c.root.position.x = st.cx + x; c.root.position.z = back;
      c.root.rotation.y = Math.atan2(-x, z - back) * 0.5;
      if (c.lookTarget) c.lookTarget = P.headWorld();
    });
  }

  /**
   * The end of the last washroom. One regular from each of the six stands and looks at him, as they have all night. Then somebody starts to
   * clap. A tap goes straight to the cheering.
   */
  async ovation(st) {
    const P = this.player, TYPICAL = { office: (l) => l.tie, bar: (l) => l.fabric?.[0] === 'plaid', airport: (l) => l.hat, casino: (l) => l.hat, orbital: (l) => l.alien };
    const cast = LEVELS.map(({ venue }) => {
      let look; for (let k = 0; k < 40; k++) { look = randomLook(venue, this.rng); if (!TYPICAL[venue] || TYPICAL[venue](look)) break; }
      const c = new Character({ ...look, headphones: false, applaud: true });
      c.role = venue; c.lookTarget = P.headWorld(); c.mood = 'judge'; c.roomy = venue === 'orbital' || venue === 'stadium' && look.hat !== 'bucket';
      this.engine.scene.add(c.root); this.chars.push(c); return c;
    });
    this.placeCast(st);
    for (const c of cast) for (let k = 0; k < 40; k++) c.update(0.05);
    const [first, ...rest] = cast, colors = [...LEVELS.map((L) => VENUES[L.venue].sign.bg), '#ffc400', '#ffffff']; let cut = false;
    const beat = async (d) => { if (!cut) cut = await this.skippable(d); };
    this.audio.clapping(); this.audio.dip(4.2); this.phase = 'finale'; P.set('idle'); P.urgent = true; P.urge = 0.62; this.rig.spare(V(st.cx, 1.62, P.root.position.z));
    const company = () => {
      this.placeCast(st);
      const tall = this.cam.portrait(), a = this.cam.aspect, fov = tall ? clamp(99 - 57 * a, 51, 76) : 36;
      const w = a * Math.tan(fov * Math.PI / 360);
      const z = tall ? Math.max(6.92, 1.05 + 2.72 / w) : Math.max(7.15, 1.32 + 3.14 / w);
      return [[st.cx + (tall ? 0 : 0.16), tall ? 3 : 1.35, z], [st.cx, tall ? 1.2 : 1.12, 2], { cut: true, focus: V(st.cx, 1.4, tall ? 2.8 : 2.25), blur: tall ? 0.095 : 0.3, fov }];
    };
    this.cam.show(company);
    this.engine.warm(); await this.dark(); this.irisOpen(V(st.cx, 1.2, 2.6));
    const glance = (s) => V(st.cx + s * 1.6, 1.5, P.root.position.z + 1.1);
    await beat(1.2); P.lookTarget = glance(-1);
    await beat(0.75); P.lookTarget = glance(1);
    // The visitor from orbit checks the local etiquette.
    const visitor = cast.find((c) => c.role === 'orbital');
    visitor.lookTarget = cast.find((c) => c.role === 'bar').headWorld();
    await beat(0.8); P.lookTarget = null; visitor.lookTarget = P.headWorld();
    if (!cut) {
      // Three slow claps. Keep both faces and the hands in the frame.
      this.cam.show(() => {
        this.placeCast(st);
        const tall = this.cam.portrait(), a = this.cam.aspect;
        const d = Math.max(4.8, 2.35 / a), h = Math.max(0.468, (tall ? 1.04 : 0.84) / a, tall ? 1.29 : 0);
        const y = tall ? 1.01 : 1.5 - 0.55 * (h - 0.468);
        return [[st.cx - 0.59, 1.44, d + P.root.position.z], [st.cx - (tall ? 0.61 : 0.45), y, P.root.position.z], {
          cut: true, fov: 360 / Math.PI * Math.atan(h / d), focus: V(st.cx, 1.53, P.root.position.z + 0.08),
          across: V(1, 0, tall ? 0.76 : 0.45), blur: 1, parallax: 0.08,
        }];
      });
      first.tempo = 1.55; first.set('clap');
      await beat(0.7); P.lookTarget = V(st.cx - 1.6, 1.12, P.root.position.z + 1.02); first.mood = 'calm';
      await beat(0.49); first.nod(); first.mood = 'joy';
      await beat(0.4); P.urgent = false;
      await beat(0.36);
      this.cam.show(company);
    }
    st.applauseUntil = this.engine.time + 5.3;
    if (!cut) {
      first.tempo = 4; P.lookTarget = null;
      rest.forEach((c, k) => this.scope.after(k * 0.2, () => {
        if (c.state !== 'idle') return;
        c.tempo = 3.7 + Math.random() * 0.9; c.mood = 'joy'; c.set('clap');
      }));
    }
    await beat(1.3);
    P.lookTarget = null; P.urgent = false; P.set('cheer'); this.audio.fx('fanfare'); this.fx.burst(V(st.cx, 1.5, P.root.position.z - 0.3), 0xffc400, 22, 0);
    for (const [k, c] of cast.entries()) {
      c.mood = 'joy'; c.tempo = 4 + Math.random() * 0.8; if (c.state === 'idle') c.set('clap');
      const delay = 0.1 + Math.random() * 0.5;
      this.scope.after(delay, () => { c.lookTarget = null; if (c.roomy) c.set('cheer'); else if (k) c.nod(); });
    }
    for (let k = 0; k < 9; k++) this.scope.after(k * 0.42, () => this.fx.confetti(V(st.cx + (k % 2 ? 1.25 : -1.25), 1.9, 2.2), colors, k < 2 ? 70 : 34));
    await this.scope.wait(cut ? 0.9 : 1.7);
    this.phase = 'menu'; this.besidePanel(st, true);
    await this.scope.wait(0.35);
  }

  gameOver() {
    const r = this.run, at = r.round + 1, record = r.endless ? r.record > 0 && at > r.record : r.score > this.save.best; if (!r.endless) this.save.best = Math.max(this.save.best, r.score); this.persist();
    const rank = RANKS.filter(([s]) => r.score >= s).pop()[1], st = this.stage, P = this.player; this.engine.fx.uIris.value = 99; this.ui.showHud(false); this.phase = 'menu'; this.audio.fx('over'); this.audio.play('lost'); this.shame = 0.5;
    P.stop(); P.lookTarget = null; P.place(V(st.cx, 0, 2.7), 0.15); P.yawTarget = null; P.set('facepalm'); this.mark.visible = false;
    this.ending = { record, rank }; this.showEnding();
    this.besidePanel(st, false, true); const { x } = P.root.position; this.spotlight([P], x, 0.1, 2.65); this.rig.spare(V(x, 1.62, 2.65)); this.irisOpen(V(x, 1.2, 2.7));
    for (const c of this.chars) if (c.kind !== 'leaver') { c.lookTarget = P.headWorld(); c.mood = 'judge'; } // at him, now that he's out in front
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
  setHover(i, sound = true) {
    if (this.phase !== 'choose' || this.paused || i === this.hover) return;
    this.hover = i;
    if (sound && i >= 0) this.audio.fx('hover');
    const ok = i >= 0 && isAvailable(this.puzzle, i);
    this.stage.setHover(ok ? i : -1);
    this.engine.canvas.style.cursor = ok ? 'pointer' : i >= 0 ? 'not-allowed' : '';
  }
  pointerAway() {
    if (this.usePointer) {
      this.usePointer = undefined;
      this.setHover(-1);
    }
    this.engine.canvas.style.cursor = '';
  }
  pointerMove(nx, ny, onRow = true) {
    this.cam.mx = nx; this.cam.my = ny;
    if (!onRow || this.phase !== 'choose' || this.paused) { this.pointerAway(); return; }
    this.pointer.set(nx, ny); this.usePointer = true;
    this.setHover(this.pick());
  }
  advance() { if (this.skip && (this.phase !== 'result' || !(this.minRead > 0))) { this.skip(); return true; } return false; }
  // Slide along the row to preview, release to confirm. A new room, a pause
  // or a rotation can put a different choice under the same fingertip.
  pointerDown(id, nx, ny) {
    this.press = { id, phase: this.phase };
    this.pointerMove(nx, ny);
  }
  pointerCancel() { this.press = null; this.pointerAway(); }
  pointerUp(id, nx, ny) {
    if (id !== this.press?.id) return;
    const { phase } = this.press;
    this.press = null;
    if (phase !== this.phase || this.paused) return;
    this.pointerMove(nx, ny);
    if (phase === 'choose') this.choose(this.hover);
    else if (phase === 'arrive' || phase === 'result' || phase === 'finale') this.advance();
  }

  key(e) {
    const k = e.key.length > 1 ? e.key : e.key.toLowerCase(); if (this.ui.modal) { if (k === 'Escape' || ((k === ' ' || k === 'Enter') && !document.activeElement?.closest?.('.veil'))) { e.preventDefault(); this.ui.modal.onKey?.(); } return; }
    if (k === 'm') { this.toggleMute(); this.toTitleButtons(); return; }
    if (k === 'f') { if (full.can()) full.set(!full.on); return; }
    if (this.phase === 'title') { if ((k === 'Enter' || k === ' ') && !document.activeElement?.matches?.('.title :focus-visible')) { e.preventDefault(); this.ui.play(); } return; } // straight in, unless he's tabbed to something else
    if ((k === 'Enter' || k === ' ') && document.activeElement?.matches('.hud :focus-visible')) return;
    if (k === 'Escape' || k === 'p') { e.preventDefault(); this.pause(); return; }
    if (this.phase === 'choose') {
      if (/^[0-9]$/.test(k)) this.choose(k === '0' ? 9 : +k - 1);
      const d = k === 'ArrowLeft' || k === 'a' ? -1 : k === 'ArrowRight' || k === 'd' ? 1 : 0;
      if (d) { e.preventDefault(); if (document.activeElement?.closest('.hud')) document.activeElement.blur(); this.usePointer = false; let i = this.hover < 0 ? (d > 0 ? -1 : this.stage.n) : this.hover; do i += d; while (i >= 0 && i < this.stage.n && !isAvailable(this.puzzle, i)); if (i >= 0 && i < this.stage.n) this.setHover(i); }
      if (k === 'Enter' || k === ' ') { e.preventDefault(); if (document.activeElement?.closest?.('#ui')) document.activeElement.blur(); this.choose(this.hover); }
    } else if ((k === 'Enter' || k === ' ') && this.advance()) e.preventDefault();
  }
  tool(a) { document.activeElement?.blur?.(); if (a === 'mute') this.toggleMute(); if (a === 'pause') this.pause(); if (a === 'book' && !this.ui.modal) { this.hold(true); this.ui.handbook(new Set(this.save.known), () => this.hold(false)); } }
  /** The loose cannon keeps up a stream of unprintable symbols, and can be heard when he really gets going. */
  mutter(c, dt) {
    if ((c.spit = (c.spit ?? 0) - dt) <= 0) { c.spit = c.rage > 0.5 ? 0.21 : 0.36; /* any closer and they bury each other */ this.fx.curse(c); }
    const loud = c.rage > 0.5; if (loud && !c.loud && this.phase !== 'title' && this.phase !== 'menu') this.audio.fx('mutter'); c.loud = loud;
  }
  hold(on) { if (on) this.pointerCancel(); this.paused = on; this.audio.muffle(on); }
  pause() {
    if (this.ui.modal || this.phase === 'title' || this.phase === 'menu') return; this.hold(true);
    const back = () => { this.ui.close(); this.hold(false); };
    this.ui.menu('Paused', '', [['Keep going', back], ['Handbook', () => this.ui.handbook(new Set(this.save.known), () => { this.hold(false); this.pause(); }), 'alt'], ['Settings', () => this.openSettings(() => { this.hold(false); this.pause(); }), 'alt'], ['Quit to title', () => { this.hold(false); this.leaveToTitle(); }, 'quiet']]);
  }

  // ---------------------------------------------------------------- update
  /** The place that's being pointed at, or -1. */
  pick() { return this.stage.pick(this.cam.plainly(this.pointer), this.engine.camera, this.cam.slotPx(this.stage)); }
  /** What a finger on the glass shows. It covers what it points at, so the number lights up, red if that place is taken, and after a moment a tight row comes closer. */
  preview(dt) {
    const st = this.stage, slot = st.slots[this.hover], apart = this.cam.slotPx(st), touched = this.press && this.cam.portrait();
    this.previewTime = slot ? (this.previewTime ?? 0) + dt : 0;
    if (touched && this.previewTime > 0.16) this.cam.closer(st, this.pointer.x); else this.cam.magnify(1);
    this.ui.aim(this.previewTime > 0.085 && (touched || (slot.available && apart < 90)) ? this.engine.project(slot.plate.position) : null, this.hover, !slot?.available, touched ? st.plate * slot?.plate.scale.x * apart / st.pitch * this.cam.loupe : 0);
  }

  update(dt, t, real = dt) {
    // A resize can still require a redraw under the menu.
    if (this.paused) { this.ui.aim(null); this.cam.update(0, t); this.ui.track(); this.ui.update(0, this.clock); return; }
    const f = this.engine.fx, e = this.engine;
    if (this.slow > 0) this.slow -= real; else e.timeScale = e.timeScale > 0.98 ? 1 : damp(e.timeScale, 1, 5, real);
    this.minRead = Math.max(0, (this.minRead ?? 0) - dt);
    this.scope.update(dt); if (!this.stage) return; this.stage.update(dt);
    if (this.phase === 'choose') {
      this.clock += dt; const k = this.clock / this.limit; this.ui.bladder(Math.min(1, k), this.limit - this.clock); this.player.urge = 0.12 + k * 0.88; this.player.mood = k > 0.7 ? 'strain' : 'calm'; this.audio.tension = k > 0.6 ? (k - 0.6) * 2.5 : 0;
      // Integrate 6 to 13 radians/sec over this decision. Multiplying a changing frequency
      // by the age of the whole game made the warning flash ever faster in later rounds.
      const pulse = this.cam.calm ? 0.6 : 0.55 + 0.45 * Math.sin(this.clock * (6 + 3.5 * k));
      this.danger = clamp((k - 0.62) / 0.38) * pulse;
      const left = this.limit - this.clock, gap = left < 1.6 ? 0.2 : left < 3.2 ? 0.4 : 1; if (left < 5 && this.clock - this.lastTick > gap) { this.lastTick = this.clock; this.audio.fx('tick', clamp(1 - left / 5)); if (left < 3.2 && !(left < 1.6 && (this.beat = !this.beat))) this.audio.fx('heart'); if (left < 3) this.fx.sweat(this.player.headWorld()); }
      const b = this.blackout; if (b && this.clock > b.next) { b.on = !b.on; this.powerT = b.on ? 1 : 0; this.audio.fx(b.on ? 'buzz' : 'power'); b.next = this.clock + (b.on ? 0.5 : 2.7); }
      if (k >= 1) { this.phase = 'busy'; this.resolvePick(-1); }
    } else this.danger = damp(this.danger ?? 0, 0, 6, dt);
    if (this.sweating && Math.random() < dt * 3) this.fx.sweat(this.player.headWorld());

    // lights
    const prev = this.power;
    this.power = damp(prev, this.powerT, this.cam.calm ? 10 : this.powerT ? 16 : 20, dt);
    if (Math.abs(this.powerT - this.power) < 0.0001) this.power = this.powerT;
    if (this.power !== prev) { this.stage.setPower(this.power); dimRim(this.power); }
    const torch = this.rig.torch, dark = 1 - this.power; if (dark > 0.02 || torch.intensity > 0) {
      const ray = new THREE.Raycaster(); if (this.usePointer !== false) { ray.setFromCamera(this.cam.plainly(this.pointer), this.engine.camera); const hit = ray.ray.intersectPlane(new THREE.Plane(V(0, 0, 1), -0.3), V(0, 0, 0)); if (hit) { hit.y = Math.max(0.4, hit.y); this.torchAt.lerp(hit, 1 - Math.exp(-16 * dt)); } } else if (this.hover >= 0) this.torchAt.lerp(V(this.stage.slots[this.hover].x, 1.05, 0.3), 1 - Math.exp(-10 * dt));
      const c = this.engine.camera.position, d = c.distanceTo(this.torchAt); torch.position.set(c.x, c.y - 0.4, c.z); torch.target.position.copy(this.torchAt); torch.angle = Math.atan(1.12 / d); torch.distance = d + 8; torch.intensity = dark * Math.max(16 + d * 3.2, 3.5 * d ** 1.1);
    }
    if (this.phase !== 'choose') this.mark.visible = false;
    // How much is going on that the room shows: 2 if its light is changing, 1 if a door's swinging, or somebody's walking about in it, or can't keep still for much longer, or it's no time for standing still.
    const swung = this.torchWas.distanceTo(this.torchAt); this.torchWas.copy(this.torchAt); e.astir = this.power !== prev || (dark > 0.02 && swung > 0.002) ? 2 : this.phase !== 'choose' || this.stage.moving || this.player.path || this.player.urge > 0.6 || this.chars.some((c) => c.path || c.state === 'sorry') ? 1 : 0;

    // where he'd be standing
    const on = this.phase === 'choose' && this.hover >= 0 && isAvailable(this.puzzle, this.hover), g = this.ghost, st = this.stage;
    if (on && (this.ghostAt !== this.hover || !g.root.visible)) { this.ghostAt = this.hover; g.place(st.standAt(this.hover), BACK); g.setGhost(0.02); }
    g.setGhost(damp(g.ghostK ?? 0, on ? (0.64 + (this.cam.calm ? 0 : 0.035 * Math.sin(t * 4))) * (0.25 + 0.75 * this.power) : 0, on ? 14 : 22, dt)); if (g.root.visible) g.update(dt);
    if (this.phase === 'choose') {
      // A glance over his shoulder if we're taking our time. As soon as a
      // space is indicated, his eyes lead his head back to that spot.
      const left = this.limit - this.clock;
      const appeal = !this.cam.calm && this.power > 0.9 &&
        ((this.clock > 2.25 && this.clock < 3.53 && this.limit > 6) || (left < 1.98 && left > 0.36));
      this.player.lookTarget = on ? V(st.slots[this.hover].x, 1.1, 0.2) : appeal ? e.camera.position : null;
    }
    for (const c of this.chars) if (c.glanceUntil && c.t > c.glanceUntil) { c.glanceUntil = 0; if (this.phase !== 'result' || c.state === 'pee' || c.state === 'stance' || c.state === 'smoke') { c.lookTarget = null; c.mood = 'calm'; } }

    // feet
    const lean = -this.cam.lean(t); for (const c of [...this.chars, this.player, g]) c.leanBy(lean);
    const lift = this.phase === 'choose' ? this.cam.waitLift(this.player.root.position) : 0;
    this.player.headLift = damp(this.player.headLift, lift, 14, dt);
    for (const c of [...this.chars, this.player]) {
      if (!c.root.visible) continue;
      c.update(dt);
      if (c.wild && dt > 0) this.mutter(c, dt);
      if (c.state === 'clap') {
        // Strike when those two hands actually meet. The pilot takes a
        // moment to get started, and some of the cast stop to cheer.
        const n = Math.floor(c.claps);
        if (n > (c.clapN ?? 0)) {
          c.clapN = n;
          if (c.tempo < 2) this.audio.fx('clap');
          else if (t < st.applauseUntil) this.audio.fx('applause', clamp((c.root.position.x - st.cx) / 3.5, -1, 1), clamp((st.applauseUntil - t) / 1.9));
        }
      }
      if (c.state === 'walk') {
        const n = Math.floor(c.phase / Math.PI);
        if (n !== c.stepN) { c.stepN = n; this.audio.fx('step', c === this.player ? 1 : 0.35); }
      }
    }
    if (this.wading) this.footfalls();
    // Use the same pose for the impact lines and the speech bubbles.
    // On a cut the previous camera can be looking at the floor.
    this.cam.update(dt, t);
    if (this.lines > 0.001 || f.uLines.value > 0.001) {
      this.lines = f.uLines.value = Math.max(0, (this.lines ?? 0) - real * 1.7);
      if (this.linesFrom) {
        const q = e.project(this.linesFrom);
        f.uLinesAt.value.set(clamp(q.x / view.w), clamp(1 - q.y / view.h));
      }
    }
    this.shadows.update([...this.chars, this.player]); this.fx.update(dt, t, this.power, [...this.chars, this.player]);
    this.engine.reach = this.phase === 'choose' && this.cam.portrait() ? { top: 3.05, z: Math.max(2.3, ...[...this.chars, this.player].map((c) => (c.root.visible ? c.root.position.z + 0.6 : 0))), tall: [...this.stage.tall, ...this.fx.bubbles.map(({ s: { position: p, scale, center } }) => [p.y + scale.y * (1 - center.y) + 0.05, p.z])] } : null; // from the floor to the ceiling lamps, and out as far as the nearest man
    if (f.uTitleScale.value && f.uIris.value < 90) {
      // Follow the expression on the front of the sphere on the way in
      // and out. Scale the sign with the projected radius on phones too.
      const depth = -this.player.headWorld().applyMatrix4(e.camera.matrixWorldInverse).z;
      const radius = PLAYER_HEAD * e.camera.projectionMatrix.elements[5] / (2 * depth);
      f.uTitleScale.value = clamp(radius / 0.092, 0.5, 1.21);
      this.irisAt(this.player.ball.localToWorld(V(0, 0.009, 0.215)));
    }
    // The camera drifts even with a still mouse. Keep the indicated spot
    // under the pointer, without replaying the hover sound at every crossing.
    if (this.phase === 'choose' && this.usePointer) this.setHover(this.pick(), false);
    if (this.phase === 'choose') this.preview(dt); else { this.previewTime = 0; this.cam.magnify(1, null, 4.5); } // slowly, as the camera goes after him: he'd shrink and grow again
    this.ui.track(); this.ui.update(dt, this.clock);
    if (this.phase === 'title' && this.cam.portrait()) { const h = this.player.headWorld(), a = e.project(h), b = e.project(h.setY(h.y + PLAYER_HEAD)); this.ui.halo(a.x, a.y, Math.hypot(b.x - a.x, b.y - a.y)); }
    f.uDanger.value = Math.max(0, this.danger ?? 0); f.uShame.value = damp(f.uShame.value, this.shame ?? 0, 5, dt); if (f.uShame.value > 0.002) this.keepLit(); f.uFlash.value = damp(f.uFlash.value, 0, 7, dt);
  }
}
