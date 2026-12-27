# Dailies

All your daily puzzle games (Wordle, Connections and the rest) in one place, with a tracker for
what you've played today. A website by Matt and Nathan, hosted on pacificfish.ca. Work happens
through `agent-task` issues and pull requests: see `CLAUDE.md` for how, and `docs/PROGRESS.md` for
where things stand.

## Run it

Requires Node 24 or later.

```sh
npm install
npx playwright install chromium webkit   # once, for the browser tests
npm run dev       # local dev server with hot reload
npm test          # unit and browser tests (before every PR)
npm run build     # production build into dist/
npm run serve     # serve it with the real server and headers on http://127.0.0.1:4173
```

## Layout

```
index.html                  page shell
src/main.js                 renders the page and handles search, filters and clicks
src/data/games.js           the list of games and categories  ← most edits happen here
src/components/             markup: game card, playlist panel, runner bar, Explore
src/lib/storage.js          the playlist and played-today, saved in localStorage
src/lib/playlist.js         the playlist runner's "what's next" rule
src/lib/explore.js          Explore's shuffle and "what's next"
src/lib/links.js            checks for users' own links
src/lib/html.js             HTML escaping helper
src/**/*.test.js            Vitest unit tests, next to the code they test
tools/                      switchboard.mjs (file locks and messages), check-embeddable.mjs (+ its test), run-tests.mjs
server/                     production server: serves dist/, /healthz, security headers
tests/server.test.mjs       the server's tests
tests/browsers/             Playwright tests (desktop, Android, iPhone) against the built site
Dockerfile                  the image the home server runs (ghcr.io/nandminc/dailies)
.github/workflows/          CI: tests every PR, publishes the image from main
src/styles.css              styles; theme colours are CSS variables at the top
public/                     static files served as-is (favicon)
```

## Adding a game

Add an entry to `GAMES` in [src/data/games.js](src/data/games.js):

```js
{
  id: 'my-game',            // unique slug; don't rename once live (saved progress uses it)
  name: 'My Game',
  url: 'https://example.com',
  category: 'word',         // a key from CATEGORIES
  description: 'One short line.',
  tags: ['optional', 'search', 'terms'],
  embeddable: false,        // true only after checking it plays in a frame: see docs/DESIGN.md
}
```

A new category goes in `CATEGORIES` in the same file. Its filter button appears once at least one game uses it.

## How it works

- **+ Playlist** on a card adds it to your daily playlist; reorder or remove it in the panel at the top.
- **Play my playlist** opens your first game in a player tab and shows a "now playing" bar in Dailies.
  **Done, next** marks it done and sends the same tab to the next game.
- **Explore** (in the header) shows games outside your playlist one at a time, in a random order:
  play one, add it to your playlist, or go on to the next.
- **+ Add your own link** (under the playlist): paste any game's link, optionally name it. It's added
  only once it's checked to really load.
- Opening a game with **Play**, or pressing **Mark done**, also marks it played for today.
- The played list clears at local midnight.
- Everything is stored in the browser's localStorage under `dailies:v1`. There's no account or server.
