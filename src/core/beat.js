// A screen shows its frames at a steady beat. But when each of them is said to begin strays from that by up to a millisecond either way, and whatever moves by those times is a dot or two ahead of itself in one
// frame and behind in the next. That's plain to see when the whole room goes by. So the game goes by the beat, which is found by listening to a few frames, and followed from then on.
const HEARD = 12, STRAY = 0.22, LOST = 4; // how many frames it takes to be sure of it; how far one may be off it, as a share of it; and how many in a row may be further off than that before it's found again

/** The shortest time between frames when saving the battery, in ms: thirty a second at most. It's a little under a thirtieth, since the times stray. A screen that can't be divided into thirty evenly shows fewer: 29 of 144, 25 of 75. */
export const SAVER = 31.5;

export class Beat {
  constructor() { this.each = 0; this.at = this.was = null; this.heard = []; this.lost = 0; }
  /** When a frame that's said to begin at `now` really does, in ms. It's never more than a fraction of a frame from what it was told, and it is just that until it's sure. */
  steady(now) {
    const gap = this.was === null ? 0 : now - this.was; this.was = now; if (!this.each) { this.listen(gap); return (this.at = now); }
    const n = Math.max(1, Math.round((now - this.at) / this.each)), due = this.at + n * this.each, off = now - due;
    if (Math.abs(off) > this.each * STRAY) { if (++this.lost >= LOST) { this.each = this.lost = 0; this.heard = []; } return (this.at = Math.max(this.at, now)); } // it's on another screen now, or this one keeps no beat
    this.lost = 0; this.each += (off / n) * 0.004; return (this.at = due + off * 0.06);
  }
  listen(gap) {
    if (!(gap > 1 && gap < 60)) { this.heard = []; return; }
    const all = this.heard; all.push(gap); if (all.length > HEARD) all.shift(); if (all.length < HEARD) return;
    const each = all.reduce((s, v) => s + v, 0) / HEARD; if (all.every((v) => Math.abs(v - each) < each * STRAY)) this.each = each;
  }
}
