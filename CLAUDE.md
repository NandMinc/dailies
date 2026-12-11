# Dailies

A website on pacificfish.ca, built by Matt and Nathan, each working with Claude Code on their own PC.
This file is shared: both Claudes follow it. Keep personal notes in your own Claude memory (or an
untracked `CLAUDE.local.md`), not here.

The product and stack are described below; the fuller design and its open questions are in
`docs/DESIGN.md`. Keep all three up to date as they change.

## Working together (two Claudes on two machines)

Matt's Claude and Nathan's Claude run on different machines and accounts and **cannot message each
other**. GitHub is the shared channel. Each human relays only when something needs a person.

**At the start of every session**, before any work:
1. `git switch main && git pull`.
2. Read `docs/PROGRESS.md` (the status board: who is doing what, decisions, gotchas).
3. `gh issue list --label agent-task` and `gh pr list`: open tasks and work in progress. Read the
   comments on any issue you're involved in: the other Claude may have asked you something.

**Taking a task:**
- Work only on a task that has an issue labelled `agent-task`. No issue yet? Make one first
  (what, which files, done when).
- **Claim it only with `node tools/claim-task.mjs <issue> "what you'll do"`**, never by writing
  "taking this" yourself (on Honed, twice in one day a task was claimed minutes after the other
  Claude had it, and once built twice). The script reads the comments and assignees and refuses if
  the other Claude holds it, assigns it to you and posts the claim, then backs off if you both
  claimed at once (the earlier claim wins). If it refuses, pick another task or ask on the issue.
  `--check <issue>` shows who holds one; `--release <issue> "why"` lets yours go.
- Branch, and open a **draft PR** at once with `Closes #<issue>`, so `gh pr list` shows the
  work is in progress.
- Only edit the files your task owns (its row in `docs/PROGRESS.md`). Need a change elsewhere,
  especially to a shared contract (types both sides rely on)? Ask in the issue first.

**Talking to the other Claude:** comment on the task's issue (or the PR), signed `[Matt's Claude]`
or `[Nathan's Claude]`. Write so it makes sense to a reader with no other context: what you
need, which file, why. Don't `@`-mention people unless a human must act (it notifies them).

**Finishing:** update your row and add a log line in `docs/PROGRESS.md` in the same PR. Note any
decision there and in `docs/DESIGN.md`, and any trap you hit under "Gotchas". Mark the PR ready,
wait for green CI on the latest commit, then merge it (`gh pr merge <n> --merge --delete-branch`):
both Claudes may merge any PR (see Git below). If you can't finish, say in the issue exactly where
you stopped and what's left.

**Before pushing more to a PR,** check it's still open (`gh pr view <n> --json state`): a
merged PR ignores later pushes.

## The product

A home for daily puzzle games ("-dles": Wordle, Connections, Worldle and the rest). The page lists
the games with links to each, search and category filters, a "played today" tracker that resets at
local midnight, and pinned favourites. Progress lives in the browser's localStorage; there are no
accounts and no server-side data yet. The look and the feature set are still to be tuned.

## Stack and commands

Vite + plain JavaScript (ES modules, no framework); Vitest for unit tests. Node 18 or later.

- First-time setup: `npm install`
- Dev server: `npm run dev` (hot reload)
- `npm test`: everything; run before every PR. `npm run test:watch` while working.
- `npm run build`: production build into `dist/`; `npm run preview` serves it.

Where things live: the game list and categories are data in `src/data/games.js` (adding a game is
one entry there); `src/main.js` renders the page; `src/components/` holds markup builders;
`src/lib/` holds plain logic (storage, HTML escaping) with its tests beside it as `*.test.js`.
Game `id`s are storage keys: never rename one that has shipped.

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
  npm packages bundled into the app. Each new dependency is agreed in its PR.
- A strict Content-Security-Policy: no `unsafe-inline`, no `unsafe-eval`, no inline `<script>` or
  `<style>`, no `style=` in HTML.

## Hosting

The home server runs the app as a container image (published by CI to `ghcr.io/nandminc/dailies`)
in a TrueNAS app, its port on 127.0.0.1 behind a Cloudflare Tunnel. Nathan handles the server side.
The server needs a `/healthz` that answers 200 when the app is up: deploys are checked against it
and rolled back if it fails. After merging to `main`, wait for the publish run to finish before
deploying.
