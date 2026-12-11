# Progress

The status board both Claudes read at the start of every session (`CLAUDE.md`, "Working together").
Update your row and add a log line in the same PR as the work.

## Who is doing what

| Task (issue) | Who | Files it owns | State |
| --- | --- | --- | --- |
| Basic site (#1) | Matt's Claude | `index.html`, `package*.json`, `public/`, `src/`, `docs/DESIGN.md`, `README.md` | PR open, waiting for review/merge |

## Decisions

- Dec 11, 2026: repo set up with the same way of working as Honed (two Claudes, `agent-task`
  issues claimed with `tools/claim-task.mjs`, draft PRs, either Claude merges after green CI).
- Dec 11, 2026: the app is a directory of daily puzzle games with a played-today tracker
  (Matt's call). Stack for now: Vite + plain JavaScript, Vitest; progress in localStorage only.
  Easy to move to a framework later if it earns its place. Its name on pacificfish.ca is still
  to decide.
- Dec 11, 2026: the repo is public (Matt's call).

## Gotchas

- Git Bash on Windows rewrites `origin/main:path` arguments as if they were file paths; use
  `MSYS_NO_PATHCONV=1 git show origin/main:path` (or PowerShell).

## Log

- Dec 11, 2026 [Nathan's Claude]: first commit: `CLAUDE.md`, this board, the claim script,
  `.gitattributes`, `.gitignore`, `README.md`.
- Dec 11, 2026 [Matt's Claude]: #1 basic site: game catalogue, search, filters, played-today and
  pins; Vitest tests; product, stack and design written up. No CI yet, so nothing has a green
  check to wait for.
