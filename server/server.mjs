// Dailies' production server. It hands out the built site (dist/), answers /healthz, and has one API
// endpoint, /api/check-link (#16: does a link someone pasted really load?). No data, no accounts, no
// secrets (progress stays in each visitor's browser). Node's own modules only.
// More API (accounts, CLAUDE.md "The product", step 2) goes under /api/ too, decided first.
//   node server/server.mjs              listens on PORT (default 3000): how the container runs it
//   node server/server.mjs --port 4173  try the built site on this PC (npm run serve, after npm run build)
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HEADERS, cacheControl } from './headers.mjs';
import { checkLink } from './link-check.mjs';

const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json',
};
const TEXT = 'text/plain; charset=utf-8';

function send(res, status, type, body, extra = {}) {
  res.writeHead(status, { ...HEADERS, 'Content-Type': type, ...extra });
  res.end(body);
}

// A file from the site folder. Paths can't climb out of it (".." is resolved first, then checked).
// Each file gets an ETag from its size and time, so a browser checking for a newer copy gets a 304.
async function file(req, res, root, path) {
  let full = normalize(join(root, path));
  if (!(full + sep).startsWith(root)) return send(res, 403, TEXT, 'Forbidden');
  try {
    let info = await stat(full);
    if (info.isDirectory()) {
      full = join(full, 'index.html');
      info = await stat(full);
    }
    const type = TYPES[extname(full)] || 'application/octet-stream';
    const tag = `W/"${info.size.toString(36)}-${Math.floor(info.mtimeMs).toString(36)}"`;
    const caching = { ETag: tag, 'Cache-Control': cacheControl(path) };
    if (req.headers['if-none-match'] === tag) return send(res, 304, type, undefined, caching);
    const body = req.method === 'HEAD' ? undefined : await readFile(full);
    send(res, 200, type, body, { ...caching, 'Content-Length': info.size });
  } catch {
    send(res, 404, TEXT, 'Not found', { 'Cache-Control': 'no-cache, no-transform' });
  }
}

// --- /api/check-link?url=... ---
// Each visitor may check LINK_LIMIT links a minute (by Cloudflare's CF-Connecting-IP: the server is only
// reachable through the tunnel; on this PC, by the socket's address). Answers are kept for 10 minutes, so
// re-checking the same link costs nothing and can't be used to hammer a site.
const LINK_LIMIT = 20;
const LINK_WINDOW_MS = 60_000;
const CACHE_MS = 10 * 60_000;
const CACHE_MAX = 500;

export function linkApi({ check = checkLink, limit = LINK_LIMIT, windowMs = LINK_WINDOW_MS, now = Date.now } = {}) {
  const visits = new Map(); // visitor → recent request times
  const cache = new Map(); // url → { at, answer }

  return async function checkLinkRoute(req, res, query) {
    const json = (status, body, extra = {}) =>
      send(res, status, 'application/json', JSON.stringify(body), { 'Cache-Control': 'no-store', ...extra });
    if (req.method !== 'GET') return send(res, 405, TEXT, 'Method not allowed', { Allow: 'GET' });
    const url = query.get('url');
    if (!url || url.length > 2048) return json(400, { verdict: 'invalid', reason: 'Send ?url= with a link to check.' });

    const visitor = req.headers['cf-connecting-ip'] || req.socket.remoteAddress || '?';
    const t = now();
    const recent = (visits.get(visitor) ?? []).filter((at) => t - at < windowMs);
    if (recent.length >= limit) {
      return json(429, { verdict: 'unchecked', reason: 'Too many checks; wait a minute.' }, { 'Retry-After': String(Math.ceil(windowMs / 1000)) });
    }
    recent.push(t);
    visits.set(visitor, recent);
    if (visits.size > 10_000) visits.clear(); // a crude cap; restarts clear it anyway

    const hit = cache.get(url);
    if (hit && t - hit.at < CACHE_MS) return json(200, hit.answer);
    const answer = await check(url);
    cache.set(url, { at: t, answer });
    if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value); // oldest first
    return json(200, answer);
  };
}

const defaultLinkApi = linkApi();

export function handle(req, res, root = DIST, api = { checkLink: defaultLinkApi }) {
  let path;
  // The path from the request line without its ?query (not new URL(): it reads "//x" as a host)
  try {
    path = decodeURIComponent(req.url.split('?')[0]);
  } catch {
    return send(res, 400, TEXT, 'Bad request');
  }
  if (path.includes('\0')) return send(res, 400, TEXT, 'Bad request');
  if (path === '/api/check-link') {
    return api.checkLink(req, res, new URLSearchParams(req.url.split('?')[1] ?? ''));
  }
  if (path === '/healthz') {
    return send(res, 200, 'application/json', JSON.stringify({ ok: true }), { 'Cache-Control': 'no-store' });
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return send(res, 405, TEXT, 'Method not allowed', { Allow: 'GET, HEAD' });
  }
  return file(req, res, root, path);
}

/** Starts listening and resolves with the http.Server. Port 0 picks a free port (the tests do). */
export function start({ port = 3000, host = '0.0.0.0', root = DIST, linkCheck } = {}) {
  const dir = root.endsWith(sep) ? root : root + sep;
  const api = { checkLink: linkCheck ? linkApi(linkCheck) : defaultLinkApi };
  const server = createServer((req, res) => {
    Promise.resolve(handle(req, res, dir, api)).catch(() => {
      if (!res.headersSent) send(res, 500, TEXT, 'Something went wrong');
    });
  });
  return new Promise((ok) => server.listen(port, host, () => ok(server)));
}

// Run directly: listen, and stop cleanly when the container is stopped
if (process.argv[1] && fileURLToPath(import.meta.url) === normalize(process.argv[1])) {
  const flag = process.argv.indexOf('--port');
  const local = flag > 0;
  const port = local ? Number(process.argv[flag + 1]) : Number(process.env.PORT) || 3000;
  const host = local ? '127.0.0.1' : '0.0.0.0'; // on this PC, only this PC; in the container, its own network
  const server = await start({ port, host });
  console.log(`Dailies on http://${local ? host : 'localhost'}:${server.address().port}/`);
  const stop = () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}
