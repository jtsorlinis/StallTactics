// Six venues, ten rounds each, and the endless train they unlock.
// `rule` shows a card before the round; `focus` guarantees the puzzle can't be
// solved without knowing that rule. Leave at least two places over from the men, the
// broken, the wet and the low ones, or no puzzle will ever be fair.
// The first five rounds of a venue teach its two rules. The second five teach nothing new: they are
// longer rows on a shorter clock, with two of a thing where there was one, and only what he has met so far.

export const LEVELS = [
  {
    venue: 'office', name: 'Head Office', place: 'Third floor, near the printer',
    rounds: [
      { n: 3, occ: 1, time: 16, margin: 40, rule: 'gap', door: 'left' },
      { n: 4, occ: 1, time: 14, margin: 6 },
      { n: 4, occ: 0, time: 13, rule: 'door', focus: ['door'] },
      { n: 5, occ: 2, time: 12, margin: 20 },
      { n: 5, occ: 2, time: 11, focus: ['door'] },
      { n: 6, occ: 2, time: 11, margin: 10 },
      { n: 6, occ: 3, time: 11 },
      { n: 5, occ: 3, time: 10.5, focus: ['door'] },
      { n: 6, occ: 2, time: 10.5, focus: ['door'] },
      { n: 6, occ: 3, time: 10, focus: ['door'] },
    ],
  },
  {
    venue: 'bar', name: 'The Rusty Tap', place: 'Down the stairs, mind your head',
    rounds: [
      { n: 5, occ: 1, broken: 1, time: 13, rule: 'broken', focus: ['broken'] },
      { n: 5, occ: 2, broken: 1, time: 11 },
      { n: 5, occ: 1, puddle: 1, time: 12, rule: 'puddle', focus: ['puddle'] },
      { n: 6, occ: 2, puddle: 1, broken: 1, time: 10, focus: ['puddle'] },
      { n: 6, occ: 3, puddle: 1, time: 9.5 },
      { n: 6, occ: 1, broken: 2, time: 10, focus: ['broken'] },
      { n: 6, occ: 2, puddle: 2, time: 9.5, focus: ['puddle'] },
      { n: 7, occ: 3, puddle: 1, broken: 1, time: 9.5, focus: ['door'] },
      { n: 7, occ: 3, puddle: 2, time: 9, focus: ['puddle'] },
      { n: 7, occ: 2, puddle: 1, broken: 2, time: 9, focus: ['broken', 'puddle'] },
    ],
  },
  {
    venue: 'airport', name: 'Terminal 4', place: 'Between gate 22 and a pretzel stand',
    rounds: [
      { n: 6, occ: 3, dividers: 0.4, time: 13, rule: 'divider', focus: ['divider'] },
      { n: 6, occ: 3, dividers: 0.5, time: 10, focus: ['divider'] },
      { n: 6, occ: 2, junior: 1, time: 11, rule: 'junior', focus: ['junior'] },
      { n: 7, occ: 3, junior: 1, broken: 1, dividers: 0.35, time: 9.5 },
      { n: 7, occ: 3, junior: 1, puddle: 1, dividers: 0.4, time: 9, focus: ['divider'] },
      { n: 7, occ: 4, dividers: 0.6, time: 9.5, focus: ['divider'] },
      { n: 7, occ: 3, junior: 1, broken: 1, time: 9, focus: ['junior'] },
      { n: 8, occ: 4, puddle: 1, dividers: 0.45, time: 9, focus: ['divider'] },
      { n: 8, occ: 4, junior: 1, puddle: 1, dividers: 0.4, time: 8.5, focus: ['junior'] },
      { n: 8, occ: 3, junior: 1, puddle: 1, broken: 1, dividers: 0.45, time: 8.5, focus: ['divider'] },
    ],
  },
  {
    venue: 'stadium', name: 'North Stand', place: 'Half time, ninety seconds left',
    rounds: [
      { n: 7, occ: 4, leaver: 1, time: 12, rule: 'leaver', focus: ['leaver'] },
      { n: 8, occ: 5, leaver: 1, broken: 1, time: 9.5, focus: ['leaver'] },
      { n: 7, occ: 3, incoming: 1, time: 11, rule: 'incoming', focus: ['incoming'] },
      { n: 8, occ: 4, incoming: 1, leaver: 1, puddle: 1, time: 9, focus: ['incoming'] },
      { n: 9, occ: 6, incoming: 1, leaver: 1, puddle: 1, time: 8.5 },
      { n: 8, occ: 5, leaver: 2, time: 9, focus: ['leaver'] },
      { n: 8, occ: 4, incoming: 1, dividers: 0.4, time: 8.5, focus: ['incoming'] },
      { n: 9, occ: 5, leaver: 1, incoming: 1, junior: 1, time: 8.5, focus: ['leaver'] },
      { n: 9, occ: 6, leaver: 2, incoming: 1, broken: 1, time: 8, focus: ['incoming'] },
      { n: 9, occ: 6, leaver: 2, incoming: 1, puddle: 1, dividers: 0.3, time: 8, focus: ['leaver', 'incoming'] },
    ],
  },
  {
    venue: 'casino', name: 'The Golden Flush', place: 'Past the slots, no clocks anywhere',
    rounds: [
      { n: 8, occ: 3, stance: 1, time: 11, rule: 'stance', focus: ['stance'] },
      { n: 8, occ: 4, stance: 1, puddle: 1, dividers: 0.3, time: 8.5, focus: ['stance'] },
      { n: 8, occ: 3, smoker: 1, time: 11, rule: 'cloud', focus: ['cloud'] },
      { n: 9, occ: 4, smoker: 1, stance: 1, broken: 1, time: 8.5, focus: ['cloud'] },
      { n: 9, occ: 5, smoker: 1, stance: 1, leaver: 1, dividers: 0.35, time: 8 },
      { n: 9, occ: 4, stance: 2, time: 8.5, focus: ['stance'] },
      { n: 9, occ: 4, smoker: 1, puddle: 1, junior: 1, time: 8, focus: ['cloud'] },
      { n: 9, occ: 5, smoker: 1, stance: 1, incoming: 1, time: 8, focus: ['stance'] },
      { n: 10, occ: 5, smoker: 2, broken: 1, time: 7.5, focus: ['cloud'] },
      { n: 10, occ: 6, smoker: 1, stance: 1, leaver: 1, incoming: 1, puddle: 1, dividers: 0.3, time: 7.5, focus: ['stance', 'cloud'] },
    ],
  },
  {
    venue: 'orbital', name: 'Orbital Station 9', place: 'Deck C, artificial gravity permitting',
    rounds: [
      { n: 8, occ: 3, broken: 1, puddle: 1, blackout: true, time: 12, rule: 'blackout' },
      { n: 9, occ: 4, smoker: 1, junior: 1, blackout: true, time: 9, focus: ['cloud'] },
      { n: 9, occ: 5, incoming: 1, stance: 1, dividers: 0.35, broken: 1, time: 8 },
      { n: 10, occ: 5, leaver: 1, smoker: 1, puddle: 1, blackout: true, time: 8 },
      { n: 10, occ: 6, incoming: 1, leaver: 1, stance: 1, broken: 1, dividers: 0.3, puddle: 1, time: 7.5 },
      { n: 9, occ: 4, stance: 1, junior: 1, puddle: 1, blackout: true, time: 8.5, focus: ['stance'] },
      { n: 10, occ: 5, smoker: 1, incoming: 1, broken: 1, dividers: 0.3, time: 7.5, focus: ['incoming'] },
      { n: 10, occ: 5, leaver: 2, stance: 1, puddle: 1, blackout: true, time: 8, focus: ['leaver'] },
      { n: 10, occ: 5, smoker: 2, incoming: 1, junior: 1, broken: 1, time: 7, focus: ['cloud'] },
      { n: 10, occ: 5, smoker: 1, stance: 1, incoming: 1, leaver: 1, broken: 1, puddle: 1, junior: 1, dividers: 0.3, blackout: true, time: 7.5 },
    ],
  },
];

/** The Endless stage. Every five rounds is a new carriage: a faster train, and more to think about. */
export const ENDLESS = {
  venue: 'express', name: 'The Non-Stop', stops: 5,
  signs: ['All aboard. Next stop: never', 'People keep getting on and off', 'Someone’s smoking. Someone’s shouting', 'The lights have started to go', 'Now there are two of everything', 'This isn’t on the map'],
  later: ['Faster now', 'The driver went home hours ago', 'Still no sign of a station', 'Hold on to something'],
};
export const carriageSign = (c) => ENDLESS.signs[c] ?? ENDLESS.later[(c - ENDLESS.signs.length) % ENDLESS.later.length];

/**
 * The songs for Endless, one to a carriage, each named by the venue it belongs to. The train's own comes
 * first, then every washroom's in a shuffled order, and only when all have been heard are they shuffled again,
 * with the last three kept out of the next three, so that nothing comes round again too soon.
 * A new run carries on down the list, or anyone who loses early would hear the same one every time.
 */
export class Playlist {
  constructor(rng) { this.rng = rng; this.heard = []; this.left = [ENDLESS.venue, ...rng.shuffle(LEVELS.map((L) => L.venue))]; }
  /** The one `take` will give, so that it can be fetched ahead. */
  get next() { return this.left[0]; }
  take() {
    const { rng, heard } = this, song = this.left.shift(); heard.push(song);
    if (!this.left.length) { const old = rng.shuffle(heard.slice(0, -3)); this.left = [...old.slice(0, 3), ...rng.shuffle([...old.slice(3), ...heard.slice(-3)])]; this.heard = []; }
    return song;
  }
}

// What can go wrong, the carriage it first turns up in, and the one where there can be two.
const TROUBLE = [
  ['broken', 0, 4], ['puddle', 0, 4], ['dividers', 0], ['leaver', 1, 4], ['incoming', 1], ['junior', 1],
  ['stance', 2, 5], ['smoker', 2, 6],
];
const DECIDES = ['puddle', 'junior', 'stance', 'broken', 'leaver', 'incoming', 'dividers', 'smoker'], RULE = { dividers: 'divider', smoker: 'cloud' };

/**
 * Round `k` (from 0) of Endless. Nothing here ever eases off: the row gets longer and fuller, trouble
 * piles up, the lights fail more often, the answer hinges on more rules at once, and the clock keeps
 * closing in on three seconds.
 */
export function endlessRound(k, rng) {
  const c = Math.floor(k / ENDLESS.stops), n = Math.min(10, 6 + c), count = {};
  let left = Math.min(10, 2 + Math.floor(k / 4));
  const bag = rng.shuffle(TROUBLE.filter(([, from]) => c >= from).flatMap(([kind, , twice]) => (c >= (twice ?? Infinity) ? [kind, kind] : [kind])));
  const people = () => (count.leaver ?? 0) + (count.incoming ?? 0) + (count.stance ?? 0) + (count.smoker ?? 0), clutter = () => (count.broken ?? 0) + (count.puddle ?? 0) + (count.junior ?? 0);
  const crowd = Math.min(n - 4, 2 + Math.floor(k / 5));
  for (const kind of bag) {
    if (!left) break;
    if (['leaver', 'incoming', 'stance', 'smoker'].includes(kind) && people() >= crowd) continue;
    if (['broken', 'puddle', 'junior'].includes(kind) && clutter() >= n - crowd - 2) continue;
    count[kind] = (count[kind] ?? 0) + 1; left--;
  }
  const focus = rng.shuffle(DECIDES.filter((x) => count[x])).slice(0, c >= 6 ? 2 : c >= 1 ? 1 : 0).map((x) => RULE[x] ?? x);
  return { ...count, n, occ: crowd, dividers: count.dividers ? 0.35 : 0, blackout: c >= 3 && rng() < 0.4 + (c - 3) * 0.1, focus, time: 3 + 6 * Math.exp(-k / 18) };
}
