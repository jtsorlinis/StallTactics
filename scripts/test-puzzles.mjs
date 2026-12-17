// Generates thousands of puzzles and checks every one has a single, fair answer.
import assert from 'node:assert/strict';
import { LEVELS, endlessRound } from '../src/game/levels.js';
import { RULES } from '../src/ui/icons.js';
import { generate, evaluate, isFair, judge, makeRng, isAvailable, inCloud } from '../src/game/rules.js';

const blank = (n, occ = {}, extra = {}) => ({
  n, doorSide: 'left', dividers: Array(n - 1).fill(false),
  slots: Array.from({ length: n }, (_, i) => ({ occupant: occ[i] ? { kind: 'normal', ...occ[i] } : null, broken: false, puddle: false, junior: false, ...(extra[i] ?? {}) })),
});
const best = (p) => evaluate(p).best.i;

// hand-checked cases
assert.equal(best(blank(4)), 3, 'empty room: furthest from the door');
assert.equal(best({ ...blank(4), doorSide: 'right' }), 0);
assert.equal(best(blank(3, { 0: {} })), 2, 'leave a gap');
assert.equal(best(blank(5, { 0: {}, 4: {} })), 2, 'middle of two men');
assert.equal(best(blank(5, { 0: {} }, { 4: { broken: true } })), 3, 'out of order is not an option');
assert.equal(best(blank(5, { 0: {} }, { 4: { puddle: true } })), 3, 'avoid the puddle');
assert.equal(best(blank(4, { 0: {}, 2: { kind: 'leaver' } })), 3, 'leaver does not count');
assert.equal(best(blank(5, { 0: {}, 4: { kind: 'incoming' } })), 2, 'incoming does count');
{
  const p = blank(5, { 0: { kind: 'smoker', dir: 1 } });
  assert.deepEqual([1, 2, 3, 4].map((i) => inCloud(p, i)), [true, true, false, false]);
}
{
  const p = blank(3, { 0: {}, 2: {} }); p.dividers = [true, false];
  assert.equal(judge(p, 1).me.reasons[0].key, 'adjacent');
}

// every diagram on a rule card must agree with the scoring
for (const [key, r] of Object.entries(RULES)) {
  const toks = r.row.filter((t) => t !== '|'), kind = { m: 'normal', w: 'stance', s: 'smoker', l: 'leaver', a: 'incoming' };
  for (const doorSide of r.door ? [r.door] : ['left', 'right']) {
    const p = { n: toks.length, doorSide, dividers: Array(toks.length - 1).fill(false), slots: toks.map(([c]) => ({ occupant: kind[c] ? { kind: kind[c], dir: 1 } : null, broken: c === 'x', puddle: c === 'p', junior: c === 'k' })) };
    let i = -1; for (const t of r.row) if (t === '|') p.dividers[i] = true; else i++;
    const want = toks.findIndex((t) => t.endsWith('!'));
    assert.equal(evaluate(p).best.i, want, `${key} card shows the wrong answer`);
    const trap = toks.findIndex((t) => t.endsWith('?'));
    if (trap >= 0) assert.notEqual(judge(p, trap).verdict, 'perfect');
  }
}

let total = 0, relaxed = 0, worst = 0, ms = 0;
const positions = new Map();
const check = (spec, seed, label) => {
  const rng = makeRng(seed);
  const t = performance.now();
  const p = generate(spec, rng);
  ms = Math.max(ms, performance.now() - t);
  total++;
  assert.ok(isFair(p), `${label}: unfair puzzle`);
  assert.equal(evaluate(p).best.i, p.best);
  assert.ok(isAvailable(p, p.best));
  assert.ok(!p.slots[p.best].broken);
  if (p.tries >= 5000) { relaxed++; console.log('  relaxed:', label, p.tries); }
  worst = Math.max(worst, p.tries);
  const rel = p.doorSide === 'left' ? p.best : p.n - 1 - p.best;
  positions.set(`${p.n}:${rel}`, (positions.get(`${p.n}:${rel}`) ?? 0) + 1);
};
LEVELS.forEach((L, l) => L.rounds.forEach((r, k) => { for (let s = 0; s < 150; s++) check(r, s * 7919 + l * 100 + k, `${L.venue} ${k + 1}`); }));
for (let k = 0; k < 60; k++) for (let s = 0; s < 40; s++) { const rng = makeRng(k * 1000 + s); check(endlessRound(k, rng), s * 31 + k, `endless ${k}`); }
// Endless must never ease off: carriage by carriage, no part of it gets easier.
{
  const trouble = ['broken', 'puddle', 'junior', 'leaver', 'incoming', 'stance', 'smoker'];
  const average = (c) => { const sum = { pace: 0, row: 0, men: 0, trouble: 0, dark: 0 }, N = 2000; for (let s = 0; s < N; s++) { const e = endlessRound(c * 5 + (s % 5), makeRng(c * 7919 + s)); sum.pace -= e.time / N; sum.row += e.n / N; sum.men += e.occ / N; sum.trouble += trouble.reduce((a, k) => a + (e[k] ?? 0), 0) / N; sum.dark += e.blackout / N; } return sum; };
  for (let c = 1, was = average(0); c < 20; c++) { const now = average(c); for (const k in now) assert.ok(now[k] >= was[k] - 0.06, `endless carriage ${c + 1} has easier ${k} than the one before`); assert.ok(now.pace > was.pace); was = now; }
}
console.log(`ok: ${total} puzzles, ${relaxed} relaxed, worst ${worst} tries, slowest ${ms.toFixed(1)} ms`);
for (const n of [5, 7, 9]) console.log(`n=${n}, answer by distance from door:`, Array.from({ length: n }, (_, i) => positions.get(`${n}:${i}`) ?? 0).join(' '));
