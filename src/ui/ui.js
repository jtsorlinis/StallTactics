// All 2D interface: HUD, signs, menus and the awkwardness read-out.
import { HUSH, ICON, RULES, diagram } from './icons.js';
import { LEVELS } from '../game/levels.js';
import { VENUES } from '../world/venues.js';
import { clamp, ease, lerp, smooth } from '../core/tween.js';
import { NAME_MAX } from '../core/scores.js';
import { view } from '../core/device.js';
import office from '../assets/venues/office.webp';
import bar from '../assets/venues/bar.webp';
import airport from '../assets/venues/airport.webp';
import stadium from '../assets/venues/stadium.webp';
import casino from '../assets/venues/casino.webp';
import orbital from '../assets/venues/orbital.webp';

const PHOTO = { office, bar, airport, stadium, casino, orbital };
const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
/** Green when it's the right one, then yellow through red as it gets more awkward. */
export const heatColor = (pct, best) => (best ? '#18a957' : pct < 30 ? '#8bc34a' : pct < 55 ? '#ffc400' : pct < 78 ? '#f57c1f' : '#e5352b');
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const nth = (n) => fmt(n) + (['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? 'th');
const precise = matchMedia('(pointer: fine)');
/** The whole screen, where a browser lets a page have it. An iPhone doesn't, and a game opened from the home screen has it already. */
export const full = {
  get on() { return !!document.fullscreenElement; }, can: () => !!document.fullscreenEnabled && (full.on || !matchMedia('(display-mode: fullscreen)').matches),
  set: (on) => (on ? document.documentElement.requestFullscreen({ navigationUI: 'hide' }) : document.exitFullscreen()).catch(() => {}),
};
const still = matchMedia('(prefers-reduced-motion: reduce)');
const stars = (n) => `<span class="s" role="img" aria-label="${n} of 3 stars">${[0, 1, 2].map((i) => ICON.star.replace('<svg', `<svg class="${i < n ? 'got' : ''}"`)).join('')}</span>`;
const starOn = (name) => (name === 'airport' ? VENUES[name].sign.fg : '#ffc400'); // yellow stars vanish on a yellow sign: there they're as black as its lettering
const vars = (name) => { const s = VENUES[name].sign; return `--sign-bg:${s.bg};--sign-fg:${s.fg};--star:${starOn(name)}`; };

export class UI {
  constructor(root, audio) {
    this.root = root; this.audio = audio; this.fill = 0; this.shown = 0; this.score = 0; this.modal = null; this.dignity = 3;
    this.hud = el(`<div class="hud">
      <div class="col left"><div class="place plate"><b></b><div class="pips"></div></div><div class="lives" role="img">${`<i>${ICON.man}</i>`.repeat(3)}<span>Dignity</span></div></div>
      <div class="gauge" role="img" aria-label="Bladder"><canvas></canvas></div>
      <div class="col right"><div class="score plate"><b>0</b><em class="off"></em></div>
        <div class="tools"><button class="tool" data-a="book" aria-label="Open the handbook">${ICON.book}</button><button class="tool" data-a="mute" aria-label="Mute sound">${ICON.sound}</button><button class="tool" data-a="pause" aria-label="Pause">${ICON.pause}</button></div></div>
      <div class="inplay"></div><div class="aim" aria-hidden="true"></div><div class="turn" role="status">Hold and slide to preview. Release to choose.</div></div>`);
    this.labels = el('<div class="labels"></div>');
    root.append(this.hud, this.labels); // the read-out's pins go over the plates: on a short window the two can meet
    this.q = (s) => this.hud.querySelector(s); this.corners = () => ['.place', '.lives', '.score', '.tools'].map((s) => { const n = this.q(s); let x = 0, y = 0; for (let o = n; o; o = o.offsetParent) { x += o.offsetLeft; y += o.offsetTop; } return [x, y, x + n.offsetWidth, y + n.offsetHeight]; }); // where they come to rest, for whatever has to keep clear of them
    this.pointer = this.q('.aim');
    this.cv = this.q('canvas'); this.cx = this.cv.getContext('2d');
    this.hud.addEventListener('click', (e) => { const a = e.target.closest('[data-a]')?.dataset.a; if (a) { audio.fx('click'); this.onTool?.(a); } });
    root.addEventListener('pointerover', (e) => { const b = e.target.closest?.('button:not(:disabled)'); if (b && b !== this.over) audio.fx('hover'); this.over = b; });
  }

  theme(name) { const s = VENUES[name].sign, r = document.documentElement.style; r.setProperty('--sign-bg', s.bg); r.setProperty('--sign-fg', s.fg); r.setProperty('--accent', VENUES[name].accent); r.setProperty('--star', starOn(name)); }
  /** `long` is a row that an upright phone can only show small. */
  choosing(on, long = false) { this.hud.classList.toggle('choosing', on); this.hud.classList.toggle('long', long); if (!on) this.aim(null); }
  /** How much of the screen, in from either end, is no good for anything that matters: that's where a phone on its side has its camera. */
  side() { return this.q('.col.left').offsetLeft; }
  /** The part of an upright screen that's free for the room, from and to how many pixels down: between the timer and the chips, however many of those there are, or once there are figures to read, between the ones over the row and the verdict. */
  free() {
    const from = (n) => { let y = 0; for (; n; n = n.offsetParent) y += n.offsetTop; return y; }, to = (n) => from(n) + n.offsetHeight;
    if (this.marks && this.v) return [to(this.labels.firstElementChild) + 6 + Math.max(...this.marks.map((m) => m.h)), from(this.v)];
    return [to(this.q('.gauge')), to(this.q('.inplay')) - (view.w > 700 ? 56 : view.h > 760 ? 90 : 45)];
  }
  /** On a small row, confirm the target just above the fingertip. Or if it's to be `over` the number, which is that many pixels across, that itself seems to light up. */
  aim(p, i, blocked = false, over = 0) {
    const b = this.pointer;
    if (!p) { if (b.textContent) b.textContent = ''; return; }
    const label = String(i + 1);
    b.classList.toggle('blocked', blocked); b.classList.toggle('over', over > 0); if (over) b.style.setProperty('--s', `${Math.max(34, over * 1.06).toFixed(1)}px`);
    if (b.textContent !== label) b.textContent = label;
    b.style.transform = `translate(${clamp(p.x, 24, view.w - 24).toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%, ${over ? -50 : -100}%)`;
  }
  showHud(on) { this.hud.classList.toggle('on', on); if (!on) this.choosing(false); this.reach(); }
  /** Keeps Tab, and anything reading the page aloud, to what can be used now: the open sign if there is one, and never a HUD that's off screen. */
  reach() { const m = this.modal?.v; for (const n of this.root.children) n.inert = m ? n !== m : n.classList.contains('out') || (n === this.hud && !n.classList.contains('on')); }

  // ------------------------------------------------------------------- HUD
  place(name, total, idx, results, endless) {
    this.q('.place b').textContent = name;
    const chips = this.q('.pips'), number = idx + 1;
    const caption = endless ? `Round ${number}` : `Round ${number} / ${total}`;
    // Keep the run's history without a second set of numbers competing
    // with the ones you can actually press.
    const track = endless ? '' : Array.from({ length: total }, (_, i) =>
      `<i class="${results[i] ?? (i === idx ? 'now' : '')}"></i>`).join('');
    const html = `<span>${caption}</span>${track}`;
    if (html !== this.pips) {
      this.pips = html; chips.innerHTML = html;
      if (!endless && results[idx]) chips.querySelectorAll('i')[idx].classList.add('just');
    }
    chips.setAttribute('aria-label', endless ? caption : `Round ${number} of ${total}`);
  }
  /** How much Dignity is left. `mend` makes a show of one coming back. */
  lives(n, mend = false) {
    const l = this.q('.lives'); this.hud.querySelectorAll('.lives i').forEach((s, i) => s.classList.toggle('lost', i >= n)); l.setAttribute('aria-label', `Dignity: ${n} of 3 left`);
    l.classList.remove('hit', 'mend'); if (n < this.dignity || mend) { void l.offsetWidth; l.classList.add(mend ? 'mend' : 'hit'); } this.dignity = n;
  }
  setScore(v, bump = true) { this.score = v; if (bump) this.bump(); else this.shown = v - 1e-6; }
  bump() { const b = this.q('.score b'); b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); }
  streak(n, mult) { const s = this.q('.score em'), on = n >= 2; s.classList.toggle('off', !on); if (on) { s.innerHTML = `×${mult}<small>${n} in a row</small>`; s.classList.remove('bump'); void s.offsetWidth; s.classList.add('bump'); } }
  inPlay(keys) { const n = keys.length, two = n > 7, box = this.q('.inplay'); box.classList.toggle('two', two); box.style.setProperty('--n', n); box.style.setProperty('--row', Math.ceil(n / 2)); box.innerHTML = keys.map((k, i) => `<i data-k="${k}" data-tip="${RULES[k].title}" style="--i:${i}">${ICON[k]}</i>`).join(''); }
  muted(m) { const b = this.q('[data-a=mute]'); b.innerHTML = m ? ICON.mute : ICON.sound; b.setAttribute('aria-label', m ? 'Unmute sound' : 'Mute sound'); }
  bladder(k, secs) { this.fill = k; this.secs = secs; this.q('.gauge').classList.toggle('hot', k > 0.78 && k < 1); }

  update(dt, elapsed = 0) {
    if (Math.abs(this.shown - this.score) > 0.5) { this.shown += (this.score - this.shown) * (1 - Math.exp(-9 * dt)); this.q('.score b').textContent = fmt(this.shown); } else if (this.shown !== this.score) { this.shown = this.score; this.q('.score b').textContent = fmt(this.score); }
    this.drawGauge(still.matches ? 0.5 : elapsed);
  }

  /** The bladder: a tank filling behind a drop who feels exactly how you do. */
  drawGauge(time) {
    const c = this.cx, cv = this.cv, s = cv.clientHeight / 80, d = Math.min(3, devicePixelRatio) * s, w = cv.clientWidth / s, h = 80;
    if (!w || !this.hud.classList.contains('choosing') && !this.gaugeDirty) return;
    this.gaugeDirty = this.hud.classList.contains('choosing');
    if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
    c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h);
    const k = this.fill, mix = (a, b, t) => a.map((x, i) => Math.round(lerp(x, b[i], clamp(t)))), Y = [255, 208, 46], O = [255, 150, 28], R = [255, 72, 48], rgb = (k < 0.6 ? mix(Y, O, (k - 0.35) / 0.25) : mix(O, R, (k - 0.6) / 0.22)), hue = `rgb(${rgb})`;
    const rr = (x, y, ww, hh, r) => { c.beginPath(); c.roundRect(x, y, ww, hh, r); }, m = h / 2 + 3;
    const x0 = 38, y0 = m - 19, gw = w - x0 - 3, gh = 38;
    rr(x0 - 6, y0 - 6, gw + 9, gh + 12, 25); c.fillStyle = '#0d1420'; c.fill(); rr(x0 - 2.5, y0 - 2.5, gw + 2, gh + 5, 21); c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.stroke();
    const tx = x0 + 3, tw = gw - 9, ty = y0 + 3, th = gh - 6; rr(tx, ty, tw, th, 16); c.fillStyle = '#26314a'; c.fill(); c.save(); c.clip();
    const start = tx + 22, edge = start + (tw - 22) * k, amp = 1.5 + k * 3.5; c.fillStyle = hue; c.beginPath(); c.moveTo(tx - 4, ty - 2); for (let y = -2; y <= th + 2; y += 2) c.lineTo(edge + Math.sin(y * 0.22 + time * 6) * amp + Math.sin(y * 0.11 - time * 4) * amp * 0.6, ty + y); c.lineTo(tx - 4, ty + th + 2); c.fill();
    // Carry the bubbles with the filling tank. Wrapping in pixels as its width changed
    // made them slide backwards and jump at the start of a new decision.
    c.fillStyle = 'rgba(255,255,255,.4)';
    for (let i = 0; i < 12; i++) {
      const u = (i * 0.618 + time * (0.043 + i * 0.006 + k * 0.032)) % 1;
      const bx = tx + u * (edge - tx), by = ty + th * (0.2 + ((i * 37) % 60) / 100) + Math.sin(time * 3 + i) * 2;
      const radius = (1.4 + (i % 3) * 0.9) * clamp(Math.min(bx - tx - 6, edge - bx - 3) / 9);
      if (radius > 0) { c.beginPath(); c.arc(bx, by, radius, 0, 7); c.fill(); }
    }
    c.fillStyle = 'rgba(255,255,255,.25)'; rr(tx + 10, ty + 4, Math.max(0, edge - tx - 18), 5, 2.5); c.fill(); c.strokeStyle = 'rgba(255,255,255,.16)'; c.lineWidth = 2; for (let i = 1; i < 10; i++) { const x = start + ((tw - 22) * i) / 10; c.beginPath(); c.moveTo(x, ty + th); c.lineTo(x, ty + th - (i === 5 ? 11 : 7)); c.stroke(); } c.restore();
    // Each figure has a place of its own, so that none of them jumps about as they count down, and the point is big enough to see at a glance.
    if (this.secs != null) {
      const txt = Math.max(0, this.secs).toFixed(1), at = (i) => w - 28 - (i ? 11 : 0) - i * 14; c.font = '900 23px "Overpass Variable", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 6; c.strokeStyle = 'rgba(13,20,32,.85)'; c.fillStyle = '#fff';
      const point = () => { c.beginPath(); c.arc(w - 40.5, m + 7.4, 2.9, 0, 7); }, figures = (how) => [...txt.replace('.', '')].reverse().forEach((n, i) => c[how](n, at(i), m + 2.5)); figures('strokeText'); point(); c.stroke(); figures('fillText'); point(); c.fill();
    }
    // the drop
    const p = Math.sin(time * (2.2 + 5.6 * k * k)), sq = p * (0.025 + k * 0.05), jx = Math.sin(time * 33) * 1.4 * clamp((k - 0.78) * 12); c.save(); c.translate(35 + jx, h - 8.5); c.scale(0.93 * (1 + sq), 0.93 * (1 - sq)); c.rotate(Math.sin(time * (2 + k * 4)) * (0.03 + k * 0.07));
    const drop = (g) => { c.beginPath(); c.moveTo(1, -63 - g); c.bezierCurveTo(13, -46, 27 + g, -36, 27 + g, -21); c.bezierCurveTo(27 + g, -5 + g, 14, 2 + g, 0, 2 + g); c.bezierCurveTo(-14, 2 + g, -27 - g, -5 + g, -27 - g, -21); c.bezierCurveTo(-27 - g, -36, -12, -46, 1, -63 - g); c.closePath(); };
    drop(5.5); c.fillStyle = '#0d1420'; c.fill(); drop(2.5); c.fillStyle = '#fff'; c.fill(); drop(0); c.fillStyle = hue; c.fill(); c.save(); c.clip(); c.fillStyle = 'rgba(255,255,255,.4)'; c.beginPath(); c.ellipse(-13, -32, 4, 10, 0.5, 0, 7); c.fill(); c.fillStyle = 'rgba(160,40,0,.16)'; c.beginPath(); c.ellipse(3, 6, 34, 14, 0, 0, 7); c.fill(); c.restore();
    const worry = clamp((k - 0.3) / 0.5), blink = (time + 1) % 3.1 < 0.11 ? 0.1 : 1, ink = '#14100a'; c.fillStyle = c.strokeStyle = ink; c.lineCap = 'round'; c.lineWidth = 2.6;
    if (k > 0.86) for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * 14, -27); c.lineTo(s * 6, -23); c.lineTo(s * 14, -19); c.stroke(); } else for (const s of [-1, 1]) { c.beginPath(); c.ellipse(s * 9, -23, 3.5 + worry * 0.8, (5 + worry * 1.4) * blink, 0, 0, 7); c.fill(); if (blink === 1) { c.fillStyle = '#fff'; c.beginPath(); c.arc(s * 9 - 1.2, -25, 1.5, 0, 7); c.fill(); c.fillStyle = ink; } if (worry > 0.15) { c.beginPath(); c.moveTo(s * 15, -33 + worry * 2); c.lineTo(s * 6, -33 - worry * 3.5); c.stroke(); } }
    c.beginPath(); if (k > 0.7) { c.moveTo(-8, -9); for (let i = 1; i <= 6; i++) c.lineTo(-8 + i * 2.67, -9 + (i % 2 ? -2.6 : 2.2) + Math.sin(time * 30) * 0.5); } else { const b = lerp(6, -4, worry); c.moveTo(-6.5, -10 - b * 0.3); c.quadraticCurveTo(0, -10 + b, 6.5, -10 - b * 0.3); } c.stroke(); c.restore();
  }

  /** Short announcement as a round begins. */
  callout(text) { this.c?.remove(); const n = (this.c = el(`<div class="callout" role="status"><b>${text}</b></div>`)); this.root.append(n); setTimeout(() => n.remove(), 1500); }

  // ------------------------------------------------------ result read-out
  /** While both numbers are still in shot, pin the rule to the pick
   * and the tick to the spot that would have done better. */
  compare(you, best, rule, fine) {
    const pair = [[you, rule, fine ? 'fine' : 'bad'], [best, 'tick', 'best']];
    const items = pair.map(([i, icon, cls]) => {
      const node = el(`<div class="compare ${cls}">${ICON[icon]}</div>`);
      // The tween positions these on the next tick. Keep them out of the corner until then.
      node.style.opacity = 0;
      this.labels.append(node);
      return { i, node };
    });
    return (k, project, slotPx) => {
      const size = Math.max(18, Math.min(56, slotPx * 0.68, view.h * 0.078));
      for (const { i, node } of items) {
        if (k === 1) { node.remove(); continue; }
        const p = project(i), up = clamp(k / 0.21);
        node.style.width = size.toFixed(1) + 'px';
        node.style.opacity = Math.min(1, up * 2, (1 - k) * 4.5);
        node.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%, -100%) scale(${still.matches ? 1 : ease.outBack(up)})`;
      }
    };
  }
  recommendation(best) {
    const p = this.v?.querySelector('.say p');
    if (!p) return;
    if (this.v.classList.contains('fine')) p.textContent = `Close. Number ${best + 1} was slightly better.`;
    else p.textContent += ` Number ${best + 1} was the one.`;
  }
  showAwkwardness(slots, best, you, project, slotPx) {
    this.clearLabels(); this.hud.classList.add('pins'); this.pinsAt = performance.now();
    this.marks = slots.filter((s) => s.available).map((s) => {
      const pct = s.pct, c = heatColor(pct, s.i === best), i = Math.abs(s.i - (you < 0 ? best : you));
      const n = el(`<div class="awk ${s.i === best ? 'best' : ''} ${s.i === you ? 'you' : ''}" style="--c:${c};--t:${s.i !== best && pct < 55 ? '#14171c' : '#fff'};--i:${i}"><div>${s.i === best ? ICON.tick : ''}<b aria-label="${pct}%">0%</b></div></div>`);
      this.labels.append(n); const b = n.querySelector('b'), t0 = this.pinsAt + 150 + i * 45; let shown = -1;
      return { n, at: () => project(s.i), count: (now) => { const v = Math.round(pct * (still.matches ? 1 : ease.out(clamp((now - t0) / 520)))); if (v !== shown) { shown = v; b.textContent = `${v}%`; } } };
    });
    this.labels.prepend(el('<div class="legend">Awkwardness<i></i></div>')); // first, so a pin is never hidden behind it
    this.sizePins(slotPx);
    this.track();
  }
  /** Remeasure on rotation. The slot spacing and the space above the row can both change. */
  sizePins(slotPx) {
    const w = Math.floor(Math.min(68, clamp(view.h * 0.13 - 34, 36, 68), slotPx < 66 ? Math.min(55, slotPx - 7) : slotPx - 10)); // with room between them for the rings round the best one and his own
    this.labels.style.cssText = `--w:${w}px;--f:${Math.max(10.5, w * 0.31).toFixed(1)}px`;
    for (const m of this.marks) m.n.classList.toggle('tight', w < 56);
    const top = this.hud.querySelectorAll('.place, .lives, .score, .score em:not(.off), .tools');
    const l = this.labels.firstElementChild;
    this.above = [{ x: view.w / 2, w: l.offsetWidth / 2 + 6, y: l.offsetTop + l.offsetHeight + 6 }];
    for (const n of top) {
      const r = n.getBoundingClientRect();
      if (r.bottom > view.h / 2 || getComputedStyle(n).getPropertyValue('--clear-pins')) continue;
      this.above.push({ x: r.x + r.width / 2, w: r.width / 2 + 4, y: r.bottom + 6 });
    }
    for (const m of this.marks) { m.w = m.n.offsetWidth / 2; m.h = m.n.offsetHeight; }
  }
  track() {
    if (!this.marks) return;
    const now = performance.now();
    // During the pullback a plate can pass both the legend and the
    // score. Leave a slope at each edge so a pin can slide past a corner
    // without jumping its full height in a single frame.
    const settled = smooth(420, 640, now - this.pinsAt);
    for (const m of this.marks) {
      const p = m.at();
      let y = Math.max(p.y, m.h + 7);
      for (const k of this.above) {
        const past = Math.max(0, Math.abs(p.x - k.x) - k.w - m.w);
        y = Math.max(y, k.y + m.h - past);
      }
      // Bring each in with its plate. Even a cramped final layout must
      // show the complete read-out once the camera has settled.
      const side = Math.min(p.x, view.w - p.x) - m.w;
      const clear = smooth(19, 4, y - p.y);
      m.n.style.opacity = smooth(-2, 4, side) * Math.max(settled, clear);
      m.n.style.transform = `translate(${p.x.toFixed(1)}px, ${y.toFixed(1)}px) translateY(-100%)`;
      m.count(now);
    }
  }
  clearLabels(fade = false) { this.marks = null; this.hud.classList.remove('pins'); if (!fade) { this.labels.textContent = ''; return; } const old = this.labels; this.labels = el('<div class="labels"></div>'); old.after(this.labels); this.drop(old, 160); }

  /** What came of it: a stamp, and beside it what was wrong or how it scored. `broke` lists the rules he broke. */
  verdict({ kind, head, text, gain, parts, broke = [], button, late }, onNext) {
    this.hideVerdict(); this.hud.classList.add('reading');
    const c = { perfect: ['#18a957', '#fff'], fine: ['#ffc400', '#14171c'], bad: ['#e5352b', '#fff'] }[kind];
    const sum = gain ? `<div class="tally">${(parts ?? []).map(([k, v], i) => `<span style="--i:${i}">${k}<b>${v}</b></span>`).join('')}<strong style="--i:${parts?.length ?? 0}">+${fmt(gain)}</strong></div>` : '';
    this.v = el(`<div class="verdict ${kind}${late ? ' late' : ''}" role="status" style="--c:${c[0]};--t:${c[1]}"><div class="head"><h2>${head}</h2></div><div class="say">${broke.length ? `<div class="why">${broke.map((k, i) => `<i style="--i:${i}" role="img" aria-label="${RULES[k].title}">${ICON[k]}</i>`).join('')}</div>` : ''}<div><p>${text}</p>${sum}</div></div>${button ? `<button class="btn alt">${button}<kbd>Space</kbd></button>` : ''}</div>`);
    this.v.querySelector('button')?.addEventListener('click', onNext); this.root.append(this.v);
    if (gain) this.fly(gain);
  }
  /** Sends the points from the verdict up into the score plate. */
  fly(gain) {
    const v = this.v, from = v.querySelector('.tally strong'), to = this.q('.score b');
    if (still.matches || !from?.animate) { this.bump(); return; }
    setTimeout(() => {
      if (this.v !== v) return;
      // Lift off just above the verdict. On a narrow screen the words
      // wrap above the tally and the player is framed in the middle.
      const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
      const top = v.getBoundingClientRect().top, tools = this.q('.tools').getBoundingClientRect();
      const x0 = clamp(Math.max(a.left + a.width / 2, view.w * 0.67), 58, view.w - 58);
      const x1 = b.left + b.width / 2, y1 = b.top + b.height / 2;
      // Where there are buttons under the score, go up to the left of them and turn in towards it, and not through them.
      const end = tools.top < view.h / 2 && view.h > 520 ? tools.left - 46 : x1;
      const n = el(`<div class="flyer" aria-hidden="true">+${fmt(gain)}</div>`);
      this.root.append(n);
      const way = [[x0, top - 19], [end, lerp(top, y1, 0.36)], [end, y1], [x1, y1]], curve = (t, k) => { const u = 1 - t; return u * u * u * way[0][k] + 3 * u * u * t * way[1][k] + 3 * u * t * t * way[2][k] + t * t * t * way[3][k]; };
      n.animate(Array.from({ length: 25 }, (_, i) => {
        const t = i / 24, along = t * t * (3 - 2 * t), size = t < 0.18 ? lerp(0.5, 1.2, ease.out(t / 0.18)) : lerp(1.2, 0.62, ((t - 0.18) / 0.82) ** 2);
        return { offset: t, opacity: Math.min(1, t / 0.08, (1 - t) / 0.05), transform: `translate(${curve(along, 0)}px, ${curve(along, 1)}px) scale(${size})` };
      }), { duration: 700, fill: 'both' }).onfinish = () => {
        n.remove(); this.bump(); this.audio.fx('coin');
      };
    }, 620);
  }
  hideVerdict() { const v = this.v; this.v = null; this.hud.classList.remove('reading'); if (v) this.drop(v, 180); }
  /** Plays an element's exit animation, then removes it. */
  drop(n, ms) { n.classList.add('out'); n.inert = true; setTimeout(() => n.remove(), still.matches ? 0 : ms); }

  arrive(level, best) {
    this.leave(); this.a = el(`<div class="arrive"><div class="plate">${ICON.man}<div><h2>${level.name}</h2><p>${level.place}</p>${best ? stars(best) : ''}</div></div></div>`); this.root.append(this.a);
  }
  leave() { const a = this.a; if (!a) return; this.a = null; this.drop(a, 400); }

  // -------------------------------------------------------------- dialogs
  open(node, { onKey = null, side = false, cls = '' } = {}) {
    const at = document.activeElement, from = this.modal?.from ?? (at?.matches(':focus-visible') ? at : null); if (this.modal) this.modal.from = null; this.close(); // the button to go back to afterwards, for anyone getting about by keyboard. One sign may take another's place: it's what was in use before the first
    const v = el(`<div class="veil ${side ? 'side' : ''} ${cls}" role="dialog" aria-modal="true"></div>`), body = node.querySelector('.body'); v.setAttribute('aria-label', node.querySelector('h2')?.textContent ?? ''); v.append(node); this.root.append(v);
    this.modal = { v, onKey, side, from, at: performance.now() }; this.reach();
    ((precise.matches && v.querySelector('[data-focus]')) || v.querySelector('.btn') || v.querySelector('button'))?.focus({ preventScroll: true, focusVisible: false });
    const more = () => body.classList.toggle('more', body.scrollHeight - body.clientHeight - body.scrollTop > 6); if (body) { body.addEventListener('scroll', more, { passive: true }); body.addEventListener('animationend', more); /* what slides in sticks out until it has landed */ new ResizeObserver(more).observe(body); for (const c of body.children) new ResizeObserver(more).observe(c); } // whether there's more of it to scroll to
    return v;
  }
  /** True once a full-screen menu has settled over the scene. */
  covered(now) { const m = this.modal; return !!m && !m.side && now - m.at > 700; }
  close() { const m = this.modal; this.modal = null; if (!m) return; this.drop(m.v, 200); this.reach(); if (m.from?.isConnected && this.root.contains(m.from)) m.from.focus({ preventScroll: true }); else document.activeElement?.blur?.(); } // back to the button that opened it
  sign(title, body, cls = '', extra = '') { return el(`<div class="sign ${cls}"><header><h2>${title}</h2>${extra}</header><div class="body">${body}</div></div>`); }

  ruleCard(key) {
    const r = RULES[key];
    return new Promise((res) => {
      this.audio.fx('card');
      const n = el(`<div class="card"><i class="cord"></i><i class="cord"></i><div class="sign"><header><span class="tag">New rule</span>${ICON[key]}</header><div class="body">${diagram(r.row, r)}<h2>${r.title}</h2><p>${r.text}</p><button class="btn">Got it<kbd>Space</kbd></button></div></div></div>`);
      const done = () => { this.audio.fx('click'); this.close(); res(); };
      this.open(n, { onKey: done, cls: 'top' }); n.querySelector('button').onclick = done;
    });
  }

  handbook(known, onClose) {
    const n = this.sign('The handbook', `<ul>${Object.entries(RULES).map(([k, r]) => known.has(k) ? `<li>${diagram(r.row, r)}<b>${r.title}</b><p>${r.text}</p></li>` : `<li class="locked">${ICON.lock}<span>You’ll learn this one at ${r.where}</span></li>`).join('')}<li class="hush">${HUSH}<b>And no talking</b><p>Nobody keeps score of it. Everybody knows.</p></li></ul>`, 'book', '<button class="btn alt small">Close</button>');
    const c = () => { this.audio.fx('click'); this.close(); onClose(); }; this.open(n, { onKey: c }); n.querySelector('button').onclick = c;
  }

  /** Level select: a photo of every washroom. */
  venues(save, pick, onClose) {
    const n = this.sign('Pick a washroom', `<div class="cards">${LEVELS.map((l, i) => { const open = i <= save.unlocked; return `<button class="venue" data-v="${i}" ${open ? '' : 'disabled'} style="${vars(l.venue)};--i:${i}"><img src="${PHOTO[l.venue]}" alt="" draggable="false"><span class="plate"><b>${l.name}</b>${open ? stars(save.stars[i] ?? 0) : `<small>${ICON.lock}Beat ${LEVELS[i - 1].name}</small>`}</span></button>`; }).join('')}</div>`, 'select', '<button class="btn alt small">Back</button>');
    const c = () => { this.audio.fx('click'); this.close(); onClose?.(); }; this.open(n, { onKey: c }); n.querySelector('header button').onclick = c;
    n.querySelectorAll('[data-v]').forEach((b) => { b.onclick = () => { this.audio.fx('click'); this.close(); pick(+b.dataset.v); }; });
  }

  credits(onClose) {
    const n = this.sign('Credits', `${this.summary([['Songs', 'Made with Suno'], ['3D', 'three.js and n8ao'], ['Lettering', 'Overpass']])}<details><summary>Licences</summary><p>${esc(document.getElementById('licences')?.textContent.trim() ?? '')}</p></details>`, 'credits', '<button class="btn alt small">Back</button>');
    const c = () => { this.audio.fx('click'); this.close(); onClose(); }; this.open(n, { onKey: c }); n.querySelector('header button').onclick = c;
  }

  settings(s, onChange, onClose) {
    const n = this.sign('Settings', `
      <label class="opt">Music<input type="range" min="0" max="100" value="${s.music * 100}" data-k="music"></label>
      <label class="opt">Effects<input type="range" min="0" max="100" value="${s.sfx * 100}" data-k="sfx"></label>
      <div class="opt">Graphics<div class="seg">${['auto', 'high', 'low'].map((q) => `<button data-q="${q}" aria-pressed="${s.quality === q}">${q[0].toUpperCase() + q.slice(1)}</button>`).join('')}</div></div>
      ${full.can() ? `<div class="opt">Full screen<div class="seg">${['Off', 'On'].map((t, i) => `<button data-f="${i}">${t}</button>`).join('')}</div></div>` : ''}
      <div class="stack"><button class="btn" data-close>Done</button><button class="btn quiet" data-credits>Credits</button></div>`);
    const c = () => { this.audio.fx('click'); this.close(); onClose(); }; this.open(n, { onKey: c });
    const sync = () => { if (!n.isConnected) { document.removeEventListener('fullscreenchange', sync); return; } n.querySelectorAll('[data-f]').forEach((b) => b.setAttribute('aria-pressed', full.on === !!+b.dataset.f)); }; sync(); document.addEventListener('fullscreenchange', sync); // it can be left with Escape too
    n.querySelectorAll('[data-f]').forEach((b) => { b.onclick = () => { this.audio.fx('click'); full.set(!!+b.dataset.f); }; });
    n.querySelector('[data-credits]').onclick = () => { this.audio.fx('click'); this.credits(() => this.settings(s, onChange, onClose)); };
    n.querySelectorAll('input').forEach((i) => { const f = () => { i.style.setProperty('--v', i.value); }; f(); i.oninput = () => { f(); onChange(i.dataset.k, i.value / 100); }; i.onchange = () => this.audio.fx('coin'); });
    n.querySelectorAll('[data-q]').forEach((b) => { b.onclick = () => { n.querySelectorAll('[data-q]').forEach((x) => x.setAttribute('aria-pressed', x === b)); this.audio.fx('click'); onChange('quality', b.dataset.q); }; });
    n.querySelector('[data-close]').onclick = c;
  }

  menu(title, body, buttons, { stars: got = null, side = false, again = false, onKey = () => buttons[0][1]() } = {}) {
    const n = this.sign(title, `${got === null ? '' : `<div class="stars" role="img" aria-label="${got} of 3 stars">${[0, 1, 2].map((i) => `<span>${ICON.star}${i < got ? ICON.star.replace('<svg', `<svg class="got" style="--i:${i}"`) : ''}</span>`).join('')}</div>`}${body}<div class="stack">${buttons.map(([t, , cls], i) => `<button class="btn ${cls ?? ''}" data-i="${i}">${t}</button>`).join('')}</div>`);
    this.open(n, { side, onKey }); if (side && !again) this.audio.fx('card'); // these come down like the rule cards do
    n.querySelectorAll('[data-i]').forEach((b) => { b.onclick = () => { this.audio.fx('click'); buttons[b.dataset.i][1](); }; });
    if (got) for (let i = 0; i < got; i++) setTimeout(() => this.audio.fx('star', i), 480 + i * 260);
    const t0 = performance.now() + 350, nums = [...n.querySelectorAll('[data-n]')]; if (nums.length && !still.matches && !again) { const tick = (now) => { const k = ease.out(clamp((now - t0) / 900)); nums.forEach((x) => { x.textContent = fmt(+x.dataset.n * k); }); if (k < 1 && n.isConnected) requestAnimationFrame(tick); }; requestAnimationFrame(tick); } else nums.forEach((x) => { x.textContent = fmt(+x.dataset.n); });
  }
  /** Rows of [label, value, big?]; a numeric value counts up. */
  summary(rows) { return `<dl class="sum">${rows.map(([k, v, big], i) => `<div class="${big ? 'big' : ''}" style="--i:${i}"><dt>${k}</dt><dd ${typeof v === 'number' ? `data-n="${v}"` : ''}>${typeof v === 'number' ? fmt(v) : v}</dd></div>`).join('')}</dl>`; }
  results(list) { const mark = { perfect: ICON.tick, fine: ICON.dash, bad: ICON.cross }; return `<div class="pips large" role="img" aria-label="${list.filter((r) => r === 'perfect').length} perfect of ${list.length}">${list.map((r, i) => `<i class="${r}" style="--i:${i}">${mark[r]}</i>`).join('')}</div>`; }

  // ------------------------------------------------------------ scoreboard
  nameForm(name) { return `<form class="post" novalidate><label for="who">Put your name on the scoreboard</label><div><input id="who" data-focus type="text" maxlength="${NAME_MAX}" placeholder="Your name" autocomplete="nickname" autocapitalize="words" autocorrect="off" spellcheck="false" enterkeyhint="send" aria-describedby="who-say" value="${esc(name ?? '')}"><button class="btn" type="submit">Post</button></div><p id="who-say" role="status">Everyone will see it.</p></form>`; }
  /** Wires up the name form just shown. `post(name)` rejects with a message to put under it. */
  onName(post) {
    const f = this.modal.v.querySelector('.post'), input = f.querySelector('input'), b = f.querySelector('button'), say = f.querySelector('p'), t0 = performance.now(); if (precise.matches) input.select();
    const tell = (text, bad = false) => { say.textContent = text; say.classList.toggle('bad', bad); input.setAttribute('aria-invalid', bad); };
    f.onsubmit = async (e) => {
      e.preventDefault(); if (b.disabled || performance.now() - t0 < 700) return; // still mashing keys from the round
      if (!input.value.trim()) { tell('Type a name first.', true); input.focus(); return; }
      b.disabled = true; tell('Posting…'); this.audio.fx('click'); try { await post(input.value.trim()); } catch (err) { tell(err.message, true); b.disabled = false; }
    };
  }
  posted({ me, best }) { return `<p class="posted">${ICON.cup}<span><b>${nth(me.rank)} place</b>${best ? `Posted as <bdi>${esc(me.name)}</bdi>` : `<bdi>${esc(me.name)}</bdi> got further before: round ${fmt(me.round)}`}</span></p>`; }
  /** The top of the board, with `me` (the entry just posted) picked out, or added below if it didn't make the cut. */
  board(load, me, onClose) {
    const n = this.sign('Scoreboard', '<div class="ranks" aria-live="polite"></div>', 'board', '<button class="btn alt small">Back</button>'), box = n.querySelector('.ranks');
    const c = () => { this.audio.fx('click'); this.close(); onClose?.(); }; this.open(n, { onKey: c }); n.querySelector('header button').onclick = c;
    const row = (x, rank, i) => `<li class="${x.mine || x.id === me?.id ? 'mine' : ''} ${x.id === me?.id ? 'now' : ''}" style="--i:${Math.min(i, 12)}"><i>${fmt(rank)}</i><b><bdi>${esc(x.name)}</bdi></b><span>Round ${fmt(x.round)}</span><em>${fmt(x.score)}</em></li>`;
    const fill = async () => {
      box.innerHTML = '<p class="note">Loading…</p>';
      try {
        const list = await load(), below = me && !list.some((x) => x.id === me.id);
        box.innerHTML = list.length ? `<ol>${list.map((x, i) => row(x, i + 1, i)).join('')}${below ? `<li class="skip" aria-hidden="true">···</li>${row(me, me.rank, 12)}` : ''}</ol>` : `<p class="note"><b>Nobody’s on here yet</b>Finish an Endless run and you’ll be first.</p>`;
        box.querySelector('.now')?.scrollIntoView({ block: 'center' });
      } catch (err) { box.innerHTML = `<p class="note">${esc(err.message)}</p><button class="btn small">Try again</button>`; box.querySelector('button').onclick = () => { this.audio.fx('click'); fill(); }; }
    };
    fill();
  }

  title(save, on) {
    this.hideTitle(true);
    const played = save.unlocked > 0, next = LEVELS[save.unlocked], open = !next;
    this.t = el(`<div class="title"><h1 aria-label="Stall Tactics"><span aria-hidden="true">Stall</span><span aria-hidden="true">Tact<i class="who">${ICON.man}</i>cs</span></h1><p class="lede">Pick the right urinal. Everybody will notice if you don’t.</p>
      <div class="go"><button class="btn huge" data-a="play">${open ? 'Play again' : played ? 'Continue' : 'Play'}${played || open ? `<small>${open ? 'All six washrooms' : next.name}</small>` : ''}</button>
        <button class="btn huge endless" data-a="endless" ${open ? '' : 'disabled'}>${open ? ICON.inf : ICON.lock}<span>Endless<small>${!open ? `Beat all ${LEVELS.length} washrooms to unlock` : save.endless ? `Best: round ${save.endless}` : 'How far can you get?'}</small></span>${open && !save.endless ? '<i class="new">New</i>' : ''}</button></div>
      <nav>${played ? `<button class="link" data-a="venues">${ICON.map}Washrooms</button>` : ''}${on.board ? `<button class="link" data-a="board">${ICON.cup}Scoreboard</button>` : ''}<button class="link" data-a="book">${ICON.book}Handbook</button><button class="link" data-a="settings">${ICON.gear}Settings</button></nav>
      ${save.best ? `<p class="best">Best score <b>${fmt(save.best)}</b></p>` : ''}
      <div class="corner"><button class="tool" data-a="mute" aria-label="Mute or unmute sound">${save.muted ? ICON.mute : ICON.sound}</button></div></div>`);
    this.t.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; this.audio.unlock(); this.audio.fx('click'); on[b.dataset.a]?.(b); });
    this.root.append(this.t);
  }
  /** The vertical space left for him, before any slide-in transforms. */
  titleGap() {
    const lede = this.t?.querySelector('.lede'), go = this.t?.querySelector('.go');
    return lede && go ? [(lede.offsetTop + lede.offsetHeight) / view.h, go.offsetTop / view.h] : [0.32, 0.71];
  }
  /** Where his head is on the title, and how big. Only written when it has moved enough to matter, since the whole shade is painted again. */
  halo(x, y, r) { const t = this.t, h = this.haloAt; if (!t || (h?.t === t && Math.max(Math.abs(h.x - x), Math.abs(h.y - y), Math.abs(h.r - r)) < r * 0.12)) return; this.haloAt = { t, x, y, r }; for (const [k, v] of [['--hx', x], ['--hy', y], ['--hr', r]]) t.style.setProperty(k, `${v.toFixed(1)}px`); }
  /** Presses the title's big button. */
  play() { this.t?.querySelector('[data-a=play]').click(); }
  hideTitle(now) { const t = this.t; this.t = null; if (t) { if (now) t.remove(); else this.drop(t, 350); } }
  /** Has the title make its entrance again: the first one was made behind the loading screen. */
  reenter() { const t = this.t; if (t?.isConnected) { const p = t.parentNode, after = t.nextSibling; t.remove(); p.insertBefore(t, after); } }
}
export { fmt };
