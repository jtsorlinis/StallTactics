// The online scoreboard for Endless. A build without VITE_SCORES_URL simply doesn't have one.
const SERVER = (import.meta.env.VITE_SCORES_URL ?? '').replace(/\/+$/, '');
export const NAME_MAX = 14;

const SAY = {
  name: `Use up to ${NAME_MAX} letters or numbers.`,
  rude: 'Not that one. Pick another name.',
  busy: 'Too many tries. Give it a minute.',
  posted: 'This run is already on the board.',
  run: 'This run couldn’t be checked, so it can’t be posted.',
};

async function ask(method, path, body) {
  let r, data; try { r = await fetch(SERVER + path, { method, body: body && JSON.stringify(body), signal: AbortSignal.timeout(9000) }); data = await r.json(); } catch { /* offline, blocked or slow */ }
  if (r?.ok && data) return data;
  throw new Error(SAY[data?.error] ?? 'Can’t reach the scoreboard. Try again.');
}

export class Scores {
  constructor(save, persist) { this.save = save; this.persist = persist; this.online = !!SERVER; }
  /** Tells the server a run is under way. Safe to call every round: it only matters until it gets through. */
  async checkIn(run) {
    if (!this.online || run.ticket || run.asking) return;
    run.asking = true; try { run.ticket = (await ask('POST', '/runs')).ticket; } catch { /* tried again next round */ } run.asking = false;
  }
  /** Best runs first, each marked if it was posted from this browser. */
  async top() { return this.mark((await ask('GET', '/scores')).top); }
  mark(list) { const mine = new Set(this.save.posted); return list.map((x) => ({ ...x, mine: mine.has(x.id) })); }
  /** Posts a finished run. Resolves to where it landed, or rejects with a message fit to show. */
  async post(name, run) {
    const s = this.save; s.player ??= crypto.randomUUID(); s.name = name; this.persist();
    const { me, best, top } = await ask('POST', '/scores', { name, player: s.player, ticket: run.ticket, round: run.round + 1, score: run.score });
    s.name = me.name; s.posted = [...new Set([...(s.posted ?? []), me.id])].slice(-50); this.persist();
    return { me, best, top: this.mark(top) };
  }
}
