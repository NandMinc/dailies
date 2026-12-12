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
src/components/gameCard.js  markup for one game card
src/lib/storage.js          played-today and pinned games, saved in localStorage
src/lib/html.js             HTML escaping helper
src/**/*.test.js            Vitest unit tests, next to the code they test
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
}
```

A new category goes in `CATEGORIES` in the same file. Its filter button appears once at least one game uses it.

## How progress works

- Opening a game with **Play**, or pressing **Mark done**, marks it played for today.
- The played list clears at local midnight. Pinned (★) games stay at the top until unpinned.
- Everything is stored in the browser's localStorage under `dailies:v1`. There's no account or server.
