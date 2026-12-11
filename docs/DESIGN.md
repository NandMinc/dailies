# Design

What Dailies is and how it's built. `CLAUDE.md` has the short version; this is the longer one.

## What it does now (first version, #1)

- One page listing daily puzzle games as cards: name, category, one-line description, a **Play**
  link (opens the game in a new tab) and a **Mark done** button.
- Search (matches name, description, category and tags) and one filter button per category that
  has games.
- "Played today": pressing Play or Mark done marks a game played. A bar shows how many of all games
  are done. The list clears at local midnight: every change and redraw first rolls the state over
  to the current day (`rollOver` in `src/lib/storage.js`), a timer redraws the page just after
  midnight, and the page reloads its state whenever the tab becomes visible again.
- Pinned games (★) sort to the top and stay pinned across days.
- Light and dark themes follow the system setting.

## How it's built

- **Data, not code, for the catalogue.** `src/data/games.js` exports `CATEGORIES` and `GAMES`.
  Each game: `id` (url-safe slug, also the storage key), `name`, `url` (https), `category` (a key
  of `CATEGORIES`), `description`, optional `tags` for search. `src/data/games.test.js` checks
  these rules.
- **Rendering:** `src/main.js` builds the page shell once and re-renders the card grid and progress
  bar on every change; one delegated click listener handles all card buttons. Cards are HTML
  strings from `src/components/gameCard.js`, with every value escaped (`src/lib/html.js`).
- **State:** `src/lib/storage.js` keeps `{ favorites: [ids], played: { date: 'YYYY-MM-DD', ids } }`
  in localStorage under `dailies:v1`. Storage and "today" can be passed in, so tests don't depend
  on the clock, the time zone or a browser.
- **Styling:** `src/styles.css`; colours, radius, spacing and font are CSS variables at the top so
  a retheme starts there. No inline styles or scripts (the CSP rule in `CLAUDE.md`).

## Open questions

- The look: colours, type, card design, maybe per-game icons (they'd have to be bundled, not
  hot-linked).
- Which games to include, and whether people can hide games they don't play.
- Whether to record results (scores, streaks), and whether that ever leaves the browser.
- Hosting pieces: CI, the container image, `/healthz` (see "Hosting" in `CLAUDE.md`).
