// The loading screen: five men who fill with yellow from the feet up as the work gets done. The men and their styles are in
// index.html, so they are on screen before any of this has arrived. This fills them.
import { clamp } from '../core/tween.js';

const still = matchMedia('(prefers-reduced-motion: reduce)');
const KEY = 'stall-tactics-boot';
// A man who has just filled up: a crouch, a hop, a landing. After it he can't keep still, like the one in the title.
const HOP = [
  { transform: 'translateY(0) scale(1, 1)', easing: 'ease-out' },
  { transform: 'translateY(0) scale(1.09, .9)', offset: 0.16, easing: 'cubic-bezier(.2, .8, .4, 1)' },
  { transform: 'translateY(-17%) scale(.94, 1.07)', offset: 0.47, easing: 'cubic-bezier(.6, 0, .8, .4)' },
  { transform: 'translateY(0) scale(1.07, .92)', offset: 0.8, easing: 'ease-out' },
  { transform: 'translateY(0) scale(1, 1)' },
];
const WIGGLE = [0, 1, 0, -1, 0].map((s) => ({ transform: s ? `translateY(0) rotate(${s * 3.5}deg) skewX(${s * -2.5}deg)` : 'translateY(-1.5%) rotate(0deg) skewX(0deg)', easing: 'ease-in-out' }));
const IN = [{ opacity: 0, transform: 'translateY(.45em)', easing: 'cubic-bezier(.2, 1, .3, 1)' }, { opacity: 1, transform: 'none' }];
const OUT = [{ opacity: 1, transform: 'none', easing: 'ease-in' }, { opacity: 0, transform: 'translateY(-.45em)' }];

/**
 * `costs` is the work in order: about how many milliseconds each step of it took on the laptop it was timed on. Call `step()` as
 * each starts and `finish()` when the last is done. A step that knows how far it has got says so with `reached()`. `words` are things to say meanwhile; as many are used as there is time to read.
 * The last `graphics` steps are up to the graphics card, which may take ten times as long as the last time, if it has forgotten everything. How the rest went says nothing about that, so those are judged by themselves.
 *
 * The page is too busy to draw during a step, so nothing here is moved by the page. The fill is sent along a path, a list of
 * [when, how full], and every man gets his part of it as keyframes pinned to the clock, which the browser plays out by itself.
 * The path runs at one speed, set to bring the fill to the top just as loading should end. A step that starts about when it was
 * expected to leaves the path alone. One that doesn't gets a new path from wherever the fill has got to, so the speed changes a
 * little and the fill never jumps. A step that runs long is not known about until it ends, so past the time it was due the path
 * slows down, to a crawl and then to a stop short of full: full means done.
 *
 * What each step took is kept, so the next visit is timed by this machine and not by the laptop.
 */
export function loading(root, costs, words, graphics = 0) {
  const b = root.querySelector('.boot'), men = [...b.querySelectorAll('.men > i')], say = b.querySelector('p'), N = costs.length, G = N - graphics, ms = (x) => (still.matches ? 0 : x);
  let mine = null; try { const m = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(m) && m.length === N && m.every((x) => x >= 0 && x < 6e4)) mine = m; } catch { /* nothing kept: go by the laptop */ }
  // A machine nobody has timed is taken to be a little slower than the laptop: a fill that picks up speed is better than one that loses it.
  const base = mine ?? costs, prior = mine ? 1 : 1.25, sum = (i, j) => { let s = 0; for (; i < j; i++) s += base[i] ?? 0; return s; };
  // A line for about every 700 ms there should be, taken evenly from the words. Each comes up as the fill reaches its share of the way.
  const M = clamp(Math.round(sum(0, N) / 700), Math.min(3, words.length), words.length), lines = Array.from({ length: M }, (_, k) => words[Math.round((k * (words.length - 1)) / Math.max(1, M - 1))]);
  say.innerHTML = lines.map((w) => `<span><i>${w}</i></span>`).join(''); const spans = [...say.children], lettered = () => say.classList.add('on');
  Promise.race([document.fonts.load('700 18px "Overpass Variable"'), new Promise((r) => setTimeout(r, 2500))]).then(lettered, lettered); // not shown in some other letters first

  let n = 0, part = 0, due = 0, aim = 0, speed = 1 / 3000, path = [[0, 0]], zero = 0, skew = 0, live = [], away = document.hidden; const at = [];
  // Until the next frame is on screen: no wait in a tab nobody is looking at, and 80 ms at most wherever frames have stopped coming. It also checks the animation clock against the page's: they should agree.
  const drawn = () => new Promise((r) => { if (document.hidden) { away = true; setTimeout(r); return; } requestAnimationFrame((t) => { skew = (document.timeline.currentTime ?? t) - t; setTimeout(r); }); setTimeout(r, 80); });
  const pin = (a, t) => { a.startTime = t + skew; return a; };
  // Where the fill is at `now`, along the path it was last sent on. Reckoned here, not asked of the browser, whose own answer is out of date right after a busy stretch.
  const shown = (now) => {
    const x = now - zero, j = path.findIndex((p) => p[0] > x); if (j < 0) return path.at(-1)[1]; if (!j) return path[0][1];
    const [t0, p0] = path[j - 1], [t1, p1] = path[j]; return p0 + ((p1 - p0) * (x - t0)) / (t1 - t0);
  };
  /** How far along the path `to` the fill first reaches `q`, or null if that path stops short of it. */
  const when = (to, q) => {
    if (to[0][1] >= q) return 0;
    for (let j = 1; j < to.length; j++) if (to[j][1] >= q) { const [t0, p0] = to[j - 1], [t1, p1] = to[j]; return t0 + ((t1 - t0) * (q - p0)) / (p1 - p0); }
    return null;
  };
  // What happens as the fill passes a mark: a man hops as it reaches his head, and the words change. Each is timed by the path, like the fill, and timed again by every new path until it
  // has begun. No two of them move the same box: a browser gives up moving a box by itself once two animations are after it, and then nothing would happen until the page was free to draw.
  const cues = [
    ...men.map((m, i) => ({ q: (i + 1) / men.length, go: (t) => (still.matches ? [] : [pin(m.animate(HOP, 520), t), pin(m.firstElementChild.animate(WIGGLE, { duration: 720, iterations: Infinity }), t + 520)]) })),
    ...spans.map((s, k) => ({ q: k / M, go: (t) => [k && pin(spans[k - 1].firstElementChild.animate(OUT, { duration: ms(160), fill: 'forwards' }), t), pin(s.animate(IN, { duration: ms(260), fill: 'both' }), t + ms(k ? 110 : 0))].filter(Boolean) })),
  ].map((c) => ({ ...c, at: Infinity, run: [] }));
  /** Sends the fill along `to`, a list of [milliseconds from now, how full], in straight lines from each to the next. */
  const send = (to) => {
    const now = performance.now(), old = live, total = to.at(-1)[0], end = to.at(-1)[1]; live = [];
    men.forEach((m, i) => {
      const feet = i / men.length, head = (i + 1) / men.length, fill = (p) => clamp(p * men.length - i), own = [];
      to.forEach(([t, p], j) => { // his own path: the corners of the whole one, and the moments it reaches his feet and his head
        if (j) { const [t0, p0] = to[j - 1]; for (const edge of [feet, head]) if (p0 < edge && edge < p) own.push([t0 + ((t - t0) * (edge - p0)) / (p - p0), edge]); }
        own.push([t, p]);
      });
      m.style.setProperty('--f', fill(end));
      if (total && fill(to[0][1]) !== fill(end)) live.push(pin(m.querySelector('b').animate(own.map(([t, p]) => ({ offset: t / total, transform: `translateY(${(1 - fill(p)) * 101}%)` })), { duration: total, fill: 'both' }), now)); // 'both': the frame being drawn may be timed a moment before now, and he must not show as he will end up
    });
    for (const c of cues) if (c.at > now) { for (const a of c.run) a.cancel(); const t = when(to, c.q); c.at = t == null ? Infinity : now + t; c.run = t == null ? [] : c.go(c.at); }
    for (const a of old) a.cancel();
    path = to; zero = now;
  };
  /** Puts `text` where the words were. */
  const tell = (tag, text) => { for (const s of spans) s.animate({ opacity: 0 }, { duration: ms(140), fill: 'forwards' }); say.insertAdjacentHTML('beforeend', `<${tag}>${text}</${tag}>`); lettered(); b.querySelector('.sr').textContent = text; };
  // What this visit's steps took, for the next to go by: half this one, half those before it. Not from a tab nobody was looking at, where everything runs late.
  const keep = () => {
    const took = at.slice(1).map((t, i) => t - at[i]); if (import.meta.env.DEV) console.debug('Loading took', JSON.stringify(took.map(Math.round))); // what `costs` should say, on the laptop
    if (away || document.hidden || took.length !== N) return;
    try { localStorage.setItem(KEY, JSON.stringify(took.map((t, i) => Math.round(mine ? (mine[i] + t) / 2 : t)))); } catch { /* by the laptop again next time */ }
  };

  // How the steps from `a` up to `b` are doing against what was expected of them, by as much as has been done. `guess` is what to go by until there's something to see, and counts for `some` milliseconds.
  const pace = (a, b, now, guess, some, most) => { const i = n - 1, over = i >= b; return clamp(((over ? at[b] : now) - at[a] + some * guess) / (sum(a, Math.min(i, b)) + (over ? 0 : base[i] * part) + some), 0.25, most); };
  /** Sends the fill on its way to where it should be by when loading ends, going by how it has gone so far. Says whether there was any need to. */
  const plan = (now) => {
    const i = n - 1, spent = now - at[0], crowd = pace(0, G, now, prior, 80, 8);
    // What the graphics took the last time is worth more than a guess
    const rate = i < G ? crowd : pace(G, N, now, crowd, sum(G, N) * (mine ? 0.5 : 0.12), 40), left = Math.max(0, sum(i, N) - base[i] * part) * rate, whole = spent + left;
    // The fill is to reach the top a moment after loading ends: the last of it is the finish, and a last step that runs a little long doesn't show.
    const tail = Math.max(80, whole * 0.04), slack = Math.max(60, whole * 0.04), eta = now + left + tail;
    if (i && i < due && Math.abs(eta - aim) < slack) return false; // going to plan: there is nothing to tell the browser, so no stopping for it
    const beat = Math.max(180, whole / 14); due = i + 1; while (due < N && sum(i, due) * rate < beat) due++; // the step to stop at next, whatever happens
    aim = eta;
    if (still.matches) { const p = sum(0, i) / (sum(0, N) || 1); send([[0, p], [0, p]]); }
    else {
      // At one speed until the step to stop at is due, and a little longer in case it is only a little late. Past that nobody knows how long is left, so the fill slows to a crawl, and stops just short of full.
      const p0 = shown(now), to = [[0, p0]], top = 0.985; speed = (1 - p0) / (left + tail);
      const due_in = Math.max(0, sum(i, due) - base[i] * part) * rate + slack, cruise = Math.max(0, Math.min(due_in, (top - 0.012 - p0) / speed)), d = clamp(due_in * 0.6, 150, 600);
      let t = cruise, p = p0 + speed * cruise; if (cruise) to.push([t, p]);
      const room = Math.min(top - p, speed * d * 1.6); for (const [k, x] of [[0.42, 1], [0.24, 1], [0.18, 2], [0.1, 4], [0.06, 8]]) { t += d * x; p += room * k; to.push([t, p]); }
      send(to);
    }
    return true;
  };

  return {
    step: async () => { const now = performance.now(); at[n++] = now; part = 0; away ||= document.hidden; if (plan(now)) await drawn(); },
    /** How much of the step it's on is done, from 0 to 1. Worth saying even if that's no more than the last time, since the fill then takes it a little slower. */
    reached: (share) => { part = clamp(share); plan(performance.now()); },
    /** Fills what is left at the speed it was going, or faster if there is a lot of it. Done once the last man has had his hop. */
    finish: async () => {
      const now = performance.now(), p0 = shown(now), t = ms(clamp((1 - p0) / speed, 100, 320)); at[n] = now;
      send([[0, p0], [t, 1]]); keep();
      await drawn(); await new Promise((r) => setTimeout(r, ms(t + 160)));
    },
    fail: (txt) => { for (const a of [...live, ...cues.flatMap((c) => c.run)]) a.cancel(); for (const m of men) m.style.setProperty('--f', 0); b.classList.add('off'); tell('em', txt); },
    /**
     * Waits for a click, a tap or a key: the one thing a browser asks for before it lets a page make any sound.
     * Also ends by itself once `free()` says the sound has started some other way.
     */
    enter: (free) => new Promise((r) => {
      const go = (e) => {
        if (e?.type === 'keydown') { if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || /^(Escape|Tab|Shift|Control|Alt|Meta|CapsLock|ContextMenu|F\d+)$/.test(e.key)) return; e.preventDefault(); e.stopPropagation(); }
        b.removeEventListener('pointerup', go); removeEventListener('keydown', go, true); clearInterval(poll); r();
      };
      const poll = setInterval(() => { if (free()) go(); }, 150);
      tell('strong', matchMedia('(pointer: coarse)').matches ? 'Tap to go in' : 'Click or press any key to go in'); b.classList.add('ready');
      b.addEventListener('pointerup', go); addEventListener('keydown', go, true);
    }),
    /** Up it goes, like a shutter. */
    done: () => { b.classList.add('done'); setTimeout(() => b.remove(), ms(650)); },
  };
}
