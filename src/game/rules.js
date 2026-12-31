// The Code: scores how awkward every urinal is, and builds puzzles that have
// exactly one defensible answer, and never one that a rule card warns against.
//
// puzzle = {
//   n, doorSide: 'left' | 'right',
//   slots: [{ occupant: null | { kind, dir? }, broken, puddle, junior }],
//   dividers: [bool * (n - 1)]   // dividers[i] sits between slot i and i + 1
// }
// occupant kinds: normal, stance, smoker (dir = side the smoke drifts to),
// leaver (about to go, ignore him), incoming (walking over, treat as there).

export const BASE = {
  near: [130, 100, 34, 12, 5, 2], // awkwardness by effective distance
  second: 1,                      // how much the further neighbour counts
  puddle: 75,
  junior: 70,
  cloud: 75,
  stance: 1,                      // the loose cannon spreads this far past his own spot
  door: 14,
  dividers: true,
  broken: true,
  leaver: true,
  incoming: true,
};

// People weigh hazards differently. A puzzle only ships if the same urinal
// wins under every one of these readings of the rules.
const READINGS = [
  { puddle: 45, junior: 45, cloud: 45 },
  { puddle: 130, junior: 110, cloud: 130 },
  { puddle: 45, junior: 110 },
  { puddle: 110, junior: 45 },
  { second: 0.25 },
  { door: 3 },
  { door: 24 },
  { door: 3, second: 0.25 },
].map((r) => ({ ...BASE, ...r }));

// What a player who doesn't know a rule would believe.
const IGNORANT = {
  puddle: { puddle: 0 },
  junior: { junior: 0 },
  cloud: { cloud: 0 },
  stance: { stance: 0 },
  divider: { dividers: false },
  broken: { broken: false },
  leaver: { leaver: false },
  incoming: { incoming: false },
};

const isThere = (slot, w) => {
  const o = slot.occupant;
  if (!o) return false;
  if (o.kind === 'leaver') return !w.leaver;
  if (o.kind === 'incoming') return w.incoming;
  return true;
};

export function isAvailable(puzzle, i, w = BASE) {
  const s = puzzle.slots[i];
  if (s.broken && w.broken) return false;
  return !isThere(s, w);
}

function neighbour(puzzle, i, step, w) {
  let walls = 0;
  for (let j = i + step, d = 1; j >= 0 && j < puzzle.n; j += step, d++) {
    if (w.dividers && puzzle.dividers[step > 0 ? j - 1 : j]) walls++;
    const s = puzzle.slots[j];
    if (isThere(s, w)) {
      const stance = s.occupant.kind === 'stance';
      return { j, d, walls, stance, eff: Math.max(0, d + walls - (stance ? w.stance : 0)) };
    }
  }
  return null;
}

const nearCost = (eff, w) => w.near[Math.min(eff, w.near.length - 1)];

export function inCloud(puzzle, i) {
  return puzzle.slots.some((s, j) => {
    if (s.occupant?.kind !== 'smoker') return false;
    const k = (i - j) * s.occupant.dir;
    return k === 1 || k === 2;
  });
}

/** In a puddle, in the smoke or built for children. Even as the lesser evil, such a place would look like a mistake if it were the answer. */
export const isTainted = (puzzle, i) => puzzle.slots[i].puddle || puzzle.slots[i].junior || inCloud(puzzle, i);

/** The places with nothing wrong with them and nobody at them, not even somebody about to go. */
export const usable = (puzzle) => puzzle.slots.map((_, i) => i).filter((i) => !puzzle.slots[i].occupant && isAvailable(puzzle, i) && !isTainted(puzzle, i));

export function scoreSlot(puzzle, i, w = BASE) {
  if (!isAvailable(puzzle, i, w)) return { i, available: false, cost: Infinity, reasons: [] };
  const s = puzzle.slots[i];
  const reasons = [];
  let cost = 0;

  const sides = [neighbour(puzzle, i, -1, w), neighbour(puzzle, i, 1, w)]
    .filter(Boolean)
    .map((n) => ({ ...n, c: nearCost(n.eff, w) }))
    .sort((a, b) => b.c - a.c);
  sides.forEach((n, k) => {
    const c = n.cost = n.c * (k === 0 ? 1 : w.second);
    cost += c;
    n.key = n.stance && n.eff <= 1 ? 'stance' : n.d === 1 && n.walls === 0 ? 'adjacent' : n.d === 1 ? 'adjacentWall' : n.eff <= 2 ? 'oneGap' : null;
    if (n.key) reasons.push({ key: n.key, c });
  });

  if (s.puddle) { cost += w.puddle; reasons.push({ key: 'puddle', c: w.puddle }); }
  if (s.junior) { cost += w.junior; reasons.push({ key: 'junior', c: w.junior }); }
  if (inCloud(puzzle, i)) { cost += w.cloud; reasons.push({ key: 'cloud', c: w.cloud }); }

  const fromDoor = puzzle.doorSide === 'left' ? i : puzzle.n - 1 - i;
  const c = w.door * (1 - fromDoor / Math.max(1, puzzle.n - 1));
  cost += c;
  if (c > 0) reasons.push({ key: 'door', c });

  reasons.sort((a, b) => b.c - a.c);
  return { i, available: true, cost, reasons, sides, buffer: sides[0]?.eff ?? 99, fromDoor };
}

/**
 * Why `me` lost to `best`: whichever part of its score is furthest above the
 * winner's. A penalty both spots share explains nothing, so it never wins.
 * Returns a reason key, or 'between' when the trouble is a second neighbour
 * close by. A neighbour too far off to have a reason of his own gives 'room'
 * if he is the nearest man and 'spare' if he is the one on the other side.
 */
export function whyWorse(me, best) {
  const side = (s, k) => s.sides[k]?.cost ?? 0;
  const part = (s, key) => s.reasons.find((r) => r.key === key)?.c ?? 0;
  const gaps = [
    [side(me, 0) - side(best, 0), me.sides[0]?.key ?? 'room'],
    [side(me, 1) - side(best, 1), me.sides[1]?.key ? 'between' : 'spare'],
    ...['puddle', 'junior', 'cloud', 'door'].map((key) => [part(me, key) - part(best, key), key]),
  ];
  return gaps.reduce((a, b) => (b[0] > a[0] ? b : a))[1];
}

export function evaluate(puzzle, w = BASE) {
  const slots = puzzle.slots.map((_, i) => scoreSlot(puzzle, i, w));
  const open = slots.filter((s) => s.available).sort((a, b) => a.cost - b.cost);
  return { slots, open, best: open[0], margin: open.length > 1 ? open[1].cost - open[0].cost : Infinity };
}

/** 0..100 figure shown to the player. */
export const awkwardness = (cost) => Math.round(100 * (1 - Math.exp(-((cost / 90) ** 1.3))));

/** perfect | fine | violation */
export function judge(puzzle, i) {
  const ev = evaluate(puzzle);
  const me = ev.slots[i];
  if (!me.available) return { verdict: 'blocked', ev, me };
  if (i === ev.best.i) return { verdict: 'perfect', ev, me };
  const gap = me.cost - ev.best.cost;
  return { verdict: gap <= 8 && me.cost < 60 ? 'fine' : 'violation', ev, me };
}

// ---------------------------------------------------------------- generator

export function makeRng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.int = (n) => Math.floor(next() * n);
  next.pick = (arr) => arr[next.int(arr.length)];
  next.range = (lo, hi) => lo + next() * (hi - lo);
  next.shuffle = (arr) => {
    const out = [...arr];
    for (let i = out.length - 1; i > 0; i--) {
      const j = next.int(i + 1);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  return next;
}

function candidate(spec, rng) {
  const n = spec.n;
  const slots = Array.from({ length: n }, () => ({ occupant: null, broken: false, puddle: false, junior: false }));
  const order = rng.shuffle(slots.map((_, i) => i));
  const kinds = [];
  for (const kind of ['stance', 'smoker', 'leaver', 'incoming']) {
    for (let k = 0; k < (spec[kind] ?? 0); k++) kinds.push(kind);
  }
  while (kinds.length < (spec.occ ?? 0)) kinds.push('normal');
  for (const kind of kinds) {
    const i = order.pop();
    slots[i].occupant = { kind };
    if (kind === 'smoker') slots[i].occupant.dir = rng() < 0.5 ? -1 : 1;
  }
  for (let k = 0; k < (spec.broken ?? 0); k++) slots[order.pop()].broken = true;
  const free = rng.shuffle(order);
  for (let k = 0; k < (spec.puddle ?? 0) && free.length; k++) slots[free.pop()].puddle = true;
  for (let k = 0; k < (spec.junior ?? 0) && free.length; k++) slots[free.pop()].junior = true;
  const dividers = Array.from({ length: n - 1 }, () => rng() < (spec.dividers ?? 0));
  return { n, doorSide: spec.door ?? (rng() < 0.5 ? 'left' : 'right'), slots, dividers };
}

function matters(puzzle, rule, best) {
  if (rule === 'door') {
    const flipped = { ...puzzle, doorSide: puzzle.doorSide === 'left' ? 'right' : 'left' };
    return evaluate(flipped).best.i !== best;
  }
  return evaluate(puzzle, { ...BASE, ...IGNORANT[rule] }).best.i !== best;
}

export function isFair(puzzle, minMargin = 1.2) {
  const ev = evaluate(puzzle);
  if (usable(puzzle).length < 2 || ev.margin < minMargin) return false; // or there'd be nothing to choose between
  if (isTainted(puzzle, ev.best.i)) return false;
  return READINGS.every((w) => {
    const e = evaluate(puzzle, w);
    return e.best.i === ev.best.i && e.margin > 0.2;
  });
}

export function generate(spec, rng, avoid = null) {
  let margin = spec.margin ?? 1.2;
  let focus = spec.focus ?? [];
  let fallback = null;
  for (let tries = 0; tries < 12000; tries++) {
    // Relax gradually rather than ever hang; tests check this is rare.
    if (tries === 5000) margin = 1.2;
    if (tries === 9000) focus = [];
    const p = candidate(spec, rng);
    if (!isFair(p, margin)) continue;
    const best = evaluate(p).best.i;
    fallback ??= p;
    if (!focus.every((r) => matters(p, r, best))) continue;
    if (avoid != null && best === avoid && tries < 2500) continue;
    p.best = best;
    p.tries = tries;
    return p;
  }
  fallback.best = evaluate(fallback).best.i;
  fallback.tries = Infinity;
  return fallback;
}
