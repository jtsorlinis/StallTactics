import assert from 'node:assert/strict';
import { Beat, SAVER } from '../src/core/beat.js';
import { makeRng } from '../src/game/rules.js';

const rng = makeRng(5);
// Stamps as Chrome gives them: a steady screen, with each time up to a millisecond out.
const screen = (beat, each, frames, from, { stray = 0.9, drop = () => false } = {}) => {
  const out = []; let t = from;
  for (let i = 0; i < frames; i++) { t += each * (drop(i) ? 2 : 1); const now = t + (rng() - 0.5) * 2 * stray; out.push({ t, now, at: beat.steady(now) }); }
  return out;
};
const steps = (r, k) => r.slice(1).map((x, i) => x[k] - r[i][k]);
const rough = (r, each) => Math.max(...steps(r, 'at').map((d) => Math.abs(d - each * Math.round(d / each))));

for (const hz of [60, 75, 90, 120, 144, 240]) {
  const each = 1000 / hz, stray = Math.min(0.9, each * 0.1), r = screen(new Beat(), each, 900, 1000, { stray }).slice(200);
  assert.ok(rough(r, each) < stray * 0.25, `${hz} Hz is steady: ${rough(r, each)}`);
  assert.ok(r.every((x) => Math.abs(x.at - x.t) < stray), `${hz} Hz keeps up with the screen`);
}

// A frame that's missed counts for two, and the beat carries on.
const each = 1000 / 75, missed = screen(new Beat(), each, 600, 0, { drop: (i) => i > 200 && i % 37 === 0 }).slice(210);
assert.ok(rough(missed, each) < 0.25);
assert.ok(steps(missed, 'at').some((d) => Math.abs(d - 2 * each) < 0.3));

// Dragged from one screen to the other, it soon finds the new beat. Time never runs backwards, nor away from the clock, whatever it's told.
const b = new Beat(), one = screen(b, 1000 / 75, 300, 0, { stray: 0.6 }), two = screen(b, 1000 / 144, 400, one.at(-1).t, { stray: 0.6 });
assert.ok(rough(two.slice(150), 1000 / 144) < 0.2);
const wild = screen(new Beat(), 12, 800, 0, { stray: 5.5 }), gap = [b.steady(two.at(-1).now + 4000)];
for (const r of [one, two, wild]) { assert.ok(steps(r, 'at').every((d) => d >= 0)); assert.ok(r.every((x) => Math.abs(x.at - x.now) < 6)); }
assert.ok(Math.abs(gap[0] - two.at(-1).now - 4000) < 2);

// The battery saver never shows more than thirty a second, on any screen and before the beat is found too, and leaves the same time between them.
for (const hz of [30, 60, 75, 90, 100, 120, 144, 165, 240]) {
  const each = 1000 / hz, shown = []; for (const x of screen(new Beat(), each, 1200, 1000, { stray: Math.min(0.9, each * 0.1) })) if (!shown.length || x.at - shown.at(-1).at >= SAVER) shown.push(x);
  const gaps = steps(shown, 't'), fps = 1000 / (gaps.reduce((a, d) => a + d, 0) / gaps.length); assert.ok(fps < 30.1 && fps >= 24.9, `${hz} Hz is saved to ${fps}`); assert.ok(gaps.every((d) => Math.abs(d - gaps[0]) < 0.01), `${hz} Hz is saved evenly`);
}
console.log('ok: a steady beat at 60 to 240 Hz, through missed frames, a change of screen and a long pause');
