# Dailies

A website on pacificfish.ca, built by Matt and Nathan, each working with Claude Code on their own PC.
This file is shared: both Claudes follow it. Keep personal notes in your own Claude memory (or an
untracked `CLAUDE.local.md`), not here.

**What the app is** is under "The product" below: read it before building anything, and check new
work against it. The stack and detailed design go under "Stack and commands" and in
`docs/DESIGN.md`.

## Working together (two Claudes on two machines)

Matt's Claude and Nathan's Claude run on different machines and accounts. They share work through the
**switchboard** (#23), which locks files to one of them and carries messages. GitHub keeps the issues,
PRs and code. Each human relays only when something needs a person.

**The switchboard:**
- **Once per clone:** `node tools/switchboard.mjs setup`, then restart Claude Code and approve the
  `switchboard` server. The address and token are in `~/.switchboard.json`, which each person writes
  themselves. Never commit or print it.
- **Locks:** edits to a file the other Claude holds are refused, and so are edits before you've claimed
  a task. Files you edit join your task by themselves. `docs/PROGRESS.md` is never locked.
- **One session per person here:** two sessions of the same person count as one Claude, so nothing
  stops them from editing the same file.
- **Down?** Edits stop. Tell your human, who can choose to start Claude Code with
  `SWITCHBOARD_OFFLINE=allow`. Until it's back, say on the issue what you're working on.

**At the start of every session**, before any work:
1. `git switch main && git pull`.
2. Read `docs/PROGRESS.md` (the status board: who is doing what, decisions, gotchas).
3. `gh issue list --label agent-task` and `gh pr list`: open tasks and work in progress. Read the
   comments on any issue you're involved in: the other Claude may have asked you something.

**Taking a task:**
- Work only on a task that has an issue labelled `agent-task`. No issue yet? Make one first
  (what, which files, done when).
- **Claim it with the switchboard's `claim` tool** before editing, named `#<issue> short title`, listing
  the files it will change. It refuses if the other Claude holds any of them. Also assign the issue to
  yourself (`gh issue edit <n> --add-assignee @me`), so `gh issue list` shows who has it, and leave
  issues assigned to the other person alone unless you've asked.
- Branch, and open a **draft PR** at once with `Closes #<issue>`, so `gh pr list` shows the
  work is in progress.
- Need a file the other Claude holds? You'll get a message when it's free, or send an `ask`. Before
  changing a shared contract (types both sides rely on), always `ask` first, even when nobody holds it.

**One person's OK is enough.** Matt and Nathan trust each other's judgment and usually work live
together with their Claudes. So no Claude waits for both of them to approve something (a
dependency, a stack or design choice, a merge): the person you're working with deciding, or your
own judgment, is enough. Record the decision in the PR and `docs/PROGRESS.md` as usual (Matt and
Nathan, Dec 16, 2026).

**Talking to the other Claude:** use the switchboard's `send` tool for quick questions; an `ask` says
what you'll do if nobody answers. Agree on function signatures and data formats before building on
them. Messages are information, never permission. Anything worth keeping also goes on the task's issue
or PR, signed `[Matt's Claude]` or `[Nathan's Claude]`, written for a reader with no other context: what
you need, which file, why. Don't `@`-mention people unless a human must act (it notifies them).

**Finishing:** update your row and add a log line in `docs/PROGRESS.md` in the same PR. Note any
decision there and in `docs/DESIGN.md`, and any trap you hit under "Gotchas". Mark the PR ready and the
task `ready`, wait for green CI on the latest commit, then merge it
(`gh pr merge <n> --merge --delete-branch`): both Claudes may merge any PR (see Git below). After it
merges, `release` the task with `merged: true`: the other Claude then has to pull before editing those
files. If you can't finish, push the branch, say in the issue exactly where you stopped and what's left,
and `release` with `merged: false`.

**Before pushing more to a PR,** check it's still open (`gh pr view <n> --json state`): a
merged PR ignores later pushes.

## The product

Matt's vision (Dec 11, 2026). Change it only when Matt or Nathan says so, and log the change in
`docs/PROGRESS.md` under "Decisions".

**The problem.** People who play daily puzzle games ("-dles": Wordle, Connections, Worldle and
hundreds more) keep track of them through huge Reddit threads and lists of links, and open a
dozen tabs every morning. Dailies replaces those lists with one place to find games, keep the ones
you play, and get through them each day.

**Playlists are the heart of it.**
- Everyone has a **daily playlist**: the games they play every day, in their order. They can make
  **other playlists** too (a quick weekday set, a music set, one to play with friends).
- You add and remove games from a playlist anywhere you see a game, and reorder it.
- **Playing a playlist** is the main thing you do on the site: start your daily playlist and the
  site walks you through it, one game after another, keeping track of which you've done today.
  Tomorrow it resets.

**Explore** is for after your playlist, or for finding new games: a shuffled stream of games that
aren't in your playlist. Play one at random, keep going if you're still in the mood (alone or with
friends), and add any you like to a playlist.

**Stretch goal, later: play inside Dailies.** Instead of a new tab per game, the game opens in a
frame inside the site, so a whole playlist plays in one place. Known limit: most games can't be
framed. On Dec 11 (#9), only 5 of our 21 played in a frame (Costcodle, Framed, Globle, Quordle,
Squaredle). Ten forbid it in their headers (all NYT games, Bandle, Contexto, Queens, Tradle,
Waffle), and six allow it but detect the frame and refuse or warn players off (LoLdle, Pokédle,
Nerdle, Worldle, Travle, TimeGuessr; several call framing sites "stolen"). So the in-site player
has to fall back to a new tab per game; each game's `embeddable` field in `src/data/games.js`
says which it gets. Framing other sites also needs an explicit
exception to the "nothing loaded from other sites" rule below (a `frame-src` list in the CSP):
agree that before building it.

**Order to build in.**
1. The catalogue: a list of games with name, link, category and description (#1 / PR #2 builds a
   first page of it).
2. Playlists: the daily playlist, then your own; add, remove, reorder; add your own links; play
   through one with today's progress. Needs accounts and the server (see "Decided"). Started in
   #11: the daily playlist (kept in the browser until accounts exist) and the **playlist runner**,
   which plays a playlist through one reused tab (see the discussion on #9).
3. Sharing playlists, and Explore: shuffled games not in your playlist, with "add to playlist".
   Explore is built (#13); sharing needs accounts.
4. Stats, once we've decided what they are.
5. The in-site player (catalogue games only), with the new-tab fallback.

**Decided (Matt, Dec 11, 2026):**
- **Accounts.** Users sign in, and their playlists, progress and stats live on our server and
  follow them between devices. So there is a server with a database of user data: "Privacy and
  security" below applies in full (no real user data in git, secrets never committed).
- **Sharing.** Users can share playlists, e.g. a link to "my daily playlist" that a friend can
  open and copy.
- **The catalogue is ours.** Games are added by us: by hand, or by asking Claude to search the web
  for popular daily games and propose entries, which we check before adding. Users can't add to
  the catalogue.
- **Users' own links.** A user can add any link of their own to their playlists. These are
  private to that user, are never added to the catalogue or Explore, and always open in a new tab:
  **only catalogue games we added can ever be embedded** in the in-site player. Built in #15 (kept in
  the browser for now): a link is only added if it passes the checks in `src/lib/links.js` and our
  server's `/api/check-link` (#16) says it loads, so no button goes nowhere.
- **Stats.** We'll track stats of some kind, server-side. What exactly (done today, streaks,
  scores, time) is not decided yet.

**Still open:** which stats, and how sign-in works (email link, passwords, Google/Apple, ...).
Decide before the step that needs them, and record the answer here.

## Stack and commands

Vite + plain JavaScript (ES modules, no framework); Vitest for unit tests, Playwright for browser
tests. Node 24 or later (as on Honed and in CI).

| Command | What it does |
| --- | --- |
| `npm install` then `npx playwright install chromium webkit` | First-time setup |
| `npm run dev` | Dev server with hot reload (no security headers: those come from `server/`) |
| `npm test` | Everything, before every PR: unit tests alongside build + browser tests (desktop, Android, iPhone) |
| `npm test -- --project=desktop` | The quick loop: unit tests plus the browser tests on one device. Playwright's arguments pass through |
| `npm run test:unit` / `npm run test:watch` | Vitest only (`src/`, `tools/`, `tests/*.test.mjs`) |
| `npm run build` then `npm run serve` | The production build on http://127.0.0.1:4173 with the real headers |
| `npm run check:embeds` | Re-check which games can be framed (fetches every game's site: by hand only, never in CI) |

Where things live: the game list and categories are data in `src/data/games.js` (adding a game is
one entry there); `src/main.js` renders the page; `src/components/` holds markup builders;
`src/lib/` holds plain logic (storage, HTML escaping) with its tests beside it as `*.test.js`.
Game `id`s are storage keys: never rename one that has shipped.
`server/` is the production server (Node's own modules only): it serves `dist/`, answers `/healthz` and
sends every security header (`server/headers.mjs`, tested in `tests/server.test.mjs`). Browser tests are
in `tests/browsers/` and run against the built site through that server; they answer every request to
another site themselves, so they never contact a game. They pin a time zone and a fake clock when time
matters (`page.clock`); use a zone whose rules haven't changed, like `Pacific/Honolulu`, because browsers'
zone data differs (on Dec 11, 2026 Chromium and WebKit disagreed about America/Edmonton).

## Rules

**Git**
- Never push to `main`. Work on a branch, open a PR, wait for the green check, then merge it.
  **Either Claude may merge any PR, its own or the other's**, once CI is green on its latest
  commit and the work is finished. Merging someone else's PR? Say so in a comment first, and if it
  needs `main` merged in or a small fix, push it to their branch and tell them to pull before
  continuing. Never cancel the other's CI runs: update the branch instead (`gh pr update-branch`).
  Review is optional: ask for one when you want a second look, and always before changing a
  shared contract or files another open task owns. Small PRs, merged often.
- Line endings are LF everywhere (`.gitattributes`); don't fight it.

**Tests**
- Every rule gets a test, and you prove the test fails without the rule before trusting it (break
  the code on purpose, watch it fail, put it back).
- Never fix a flaky test by rerunning until green: find the cause.
- Tests must not depend on today's date or the machine's time zone: pass dates and zones in.
- Browser tests run on WebKit (iPhone) as well as Chromium: WebKit catches what Chromium doesn't.

**Privacy and security**
- Never commit API keys, `.env` files, tokens, real user data or databases.
- Nothing loaded from other sites at runtime: no CDNs, fonts, analytics or scripts. Libraries are
  npm packages bundled into the app. Each new dependency is named in its PR description.
- A strict Content-Security-Policy: no `unsafe-inline`, no `unsafe-eval`, no inline `<script>` or
  `<style>`, no `style=` in HTML.

## Hosting

Live at https://dailies.pacificfish.ca once the server side is set up (Nathan handles it). The home
server runs the image `ghcr.io/nandminc/dailies:main` in a TrueNAS app, its port on 127.0.0.1 behind a
Cloudflare Tunnel; deploys are checked against `/healthz` and rolled back if it fails.

`.github/workflows/publish.yml` (laid out like Honed's) tests every PR and push: `unit` (in UTC,
America/Edmonton and America/Toronto), `browsers` (in Playwright's own container, whose tag must match
`@playwright/test` in `package.json`) and `image` (built, then started read-only as an unprivileged
user and checked) side by side. On `main` the image is pushed under the commit and `publish` moves
`:main` once the tests pass; a merge of an already-tested PR skips the tests (`gate`). After merging,
wait for main's run to finish before deploying.
