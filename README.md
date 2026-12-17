# Stall Tactics

A three.js game about choosing the right urinal. Six washrooms, then Endless, which has an online scoreboard.

```bash
npm install
npm run dev      # http://localhost:5199
npm test         # checks every puzzle has one fair answer
npm run build    # one self-contained file: dist/index.html
```

## Scoreboard

The game is a static page. Scores live in a small Cloudflare Worker with a D1 database, in `server/`. The game finds it through `VITE_SCORES_URL` at build time; a build without it simply has no scoreboard.

```bash
cd server && npm install
echo 'TICKET_KEY=anything-for-local-use' > .dev.vars
npm run dev      # http://127.0.0.1:8787, which `npm run dev` in the main folder already points to
npm test
```

### Going live

In `server/`:

1. `npx wrangler login`
2. `npx wrangler d1 create stall-tactics`, then put the `database_id` it prints into `wrangler.jsonc`
3. `npm run deploy`, which prints the server's address
4. `openssl rand -hex 32 | npx wrangler secret put TICKET_KEY`

On GitHub: set Settings > Pages > Source to "GitHub Actions", and add a repository variable `SCORES_URL` with the server's address. Every push to `master` then publishes the game.

### Looking after the board

Remove an entry:

```bash
npx wrangler d1 execute stall-tactics --remote --command "DELETE FROM scores WHERE name = 'Name Here'"
```

The server gives each run a signed, dated ticket and refuses scores that are impossible, too quick, or already posted. That stops casual cheating, not a determined one: the game runs in the player's browser, so a patient person can still fake a believable score.
