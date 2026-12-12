// Users' own links (#15): the checks a pasted link must pass in the browser before it becomes a button.
// The server then checks that it really loads (/api/check-link, #16). Kept free of the browser so it
// can be tested.

const MAX_URL = 2048;
export const MAX_LABEL = 40;

// Hosts that only mean something on someone's own network.
const LOCAL_SUFFIXES = ['.localhost', '.local', '.internal', '.lan', '.home', '.home.arpa', '.intranet', '.corp'];

/**
 * Turn what someone pasted into a web address we're willing to make a button for.
 * Returns { ok: true, url } (normalised, https:// added when no scheme was given) or { ok: false, error }.
 */
export function parseLink(input) {
  let text = String(input ?? '').trim();
  if (!text) return { ok: false, error: 'Paste a link first.' };
  if (text.length > MAX_URL) return { ok: false, error: 'That link is too long.' };
  // Browsers differ on spaces in a host (Chromium's URL parser lets some through), so refuse them here.
  if (/\s/.test(text)) return { ok: false, error: "That isn't a web address." };

  if (!/^https?:\/\//i.test(text)) {
    // "javascript:", "data:", "mailto:" ... are schemes; "example.com:8080", "localhost:3000" (a name
    // and a port) or "example.com/x" are not.
    const scheme = text.match(/^([a-z][a-z0-9+.-]*):(?!\d+(\/|$))/i)?.[1];
    if (scheme && !scheme.includes('.')) return { ok: false, error: 'Only web links (http or https) work.' };
    text = `https://${text.replace(/^\/+/, '')}`;
  }

  let url;
  try {
    url = new URL(text);
  } catch {
    return { ok: false, error: "That isn't a web address." };
  }
  if (url.username || url.password) return { ok: false, error: "Links with a user name or password in them can't be added." };
  if (url.port) return { ok: false, error: "Links to unusual ports can't be added." };

  const host = url.hostname.toLowerCase();
  if (/^[\d.]+$/.test(host) || host.startsWith('[')) return { ok: false, error: 'Use the site’s name, not a number address.' };
  if (host === 'localhost' || LOCAL_SUFFIXES.some((s) => host.endsWith(s))) {
    return { ok: false, error: "That's an address on someone's own network, not a public website." };
  }
  const tld = host.split('.').pop();
  if (!host.includes('.') || !/^([a-z]{2,63}|xn--[a-z0-9-]+)$/.test(tld)) {
    return { ok: false, error: "That doesn't look like a website's address." };
  }
  return { ok: true, url: url.href };
}

/** A label tidied for display: whitespace collapsed, at most MAX_LABEL characters. */
export function cleanLabel(label) {
  return String(label ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_LABEL).trim();
}

/** The site's name from its address, for a label when nothing better is known: "wafflegame.net". */
export function hostLabel(url) {
  return new URL(url).hostname.replace(/^www\./, '');
}

/**
 * The catalogue game a link points at, if any: same site (ignoring "www."), and the link's path
 * starts with the game's. The most specific game wins (nytimes.com/games/wordle → Wordle).
 */
export function catalogueMatch(url, games) {
  const u = new URL(url);
  const host = u.hostname.replace(/^www\./, '');
  const path = u.pathname.replace(/\/+$/, '');
  let best = null;
  let bestLength = -1;
  for (const game of games) {
    const g = new URL(game.url);
    if (g.hostname.replace(/^www\./, '') !== host) continue;
    const gamePath = g.pathname.replace(/\/(index\.html)?$/, '').replace(/\/+$/, '');
    const under = path === gamePath || path.startsWith(`${gamePath}/`) || path.replace(/\/index\.html$/, '') === gamePath;
    if (under && gamePath.length > bestLength) {
      best = game;
      bestLength = gamePath.length;
    }
  }
  return best;
}

/** A stable id for a link (the same link always gets the same id), safe as a storage key and attribute. */
export function linkId(url) {
  let h = 0x811c9dc5; // FNV-1a, 32-bit
  for (let i = 0; i < url.length; i++) {
    h ^= url.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `link-${h.toString(36)}`;
}

/** A stored link, or null if it isn't one we'd have made (so tampered storage can't make a bad button). */
export function validStoredLink(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const parsed = parseLink(raw.url);
  const name = cleanLabel(raw.name);
  if (!parsed.ok || parsed.url !== raw.url || !name || raw.id !== linkId(raw.url)) return null;
  return { id: raw.id, name, url: raw.url };
}
