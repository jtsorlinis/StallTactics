# Stall Tactics

Play it: https://jtsorlinis.github.io/StallTactics/

A three.js game about choosing the right urinal. Six washrooms, then Endless, which has an online scoreboard.

```bash
npm install
npm run dev      # http://localhost:5199
npm test         # checks every puzzle has one fair answer
npm run build    # one self-contained file: dist/index.html
npm run deploy   # tests, builds and publishes to the gh-pages branch
```

## Scoreboard

The game is a static page. Scores live in a small Cloudflare Worker with a D1 database, in `server/`. The game finds it through `VITE_SCORES_URL`, set in `.env.production`. `npm run build:offline` makes a version without a scoreboard in `dist-offline/`.

```bash
cd server && npm install
echo 'TICKET_KEY=anything-for-local-use' > .dev.vars
npm run dev      # http://127.0.0.1:8787, which `npm run dev` in the main folder already points to
npm test
```

### Changing the server

Run `npm run deploy` in `server/`, after `npx wrangler login`.

To set up a separate copy: `npx wrangler d1 create stall-tactics`, put the `database_id` it prints into `wrangler.jsonc`, run `npm run deploy`, then `openssl rand -hex 32 | npx wrangler secret put TICKET_KEY`, and put the new address in `.env.production`.

### Looking after the board

Remove an entry:

```bash
cd server
npx wrangler d1 execute stall-tactics --remote --command "DELETE FROM scores WHERE name = 'Name Here'"
```

The server gives each run a signed, dated ticket and refuses scores that are impossible, too quick, or already posted. That stops casual cheating, not a determined one: the game runs in the player's browser, so a patient person can still fake a believable score.

## Music

The title screen, each washroom, Endless and the losing screen have a song each, generated with Suno. The files are in `public/music/`, and the table at the top of `src/core/audio.js` says which plays where.

The songs are streamed, not built into the page. A build puts them in `dist/music/`, and `npm run deploy` publishes them with it. `dist/index.html` still works on its own: opened from disk, or built with `npm run build:offline`, the game plays its synthesised band instead, as it does for any song that fails to load.
