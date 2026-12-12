// Does a link someone pasted really load? (#16) Behind GET /api/check-link, for users' own links (#15).
//
// The server fetches the page itself, because a browser page can't read other sites' answers (and our
// CSP, connect-src 'self', rightly stops it trying). That makes this a server that fetches URLs chosen by
// strangers, on Nathan's home network, so it must never reach anything that isn't a public website:
//   - http and https only, on their default ports, with no user:password in the link;
//   - every address a name resolves to is checked *when connecting*, on every redirect, so a name that
//     resolves to a public address once and a private one the next time (DNS rebinding) is still refused;
//   - loopback, private, CGNAT, link-local (incl. cloud metadata 169.254.169.254), multicast, reserved and
//     documentation ranges are refused, for IPv4 and IPv6, with IPv4-mapped and NAT64 IPv6 refused whole;
//   - at most 5 redirects, 6 seconds in all, and only the first 128 KB of the page is read.
// Node's own modules only.
import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';

// Two lists: Node's BlockList matches IPv4 addresses against IPv6 rules for IPv4-mapped space, so one
// list holding ::ffff:0:0/96 would refuse every IPv4 address.
const BLOCKED_V4 = new net.BlockList();
const BLOCKED_V6 = new net.BlockList();
for (const [address, prefix] of [
  ['0.0.0.0', 8], // "this network"
  ['10.0.0.0', 8], // private
  ['100.64.0.0', 10], // carrier-grade NAT
  ['127.0.0.0', 8], // loopback
  ['169.254.0.0', 16], // link-local, cloud metadata
  ['172.16.0.0', 12], // private
  ['192.0.0.0', 24], // IETF protocol assignments
  ['192.0.2.0', 24], // documentation
  ['192.88.99.0', 24], // 6to4 relay
  ['192.168.0.0', 16], // private
  ['198.18.0.0', 15], // benchmarking
  ['198.51.100.0', 24], // documentation
  ['203.0.113.0', 24], // documentation
  ['224.0.0.0', 4], // multicast
  ['240.0.0.0', 4], // reserved, broadcast
]) {
  BLOCKED_V4.addSubnet(address, prefix, 'ipv4');
}
for (const [address, prefix] of [
  ['::', 128], // unspecified
  ['::1', 128], // loopback
  ['::ffff:0:0', 96], // IPv4-mapped: refused whole rather than unwrapped
  ['64:ff9b::', 96], // NAT64
  ['64:ff9b:1::', 48], // local NAT64
  ['100::', 64], // discard
  ['2001::', 23], // IETF special purpose (Teredo, benchmarking, ...)
  ['2001:db8::', 32], // documentation
  ['2002::', 16], // 6to4 (wraps an IPv4 address)
  ['fc00::', 7], // unique local
  ['fe80::', 10], // link-local
  ['fec0::', 10], // site-local (old)
  ['ff00::', 8], // multicast
]) {
  BLOCKED_V6.addSubnet(address, prefix, 'ipv6');
}

/** Whether an IP address is somewhere on the public internet (and so may be fetched). */
export function isPublicAddress(ip) {
  const family = net.isIP(ip);
  if (!family) return false;
  try {
    return family === 4 ? !BLOCKED_V4.check(ip, 'ipv4') : !BLOCKED_V6.check(ip, 'ipv6');
  } catch {
    return false;
  }
}

const DEFAULT_PORTS = { 'http:': '', 'https:': '' }; // URL.port is '' for a scheme's default port
const HTML = /^(text\/html|application\/xhtml\+xml)\b/i;
const REDIRECTS = new Set([301, 302, 303, 307, 308]);

const result = (verdict, reason, extra = {}) => ({ verdict, reason, ...extra });

/**
 * Check a link. Resolves (never rejects) with
 *   { verdict: 'ok' | 'unverified' | 'broken' | 'invalid', reason, finalUrl?, status?, title? }
 *   ok          it loads and is a web page (title: its name, if it gives one)
 *   unverified  the site is there but turned the check away (401/403/429...); a person can still open it
 *   broken      no such site, can't connect, page missing, server error, too slow, too many redirects
 *   invalid     not a public web address, or not a web page
 * Options are for tests: `allow` decides which IPs may be contacted, `lookup` replaces DNS, `anyPort`
 * lifts the default-ports rule (the tests' local servers use random ports).
 */
export async function checkLink(
  input,
  { allow = isPublicAddress, lookup = dns.lookup, anyPort = false, timeoutMs = 6000, maxRedirects = 5, maxBytes = 128 * 1024 } = {},
) {
  let url;
  try {
    url = new URL(input);
  } catch {
    return result('invalid', "That isn't a web address.");
  }
  const signal = AbortSignal.timeout(timeoutMs);
  const guarded = guardedLookup(lookup, allow);

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const problem = shapeProblem(url, { allow, anyPort });
    if (problem) return result('invalid', problem);

    let res;
    try {
      res = await get(url, { signal, lookup: guarded, maxBytes });
    } catch (err) {
      return fromError(err, signal);
    }
    if (REDIRECTS.has(res.status) && res.headers.location) {
      try {
        url = new URL(res.headers.location, url);
      } catch {
        return result('broken', 'The site sends that link somewhere invalid.');
      }
      continue;
    }
    return fromResponse(res, url);
  }
  return result('broken', 'The link redirects too many times.');
}

/** Why a URL may not be fetched at all, or null if it may (its host's addresses are checked later). */
function shapeProblem(url, { allow, anyPort }) {
  if (!(url.protocol in DEFAULT_PORTS)) return 'Only http and https links work.';
  if (url.username || url.password) return "Links with a user name or password in them can't be added.";
  if (!anyPort && url.port !== DEFAULT_PORTS[url.protocol]) return "Links to unusual ports can't be added.";
  const host = url.hostname.replace(/^\[|\]$/g, ''); // [::1] → ::1
  if (net.isIP(host) && !allow(host)) return "That isn't a public website.";
  return null;
}

/** A DNS lookup that refuses names resolving to any address `allow` rejects. Used when connecting. */
function guardedLookup(lookup, allow) {
  return (hostname, options, callback) => {
    if (typeof options === 'function') [callback, options] = [options, {}];
    lookup(hostname, { ...options, all: true }, (err, addresses) => {
      if (err) return callback(err);
      if (!addresses.length || addresses.some((a) => !allow(a.address))) {
        return callback(Object.assign(new Error(`${hostname} is not a public address`), { code: 'EBLOCKED' }));
      }
      if (options.all) callback(null, addresses);
      else callback(null, addresses[0].address, addresses[0].family);
    });
  };
}

/** One GET, without following redirects. Reads at most `maxBytes` of the body, then hangs up. */
function get(url, { signal, lookup, maxBytes }) {
  return new Promise((resolve, reject) => {
    const client = url.protocol === 'https:' ? https : http;
    const req = client.request(
      url,
      {
        method: 'GET',
        agent: false, // a fresh connection (and lookup) every time
        lookup,
        signal,
        headers: {
          'user-agent': 'Mozilla/5.0 (compatible; DailiesLinkCheck/1.0)',
          accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5',
          'accept-encoding': 'identity',
        },
      },
      (res) => {
        const chunks = [];
        let size = 0;
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString('utf8') });
        };
        if (REDIRECTS.has(res.statusCode)) {
          res.destroy();
          return finish();
        }
        res.on('data', (chunk) => {
          chunks.push(chunk);
          size += chunk.length;
          if (size >= maxBytes) {
            res.destroy();
            finish();
          }
        });
        res.on('end', finish);
        res.on('close', finish);
        res.on('error', finish);
      },
    );
    req.on('error', reject);
    req.end();
  });
}

function fromError(err, signal) {
  const code = err.code ?? err.cause?.code ?? '';
  if (signal.aborted || code === 'ABORT_ERR' || code === 'ETIMEDOUT') return result('broken', 'The site took too long to answer.');
  if (code === 'EBLOCKED') return result('invalid', "That isn't a public website.");
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN' || code === 'ENODATA') return result('broken', "There's no website at that address.");
  if (/CERT|TLS|SSL|SELF_SIGNED|VERIFY/i.test(code)) return result('broken', "The site's security certificate isn't valid.");
  return result('broken', "Couldn't connect to that site.");
}

function fromResponse(res, url) {
  const { status } = res;
  const finalUrl = url.href;
  if (status >= 200 && status < 300) {
    const type = res.headers['content-type'] ?? '';
    if (type && !HTML.test(type)) {
      return result('invalid', `That's a file (${type.split(';')[0]}), not a web page.`, { finalUrl, status });
    }
    return result('ok', 'It works.', { finalUrl, status, ...(titleOf(res.body) ? { title: titleOf(res.body) } : {}) });
  }
  if ([401, 403, 429, 999].includes(status)) {
    return result('unverified', "The site is there, but it doesn't let automated checks in.", { finalUrl, status });
  }
  if (status === 404 || status === 410) return result('broken', `That page doesn't exist (${status}).`, { finalUrl, status });
  if (status >= 500) return result('broken', `The site is having problems (${status}). Try again later.`, { finalUrl, status });
  return result('broken', `The site turned that link away (${status}).`, { finalUrl, status });
}

/** The page's name: og:site_name, else og:title, else <title>; tidied and kept short. */
export function titleOf(html) {
  const meta = (prop) =>
    html.match(new RegExp(`<meta[^>]+property=["']${prop}["'][^>]*content=["']([^"']+)["']`, 'i'))?.[1] ??
    html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*property=["']${prop}["']`, 'i'))?.[1];
  const raw = meta('og:site_name') ?? meta('og:title') ?? html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1];
  if (!raw) return undefined;
  const text = decodeEntities(raw).replace(/\s+/g, ' ').trim();
  return text ? text.slice(0, 60) : undefined;
}

function decodeEntities(s) {
  const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return named[e.toLowerCase()] ?? m;
  });
}
