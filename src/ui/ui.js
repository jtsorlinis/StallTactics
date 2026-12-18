// All 2D interface: HUD, signs, menus and the awkwardness read-out.
import { ICON, RULES, diagram } from './icons.js';
import { LEVELS } from '../game/levels.js';
import { VENUES } from '../world/venues.js';
import { clamp, ease, lerp } from '../core/tween.js';
import { NAME_MAX } from '../core/scores.js';
import office from '../assets/venues/office.jpg';
import bar from '../assets/venues/bar.jpg';
import airport from '../assets/venues/airport.jpg';
import stadium from '../assets/venues/stadium.jpg';
import casino from '../assets/venues/casino.jpg';
import orbital from '../assets/venues/orbital.jpg';

const PHOTO = { office, bar, airport, stadium, casino, orbital };
const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
/** Green when it's the right one, then yellow through red as it gets more awkward. */
export const heatColor = (pct, best) => (best ? '#18a957' : pct < 30 ? '#8bc34a' : pct < 55 ? '#ffc400' : pct < 78 ? '#f57c1f' : '#e5352b');
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const nth = (n) => fmt(n) + (['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? 'th');
const precise = matchMedia('(pointer: fine)');
const still = matchMedia('(prefers-reduced-motion: reduce)');
const stars = (n) => `<span class="s" role="img" aria-label="${n} of 3 stars">${[0, 1, 2].map((i) => ICON.star.replace('<svg', `<svg class="${i < n ? 'got' : ''}"`)).join('')}</span>`;
const starOn = (name) => (name === 'airport' ? VENUES[name].sign.fg : '#ffc400'); // yellow stars vanish on a yellow sign
const vars = (name) => { const s = VENUES[name].sign; return `--sign-bg:${s.bg};--sign-fg:${s.fg};--star:${starOn(name)}`; };

export class UI {
  constructor(root, audio) {
    this.root = root; this.audio = audio; this.fill = 0; this.shown = 0; this.score = 0; this.modal = null; this.dignity = 3;
    this.hud = el(`<div class="hud">
      <div class="col left"><div class="place plate"><b></b><div class="pips"></div></div><div class="lives" role="img">${`<i>${ICON.man}</i>`.repeat(3)}<span>Dignity</span></div></div>
      <div class="gauge" role="img" aria-label="Bladder"><canvas></canvas></div>
      <div class="col right"><div class="score plate"><b>0</b><em class="off"></em></div>
        <div class="tools"><button class="tool" data-a="book" aria-label="Open the handbook">${ICON.book}</button><button class="tool" data-a="mute" aria-label="Mute sound">${ICON.sound}</button><button class="tool" data-a="pause" aria-label="Pause">${ICON.pause}</button></div></div>
      <div class="inplay"></div><div class="turn">Turn your phone sideways for a closer look</div></div>`);
    this.labels = el('<div class="labels"></div>');
    root.append(this.labels, this.hud);
    this.q = (s) => this.hud.querySelector(s);
    this.cv = this.q('canvas'); this.cx = this.cv.getContext('2d');
    this.hud.addEventListener('click', (e) => { const a = e.target.closest('[data-a]')?.dataset.a; if (a) { audio.fx('click'); this.onTool?.(a); } });
    root.addEventListener('pointerover', (e) => { const b = e.target.closest?.('button:not(:disabled)'); if (b && b !== this.over) audio.fx('hover'); this.over = b; });
  }

  theme(name) { const s = VENUES[name].sign, r = document.documentElement.style; r.setProperty('--sign-bg', s.bg); r.setProperty('--sign-fg', s.fg); r.setProperty('--accent', VENUES[name].accent); r.setProperty('--star', starOn(name)); }
  choosing(on) { this.hud.classList.toggle('choosing', on); }
  showHud(on) { this.hud.classList.toggle('on', on); }

  // ------------------------------------------------------------------- HUD
  place(name, total, idx, results, endless) {
    this.q('.place b').textContent = name;
    const mark = { perfect: ICON.tick, fine: ICON.dash, bad: ICON.cross }, was = this.pips ?? '';
    const html = endless ? `<span>Round ${idx + 1}</span>` : Array.from({ length: total }, (_, i) => `<i class="${results[i] ?? (i === idx ? 'now' : '')}">${mark[results[i]] ?? i + 1}</i>`).join('');
    this.root.style.setProperty('--pip-rows', endless ? 1 : Math.ceil(total / 5)); // five to a row
    if (html !== was) { this.pips = html; this.q('.pips').innerHTML = html; const just = !endless && results[idx] && this.q(`.pips i:nth-child(${idx + 1})`); if (just) just.classList.add('just'); }
    this.q('.pips').setAttribute('aria-label', endless ? '' : `Round ${idx + 1} of ${total}`);
  }
  /** How much Dignity is left. `mend` makes a show of one coming back. */
  lives(n, mend = false) {
    const l = this.q('.lives'); this.hud.querySelectorAll('.lives i').forEach((s, i) => s.classList.toggle('lost', i >= n)); l.setAttribute('aria-label', `Dignity: ${n} of 3 left`);
    l.classList.remove('hit', 'mend'); if (n < this.dignity || mend) { void l.offsetWidth; l.classList.add(mend ? 'mend' : 'hit'); } this.dignity = n;
  }
  setScore(v, bump = true) { this.score = v; if (bump) this.bump(); else this.shown = v - 1e-6; }
  bump() { const b = this.q('.score b'); b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); }
  streak(n, mult) { const s = this.q('.score em'), on = n >= 2; s.classList.toggle('off', !on); if (on) { s.innerHTML = `×${mult}<small>${n} in a row</small>`; s.classList.remove('bump'); void s.offsetWidth; s.classList.add('bump'); } }
  inPlay(keys) { this.q('.inplay').innerHTML = keys.map((k, i) => `<i data-k="${k}" data-tip="${RULES[k].title}" style="--i:${i}">${ICON[k]}</i>`).join(''); }
  broke(keys) { for (const k of keys) this.q(`.inplay [data-k="${k}"]`)?.classList.add('broke'); }
  muted(m) { const b = this.q('[data-a=mute]'); b.innerHTML = m ? ICON.mute : ICON.sound; b.setAttribute('aria-label', m ? 'Unmute sound' : 'Mute sound'); }
  bladder(k, secs) { this.fill = k; this.secs = secs; this.q('.gauge').classList.toggle('hot', k > 0.78 && k < 1); }

  update(dt, time) {
    if (Math.abs(this.shown - this.score) > 0.5) { this.shown += (this.score - this.shown) * (1 - Math.exp(-9 * dt)); this.q('.score b').textContent = fmt(this.shown); } else if (this.shown !== this.score) { this.shown = this.score; this.q('.score b').textContent = fmt(this.score); }
    this.drawGauge(time);
  }

  /** The bladder: a tank filling behind a drop who feels exactly how you do. */
  drawGauge(time) {
    const c = this.cx, cv = this.cv, d = Math.min(2, devicePixelRatio), w = cv.clientWidth, h = cv.clientHeight; if (!w || !this.hud.classList.contains('choosing') && !this.gaugeDirty) return;
    this.gaugeDirty = this.hud.classList.contains('choosing');
    if (cv.width !== Math.round(w * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
    c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h);
    const k = this.fill, mix = (a, b, t) => a.map((x, i) => Math.round(lerp(x, b[i], clamp(t)))), Y = [255, 208, 46], O = [255, 150, 28], R = [255, 72, 48], rgb = (k < 0.6 ? mix(Y, O, (k - 0.35) / 0.25) : mix(O, R, (k - 0.6) / 0.22)), hue = `rgb(${rgb})`;
    const rr = (x, y, ww, hh, r) => { c.beginPath(); c.roundRect(x, y, ww, hh, r); }, m = h / 2 + 3;
    const x0 = 34, y0 = m - 19, gw = w - x0 - 3, gh = 38;
    rr(x0 - 6, y0 - 6, gw + 9, gh + 12, 25); c.fillStyle = '#0d1420'; c.fill(); rr(x0 - 2.5, y0 - 2.5, gw + 2, gh + 5, 21); c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.stroke();
    const tx = x0 + 3, tw = gw - 9, ty = y0 + 3, th = gh - 6; rr(tx, ty, tw, th, 16); c.fillStyle = '#26314a'; c.fill(); c.save(); c.clip();
    const start = tx + 22, edge = start + (tw - 22) * k, amp = 1.5 + k * 3.5; c.fillStyle = hue; c.beginPath(); c.moveTo(tx - 4, ty - 2); for (let y = -2; y <= th + 2; y += 2) c.lineTo(edge + Math.sin(y * 0.22 + time * 6) * amp + Math.sin(y * 0.11 - time * 4) * amp * 0.6, ty + y); c.lineTo(tx - 4, ty + th + 2); c.fill();
    c.fillStyle = 'rgba(255,255,255,.4)'; for (let i = 0; i < 12; i++) { const span = Math.max(1, edge - tx), bx = tx + ((i * 53 + time * (9 + i * 2 + k * 30)) % span), by = ty + th * (0.2 + ((i * 37) % 60) / 100) + Math.sin(time * 3 + i) * 2; if (bx < edge - 6) { c.beginPath(); c.arc(bx, by, 1.4 + (i % 3) * 0.9, 0, 7); c.fill(); } }
    c.fillStyle = 'rgba(255,255,255,.25)'; rr(tx + 10, ty + 4, Math.max(0, edge - tx - 18), 5, 2.5); c.fill(); c.strokeStyle = 'rgba(255,255,255,.16)'; c.lineWidth = 2; for (let i = 1; i < 10; i++) { const x = start + ((tw - 22) * i) / 10; c.beginPath(); c.moveTo(x, ty + th); c.lineTo(x, ty + th - (i === 5 ? 11 : 7)); c.stroke(); } c.restore();
    c.font = '900 21px "Overpass Variable", sans-serif'; c.textAlign = 'right'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 5; c.strokeStyle = 'rgba(13,20,32,.8)'; const txt = this.secs == null ? '' : Math.max(0, this.secs).toFixed(1); c.strokeText(txt, w - 20, m + 2.5); c.fillStyle = '#fff'; c.fillText(txt, w - 20, m + 2.5);
    // the drop
    const p = k > 0.5 ? Math.sin(time * (7 + k * 12)) : Math.sin(time * 2.2), sq = p * (0.025 + k * 0.05), jx = k > 0.78 ? Math.sin(time * 47) * 1.6 : 0; c.save(); c.translate(31 + jx, h - 5); c.scale(0.98 * (1 + sq), 0.98 * (1 - sq)); c.rotate(Math.sin(time * (2 + k * 8)) * (0.03 + k * 0.07));
    const drop = (g) => { c.beginPath(); c.moveTo(1, -63 - g); c.bezierCurveTo(13, -46, 27 + g, -36, 27 + g, -21); c.bezierCurveTo(27 + g, -5 + g, 14, 2 + g, 0, 2 + g); c.bezierCurveTo(-14, 2 + g, -27 - g, -5 + g, -27 - g, -21); c.bezierCurveTo(-27 - g, -36, -12, -46, 1, -63 - g); c.closePath(); };
    drop(5.5); c.fillStyle = '#0d1420'; c.fill(); drop(2.5); c.fillStyle = '#fff'; c.fill(); drop(0); c.fillStyle = hue; c.fill(); c.save(); c.clip(); c.fillStyle = 'rgba(255,255,255,.4)'; c.beginPath(); c.ellipse(-13, -32, 4, 10, 0.5, 0, 7); c.fill(); c.fillStyle = 'rgba(160,40,0,.16)'; c.beginPath(); c.ellipse(3, 6, 34, 14, 0, 0, 7); c.fill(); c.restore();
    const worry = clamp((k - 0.3) / 0.5), blink = time % 3.1 < 0.11 ? 0.1 : 1, ink = '#14100a'; c.fillStyle = c.strokeStyle = ink; c.lineCap = 'round'; c.lineWidth = 2.6;
    if (k > 0.86) for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * 14, -27); c.lineTo(s * 6, -23); c.lineTo(s * 14, -19); c.stroke(); } else for (const s of [-1, 1]) { c.beginPath(); c.ellipse(s * 9, -23, 3.5 + worry * 0.8, (5 + worry * 1.4) * blink, 0, 0, 7); c.fill(); if (blink === 1) { c.fillStyle = '#fff'; c.beginPath(); c.arc(s * 9 - 1.2, -25, 1.5, 0, 7); c.fill(); c.fillStyle = ink; } if (worry > 0.15) { c.beginPath(); c.moveTo(s * 15, -33 + worry * 2); c.lineTo(s * 6, -33 - worry * 3.5); c.stroke(); } }
    c.beginPath(); if (k > 0.7) { c.moveTo(-8, -9); for (let i = 1; i <= 6; i++) c.lineTo(-8 + i * 2.67, -9 + (i % 2 ? -2.6 : 2.2) + Math.sin(time * 30) * 0.5); } else { const b = lerp(6, -4, worry); c.moveTo(-6.5, -10 - b * 0.3); c.quadraticCurveTo(0, -10 + b, 6.5, -10 - b * 0.3); } c.stroke(); c.restore();
  }

  /** Short announcement as a round begins. */
  callout(text) { this.c?.remove(); const n = (this.c = el(`<div class="callout" role="status"><b>${text}</b></div>`)); this.root.append(n); setTimeout(() => n.remove(), 1500); }

  // ------------------------------------------------------ result read-out
  showAwkwardness(slots, best, you, project, slotPx) {
    this.clearLabels(); const w = Math.min(68, Math.floor(slotPx - 3)), tight = w < 56; this.labels.style.cssText = `--w:${w}px;--f:${Math.max(11, w * 0.31).toFixed(1)}px`;
    this.marks = slots.filter((s) => s.available).map((s) => {
      const pct = s.pct, c = heatColor(pct, s.i === best), i = Math.abs(s.i - (you < 0 ? best : you));
      const n = el(`<div class="awk ${s.i === best ? 'best' : ''} ${s.i === you ? 'you' : ''} ${tight ? 'tight' : ''}" style="--c:${c};--t:${s.i !== best && pct < 55 ? '#14171c' : '#fff'};--i:${i}"><div>${s.i === best ? ICON.tick : ''}<b aria-label="${pct}%">0%</b></div></div>`);
      this.labels.append(n); const b = n.querySelector('b'), t0 = performance.now() + i * 45; let shown = -1;
      return { n, you: s.i === you, at: () => project(s.i), count: (now) => { const v = Math.round(pct * (still.matches ? 1 : ease.out(clamp((now - t0) / 520)))); if (v !== shown) { shown = v; b.textContent = `${v}%`; } } };
    });
    this.labels.prepend(el('<div class="legend">Awkwardness<i></i></div>')); // first, so a pin is never hidden behind it
    const l = this.labels.firstElementChild, low = l.offsetTop < innerHeight / 2; this.key = { x: low ? innerWidth / 2 : -1e4, w: l.offsetWidth / 2 + 6, y: l.offsetTop + l.offsetHeight + 6 };
    this.track();
  }
  track() { const now = performance.now(); const k = this.key; this.marks?.forEach((m) => { const p = m.at(); if (Math.abs(p.x - k.x) < k.w + m.n.offsetWidth / 2) p.y = Math.max(p.y, k.y + m.n.offsetHeight + (m.you ? 30 : 0)); // clear of the key
      m.n.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translateY(-100%)`; m.count(now); }); }
  clearLabels() { this.labels.textContent = ''; this.marks = null; }

  verdict({ kind, head, text, gain, parts, button }, onNext) {
    this.hideVerdict(); this.hud.classList.add('reading');
    const c = { perfect: ['#18a957', '#fff'], fine: ['#ffc400', '#14171c'], bad: ['#e5352b', '#fff'] }[kind];
    const sum = gain ? `<div class="tally">${(parts ?? []).map(([k, v], i) => `<span style="--i:${i}">${k}<b>${v}</b></span>`).join('')}<strong style="--i:${parts?.length ?? 0}">+${fmt(gain)}</strong></div>` : '';
    this.v = el(`<div class="verdict ${kind}" role="status" style="--c:${c[0]};--t:${c[1]}"><div class="head"><svg class="rays" viewBox="-100 -100 200 200" aria-hidden="true">${Array.from({ length: 14 }, (_, i) => `<path d="M0 0L${(Math.cos((i / 14) * 6.283 - 0.11) * 100).toFixed(1)} ${(Math.sin((i / 14) * 6.283 - 0.11) * 100).toFixed(1)}L${(Math.cos((i / 14) * 6.283 + 0.11) * 100).toFixed(1)} ${(Math.sin((i / 14) * 6.283 + 0.11) * 100).toFixed(1)}z"/>`).join('')}</svg><h2>${head}</h2></div><p>${text}</p>${sum}${button ? `<button class="btn alt">${button}<kbd>Space</kbd></button>` : ''}</div>`);
    this.v.querySelector('button')?.addEventListener('click', onNext); this.root.append(this.v);
    if (gain) this.fly(gain);
  }
  /** Sends the points from the verdict up into the score plate. */
  fly(gain) {
    const from = this.v.querySelector('.tally strong'), to = this.q('.score b'); if (still.matches || !from?.animate) { this.bump(); return; }
    const n = el(`<div class="flyer">+${fmt(gain)}</div>`), v = this.v; setTimeout(() => {
      if (this.v !== v) return; const a = from.getBoundingClientRect(), b = to.getBoundingClientRect(), x0 = a.left + a.width / 2, y0 = a.top + a.height / 2, x1 = b.left + b.width / 2, y1 = b.top + b.height / 2; this.root.append(n);
      n.animate([{ transform: `translate(${x0}px, ${y0}px) scale(1)`, opacity: 0 }, { transform: `translate(${lerp(x0, x1, 0.2)}px, ${y0 - 50}px) scale(1.35)`, opacity: 1, offset: 0.25 }, { transform: `translate(${x1}px, ${y1}px) scale(.7)`, opacity: 1 }], { duration: 620, easing: 'cubic-bezier(.5, 0, .6, 1)' }).onfinish = () => { n.remove(); this.bump(); this.audio.fx('coin'); };
    }, 620);
  }
  hideVerdict() { const v = this.v; this.v = null; this.hud.classList.remove('reading'); if (v) this.drop(v, 180); }
  /** Plays an element's exit animation, then removes it. */
  drop(n, ms) { n.classList.add('out'); n.setAttribute('aria-hidden', 'true'); setTimeout(() => n.remove(), still.matches ? 0 : ms); }

  arrive(level, best) {
    this.leave(); this.a = el(`<div class="arrive"><div class="plate">${ICON.man}<div><h2>${level.name}</h2><p>${level.place}</p>${best ? stars(best) : ''}</div></div></div>`); this.root.append(this.a);
  }
  leave() { const a = this.a; if (!a) return; this.a = null; this.drop(a, 400); }

  // -------------------------------------------------------------- dialogs
  open(node, { onKey = null, side = false, cls = '' } = {}) { this.close(); const v = el(`<div class="veil ${side ? 'side' : ''} ${cls}" role="dialog" aria-modal="true"></div>`); v.append(node); this.root.append(v); this.modal = { v, onKey, side, at: performance.now() }; ((precise.matches && v.querySelector('[data-focus]')) || v.querySelector('.btn, button'))?.focus({ preventScroll: true, focusVisible: false }); return v; }
  /** True once a full-screen menu has settled over the scene. */
  covered(now) { const m = this.modal; return !!m && !m.side && now - m.at > 700; }
  close() { const m = this.modal; this.modal = null; if (m) this.drop(m.v, 200); }
  sign(title, body, cls = '', extra = '') { return el(`<div class="sign ${cls}"><header><h2>${title}</h2>${extra}</header><div class="body">${body}</div></div>`); }

  ruleCard(key) {
    const r = RULES[key];
    return new Promise((res) => {
      this.audio.fx('card');
      const n = el(`<div class="card"><i class="cord"></i><i class="cord"></i><div class="sign"><header><span class="tag">New rule</span>${ICON[key]}</header><div class="body">${diagram(r.row, { door: r.door })}<h2>${r.title}</h2><p>${r.text}</p><button class="btn">Got it<kbd>Space</kbd></button></div></div></div>`);
      const done = () => { this.audio.fx('click'); this.close(); res(); };
      this.open(n, { onKey: done, cls: 'top' }); n.querySelector('button').onclick = done;
    });
  }

  handbook(known, onClose) {
    const n = this.sign('The handbook', `<ul>${Object.entries(RULES).map(([k, r]) => known.has(k) ? `<li>${diagram(r.row, { door: r.door })}<b>${r.title}</b><p>${r.text}</p></li>` : `<li class="locked">${ICON.lock}<span>You’ll learn this one at ${r.where}</span></li>`).join('')}</ul>`, 'book', '<button class="btn alt small">Close</button>');
    const c = () => { this.audio.fx('click'); this.close(); onClose(); }; this.open(n, { onKey: c }); n.querySelector('button').onclick = c;
  }

  /** Level select: a photo of every washroom. */
  venues(save, pick, onClose) {
    const n = this.sign('Pick a washroom', `<div class="cards">${LEVELS.map((l, i) => { const open = i <= save.unlocked; return `<button class="venue" data-v="${i}" ${open ? '' : 'disabled'} style="${vars(l.venue)};--i:${i}"><img src="${PHOTO[l.venue]}" alt="" draggable="false"><span class="plate"><b>${l.name}</b>${open ? stars(save.stars[i] ?? 0) : `<small>${ICON.lock}Clear ${LEVELS[i - 1].name} first</small>`}</span></button>`; }).join('')}</div>`, 'select', '<button class="btn alt small">Back</button>');
    const c = () => { this.audio.fx('click'); this.close(); onClose?.(); }; this.open(n, { onKey: c }); n.querySelector('header button').onclick = c;
    n.querySelectorAll('[data-v]').forEach((b) => { b.onclick = () => { this.audio.fx('click'); this.close(); pick(+b.dataset.v); }; });
  }

  settings(s, onChange, onClose) {
    const n = this.sign('Settings', `
      <label class="opt">Music<input type="range" min="0" max="100" value="${s.music * 100}" data-k="music"></label>
      <label class="opt">Effects<input type="range" min="0" max="100" value="${s.sfx * 100}" data-k="sfx"></label>
      <div class="opt">Graphics<div class="seg">${['auto', 'high', 'low'].map((q) => `<button data-q="${q}" aria-pressed="${s.quality === q}">${q[0].toUpperCase() + q.slice(1)}</button>`).join('')}</div></div>
      <div class="stack"><button class="btn" data-close>Done</button></div>`);
    const c = () => { this.audio.fx('click'); this.close(); onClose(); }; this.open(n, { onKey: c });
    n.querySelectorAll('input').forEach((i) => { const f = () => { i.style.setProperty('--v', i.value); }; f(); i.oninput = () => { f(); onChange(i.dataset.k, i.value / 100); }; i.onchange = () => this.audio.fx('coin'); });
    n.querySelectorAll('[data-q]').forEach((b) => { b.onclick = () => { n.querySelectorAll('[data-q]').forEach((x) => x.setAttribute('aria-pressed', x === b)); this.audio.fx('click'); onChange('quality', b.dataset.q); }; });
    n.querySelector('[data-close]').onclick = c;
  }

  menu(title, body, buttons, { stars: got = null, side = false, again = false, onKey = () => buttons[0][1]() } = {}) {
    const n = this.sign(title, `${got === null ? '' : `<div class="stars" role="img" aria-label="${got} of 3 stars">${[0, 1, 2].map((i) => `<span>${ICON.star}${i < got ? ICON.star.replace('<svg', `<svg class="got" style="--i:${i}"`) : ''}</span>`).join('')}</div>`}${body}<div class="stack">${buttons.map(([t, , cls], i) => `<button class="btn ${cls ?? ''}" data-i="${i}">${t}</button>`).join('')}</div>`);
    this.open(n, { side, onKey });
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
  hideTitle(now) { const t = this.t; this.t = null; if (t) { if (now) t.remove(); else this.drop(t, 350); } }

  /**
   * The loading screen: five men who fill with yellow from the feet up as the work gets done. `stages` is that work in order, each
   * [what the screen says meanwhile, about how many milliseconds it takes]. Call `next()` as each stage starts and once more when the
   * last is done. The page is too busy to draw during a stage, so at its start the fill is sent on a path that reaches the stage's end
   * just as the stage should, and left to it: only transforms move, which a browser keeps moving without the page's help. A stage is
   * as wide as it is long, so while loading keeps time the fill never changes speed; early or late, the next path makes up for it.
   */
  boot(stages) {
    const b = el(`<div class="boot" role="status"><div class="men">${[0, 1, 2, 3, 4].map((i) => `<i style="--i:${i}">${ICON.man}<b>${ICON.man}</b></i>`).join('')}</div><p>${stages[0][0]}</p></div>`), men = [...b.querySelectorAll('.men > i')], say = b.querySelector('p');
    const sum = (k) => stages.slice(0, k).reduce((s, x) => s + x[1], 0), all = sum(stages.length), hops = men.map(() => ({ at: Infinity, run: null }));
    const HOP = [{ transform: 'none', easing: 'cubic-bezier(.3, 1.6, .5, 1)' }, { transform: 'translateY(-14px)', offset: 0.4, easing: 'cubic-bezier(.3, 1.6, .5, 1)' }, { transform: 'none' }];
    let n = 0, began = 0, pace = 1.1, path = [[0, 0], [1, 0]], zero = 0, skew = 0, live = [], tall = 0, said = performance.now();
    // Until the next frame is on screen, or 80 ms in a tab nobody is looking at. It also checks the animation clock against the page's: they should agree.
    const drawn = () => new Promise((r) => { requestAnimationFrame((t) => { skew = (document.timeline.currentTime ?? t) - t; setTimeout(r); }); setTimeout(r, 80); });
    // Where the fill is at `now`, along the path it was last sent on. Reckoned here, not asked of the browser, whose own answer is out of date right after a busy stretch.
    const shown = (now) => {
      const x = now - zero, j = path.findIndex((p) => p[0] > x); if (j < 0) return path.at(-1)[1]; if (!j) return path[0][1];
      const [t0, p0] = path[j - 1], [t1, p1] = path[j]; return p0 + ((p1 - p0) * (x - t0)) / (t1 - t0);
    };
    /**
     * Sends the fill along `to`, a list of [milliseconds from now, how full], in straight lines from each to the next. Each man gets his
     * part of it as keyframes pinned to the clock, not started whenever the browser gets round to them, so the old path and the new one
     * agree on where he is at the moment one takes over from the other, and he hops as the fill reaches his head.
     */
    const send = (to) => {
      const now = performance.now(), old = live, total = to.at(-1)[0];
      live = []; tall ||= men[0].offsetHeight;
      men.forEach((m, i) => {
        const feet = i / 5, head = (i + 1) / 5, fill = (p) => clamp(p * 5 - i), top = m.lastElementChild, man = top.firstElementChild, own = [];
        to.forEach(([t, p], j) => { // his own path: the corners of the whole one, and the moments it reaches his feet and his head
          if (j) { const [t0, p0] = to[j - 1]; for (const edge of [feet, head]) if (p0 < edge && edge < p) own.push([t0 + ((t - t0) * (edge - p0)) / (p - p0), edge]); }
          own.push([t, p]);
        });
        m.style.setProperty('--f', fill(to.at(-1)[1]));
        if (!total) return;
        if (fill(to[0][1]) !== fill(to.at(-1)[1])) for (const [node, sign] of [[top, 1], [man, -1]]) { const a = node.animate(own.map(([t, p]) => ({ offset: t / total, transform: `translateY(${sign * (1 - fill(p)) * tall}px)` })), { duration: total, fill: 'both' }); a.startTime = now + skew; live.push(a); } // 'both': the frame being drawn may be timed a moment before now, and he must not show as he will end up
        const full = own.find((o) => o[1] >= head), hop = hops[i];
        if (full && hop.at > now) { hop.run?.cancel(); hop.at = now + full[0]; hop.run = m.animate(HOP, { duration: 400 }); hop.run.startTime = hop.at + skew; } // not yet hopped: now due at this path's time, not the last one's
      });
      for (const a of old) a.cancel();
      path = to; zero = now;
    };
    this.root.append(b);
    return {
      next: async () => {
        const now = performance.now(), stage = stages[n], done = sum(n) - stages[0][1], at = shown(now); if (n === 1) began = now;
        if (done > 400) pace = clamp((now - began) / done, 0.25, 8); // how this machine compares with the one the stages were timed on. The first stage is mostly waiting, and is left out.
        if (!stage) send([[0, at], [still.matches ? 0 : clamp((1 - at) * 600, 120, 300), 1]]);
        else {
          const s = sum(n) / all, e = sum(n + 1) / all, last = ++n === stages.length, ms = stage[1] * pace;
          if (now - said > 400) { say.textContent = stage[0]; said = now; if (!still.matches) say.animate([{ opacity: 0.35 }, { opacity: 1 }], 200); } // a stage that is over in a moment doesn't get to flash its words past
          if (still.matches) send([[0, s], [0, s]]);
          else {
            // On to the stage's end by the time it should be done. Then, in case it runs late, on at a crawl a little way into the next stage, so there is still some life in it. The last stage has no next and stops short: full means done.
            const end = last ? e - 0.015 : e, over = last ? 0.01 : (stages[n][1] / all) * 0.3, speed = ((e - s) / ms) * Math.min(1, (5.5 * over) / (e - s)), to = [[0, Math.min(at, end)], [ms, end]];
            for (const k of [0.6, 0.3, 0.12]) to.push([to.at(-1)[0] + over / 3 / (speed * k), to.at(-1)[1] + over / 3]);
            send(to);
          }
        }
        await drawn();
      },
      fail: (txt) => { say.textContent = txt; for (const a of [...live, ...hops.map((h) => h.run)]) a?.cancel(); for (const m of men) m.style.setProperty('--f', 0); },
      /**
       * Waits for a click, a tap or a key: the one thing a browser asks for before it lets a page make any sound.
       * Also ends by itself once `free()` says the sound has started some other way.
       */
      enter: (free) => new Promise((r) => {
        const go = (e) => {
          if (e?.type === 'keydown') { if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || /^(Escape|Tab|Shift|Control|Alt|Meta|CapsLock|ContextMenu|F\d+)$/.test(e.key)) return; e.preventDefault(); e.stopPropagation(); }
          b.removeEventListener('pointerup', go); removeEventListener('keydown', go, true); clearInterval(poll);
          const t = this.t; if (t?.isConnected) { const p = t.parentNode, after = t.nextSibling; t.remove(); p.insertBefore(t, after); } // the title made its entrance behind this screen: put it back so it makes it again
          r();
        };
        const poll = setInterval(() => { if (free()) go(); }, 150);
        say.textContent = matchMedia('(pointer: coarse)').matches ? 'Tap to go in' : 'Click or press any key to go in'; b.classList.add('ready');
        b.addEventListener('pointerup', go); addEventListener('keydown', go, true);
      }),
      done: () => { b.classList.add('done'); setTimeout(() => b.remove(), 450); },
    };
  }
}
export { fmt };
