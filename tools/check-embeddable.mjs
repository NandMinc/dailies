#!/usr/bin/env node
// Can each catalogue game be shown in a frame on our site? (#9, CLAUDE.md "The product": the in-site player.)
// Reads each game's response headers and compares the verdict with `embeddable` in src/data/games.js.
//
//   node tools/check-embeddable.mjs            check every game; exit 1 if any disagrees with games.js
//   node tools/check-embeddable.mjs <id> ...   check only these games
//
// Headers only say whether the browser will *refuse* to frame a page. A page they allow can still break in a
// frame (scripts that bust out, storage or cookies it can't use), so before setting `embeddable: true` load the
// game in an iframe once and play a move.
import { pathToFileURL } from 'node:url';

/** Where Dailies is served from: a frame-ancestors list must allow one of these for us to embed. */
export const OUR_HOSTS = ['pacificfish.ca'];

/**
 * Whether a page with these response headers may be framed by our site.
 * `headers` is a lookup `name => value | null` (lower-case names), as `Headers#get` gives;
 * repeated headers arrive comma-joined, as `fetch` joins them.
 * Returns { embeddable: boolean, reason: string }.
 */
export function frameVerdict(get, ourHosts = OUR_HOSTS) {
  // CSP frame-ancestors wins over X-Frame-Options when both are present (CSP Level 2, and browsers do this).
  // Every policy that has a frame-ancestors directive must allow us.
  const csp = get('content-security-policy');
  const ancestorLists = (csp ? splitPolicies(csp) : [])
    .map((policy) => policy.split(';').map((d) => d.trim()))
    .map((directives) => directives.find((d) => /^frame-ancestors(\s|$)/i.test(d)))
    .filter(Boolean)
    .map((d) => d.split(/\s+/).slice(1));

  if (ancestorLists.length > 0) {
    for (const sources of ancestorLists) {
      if (!sources.some((s) => sourceAllows(s, ourHosts))) {
        return { embeddable: false, reason: `frame-ancestors ${sources.join(' ') || "(empty)"}` };
      }
    }
    return { embeddable: true, reason: 'frame-ancestors allows us' };
  }

  const xfo = get('x-frame-options');
  if (xfo) {
    // Browsers act on DENY and SAMEORIGIN (any of them when repeated); ALLOW-FROM is obsolete and ignored
    // by current browsers, as is anything else.
    const values = xfo.split(',').map((v) => v.trim().toUpperCase());
    const blocking = values.find((v) => v === 'DENY' || v === 'SAMEORIGIN');
    if (blocking) return { embeddable: false, reason: `X-Frame-Options ${blocking}` };
  }
  return { embeddable: true, reason: 'no frame-blocking headers' };
}

// Several CSP headers arrive joined with ", ". A comma can't occur inside a CSP directive, so split on it.
function splitPolicies(csp) {
  return csp.split(',').map((p) => p.trim()).filter(Boolean);
}

/** Whether one frame-ancestors source expression lets a page on one of `ourHosts` (over https) frame it. */
export function sourceAllows(source, ourHosts = OUR_HOSTS) {
  const s = source.toLowerCase();
  if (s === '*' || s === 'https:') return true;
  if (s.startsWith("'")) return false; // 'none', 'self' (theirs, not ours)
  const m = s.match(/^(?:(https?):\/\/)?([^/:]+)(?::(\d+|\*))?(?:\/.*)?$/);
  if (!m) return false;
  const [, scheme, host] = m;
  if (scheme === 'http') return false; // we're served over https
  return ourHosts.some((ours) => {
    if (host === '*') return true;
    if (host.startsWith('*.')) return ours.endsWith(host.slice(1)); // *.example.com: subdomains only
    return host === ours;
  });
}

// --- Fetching (not unit-tested: the logic above is) ---

async function check(game) {
  try {
    const res = await fetch(game.url, {
      redirect: 'follow',
      headers: { 'user-agent': 'Mozilla/5.0 (dailies catalogue check)' },
      signal: AbortSignal.timeout(20_000),
    });
    return { ...frameVerdict((name) => res.headers.get(name)), status: res.status };
  } catch (err) {
    return { embeddable: null, reason: `fetch failed: ${err.cause?.code ?? err.message}`, status: null };
  }
}

async function main(ids) {
  const { GAMES } = await import('../src/data/games.js');
  const games = ids.length ? GAMES.filter((g) => ids.includes(g.id)) : GAMES;
  const unknown = ids.filter((id) => !GAMES.some((g) => g.id === id));
  if (unknown.length) {
    console.error(`No such game: ${unknown.join(', ')}`);
    return 2;
  }

  let mismatches = 0;
  const results = await Promise.all(games.map(async (g) => ({ g, r: await check(g) })));
  for (const { g, r } of results) {
    let note = '';
    if (r.embeddable === null) note = '  ?? could not check';
    else if (g.embeddable === true && !r.embeddable) note = '  !! games.js says true, but the site blocks framing';
    else if (g.embeddable === undefined) note = `  !! games.js has no embeddable (headers say ${r.embeddable})`;
    else if (g.embeddable === false && r.embeddable) note = '  (games.js says false: fine if a frame test failed)';
    if (note.startsWith('  !!')) mismatches++;
    console.log(`${g.id.padEnd(16)} ${String(r.embeddable).padEnd(5)} ${r.reason}${note}`);
  }
  if (mismatches) console.error(`\n${mismatches} game(s) disagree with src/data/games.js.`);
  return mismatches ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (err) => {
      console.error(err);
      process.exit(1);
    },
  );
}
