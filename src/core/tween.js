export const ease = {
  linear: (t) => t,
  in: (t) => t * t * t,
  out: (t) => 1 - (1 - t) ** 3,
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  outBack: (t) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2,
  outElastic: (t) => (t === 0 || t === 1 ? t : 2 ** (-9 * t) * Math.sin((t * 10 - 0.75) * 2.094) + 1),
};
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/**
 * Awaitable timers on the game clock. Cancelling a scope silently abandons
 * whatever async flow was waiting on it, so quitting mid-round is always safe.
 */
export class Scope {
  constructor() { this.jobs = []; }
  update(dt) {
    const jobs = this.jobs;
    for (let i = 0; i < jobs.length; i++) jobs[i].t += dt;
    const done = [];
    this.jobs = jobs.filter((j) => {
      const k = j.until ? +(dt > 0 && j.until()) : j.dur <= 0 ? 1 : Math.min(1, j.t / j.dur);
      if (j.t < 0) return true;
      j.fn?.(j.ease(k), k);
      if (k < 1) return true;
      done.push(j);
      return false;
    }).concat(this.jobs === jobs ? [] : this.jobs.filter((j) => !jobs.includes(j)));
    done.forEach((j) => j.resolve());
  }
  tween(dur, fn, e = ease.inOut, delay = 0) {
    return new Promise((resolve) => this.jobs.push({ t: -delay, dur, fn, ease: e, resolve }));
  }
  wait(dur) { return this.tween(dur, null, ease.linear); }
  after(dur, fn) { this.wait(dur).then(fn); }
  /** Asks `done` at every frame, and waits until it says so. */
  until(done) { return new Promise((resolve) => this.jobs.push({ t: 0, until: done, ease: ease.linear, resolve })); }
  cancel() { this.jobs = []; }
}
