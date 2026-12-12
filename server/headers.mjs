// The headers every response carries. The tests run against this same server, so they check
// exactly what visitors get.
//
// Content-Security-Policy: only files from this site may run, load or be fetched. Nothing from
//   other sites, no inline scripts or styles. Game links open in a new tab, so nothing needs a frame:
//   frame-src 'none'. If the in-site player is ever built (CLAUDE.md, "The product", step 5), it
//   needs frame-src limited to the embeddable games' origins, agreed first.
// frame-ancestors 'none': no other site may show Dailies in a frame.
// Cross-Origin-Opener-Policy: same-origin-allow-popups. No other site that opens Dailies can reach
//   into it, but the tabs Dailies opens itself keep their link. The playlist runner (#11) needs that
//   link to send one reused tab from game to game; with `same-origin`, every game in a playlist
//   would open in a new tab (tests/browsers/playlist.spec.js catches it).
export const HEADERS = {
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; '),
  'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

// How long browsers may keep a file. no-transform on everything: Cloudflare passes files on
// unchanged (it would otherwise add its analytics script, which the policy above blocks).
//   /assets/: Vite puts a fingerprint of the contents in these names (index-3f9a1c.js), so a
//     changed file gets a new name and the old one can be kept for a year.
//   Everything else (the page, the favicon): checked every time, so an update reaches everyone at
//     once. Unchanged files answer a quick 304.
export function cacheControl(path) {
  return path.startsWith('/assets/') ? 'public, max-age=31536000, immutable, no-transform' : 'no-cache, no-transform';
}
