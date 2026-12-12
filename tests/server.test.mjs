// The server, against a small throwaway site folder (not dist/, so these run without a build).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { start } from '../server/server.mjs';

let server;
let base;
let temp; // temp/site is what's served; temp/outside.txt must never be reachable

beforeAll(async () => {
  temp = await mkdtemp(join(tmpdir(), 'dailies-'));
  const root = join(temp, 'site');
  await mkdir(join(root, 'assets'), { recursive: true });
  await writeFile(join(root, 'index.html'), '<!doctype html><title>test</title>');
  await writeFile(join(root, 'assets', 'index-abc123.js'), 'console.log(1)');
  await writeFile(join(root, 'favicon.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
  await writeFile(join(temp, 'outside.txt'), 'secret');
  server = await start({ port: 0, host: '127.0.0.1', root });
  base = `http://127.0.0.1:${server.address().port}`;
});

afterAll(async () => {
  await new Promise((ok) => server.close(ok));
  await rm(temp, { recursive: true, force: true });
});

describe('server', () => {
  it('answers the health check, never cached', async () => {
    const res = await fetch(`${base}/healthz`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('serves the page with a strict policy, checked on every visit', async () => {
    const res = await fetch(`${base}/`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/html; charset=utf-8');
    expect(res.headers.get('cache-control')).toBe('no-cache, no-transform');
    const csp = res.headers.get('content-security-policy').split('; ');
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("style-src 'self'");
    expect(csp).toContain("connect-src 'self'");
    expect(csp).toContain("frame-src 'none'"); // no other site's game inside our page (see headers.mjs)
    expect(csp).toContain("frame-ancestors 'none'"); // and our page inside no one's
    expect(csp.join('; ')).not.toMatch(/unsafe-(inline|eval)/);
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('referrer-policy')).toBe('no-referrer');
    // Not plain same-origin: the playlist runner keeps its link to the tab it opens (headers.mjs).
    expect(res.headers.get('cross-origin-opener-policy')).toBe('same-origin-allow-popups');
  });

  it('puts the headers on errors too', async () => {
    const res = await fetch(`${base}/nope.js`);
    expect(res.status).toBe(404);
    expect(res.headers.get('content-security-policy')).toContain("default-src 'self'");
  });

  it('lets browsers keep fingerprinted assets for a year', async () => {
    const res = await fetch(`${base}/assets/index-abc123.js`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/javascript; charset=utf-8');
    expect(res.headers.get('cache-control')).toBe('public, max-age=31536000, immutable, no-transform');
  });

  it('serves the favicon as SVG', async () => {
    const res = await fetch(`${base}/favicon.svg`);
    expect(res.headers.get('content-type')).toBe('image/svg+xml');
  });

  it('answers 304 when the browser already has the file', async () => {
    const first = await fetch(`${base}/`);
    const again = await fetch(`${base}/`, { headers: { 'If-None-Match': first.headers.get('etag') } });
    expect(again.status).toBe(304);
  });

  it('answers HEAD without a body', async () => {
    const res = await fetch(`${base}/`, { method: 'HEAD' });
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('');
  });

  it('never serves files outside the site folder', async () => {
    for (const path of ['/../outside.txt', '/%2e%2e/outside.txt', '/..%2Foutside.txt', '/..%5Coutside.txt']) {
      const res = await fetch(`${base}${path}`);
      expect([403, 404]).toContain(res.status);
      expect(await res.text()).not.toContain('secret');
    }
  });

  it('refuses broken paths', async () => {
    expect((await fetch(`${base}/%E0%A4%A`)).status).toBe(400);
    expect((await fetch(`${base}/index.html%00.js`)).status).toBe(400);
  });

  it('answers 404 for a missing file and 405 for other methods', async () => {
    expect((await fetch(`${base}/nope.js`)).status).toBe(404);
    const post = await fetch(`${base}/`, { method: 'POST' });
    expect(post.status).toBe(405);
    expect(post.headers.get('allow')).toBe('GET, HEAD');
  });
});
