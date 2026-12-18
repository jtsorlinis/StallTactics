// The effects, the bathroom reverb and a small lounge band are all synthesised, and the band has a
// different arrangement for each venue. Recorded songs play in its place wherever they can load.
const mtof = (m) => 440 * 2 ** ((m - 69) / 12);

const TRACKS = {
  // chords: [root, ...tones]; melody picks from tones
  office: { bpm: 112, swing: 0.1, drums: 'bossa', bass: 'bossa', comp: 'epiano', lead: 'vibes', chords: [[48, 64, 67, 71, 74], [45, 64, 67, 72, 76], [50, 65, 69, 72, 76], [43, 65, 69, 71, 76]], verb: 0.22 },
  bar: { bpm: 92, swing: 0.28, drums: 'brush', bass: 'walk', comp: 'organ', lead: 'guitar', chords: [[45, 61, 64, 67, 69], [45, 61, 64, 67, 69], [50, 60, 66, 69, 72], [40, 62, 64, 68, 71]], verb: 0.25 },
  airport: { bpm: 100, swing: 0, drums: 'soft', bass: 'long', comp: 'pad', lead: 'bell', chords: [[41, 64, 67, 72, 76], [43, 62, 67, 71, 74], [45, 64, 67, 71, 76], [48, 64, 67, 72, 79]], verb: 0.45 },
  stadium: { bpm: 124, swing: 0, drums: 'stomp', bass: 'drive', comp: 'organ', lead: 'brass', chords: [[43, 62, 67, 71, 74], [48, 64, 67, 72, 76], [43, 62, 67, 71, 74], [50, 62, 66, 69, 74]], verb: 0.3 },
  casino: { bpm: 138, swing: 0.3, drums: 'swing', bass: 'walk', comp: 'epiano', lead: 'brass', chords: [[48, 63, 67, 70, 74], [41, 63, 68, 72, 75], [43, 65, 68, 71, 77], [48, 63, 67, 70, 75]], verb: 0.22 },
  orbital: { bpm: 108, swing: 0, drums: 'synth', bass: 'pulse', comp: 'pad', lead: 'arp', chords: [[45, 60, 64, 69, 72], [41, 60, 65, 69, 72], [48, 60, 64, 67, 72], [43, 59, 62, 67, 74]], verb: 0.5 },
  express: { bpm: 116, swing: 0, drums: 'train', bass: 'two', comp: 'organ', lead: 'guitar', chords: [[40, 59, 64, 67, 71], [40, 59, 64, 67, 74], [45, 60, 64, 69, 72], [47, 59, 63, 66, 69]], verb: 0.28 },
};

// One song for the title screen, one for each venue and one for losing, streamed from music/ beside
// the page. The band plays instead where they can't be: in the single-file build, on a page opened
// straight from disk, and when a download fails.
const SONGS = { title: '01-leave-a-gap', office: '02-quick-sync-with-dave', bar: '03-theres-a-horse-in-the-gents', airport: '04-this-is-a-personal-announcement', stadium: '05-its-gone-to-var', casino: '06-loose-cannon', orbital: '07-on-his-planet', express: '08-the-driver-is-a-dog', lost: '09-he-calls-me-champ' };
const ONCE = { lost: 1.5 }; // these wait this many seconds, play once from the top and stop; the others loop, and pick up where they left off
const STREAM = import.meta.env.MODE !== 'offline' && location.protocol.startsWith('http');
const SONG_LEVEL = 0.7; // a mastered song is louder than the band; this leaves it a little in front, so the words carry

export class Audio {
  constructor() {
    this.ctx = null; this.vol = { music: 0.6, sfx: 0.9 }; this.track = null; this.song = null; this.at = {}; this.dead = new Set(); this.tension = 0; this.rush = 0; this.away = document.hidden;
    // A browser keeps a page silent until it has been clicked, tapped or typed in, unless it already trusts the site. So everything is set up
    // now, and the first song fetched, in case this one lets the music start by itself; if not, the first touch of any kind starts it at once.
    this.unlock(); for (const e of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, () => this.unlock(), { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => this.pauseAll(document.hidden)); // listened for from the start: a tab opened in the background may be brought forward while the game is still loading
  }

  /** Builds the sound the first time, and after that gets going whatever the browser has been holding back. Only a call from inside a click, tap or key press is sure to be allowed to. */
  unlock() {
    if (this.ctx) { if (this.ctx.state !== 'running' && !this.away) this.ctx.resume().catch(() => {}); if (this.blocked) this.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = (this.ctx = new C());
    const out = c.createDynamicsCompressor(); out.threshold.value = -12; out.ratio.value = 8; out.attack.value = 0.002; 
    // Soft limiter: untouched up to 0.6, then eased so stacked effects can never clip.
    const trim = c.createGain(), lim = c.createWaveShaper(), curve = new Float32Array(4097); trim.gain.value = 0.25;
    for (let i = 0; i <= 4096; i++) { const x = (i / 2048 - 1) * 4, a = Math.abs(x); curve[i] = Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.36 * Math.tanh((a - 0.6) / 0.36)); }
    lim.curve = curve; out.connect(trim).connect(lim).connect(c.destination);
    const bus = (v) => { const g = c.createGain(); g.gain.value = v; g.connect(out); return g; };
    this.music = bus(0); this.sfx = bus(this.vol.sfx); this.duck = c.createGain(); this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 9000; this.duck.connect(this.lp).connect(this.music);
    if (STREAM) {
      const el = (this.el = document.createElement('audio')), level = c.createGain(); el.preload = 'auto'; level.gain.value = SONG_LEVEL; c.createMediaElementSource(el).connect(level).connect(this.duck);
      el.addEventListener('playing', () => { clearTimeout(this.slow); if (this.fadeIn) { this.fadeIn = false; this.duck.gain.setTargetAtTime(1, c.currentTime, 0.25); } });
      el.addEventListener('ended', () => { this.over = true; }); el.addEventListener('error', () => this.fallBack());
    }
    const len = c.sampleRate * 1.9, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) { const t = i / c.sampleRate; d[i] = (Math.random() * 2 - 1) * Math.exp(-t * 3.6) * (t < 0.07 && i % 900 < 8 ? 2.4 : 1); } }
    const mk = (dest, g) => { const v = c.createConvolver(); v.buffer = ir; const s = c.createGain(); s.gain.value = g; s.connect(v).connect(dest); return s; };
    this.verb = mk(this.sfx, 0.35); this.mverb = mk(this.lp, 1);
    const nb = (this.noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.setVolumes(this.vol.music, this.vol.sfx);
    if (this.pending) this.play(...this.pending);
    setInterval(() => this.schedule(), 40);
  }
  /** True while the browser is still keeping the page silent, which the first click, tap or key press ends. */
  get held() { return !!this.ctx && (this.ctx.state !== 'running' || !!this.blocked); }
  setVolumes(m, s) { this.vol = { music: m, sfx: s }; if (!this.ctx) return; const t = this.ctx.currentTime; this.music.gain.setTargetAtTime(m * 1.15, t, 0.05); this.sfx.gain.setTargetAtTime(s * 1.9, t, 0.05); }
  muffle(on) { this.muffled = on; if (this.ctx) this.lp.frequency.setTargetAtTime(on ? 480 : this.song ? 16000 : 9000, this.ctx.currentTime, 0.12); }
  pauseAll(p) { this.away = p; if (!this.ctx) return; if (p) this.ctx.suspend(); else this.ctx.resume(); if (this.song) { if (p) this.el.pause(); else this.resume(); } }

  // ------------------------------------------------------------ primitives
  tone(f, t, dur, { type = 'sine', g = 0.2, a = 0.004, to = null, dest = this.sfx, send = 0, sendTo = this.verb, lp = null, curve = 1, detune = 0 } = {}) {
    const c = this.ctx, o = c.createOscillator(), v = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune; if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur * curve);
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + a); v.gain.exponentialRampToValueAtTime(0.0001, t + dur); let n = o; if (lp) { const q = c.createBiquadFilter(); q.type = 'lowpass'; q.frequency.setValueAtTime(lp, t); q.frequency.exponentialRampToValueAtTime(Math.max(120, lp * 0.3), t + dur); o.connect(q); n = q; }
    n.connect(v); v.connect(dest); if (send) { const s = c.createGain(); s.gain.value = send; v.connect(s).connect(sendTo); } o.start(t); o.stop(t + dur + 0.03);
  }
  noise(t, dur, { type = 'bandpass', f = 1000, to = null, q = 1, g = 0.2, a = 0.003, dest = this.sfx, send = 0, sendTo = this.verb, rate = 1 } = {}) {
    const c = this.ctx, s = c.createBufferSource(), b = c.createBiquadFilter(), v = c.createGain(); s.buffer = this.noiseBuf; s.loop = true; s.playbackRate.value = rate; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (to) b.frequency.exponentialRampToValueAtTime(to, t + dur);
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + a); v.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(b).connect(v); v.connect(dest); if (send) { const e = c.createGain(); e.gain.value = send; v.connect(e).connect(sendTo); } s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.03);
  }

  fx(name, x = 0) {
    if (!this.ctx || this.ctx.state !== 'running') return; const t = this.ctx.currentTime + 0.005, T = (...a) => this.tone(...a), N = (...a) => this.noise(...a);
    switch (name) {
      case 'hover': T(880, t, 0.05, { type: 'triangle', g: 0.05 }); break;
      case 'click': T(520, t, 0.07, { type: 'triangle', g: 0.16, to: 760 }); N(t, 0.03, { f: 3000, g: 0.08 }); break;
      case 'pick': T(330, t, 0.1, { type: 'triangle', g: 0.25, to: 660, send: 0.3 }); T(660, t + 0.06, 0.14, { type: 'triangle', g: 0.18, send: 0.3 }); break;
      case 'blocked': T(150, t, 0.12, { type: 'square', g: 0.1, lp: 900 }); T(120, t + 0.11, 0.16, { type: 'square', g: 0.1, lp: 800 }); break;
      case 'step': N(t, 0.07, { f: 420 + Math.random() * 160, q: 1.4, g: 0.2 * (x || 1), send: 0.35 }); N(t, 0.025, { f: 2600, q: 2, g: 0.06 * (x || 1), send: 0.3 }); break;
      case 'door': T(170, t, 0.5, { type: 'sawtooth', g: 0.018, to: 320, lp: 900, send: 0.5 }); N(t, 0.4, { f: 300, to: 700, g: 0.08, send: 0.4 }); break;
      case 'shut': N(t, 0.14, { type: 'lowpass', f: 420, g: 0.4, send: 0.6 }); T(82, t, 0.16, { g: 0.3, to: 50 }); break;
      case 'trickle': for (let i = 0; i < 26; i++) { const q = t + i * 0.052 + Math.random() * 0.03; T(700 + Math.random() * 900, q, 0.05, { g: 0.018 + Math.random() * 0.018, to: 500 + Math.random() * 500, send: 0.5 }); } N(t, 1.5, { f: 2400, q: 0.8, g: 0.035, a: 0.15, send: 0.4 }); break;
      case 'flush': N(t, 1.9, { f: 500, to: 1500, q: 0.6, g: 0.28, a: 0.12, send: 0.5 }); N(t + 0.3, 1.8, { type: 'lowpass', f: 900, to: 160, g: 0.28, a: 0.25, send: 0.3 }); for (let i = 0; i < 8; i++) T(220 - i * 14, t + 1.2 + i * 0.09, 0.09, { g: 0.06, to: 110, send: 0.3 }); break;
      case 'perfect': [0, 4, 7, 12, 16].forEach((n, i) => { T(mtof(67 + n + x), t + i * 0.065, 0.55, { type: 'triangle', g: 0.17, send: 0.5 }); T(mtof(79 + n + x), t + i * 0.065, 0.35, { g: 0.06, send: 0.5 }); }); N(t + 0.3, 0.6, { type: 'highpass', f: 7000, g: 0.04, a: 0.05, send: 0.5 }); break;
      case 'fine': T(mtof(67), t, 0.22, { type: 'triangle', g: 0.16, send: 0.4 }); T(mtof(69), t + 0.14, 0.4, { type: 'triangle', g: 0.15, send: 0.4 }); break;
      case 'scratch': N(t, 0.13, { f: 900, to: 4200, q: 3, g: 0.5 }); N(t + 0.13, 0.22, { f: 3800, to: 300, q: 3, g: 0.5 }); T(900, t, 0.12, { type: 'sawtooth', g: 0.07, to: 2400 }); T(1800, t + 0.13, 0.2, { type: 'sawtooth', g: 0.07, to: 160 }); break;
      case 'trombone': [58, 57, 56, 55].forEach((n, i) => { const d = i === 3 ? 0.95 : 0.24; T(mtof(n - 5), t + i * 0.28, d, { type: 'sawtooth', g: 0.14, a: 0.03, lp: 1500, send: 0.3, to: i === 3 ? mtof(n - 7) : null }); T(mtof(n - 5), t + i * 0.28, d, { type: 'square', g: 0.05, a: 0.03, lp: 900, detune: 8, to: i === 3 ? mtof(n - 7) : null }); }); break;
      case 'alert': T(mtof(84), t, 0.09, { type: 'square', g: 0.07, lp: 3000, send: 0.3 }); T(mtof(90), t + 0.07, 0.2, { type: 'square', g: 0.08, lp: 3000, send: 0.3 }); break;
      case 'tick': T(x > 0.85 ? 1500 : 1150, t, 0.035, { type: 'square', g: 0.045 + x * 0.035, lp: 4000 }); break;
      case 'heart': T(64, t, 0.15, { g: 0.5, to: 42 }); T(58, t + 0.17, 0.17, { g: 0.36, to: 38 }); break;
      case 'splash': N(t, 0.35, { f: 1400, to: 500, g: 0.4, send: 0.5 }); for (let i = 0; i < 6; i++) T(500 + Math.random() * 900, t + 0.05 + Math.random() * 0.25, 0.06, { g: 0.06, to: 300, send: 0.5 }); break;
      case 'mutter': for (let i = 0, q = t; i < 7; i++) { const f = 96 + Math.random() * 74, d = 0.05 + Math.random() * 0.07; T(f, q, d, { type: 'sawtooth', g: 0.075, to: f * (0.75 + Math.random() * 0.5), lp: 420 + Math.random() * 900, send: 0.25 }); q += d + 0.02 + Math.random() * 0.05; } break;
      case 'cough': for (const d of [0, 0.24]) { N(t + d, 0.15, { f: 620, q: 1.6, g: 0.5, send: 0.4 }); T(190, t + d, 0.1, { type: 'sawtooth', g: 0.1, to: 120, lp: 800 }); } break;
      case 'whoosh': N(t, 0.42, { f: 350, to: 2400, q: 0.9, g: 0.16, a: 0.12 }); break;
      case 'card': N(t, 0.16, { f: 1800, to: 700, q: 0.8, g: 0.18 }); T(230, t + 0.09, 0.13, { g: 0.32, to: 110, send: 0.3 }); break;
      case 'stamp': T(110, t, 0.18, { g: 0.6, to: 46 }); N(t, 0.07, { type: 'lowpass', f: 1600, g: 0.4, send: 0.25 }); break;
      case 'coin': T(mtof(88), t, 0.07, { type: 'square', g: 0.05, lp: 5000 }); T(mtof(93), t + 0.06, 0.22, { type: 'square', g: 0.05, lp: 5000, send: 0.3 }); break;
      case 'star': T(mtof(72 + x * 4), t, 0.5, { type: 'triangle', g: 0.24, send: 0.5 }); T(mtof(79 + x * 4), t + 0.04, 0.5, { type: 'triangle', g: 0.14, send: 0.5 }); N(t, 0.05, { f: 4000, g: 0.12 }); break;
      case 'power': T(120, t, 0.55, { type: 'sawtooth', g: 0.16, to: 34, lp: 700, send: 0.4 }); N(t, 0.06, { f: 2600, g: 0.25 }); break;
      case 'buzz': for (let i = 0; i < 3; i++) N(t + i * 0.07, 0.035, { f: 3200, q: 4, g: 0.14 }); T(100, t, 0.2, { type: 'sawtooth', g: 0.05, lp: 600 }); break;
      case 'fanfare': [[67, 0, 0.16], [67, 0.16, 0.12], [67, 0.28, 0.12], [72, 0.4, 0.9], [76, 0.4, 0.9], [79, 0.4, 0.9], [84, 0.62, 0.9]].forEach(([n, d, l]) => T(mtof(n), t + d, l, { type: 'sawtooth', g: 0.085, a: 0.015, lp: 3200, send: 0.45 })); break;
      case 'over': [67, 63, 60, 55].forEach((n, i) => T(mtof(n), t + i * 0.24, i === 3 ? 1.6 : 0.4, { type: 'triangle', g: 0.22, send: 0.6 })); break;
    }
  }

  // ----------------------------------------------------------------- music
  /** `name` is a song, or one of the band's arrangements. `band` is the arrangement to play where there's no song; with neither, the music carries on as it is. */
  play(name, band = name) {
    this.pending = [name, band]; if (!this.ctx) return;
    const song = !!(this.el && SONGS[name] && !this.dead.has(name)), key = song ? name : TRACKS[band] && `band ${band}`; if (!key || key === this.key) return;
    const c = this.ctx, idle = !this.song && !this.track, wait = song ? ONCE[name] ?? 0 : 0, begin = () => (song ? this.startSong(name, band) : this.startBand(band)), swap = () => { this.stopSong(); if (wait) this.sw = setTimeout(begin, wait * 1000); else begin(); };
    this.key = key; this.duck.gain.cancelScheduledValues(c.currentTime); this.duck.gain.setTargetAtTime(0, c.currentTime, 0.12); this.track = null; clearTimeout(this.sw);
    if (idle) swap(); else this.sw = setTimeout(swap, 420); // from silence there's no fade to wait for, and the first song has to start inside the tap that unlocked the sound
  }
  startBand(name) { const c = this.ctx; this.track = name; this.T = TRACKS[name]; this.stepN = 0; this.next = c.currentTime + 0.1; this.motif = this.newMotif(); this.muffle(this.muffled); this.duck.gain.setTargetAtTime(1, c.currentTime, 0.2); }
  startSong(name, band) {
    const el = this.el, from = name in ONCE ? 0 : Math.max(0, (this.at[name] ?? 0) - 2); // back a couple of seconds, so it doesn't come in halfway through a word
    this.song = name; this.band = band; this.fadeIn = true; this.over = false; el.loop = !(name in ONCE); el.src = `music/${SONGS[name]}.m4a`;
    if (from) el.addEventListener('loadedmetadata', () => { if (this.song === name) el.currentTime = from; }, { once: true });
    if (band !== name && SONGS[band] && !this.dead.has(band)) { const s = (this.spare ??= document.createElement('audio')); s.preload = 'auto'; s.src = `music/${SONGS[band]}.m4a`; } // the title screen knows which venue is next, so its song is fetched ahead and starts without a gap
    this.muffle(this.muffled); this.resume();
  }
  stopSong() { if (!this.song) return; if (!(this.song in ONCE)) this.at[this.song] = this.el.currentTime; clearTimeout(this.slow); this.el.pause(); this.song = null; }
  /** Starts the song, and gives it nine seconds to be heard. If the browser won't allow it yet, the next tap or key press tries again. */
  resume() {
    this.blocked = false; if (this.away || this.over) return; clearTimeout(this.slow);
    if (this.el.paused) this.slow = setTimeout(() => { if (!this.away && !this.blocked) this.fallBack(); }, 9000);
    this.el.play().catch((e) => { if (e.name === 'NotAllowedError') this.blocked = true; });
  }
  /** A song that won't load or start: the band takes over, and that song isn't tried again. */
  fallBack() { const band = this.band; if (!this.song) return; this.dead.add(this.song); this.stopSong(); this.key = TRACKS[band] ? `band ${band}` : null; if (this.key) this.startBand(band); }
  dip(dur = 1.2) { if (!this.ctx) return; const t = this.ctx.currentTime, g = this.duck.gain; g.cancelScheduledValues(t); g.setTargetAtTime(0.05, t, 0.02); g.setTargetAtTime(1, t + dur, 0.3); }
  newMotif() { const m = []; let p = 2 + Math.floor(Math.random() * 3); for (let i = 0; i < 16; i++) { p = Math.max(1, Math.min(4, p + Math.floor(Math.random() * 3) - 1)); m.push(Math.random() < (i % 4 === 0 ? 0.6 : i % 2 === 0 ? 0.4 : 0.16) ? p : 0); } return m; }

  schedule() {
    if (this.song) { const rate = this.song in ONCE ? 1 : 1 + Math.min(0.3, this.rush); if (this.el.playbackRate !== rate) this.el.playbackRate = rate; } // the train's song hurries as the band does
    if (!this.track || this.ctx.state !== 'running') return; const c = this.ctx, T = this.T;
    if (this.next < c.currentTime - 0.3) this.next = c.currentTime + 0.05;
    const sp = 60 / (T.bpm * (1 + this.tension * 0.1 + this.rush)) / 4;
    while (this.next < c.currentTime + 0.14) { const s = this.stepN; this.beat(s, this.next + (s & 1 ? T.swing * sp : 0), sp); this.next += sp; this.stepN++; }
  }

  beat(n, t, sp) {
    const T = this.T, s = n % 16, bar = Math.floor(n / 16), ch = T.chords[bar % T.chords.length], [root, ...tones] = ch, D = this.duck, V = this.mverb, vb = T.verb;
    const kick = (g = 0.5, f = 120) => this.tone(f, t, 0.2, { g, to: 42, dest: D }), hat = (g = 0.06, d = 0.04) => this.noise(t, d, { type: 'highpass', f: 8000, g, dest: D }), snare = (g = 0.16) => { this.noise(t, 0.13, { f: 1900, q: 0.7, g, dest: D, send: vb, sendTo: V }); this.tone(190, t, 0.08, { g: g * 0.7, to: 130, dest: D }); };
    const rimshot = (g = 0.12) => { this.tone(1700, t, 0.03, { type: 'triangle', g, dest: D, send: vb, sendTo: V }); this.noise(t, 0.02, { f: 2600, g: g * 0.7, dest: D }); }, brush = (g = 0.05) => this.noise(t, 0.16, { f: 4200, q: 0.5, g, a: 0.03, dest: D });
    switch (T.drums) {
      case 'bossa': if ([0, 6, 8, 14].includes(s)) kick(0.3); if ([0, 3, 6, 10, 12].includes(bar % 2 ? (s + 2) % 16 : s)) rimshot(0.075); if (s % 2 === 0) hat(s % 4 === 2 ? 0.04 : 0.024); break;
      case 'brush': if (s === 0 || s === 8 || (s === 7 && bar % 2)) kick(0.36); if (s % 8 === 4) brush(0.12); if (s % 4 === 0 || s % 4 === 3) hat(0.035); break;
      case 'soft': if (s % 8 === 0) kick(0.28); if (s % 8 === 4) this.noise(t, 0.08, { f: 2600, g: 0.06, dest: D, send: 0.6, sendTo: V }); if (s % 2) hat(0.022); break;
      case 'stomp': if (s === 0 || s === 2 || s === 8 || s === 10) kick(0.6, 150); if (s === 4 || s === 12) for (const d of [0, 0.011, 0.024]) this.noise(t + d, 0.11, { f: 1500, q: 1.1, g: 0.2, dest: D, send: 0.35, sendTo: V }); if (s % 2 === 0) hat(0.035); break;
      case 'swing': if (s % 8 === 0) kick(0.26); if (s % 8 === 4) snare(0.06); if (s % 4 === 0 || (s % 8 === 7)) hat(0.07, 0.12); break;
      case 'train': if (s % 8 === 0) kick(0.44); if (s % 8 === 4) kick(0.22); snare(s % 4 === 2 ? 0.12 : 0.026); if (s % 4 === 2) hat(0.04); if (s === 14 || s === 15) this.noise(t, 0.06, { f: 260, q: 2.2, g: 0.22, dest: D }); break; // brushes, and wheels over a joint
      case 'synth': if (s % 4 === 0) kick(0.46); if (s % 8 === 4) snare(0.12); if (s % 4 === 2) hat(0.05, 0.07); break;
    }
    const B = (m, d, g = 0.3, type = 'triangle', lp = 700) => this.tone(mtof(m), t, d, { type, g, a: 0.008, lp, dest: D });
    switch (T.bass) {
      case 'bossa': if (s === 0) B(root, sp * 5); if (s === 6) B(root + 7, sp * 2.4, 0.24); if (s === 8) B(root + 7, sp * 5, 0.28); if (s === 14) B(root, sp * 2, 0.22); break;
      case 'walk': if (s % 4 === 0) { const w = [0, 4, 7, 9, 10, 9, 7, 4]; const q = s / 4 + (bar % 2) * 4; B(root + (T === TRACKS.casino && w[q] === 4 ? 3 : w[q]), sp * 3.6, 0.33); } break;
      case 'two': if (s === 0) B(root, sp * 5, 0.34); if (s === 8) B(root + (bar % 2 ? 5 : 7), sp * 4, 0.3); if (s === 14 && bar % 2) B(root + 3, sp * 1.6, 0.22); break;
      case 'long': if (s === 0) B(root, sp * 15, 0.24, 'sine', 900); break;
      case 'drive': if (s % 2 === 0) B(root + (s === 14 ? 7 : 0) - 0, sp * 1.7, 0.2, 'sawtooth', 520); break;
      case 'pulse': if (s % 4 !== 0) B(root - 12 + (s % 8 === 6 ? 12 : 0), sp * 1.3, 0.26, 'sawtooth', 480 + this.tension * 900); break;
    }
    const chord = (d, g, type, lp, a = 0.01) => tones.slice(0, 4).forEach((m, i) => this.tone(mtof(m), t + i * 0.004, d, { type, g, a, lp, dest: D, send: vb, sendTo: V }));
    switch (T.comp) {
      case 'epiano': if (T.drums === 'swing' ? [2, 7, 13].includes(s) && bar % 2 === (s === 13 ? 1 : 0) : [0, 3, 8, 11].includes(s)) tones.slice(0, 4).forEach((m) => { this.tone(mtof(m), t, sp * 3.4, { g: 0.05, dest: D, send: vb, sendTo: V }); this.tone(mtof(m) * 2, t, sp * 1.2, { g: 0.012, dest: D }); }); break;
      case 'organ': if (T.drums === 'stomp' ? s % 8 === 6 || s === 0 : s === 4 || s === 12) chord(sp * 1.9, 0.028, 'square', 1500); break;
      case 'pad': if (s === 0) chord(sp * 18, 0.026, 'sawtooth', 1100, 0.5); break;
    }
    if (s === 0 && bar % 4 === 0 && Math.random() < 0.7) this.motif = this.newMotif();
    if (T.lead === 'arp') { if (bar % 8 > 1 || this.tension > 0.5) this.tone(mtof(tones[[0, 1, 2, 3, 2, 1, 3, 2][s % 8]] + 12), t, sp * 1.5, { type: 'square', g: 0.02, lp: 2200, dest: D, send: 0.5, sendTo: V }); } else {
      const k = this.motif[s]; if (k && (bar % 8 < 6)) { const f = mtof(tones[(k - 1) % tones.length] + 12), o = { dest: D, send: vb + 0.15, sendTo: V };
        if (T.lead === 'vibes' || T.lead === 'bell') { this.tone(f, t, 0.9, { ...o, g: 0.062 }); this.tone(f * (T.lead === 'bell' ? 2.76 : 4), t, 0.25, { ...o, g: 0.014 }); } else if (T.lead === 'guitar') this.tone(f / 2, t, 0.7, { ...o, type: 'sawtooth', g: 0.04, lp: 2600 }); else this.tone(f, t, sp * 2.2, { ...o, type: 'sawtooth', g: 0.032, a: 0.025, lp: 2400 }); }
    }
  }
}
