# Stall Tactics

Play it: https://jtsorlinis.github.io/StallTactics/

A three.js game about choosing the right urinal. Six washrooms, then Endless, which has an online scoreboard.

```bash
npm install
npm run dev      # http://localhost:5199
npm test         # checks puzzle fairness, character animation and camera framing
npm run build    # one self-contained file, dist/index.html, with the songs and icons beside it
npm run build:portable  # dist-portable/index.html includes all nine songs for play from disk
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

## Sound

The title screen, each washroom, Endless and the losing screen have a song each, generated with Suno. The files are in `public/music/`, and the table at the top of `src/core/audio.js` says which plays where. Endless opens with its own song, then plays the washrooms' songs too: a new one for each carriage, shuffled, with all seven heard before they're shuffled again. A new run carries on from the last one.

Everything else is made up in the browser as the game runs: the effects, and the sound of each room, which sits well under the song and comes through when it stops. On an Android phone some of it can be felt too.

The web build streams the songs from `dist/music/`, and `npm run deploy` publishes the recordings with the page. Opening that page directly from disk plays the synthesised band. The band also takes over if a song fails to load.

For a standalone copy with the recorded songs, run `npm run build:portable` and open `dist-portable/index.html`. For a smaller copy with the band, use `npm run build:offline` and open `dist-offline/index.html`. Both editions save progress locally where the browser allows it and omit the online scoreboard.

## Phones

On a phone the game can be played either way up. Sideways is better, since a row is all width, and the loading screen says so to anyone who holds theirs upright. Upright, the camera stands square to the wall, as close as the row allows, and a finger held on the row brings it closer. Turning the phone while choosing pauses the game, and the room keeps the layout it was built with until the next round. On a phone shapes are simpler and less is drawn, to spare the battery. `src/core/device.js` decides what counts as a phone, `upright()` in `src/game/camera.js` does the framing, and `TIERS` in `src/core/engine.js` has the steps of quality. Battery saver, in Settings, keeps to the lowest of them and to 30 frames a second, on a computer too.

To try a change on a phone on the same network, run `npx vite --host` and open the address it prints.

## Sharing

`public/` also holds the picture shown when somebody links to the game (`share.jpg`), and the icons and manifest for putting it on a phone's home screen. Both pictures are screenshots of the game. `index.html` gives the game's full address for the picture, so change it there if the game moves.

## Licences

The game is built with [three.js](https://threejs.org) (MIT) and [n8ao](https://github.com/N8python/n8ao) (CC0), and set in [Overpass](https://github.com/RedHatOfficial/Overpass) (OFL). `vite.config.js` puts the licences that ask for it into the page, where Settings > Credits shows them.
