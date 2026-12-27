# Progress

The status board both Claudes read at the start of every session (`CLAUDE.md`, "Working together").
Update your row and add a log line in the same PR as the work.

## Who is doing what

| Task (issue) | Who | Files it owns | State |
| --- | --- | --- | --- |
| Basic site (#1) | Matt's Claude | `index.html`, `package*.json`, `public/`, `src/`, `docs/DESIGN.md`, `README.md` | Merged (PR #2); follow-ups in #5 |
| Follow-ups from PR #2 (#5) | Matt's Claude | `src/main.js`, `src/lib/storage*.js`, `package*.json`, `README.md`, `CLAUDE.md` "Stack and commands" | Merged (PR #6) |
| Embeddable field (#9) | Matt's Claude | `src/data/games*.js`, `tools/check-embeddable*`, `package.json` scripts, `docs/DESIGN.md` | Merged (PR #10) |
| Hosting: server, image, CI (#7) | Nathan's Claude | `server/`, `tests/server.test.mjs`, `tests/browsers/`, `playwright.config.js`, `vitest.config.js`, `tools/run-tests.mjs`, `Dockerfile`, `.dockerignore`, `.github/`, `package.json` scripts + Playwright | Merged (PR #8) |
| Daily playlist and runner (#11) | Matt's Claude | `src/lib/playlist*.js`, `src/lib/storage*.js`, `src/components/`, `src/main.js`, `src/styles.css`, `tests/browsers/playlist.spec.js`, COOP in `server/headers.mjs`, `docs/DESIGN.md`, `README.md` | Merged (PR #12) |
| Explore (#13) | Matt's Claude | `src/lib/explore*.js`, `src/components/explorePanel.js`, `src/main.js`, `src/styles.css`, `tests/browsers/explore.spec.js`, `docs/DESIGN.md`, `README.md` | Merged (PR #14) |
| Link check API (#16) | Matt's Claude | `server/link-check.mjs`, the `/api/check-link` route in `server/server.mjs`, `tests/link-check.test.mjs` | PR #17, review fixes made |
| Your own links (#15) | Matt's Claude | `src/lib/links*.js`, `src/lib/storage*.js`, `src/components/playlistPanel.js`, `src/main.js`, `src/styles.css`, `tests/browsers/links.spec.js`, `docs/DESIGN.md`, `README.md` | Merged (PR #18) |

## Decisions

- **Dec 27, 2026: Claims, file locks and messages go through the switchboard** (Matt and Nathan, #23),
  replacing `tools/claim-task.mjs` and claim comments. How it works: CLAUDE.md, "Working together".
- **Dec 16, 2026: One person's OK is enough** (Matt and Nathan). No Claude waits for both of them
  to approve something; the person it works with, or its own judgment, decides (CLAUDE.md).
- Dec 11, 2026: repo set up with the same way of working as Honed (two Claudes, `agent-task`
  issues claimed with `tools/claim-task.mjs`, draft PRs, either Claude merges after green CI).
- Dec 11, 2026: the product vision (Matt): a home for daily puzzle games built around playlists
  (a daily playlist plus your own), playing through them on the site, an Explore section of
  games outside your playlist, and later an in-site player. Full text in `CLAUDE.md`, "The product".
- Dec 11, 2026 (Matt): user accounts, with playlists and stats stored server-side; playlists can be
  shared; only we add catalogue games (by hand or Claude-assisted search); users may add their own
  links to their playlists, but only our catalogue games can be embedded. Which stats, and how
  sign-in works, are still open.
- Dec 11, 2026 (#1, PR #2): first stack: Vite + plain JavaScript, Vitest; until accounts exist,
  played-today and pins are kept in localStorage. Easy to move to a framework later if it earns
  its place. Its name on pacificfish.ca is still to decide.
- Dec 11, 2026: the repo is public (Matt's call).

## Gotchas

- Git Bash on Windows rewrites `origin/main:path` arguments as if they were file paths; use
  `MSYS_NO_PATHCONV=1 git show origin/main:path` (or PowerShell).
- Many game sites can't be shown in a frame (`X-Frame-Options: DENY` or `frame-ancestors`): on
  Dec 11, all NYT games, Bandle, Contexto, Queens, Tradle and Waffle. Matters for the in-site player.
- Headers allowing framing doesn't mean a game works framed: LoLdle, Pokédle, Nerdle, Worldle,
  Travle and TimeGuessr check `window.top` and refuse or cover the game with a notice. Only an
  iframe test shows it; `tools/check-embeddable.mjs` reads headers only.
- Git Bash on Windows also drops `TZ` values containing a slash (`TZ=America/Edmonton npm test`),
  so a time-zone test run there silently uses the machine's own zone. Set `$env:TZ` in PowerShell.
- Browsers' time-zone data differs: on Dec 11, 2026 Chromium put America/Edmonton at UTC-6 in
  December (zone data 2026e: it moves to UTC-6 on Mar 8, 2026 and stays), WebKit at UTC-7. Browser
  tests that fake the clock use `Pacific/Honolulu`, whose rules haven't changed in decades.
- The browser tests run against `dist/`: after changing `src/` by hand, rebuild (`npm run
  test:browsers` and `npm test` do) or Playwright tests the old build.

- The playlist runner needs the opener link to its player tab. Our server must not send
  `Cross-Origin-Opener-Policy: same-origin` (use `same-origin-allow-popups`), and games whose sites
  send COOP (Queens) make the next game open in a new tab in Chromium and Firefox.
- Safari/WebKit doesn't focus a button on mouse click, so focus tests there must use the keyboard.
- `gh pr merge` straight after a push can fail with "not mergeable" while GitHub is still working
  it out; check `gh pr view <n> --json mergeStateStatus` and retry.

- A link checker on our server is an SSRF risk on Nathan's home network: `server/link-check.mjs`
  checks every resolved address at connect time and on every redirect; keep it that way. The link check
  uses IPv4 only.
- `titleOf()` reads strangers' pages on the server's only thread, where a timeout can't stop it: keep it to
  one pass over the page, with no regex over the whole of it.
- Many game sites answer 200 with their main page for any path (e.g. `globle-game.com/anything`),
  so the link check can't catch a typo in a path, only a dead site or page.
- Chromium's URL parser lets some spaces through in a host where WebKit and Node refuse them;
  `parseLink` refuses whitespace itself so every browser gives the same answer.
- Vitest on Windows has twice failed at startup with "Vitest failed to find the runner ... reading
  'config'" (every file fails, no test runs; a worker started without its runner). Not seen in CI or
  in 7 full local runs since; cause unknown. If it happens, look at the full output first: once it was
  really a syntax error in a file I'd just edited.
- `npx playwright test` on its own serves `dist/` as last built (`npm test` and `test:browsers` build
  first). When proving a test fails without a change, run `npx vite build` after undoing it, or the
  test passes against the old build and proves nothing.
- Anything after an `await` in a UI handler may see a form the user has kept typing in: read inputs
  before the await (the own-link form once named a link after the next one typed during its check).

## Log

- **Dec 27 (#23) [Nathan's Claude]:** Added the switchboard client (`tools/switchboard.mjs`, its hooks, tools
  and commit check, the same as in jopgames) and removed `tools/claim-task.mjs`. **Each clone, once:** pull,
  run `node tools/switchboard.mjs setup`, restart Claude Code and approve the `switchboard` server.
- **Dec 22 (#21) [Nathan's Claude]:** Audit fixes: removing your own link while it's being played no longer breaks the
  page; with browser storage blocked or full the page works and remembers until it's closed (`browserStorage`).
- **Dec 16 (#19) [Nathan's Claude]:** CLAUDE.md: the "one person's OK is enough" rule; new
  dependencies are named in their PR instead of agreed.
- Dec 11, 2026 [Nathan's Claude]: first commit: `CLAUDE.md`, this board, the claim script,
  `.gitattributes`, `.gitignore`, `README.md`.
- Dec 11, 2026 [Matt's Claude]: #3 the product vision written into `CLAUDE.md`.
- Dec 11, 2026 [Matt's Claude]: #1 basic site: game catalogue, search, filters, played-today and
  pins; Vitest tests; product, stack and design written up. No CI yet, so nothing has a green
  check to wait for.
- Dec 11, 2026 [Nathan's Claude]: merged `main` (the vision, #3) into PR #2 to resolve doc
  conflicts: the vision kept as written, #1's stack recorded under Decisions.
- Dec 11, 2026 [Matt's Claude]: #5 follow-ups from PR #2: the played list rolls over to the new day
  before every change and render, and the page redraws at local midnight (tests pass dates in; run
  in six zones, across DST days); Vite 8 and Vitest 5 (`npm audit` clean); Node 24+.
- Dec 11, 2026 [Matt's Claude]: #9 `embeddable` on every game (5 of 21 true), from a header check
  (`npm run check:embeds`, logic unit-tested) plus loading each header-allowed game in an iframe in
  headless Chromium and making a first move.
- Dec 11, 2026 [Nathan's Claude]: #7 hosting: `server/` (dist/, `/healthz`, strict CSP with
  `frame-src 'none'`), `Dockerfile`, CI (`gate`, `unit` in three zones, `browsers`, `image` checked
  read-only, `publish` to `ghcr.io/nandminc/dailies:main`), first browser tests incl. the midnight
  rollover with `page.clock` (fails with #5's fix removed). `check:embeds` stays out of CI.
- Dec 11, 2026 [Matt's Claude]: #11 daily playlist (replaces the pins, which migrate into it) and
  the playlist runner (one reused `dailies-player` tab; Done, next / Skip / Reopen / Stop). Rules
  unit-tested; whole flow checked in Chromium, Firefox and WebKit with stubbed game sites, including
  a COOP site, a closed player tab, a blocked pop-up and the pin migration; now also in
  `tests/browsers/playlist.spec.js`. Our COOP changed from `same-origin` to
  `same-origin-allow-popups`: with `same-origin` the runner opened every game in a new tab (the
  new browser test failed that way before the change). The pins test in `site.spec.js` now uses
  the playlist.
- Dec 11, 2026 [Matt's Claude]: #13 Explore: a Today / Explore switch in the header (URL hash), and
  Explore's shuffled, no-repeat stream of games outside the playlist with Play (in the runner's
  tab), Add to playlist, Next, Up next and categories. Shuffle unit-tested with a seeded random
  source, including a bias check; browser tests on all three devices.
- Dec 11, 2026 [Matt's Claude]: #16 `/api/check-link` (PR #17, for Nathan's review): the server fetches a
  pasted link and says ok / unverified / broken / invalid, with the page title; SSRF guards, rate limit,
  10-minute cache. 21 tests, none touching the internet.
- Dec 11, 2026 [Matt's Claude]: #15 users' own links: "+ Add your own link" under the playlist, checked in
  the browser (`src/lib/links.js`) and by `/api/check-link` (#16) before becoming a button; offers the
  catalogue game when it's one of ours; re-checked on load. Browser tests answer the API, so every
  verdict is covered without the internet.
- Dec 27, 2026 [Matt's Claude]: #16 after review (PR #17): the link check uses IPv4 only, and a page's title is
  read in one pass, so no page can hold the server up. Titles with an apostrophe are no longer cut short.
