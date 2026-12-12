# Design

What Dailies is and how it's built. `CLAUDE.md` has the short version; this is the longer one.

## What it does now

- One page listing daily puzzle games as cards: name, category, one-line description, a **Play**
  link (opens the game in a new tab) and a **Mark done** button.
- Search (matches name, description, category and tags) and one filter button per category that
  has games.
- "Played today": pressing Play or Mark done marks a game played. A bar shows how many of all games
  are done. The list clears at local midnight: every change and redraw first rolls the state over
  to the current day (`rollOver` in `src/lib/storage.js`), a timer redraws the page just after
  midnight, and the page reloads its state whenever the tab becomes visible again.
- **Two views**, switched in the header and kept in the URL hash so links and back/forward work:
  **Today** (`#today` or no hash: the playlist and every game) and **Explore** (`#explore`).
  More views (other playlists, a shared playlist) can follow the same pattern.
- **Explore** (#13): one game at a time from a shuffle of every catalogue game not in your
  playlist, with **Play** (in the same `dailies-player` tab the runner uses; counts as played),
  **+ Add to playlist** and **Next game**, plus a short "Up next" list you can skip ahead in and
  category chips. No repeats within a run; games added to the playlist mid-run drop out of what's
  coming; at the end, "Shuffle again". The run lives in the page only, like the runner's. Rules in
  `src/lib/explore.js` (`shuffle` takes the random source, so tests use a seeded one).
- **Your own links** (#15): "+ Add your own link" under the playlist: paste a link, optionally name
  it, "Check and add". Before it becomes a button:
  1. In the browser (`parseLink` in `src/lib/links.js`): a web address at all (`example.com`
     becomes `https://example.com/`), http(s) only (no `javascript:`, `data:`, `file:`), no
     user:password, no ports, no number addresses or local-network names (`localhost`, `.local`,
     `.lan`, ...), a real-looking top-level domain, no spaces.
  2. If it's one of our catalogue games (same site, path under the game's), offer that game instead.
  3. No duplicates.
  4. Our server fetches it (`GET /api/check-link`, #16, `server/link-check.mjs`): `ok` (it loads; its
     title names it if no name was typed) and `unverified` (the site exists but turned the check away)
     are added; `broken` and `invalid` are not, and the reason is shown. Where the server has no
     such endpoint (the dev server, or before #16 is deployed) the browser's checks decide and the
     note says it wasn't tested; if the check fails (no connection, rate limit), nothing is added.
  Links live in the daily playlist like games ("Your link · site"), play in the runner, and ✕
  deletes them. Stored as `links: [{ id, name, url }]`; `id` is a hash of the URL. Every stored
  link is re-checked on load, so storage edited by hand can't make a `javascript:` button. Links are
  never in the catalogue, Explore or a frame. Limit: many sites answer any path with their main
  page, so a typo in a path can't be caught, only a dead site or page.
- **Daily playlist** (#11): "+ Playlist" on any card adds it; the panel at the top lists the
  playlist in order with today's status, with ↑ ↓ to reorder and ✕ to remove. It replaced the ★
  pins; saved pins become the playlist on first load.
- **Playlist runner** (#11): "Play my playlist" (or "Continue") opens the first game not yet done
  in a tab named `dailies-player`, and shows a "now playing" bar at the bottom of Dailies:
  **Done, next** marks the game played and sends the same tab to the next one; **Skip** moves on
  without marking it (skipped games come round again after the rest); **Reopen** opens the current
  game again (e.g. if its tab was closed); **Stop** ends the run. When every game is done, the bar
  says so. The rule for "next" is `nextGame` in `src/lib/playlist.js`: after the game being left,
  wrapping round, unplayed and unskipped first.
- Light and dark themes follow the system setting.

## How it's built

- **Data, not code, for the catalogue.** `src/data/games.js` exports `CATEGORIES` and `GAMES`.
  Each game: `id` (url-safe slug, also the storage key), `name`, `url` (https), `category` (a key
  of `CATEGORIES`), `description`, optional `tags` for search, and `embeddable` (#9).
  `src/data/games.test.js` checks these rules.
- **`embeddable`** says whether the game works inside a frame on our site, for the in-site player
  (`CLAUDE.md`, "The product"); `false` means it opens in a new tab. Setting it takes two checks:
  `npm run check:embeds [id ...]` reads the site's `X-Frame-Options` and CSP `frame-ancestors`
  (`tools/check-embeddable.mjs`; exits 1 if a game marked `true` is blocked, or has no field),
  and then loading the game in an iframe on another origin and making a move, because some sites
  allow framing in their headers but detect the frame in script and refuse. Re-run the header
  check now and then: sites change. Users' own links are never embedded.
- **Rendering:** `src/main.js` builds the page shell once and re-renders the card grid and progress
  bar on every change; one delegated click listener handles all card buttons. Cards are HTML
  strings from `src/components/gameCard.js`, with every value escaped (`src/lib/html.js`).
- **State:** `src/lib/storage.js` keeps `{ playlist: [ids], links: [{ id, name, url }], played: { date: 'YYYY-MM-DD', ids } }`
  in localStorage under `dailies:v1`. Storage and "today" can be passed in, so tests don't depend
  on the clock, the time zone or a browser.
- **One reused tab, and its limits.** The runner calls `window.open(url, 'dailies-player')` from the
  click itself (so pop-up blockers allow it); reusing the name sends the same tab to each game. It
  keeps the opener link on purpose (no `noopener`), because a tab opened with `noopener` can't be
  found by name again. Where the link breaks, the next game opens in a fresh tab instead:
  - if the player tab was closed;
  - after a game whose site sends `Cross-Origin-Opener-Policy` (LinkedIn's Queens sends
    `same-origin-allow-popups`): Chromium and Firefox then open the next game in a new tab;
    WebKit kept reusing the tab in testing;
  - **if our own site sent COOP `same-origin`**, every game would open a new tab, so
    `server/headers.mjs` sends `same-origin-allow-popups`; `tests/browsers/playlist.spec.js` fails
    if that changes.
  If the browser blocks the pop-up, the bar says so and offers an "Open <game>" link.
  The runner's position (current game, skips) lives only in the page; reloading ends the run but
  keeps today's progress, and "Continue" picks up at the next game not done.
- **Styling:** `src/styles.css`; colours, radius, spacing and font are CSS variables at the top so
  a retheme starts there. No inline styles or scripts (the CSP rule in `CLAUDE.md`).

## Open questions

- The look: colours, type, card design, maybe per-game icons (they'd have to be bundled, not
  hot-linked).
- Which games to include, and whether people can hide games they don't play.
- Which stats to keep (they'll live server-side, with accounts).
- Is the in-site player worth it, with 5 of 21 games playable in a frame? See #9 / PR #10.
- Hosting pieces: CI, the container image, `/healthz` (see "Hosting" in `CLAUDE.md`).
