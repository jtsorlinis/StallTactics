// The Endless scoreboard. Three calls:
//   POST /runs    a run has started: returns a signed, dated ticket
//   POST /scores  a run has ended: checks it against its ticket and keeps each name's best
//   GET  /scores  the top of the board
import { RegExpMatcher, englishDataset, englishRecommendedTransformers } from 'obscenity';

const TOP = 50, NAME_MAX = 14;
const PER_ROUND = 600;            // the most one round can score: (100 + 100 for speed) x3 streak
const PACE = 2000;                // the quickest a perfect player can clear a round is about 2800 ms
const LIFE = 12 * 60 * 60 * 1000; // how long a ticket lasts

const rude = new RegExpMatcher({ ...englishDataset.build(), ...englishRecommendedTransformers });
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' };
const json = (body, status = 200) => Response.json(body, { status, headers: { ...CORS, 'cache-control': 'no-store' } });
class Refusal extends Error { constructor(code, status = 400) { super(code); this.status = status; } }

/** A tidy, printable name, or a refusal the game can explain. */
export function cleanName(raw) {
  if (typeof raw !== 'string') throw new Refusal('name');
  const name = raw.normalize('NFKC').replace(/\s+/gu, ' ').trim();
  if (!name || [...name].length > NAME_MAX || !/[\p{L}\p{N}]/u.test(name) || !/^[\p{L}\p{M}\p{N} .,'’!?&_-]+$/u.test(name) || /\p{M}{3}/u.test(name)) throw new Refusal('name');
  const spelled = name.replace(/(?<=(?:^|[^\p{L}\p{N}])[\p{L}\p{N}])[^\p{L}\p{N}]+(?=[\p{L}\p{N}](?:$|[^\p{L}\p{N}]))/gu, ''); // "a s s" is "ass"
  if (rude.hasMatch(name) || rude.hasMatch(spelled)) throw new Refusal('rude');
  return name;
}

// ---------------------------------------------------------------- tickets
const bytes = (s) => new TextEncoder().encode(s), hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const unhex = (s) => new Uint8Array((s.match(/../g) ?? []).map((x) => parseInt(x, 16)));
const keyFor = (env) => { if (!env.TICKET_KEY) throw new Error('TICKET_KEY is not set'); return crypto.subtle.importKey('raw', bytes(env.TICKET_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']); };
export async function makeTicket(env, at = Date.now()) { const body = `${at}.${crypto.randomUUID()}`; return `${body}.${hex(await crypto.subtle.sign('HMAC', await keyFor(env), bytes(body)))}`; }
async function readTicket(env, ticket) {
  const m = /^((\d{13})\.([0-9a-f-]{36}))\.([0-9a-f]{64})$/.exec(ticket ?? '');
  if (!m || !(await crypto.subtle.verify('HMAC', await keyFor(env), unhex(m[4]), bytes(m[1])))) throw new Refusal('run');
  return { at: +m[2], run: m[3] };
}

// ----------------------------------------------------------------- scores
const whole = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
const top = async (env) => (await env.DB.prepare('SELECT id, name, round, score FROM scores ORDER BY round DESC, score DESC, id LIMIT ?').bind(TOP).all()).results;

async function post(env, body) {
  const { round, score, player } = body, name = cleanName(body.name), key = name.toLowerCase();
  if (!whole(round, 1, 5000) || !whole(score, 0, round * PER_ROUND) || !/^[0-9a-f-]{36}$/.test(player ?? '')) throw new Refusal('bad');
  const { at, run } = await readTicket(env, body.ticket), now = Date.now(), took = now - at;
  if (took > LIFE || took < (round - 1) * PACE) throw new Refusal('run');

  const seen = await env.DB.prepare('SELECT player, key FROM scores WHERE run = ?').bind(run).first();
  if (seen && (seen.player !== player || seen.key !== key)) throw new Refusal('posted', 409);
  let best = !!seen; // the same run sent twice, say after a dropped connection
  if (!seen) {
    const done = await env.DB.prepare(`INSERT INTO scores (player, key, name, round, score, run, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
      ON CONFLICT (player, key) DO UPDATE SET name = excluded.name, round = excluded.round, score = excluded.score, run = excluded.run, at = excluded.at
      WHERE (excluded.round, excluded.score) > (scores.round, scores.score)`).bind(player, key, name, round, score, run, now).run();
    best = done.meta.changes > 0;
  }
  const me = await env.DB.prepare('SELECT id, name, round, score FROM scores WHERE player = ? AND key = ?').bind(player, key).first();
  const above = await env.DB.prepare('SELECT count(*) AS n FROM scores WHERE round > ?1 OR (round = ?1 AND score > ?2) OR (round = ?1 AND score = ?2 AND id < ?3)').bind(me.round, me.score, me.id).first('n');
  return { me: { ...me, rank: above + 1 }, best, top: await top(env) };
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url), call = `${request.method} ${pathname}`;
    try {
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
      if (call === 'GET /scores') return json({ top: await top(env) });
      if (call !== 'POST /runs' && call !== 'POST /scores') return json({ error: 'missing' }, 404);
      if (env.LIMIT && !(await env.LIMIT.limit({ key: request.headers.get('cf-connecting-ip') ?? 'local' })).success) throw new Refusal('busy', 429);
      if (call === 'POST /runs') return json({ ticket: await makeTicket(env) });
      const text = await request.text(); let body; try { body = text.length < 2000 ? JSON.parse(text) : null; } catch { /* handled below */ }
      if (!body || typeof body !== 'object') throw new Refusal('bad');
      return json(await post(env, body));
    } catch (e) {
      if (e instanceof Refusal) return json({ error: e.message }, e.status);
      console.error(e); return json({ error: 'broken' }, 500);
    }
  },
};
