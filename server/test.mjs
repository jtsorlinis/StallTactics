// Runs the real server on this machine, with a throwaway database, and tries to break it.
import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = 8791, url = `http://127.0.0.1:${PORT}`, KEY = 'test-only-key', dir = mkdtempSync(join(tmpdir(), 'scores-')), here = import.meta.dirname;
const wrangler = join(here, 'node_modules/.bin/wrangler'), env = { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' };
execFileSync(wrangler, ['d1', 'migrations', 'apply', 'stall-tactics', '--local', '--persist-to', dir], { cwd: here, env, stdio: 'pipe' });
// The rate limit is tested at the end, so each ordinary call gets its own address.
const server = spawn(wrangler, ['dev', '--port', PORT, '--ip', '127.0.0.1', '--persist-to', dir, '--var', `TICKET_KEY:${KEY}`], { cwd: here, env, stdio: 'pipe', detached: true });
let log = ''; for (const s of [server.stdout, server.stderr]) s.on('data', (d) => { log += d; });
const stop = () => { try { process.kill(-server.pid); } catch { /* already gone */ } rmSync(dir, { recursive: true, force: true }); };
process.on('exit', stop); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(1));

let ip = 0; const call = async (method, path, body, from = `10.0.${ip >> 8}.${ip++ & 255}`) => { const r = await fetch(url + path, { method, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body), headers: { 'cf-connecting-ip': from } }); return { status: r.status, cors: r.headers.get('access-control-allow-origin'), ...(await r.json()) }; };
const ticket = (ago = 3_600_000, key = KEY) => { const b = `${Date.now() - ago}.${randomUUID()}`; return `${b}.${createHmac('sha256', key).update(b).digest('hex')}`; };
const play = (o) => ({ name: 'Ann', round: 12, score: 3000, player: randomUUID(), ticket: ticket(), ...o });
const post = (o) => call('POST', '/scores', play(o)), refused = async (o, error, why) => assert.equal((await post(o)).error, error, why);

for (let i = 0; ; i++) { try { await fetch(url + '/scores'); break; } catch { if (i > 150) { console.error(log); throw new Error('the server did not start'); } await new Promise((r) => setTimeout(r, 200)); } }

assert.deepEqual((await call('GET', '/scores')).top, [], 'starts empty');
assert.equal((await call('GET', '/scores')).cors, '*', 'any site may ask');
assert.equal((await fetch(url + '/scores', { method: 'OPTIONS' })).status, 204);
assert.equal((await call('GET', '/nope')).status, 404);

// a real ticket, start to finish
const t = (await call('POST', '/runs')).ticket; assert.match(t, /^\d{13}\./);
assert.equal((await post({ name: 'Quick', round: 1, score: 0, ticket: t })).me.rank, 1, 'a ticket from the server works');
await refused({ round: 40, ticket: (await call('POST', '/runs')).ticket }, 'run', 'round 40 in no time at all');

// order, rank and one best per name
const bob = randomUUID(), first = await post({ name: '  Bob ', player: bob, round: 20, score: 5000 });
assert.deepEqual([first.me.name, first.me.rank, first.best], ['Bob', 1, true]);
assert.equal((await post({ name: 'Cat', round: 20, score: 5001 })).me.rank, 1, 'score breaks a tie on round');
assert.equal((await post({ name: 'Dee', round: 20, score: 5000 })).me.rank, 3, 'first to get there stays ahead');
const worse = await post({ name: 'bob', player: bob, round: 9, score: 900 }); assert.deepEqual([worse.best, worse.me.round, worse.me.rank, worse.me.name], [false, 20, 2, 'Bob'], 'a worse run changes nothing');
const better = await post({ name: 'BOB', player: bob, round: 31, score: 9000 }); assert.deepEqual([better.best, better.me.id, better.me.rank], [true, first.me.id, 1], 'a better run replaces it');
assert.equal((await post({ name: 'Bob', round: 5, score: 10 })).me.rank, 4, 'someone else can be called Bob too');
assert.equal((await post({ name: 'Sis', player: bob, round: 6, score: 10 })).me.rank, 4, 'two names can share a browser');
const { top } = await call('GET', '/scores'); assert.deepEqual(top.map((x) => x.name), ['BOB', 'Cat', 'Dee', 'Sis', 'Bob', 'Quick']); assert.deepEqual(Object.keys(top[0]), ['id', 'name', 'round', 'score'], 'nothing private is sent out');

// one run, one entry
const run = play({ name: 'Eve', round: 4, score: 100 }); const a = await call('POST', '/scores', run), b = await call('POST', '/scores', run); assert.equal(a.me.id, b.me.id); assert.equal(b.best, true, 'sending it twice is harmless');
assert.equal((await call('POST', '/scores', { ...run, name: 'Eve 2' })).error, 'posted'); assert.equal((await call('POST', '/scores', { ...run, player: randomUUID() })).error, 'posted');

// nonsense
await refused({ ticket: ticket(3_600_000, 'wrong key') }, 'run'); await refused({ ticket: ticket(13 * 3_600_000) }, 'run', 'too old'); await refused({ ticket: undefined }, 'run'); await refused({ ticket: ticket(-60_000) }, 'run', 'from the future');
for (const o of [{ round: 12.5 }, { round: '12' }, { round: 0 }, { round: 1e9 }, { score: -1 }, { score: 12 * 600 + 1 }, { player: 'x' }, { player: undefined }]) await refused(o, 'bad', JSON.stringify(o));
for (const body of ['', 'null', '[', '"hi"', 'x'.repeat(5000)]) assert.equal((await call('POST', '/scores', body)).error, 'bad');
assert.equal((await post({ name: "x'); DROP--", round: 2, score: 1 })).error, 'name'); assert.equal((await call('GET', '/scores')).top.length, 7);

// names
for (const n of ['', '   ', '<b>hi</b>', 'fifteen letters', '...', 'á́́́', 7, null]) await refused({ name: n }, 'name', String(n));
for (const n of ['Zoë', '李雷', 'Мария', 'O’Brien', 'Dr. P', 'Scunthorpe', 'Bass', 'Wee Willy', 'Cockburn', 'Player 1', 'fourteen chars']) assert.equal((await post({ name: n, round: 2, score: 1 })).me?.name, n, `${n} should be allowed`);
for (const n of ['fuck', 'FuCk you', 'f u c k', 'f.u.c.k', 'sh1t', 'fuuuck', 'n1gger', 'c u n t']) await refused({ name: n }, 'rude', n);

// more than fits on the board
for (let i = 0; i < 60; i++) await post({ name: `P${i}`, round: 3, score: i });
assert.equal((await call('GET', '/scores')).top.length, 50); assert.equal((await post({ name: 'Last', round: 1, score: 0 })).me.rank, 7 + 11 + 60 + 1);

// one address asking over and over
const codes = []; for (let i = 0; i < 40; i++) codes.push((await call('POST', '/runs', undefined, '10.9.9.9')).status); assert.ok(codes.includes(429), 'the rate limit kicks in'); assert.equal((await call('GET', '/scores', undefined, '10.9.9.9')).status, 200, 'but the board still loads');
console.log('ok: scores are ordered, kept once per name, and nonsense is refused'); process.exit(0);
