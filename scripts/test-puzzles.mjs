// Generates thousands of puzzles and checks every one has a single, fair answer.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LEVELS, ENDLESS, Playlist, endlessRound } from '../src/game/levels.js';
import { RULES } from '../src/ui/icons.js';
import { generate, evaluate, isFair, judge, makeRng, isAvailable, isTainted, inCloud, usable, whyWorse } from '../src/game/rules.js';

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
{
  // The verdict names what the best spot spared you, never a penalty you share with it.
  const why = (p, i) => { const r = judge(p, i); return whyWorse(r.me, r.ev.best); };
  const p = blank(9, { 1: {}, 4: {}, 6: { kind: 'stance' }, 7: { kind: 'stance' } });
  assert.equal(best(p), 0, 'one ordinary neighbour and a wall beats every other squeeze');
  assert.equal(why(p, 3), 'between', 'both touch elbows; the second man is the difference');
  assert.equal(why(p, 5), 'between');
  assert.equal(why(p, 8), 'stance');
  assert.equal(why(blank(5, { 0: {} }), 1), 'adjacent');
  assert.equal(why(blank(5, { 0: {} }), 2), 'oneGap');
  assert.equal(why(blank(9, { 0: {} }), 3), 'room', 'a far neighbour has no reason of his own');
  assert.equal(why(blank(7, { 1: {}, 5: {} }, { 3: { broken: true } }), 4), 'spare', 'same elbow as the best spot, less open space beyond it');
  assert.equal(why(blank(6, { 0: {}, 1: {} }, { 5: { puddle: true } }), 5), 'puddle');
  assert.equal(why({ ...blank(6, { 0: {}, 5: {} }), doorSide: 'right' }, 4), 'adjacent');
}

{
  // Squeezed between two men, or in a puddle, in the smoke or at the low one: the last three score better, but nobody would believe it, so they're never dealt.
  const p = (last, man = {}) => ({ ...blank(8, { 0: {}, 2: {}, 4: {}, 5: man }, { 6: { broken: true }, 7: last }), doorSide: 'right' });
  for (const [what, q] of [['a puddle', p({ puddle: true })], ['the low one', p({ junior: true })], ['the smoke', p({}, { kind: 'smoker', dir: 1 })]]) { assert.equal(best(q), 7); assert.deepEqual(usable(q), [1, 3]); assert.ok(!isFair(q), `${what} is never the answer`); }
  assert.ok(isFair(p({})), 'the same row is fine with nothing wrong at the end of it');
}
{
  // One good place isn't a choice, whatever else is free: a puddle, the low one, the smoke, or the place of a man about to go.
  const p = (last, men = {}) => blank(5, { 0: {}, 1: {}, ...men }, { 2: { broken: true }, 4: last });
  for (const [what, q] of [['a puddle', p({ puddle: true })], ['the low one', p({ junior: true })], ['a leaver', p({}, { 4: { kind: 'leaver' } })], ['the smoke', blank(5, { 0: {}, 1: { kind: 'smoker', dir: 1 } }, { 2: { broken: true } })]]) { assert.equal(usable(q).length, 1, what); assert.ok(!isFair(q), `one good place and ${what} is not a choice`); }
  assert.deepEqual(usable(p({})), [3, 4]); assert.ok(isFair(p({})));
}
for (const L of LEVELS) L.rounds.forEach((r, k) => assert.ok(r.n - r.occ - (r.broken ?? 0) - (r.puddle ?? 0) - (r.junior ?? 0) >= 2, `${L.name} ${k + 1} has no room for two good places`));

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
const SAID = new Set(['adjacent', 'adjacentWall', 'stance', 'oneGap', 'between', 'room', 'spare', 'puddle', 'junior', 'cloud', 'door']); // every key game.js has words for
{ const src = readFileSync(new URL('../src/game/game.js', import.meta.url), 'utf8'); for (const k of SAID) assert.ok(new RegExp(`^  ${k}: \\[`, 'm').test(src), `game.js has no words for "${k}"`); }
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
  assert.ok(usable(p).length >= 2, `${label}: only one place worth having`);
  assert.ok(!isTainted(p, p.best), `${label}: the answer is somewhere a card warns against`);
  const ev = evaluate(p);
  for (const me of ev.open.slice(1)) assert.ok(SAID.has(whyWorse(me, ev.best)), `${label}: no verdict for slot ${me.i}`);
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
// Endless opens with the train's own song, and plays all seven before it shuffles them again, with at least three others before any comes round again.
for (let s = 0; s < 300; s++) {
  const list = new Playlist(makeRng(s)), heard = Array.from({ length: 70 }, () => { const next = list.next, song = list.take(); assert.equal(song, next); return song; });
  assert.equal(heard[0], ENDLESS.venue);
  for (let k = 0; k < 70; k += 7) assert.equal(new Set(heard.slice(k, k + 7)).size, LEVELS.length + 1, `songs ${k + 1} to ${k + 7} repeat`);
  heard.forEach((song, k) => assert.ok(!heard.slice(Math.max(0, k - 3), k).includes(song), `song ${k + 1} was heard too lately`));
}
console.log(`ok: ${total} puzzles, ${relaxed} relaxed, worst ${worst} tries, slowest ${ms.toFixed(1)} ms`);
for (const n of [5, 7, 9]) console.log(`n=${n}, answer by distance from door:`, Array.from({ length: n }, (_, i) => positions.get(`${n}:${i}`) ?? 0).join(' '));
