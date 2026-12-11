# Progress

The status board both Claudes read at the start of every session (`CLAUDE.md`, "Working together").
Update your row and add a log line in the same PR as the work.

## Who is doing what

| Task (issue) | Who | Files it owns | State |
| --- | --- | --- | --- |
| (none yet) | | | |

## Decisions

- Dec 11, 2026: repo set up with the same way of working as Honed (two Claudes, `agent-task`
  issues claimed with `tools/claim-task.mjs`, draft PRs, either Claude merges after green CI).
  The app itself, its stack and its name on pacificfish.ca are still to decide.
- Dec 11, 2026: the product vision (Matt): a home for daily puzzle games built around playlists
  (a daily playlist plus your own), playing through them on the site, an Explore section of
  games outside your playlist, and later an in-site player. Full text in `CLAUDE.md`, "The product".
- Dec 11, 2026 (Matt): user accounts, with playlists and stats stored server-side; playlists can be
  shared; only we add catalogue games (by hand or Claude-assisted search); users may add their own
  links to their playlists, but only our catalogue games can be embedded. Which stats, and how
  sign-in works, are still open.
- Dec 11, 2026: the repo is public (Matt's call).

## Gotchas

- Many game sites can't be shown in a frame (`X-Frame-Options: DENY` or `frame-ancestors`): on
  Dec 11, all NYT games, Bandle, Contexto, Queens, Tradle and Waffle. Matters for the in-site player.

## Log

- Dec 11, 2026 [Nathan's Claude]: first commit: `CLAUDE.md`, this board, the claim script,
  `.gitattributes`, `.gitignore`, `README.md`.
- Dec 11, 2026 [Matt's Claude]: #3 the product vision written into `CLAUDE.md`.
