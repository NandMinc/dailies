// /api/check-link (#16): the link checker's verdicts and, above all, that it never fetches anything that
// isn't a public website. Pages come from small local servers; DNS answers are faked where a test needs a
// name to resolve somewhere particular. No test touches the internet.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer } from 'node:http';
import { checkLink, isPublicAddress, titleOf } from '../server/link-check.mjs';
import { start } from '../server/server.mjs';

// A local site whose pages answer as the path says.
let site;
let base;
let hits = 0;
beforeAll(async () => {
  site = createServer((req, res) => {
    hits++;
    const path = req.url;
    if (path === '/game') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      return res.end('<!doctype html><title>  Daily  Thing &amp; Co </title><h1>hi</h1>');
    }
    if (path === '/og') {
      res.writeHead(200, { 'content-type': 'text/html' });
      return res.end('<head><meta property="og:site_name" content="Squaredle"><title>Play today</title></head>');
    }
    if (path === '/no-type') return res.end('<title>Untyped</title>');
    if (path === '/pdf') {
      res.writeHead(200, { 'content-type': 'application/pdf' });
      return res.end('%PDF');
    }
    if (path === '/missing') return res.writeHead(404).end();
    if (path === '/gone') return res.writeHead(410).end();
    if (path === '/boom') return res.writeHead(502).end();
    if (path === '/bots-not-welcome') return res.writeHead(403).end();
    if (path === '/teapot') return res.writeHead(418).end();
    if (path === '/hop') return res.writeHead(302, { location: '/game' }).end();
    if (path === '/loop') return res.writeHead(301, { location: '/loop' }).end();
    if (path === '/to-private') return res.writeHead(302, { location: 'http://10.0.0.1/' }).end();
    if (path === '/to-metadata') return res.writeHead(302, { location: 'http://169.254.169.254/latest/meta-data/' }).end();
    if (path === '/to-ipv6') return res.writeHead(302, { location: 'http://[2606:4700::6810:84e5]/' }).end();
    if (path === '/to-name') return res.writeHead(302, { location: `http://inside.test:${site.address().port}/game` }).end();
    if (path === '/slow') return setTimeout(() => res.end('<title>late</title>'), 2000);
    if (path === '/huge') {
      res.writeHead(200, { 'content-type': 'text/html' });
      res.write('<title>Huge</title>');
      const chunk = 'x'.repeat(64 * 1024);
      const timer = setInterval(() => res.write(chunk), 5); // never ends on its own
      res.on('close', () => clearInterval(timer));
      return;
    }
    res.writeHead(500).end();
  });
  await new Promise((ok) => site.listen(0, '127.0.0.1', ok));
  base = `http://127.0.0.1:${site.address().port}`;
});
afterAll(() => new Promise((ok) => site.close(ok)));

// For the local site: allow only 127.0.0.1 (it stands in for "a public site"), and any port.
const local = { allow: (ip) => ip === '127.0.0.1', anyPort: true };
// Fake DNS: names in the map resolve there; anything else doesn't exist.
// Like real DNS it gives only the family asked for; `stubborn` gives everything, whatever was asked.
const fakeDns = (map, { stubborn = false } = {}) => (hostname, options, cb) => {
  const addresses = map[hostname]?.filter((a) => stubborn || !options.family || options.family === (a.includes(':') ? 6 : 4));
  if (!addresses?.length) return cb(Object.assign(new Error('not found'), { code: 'ENOTFOUND' }));
  cb(null, addresses.map((address) => ({ address, family: address.includes(':') ? 6 : 4 })));
};

describe('isPublicAddress', () => {
  it('accepts public addresses', () => {
    for (const ip of ['8.8.8.8', '1.1.1.1', '151.101.1.164']) {
      expect(isPublicAddress(ip), ip).toBe(true);
    }
  });

  it('refuses loopback, private, CGNAT, link-local/metadata, multicast, reserved and documentation ranges', () => {
    for (const ip of [
      '127.0.0.1', '127.255.0.9', '0.0.0.0', '10.0.0.1', '10.255.255.255', '172.16.0.1', '172.31.255.254',
      '192.168.1.1', '100.64.0.1', '100.127.255.255', '169.254.169.254', '224.0.0.1', '239.1.2.3',
      '240.0.0.1', '255.255.255.255', '192.0.2.10', '198.51.100.7', '203.0.113.9', '198.18.0.1',
    ]) {
      expect(isPublicAddress(ip), ip).toBe(false);
    }
  });

  it('refuses every IPv6 address: the link check uses IPv4 only', () => {
    for (const ip of [
      '2606:4700::6810:84e5', '2001:4860:4860::8888',
      '::1', '::', 'fe80::1', 'fc00::1', 'fd12:3456::1', 'ff02::1', '::ffff:127.0.0.1', '::ffff:8.8.8.8',
      '64:ff9b::7f00:1', '2002:7f00:1::1', '2001:db8::1', 'fec0::1',
    ]) {
      expect(isPublicAddress(ip), ip).toBe(false);
    }
  });

  it('refuses things that are not addresses', () => {
    for (const s of ['', 'localhost', 'example.com', '1.2.3', '999.1.1.1']) expect(isPublicAddress(s), s).toBe(false);
  });

  it('keeps 172.15.x and 172.32.x (just outside the private range) public', () => {
    expect(isPublicAddress('172.15.255.255')).toBe(true);
    expect(isPublicAddress('172.32.0.1')).toBe(true);
  });
});

describe('checkLink refuses anything that is not a public website', () => {
  it('never contacts loopback, by IP in any spelling or by name', async () => {
    const before = hits;
    const port = site.address().port;
    for (const url of [
      `http://127.0.0.1:${port}/game`,
      `http://2130706433:${port}/game`, // 127.0.0.1 as one number
      `http://0x7f.0.0.1:${port}/game`, // and in hex
      `http://[::1]:${port}/game`,
      `http://[::ffff:127.0.0.1]:${port}/game`,
    ]) {
      expect((await checkLink(url, { anyPort: true })).verdict, url).toBe('invalid');
    }
    const byName = await checkLink(`http://localhost:${port}/game`, { anyPort: true });
    expect(byName.verdict).toBe('invalid');
    expect(hits).toBe(before); // nothing reached the server
  });

  it('refuses a name that resolves to a private address (as DNS rebinding would)', async () => {
    const lookup = fakeDns({ 'evil.test': ['127.0.0.1'], 'mixed.test': ['8.8.8.8', '10.0.0.5'] });
    const port = site.address().port;
    expect((await checkLink(`http://evil.test:${port}/game`, { lookup, anyPort: true })).verdict).toBe('invalid');
    expect((await checkLink(`http://mixed.test:${port}/game`, { lookup, anyPort: true })).verdict).toBe('invalid');
  });

  it('refuses redirects to private addresses, metadata, or names resolving inside', async () => {
    expect((await checkLink(`${base}/to-private`, local)).verdict).toBe('invalid');
    expect((await checkLink(`${base}/to-metadata`, local)).verdict).toBe('invalid');
    const lookup = fakeDns({ 'inside.test': ['192.168.1.20'] });
    expect((await checkLink(`${base}/to-name`, { ...local, lookup })).verdict).toBe('invalid');
  });

  it('only takes http(s), on default ports, without credentials', async () => {
    for (const url of ['javascript:alert(1)', 'data:text/html,hi', 'file:///etc/passwd', 'ftp://example.com/', 'gopher://x.test/']) {
      expect((await checkLink(url)).verdict, url).toBe('invalid');
    }
    expect((await checkLink('https://example.com:8443/')).reason).toMatch(/ports/);
    expect((await checkLink('https://user:pw@example.com/')).reason).toMatch(/password/);
    expect((await checkLink('not a url')).verdict).toBe('invalid');
  });
});

describe('the link check uses IPv4 only', () => {
  // Everything is allowed here, so only the IPv4 rule can refuse
  const any = { allow: () => true, anyPort: true };

  it('refuses an IPv6 address in a link, also after a redirect', async () => {
    expect((await checkLink('http://[2606:4700::6810:84e5]/', any)).verdict).toBe('invalid');
    expect((await checkLink('http://[2606:4700::6810:84e5]/')).verdict).toBe('invalid');
    expect((await checkLink(`${base}/to-ipv6`, any)).verdict).toBe('invalid');
  });

  it('refuses a name with only IPv6 addresses, or any in the answer', async () => {
    const names = { 'six.test': ['2606:4700::6810:84e5'], 'both.test': ['127.0.0.1', '2606:4700::6810:84e5'] };
    const url = (name) => `http://${name}:${site.address().port}/game`;
    expect((await checkLink(url('six.test'), { ...any, lookup: fakeDns(names) })).verdict).toBe('broken');
    const lookup = fakeDns(names, { stubborn: true });
    expect((await checkLink(url('six.test'), { ...any, lookup })).verdict).toBe('invalid');
    expect((await checkLink(url('both.test'), { ...any, lookup })).verdict).toBe('invalid');
  });

  it('connects over IPv4 to a name with both', async () => {
    const asked = [];
    const dns = fakeDns({ 'both.test': ['2606:4700::6810:84e5', '127.0.0.1'] });
    const lookup = (hostname, options, cb) => {
      asked.push(options.family);
      dns(hostname, options, cb);
    };
    expect((await checkLink(`http://both.test:${site.address().port}/game`, { ...any, lookup })).verdict).toBe('ok');
    expect(asked).toEqual([4]);
  });
});

describe('checkLink verdicts', () => {
  it('ok for a web page, with its tidied title', async () => {
    expect(await checkLink(`${base}/game`, local)).toEqual({
      verdict: 'ok',
      reason: 'It works.',
      finalUrl: `${base}/game`,
      status: 200,
      title: 'Daily Thing & Co',
    });
  });

  it('prefers og:site_name over the title, and accepts a page with no content type', async () => {
    expect((await checkLink(`${base}/og`, local)).title).toBe('Squaredle');
    expect((await checkLink(`${base}/no-type`, local)).verdict).toBe('ok');
  });

  it('follows redirects to the final page', async () => {
    const r = await checkLink(`${base}/hop`, local);
    expect([r.verdict, r.finalUrl]).toEqual(['ok', `${base}/game`]);
  });

  it('broken for missing pages, server errors, odd refusals, loops, slowness and unknown sites', async () => {
    expect((await checkLink(`${base}/missing`, local)).reason).toBe("That page doesn't exist (404).");
    expect((await checkLink(`${base}/gone`, local)).verdict).toBe('broken');
    expect((await checkLink(`${base}/boom`, local)).reason).toMatch(/having problems \(502\)/);
    expect((await checkLink(`${base}/teapot`, local)).verdict).toBe('broken');
    expect((await checkLink(`${base}/loop`, local)).reason).toMatch(/redirects too many times/);
    expect((await checkLink(`${base}/slow`, { ...local, timeoutMs: 300 })).reason).toMatch(/too long/);
    const lookup = fakeDns({});
    expect((await checkLink('https://no-such-site.test/', { lookup })).reason).toBe("There's no website at that address.");
  });

  it('unverified when the site is there but turns automated checks away', async () => {
    expect((await checkLink(`${base}/bots-not-welcome`, local)).verdict).toBe('unverified');
  });

  it('invalid for a file that is not a web page', async () => {
    expect((await checkLink(`${base}/pdf`, local)).reason).toMatch(/application\/pdf/);
  });

  it('reads only the start of a never-ending page, and still finds its title', async () => {
    const r = await checkLink(`${base}/huge`, { ...local, timeoutMs: 3000 });
    expect([r.verdict, r.title]).toEqual(['ok', 'Huge']);
  });
});

describe('titleOf', () => {
  it('decodes entities and handles meta attributes in either order', () => {
    expect(titleOf('<title>Caf&eacute; &#x26; &#39;Bar&#39;</title>')).toBe("Caf&eacute; & 'Bar'");
    expect(titleOf('<meta content="Wafflé" property="og:site_name">')).toBe('Wafflé');
    expect(titleOf('<p>no title</p>')).toBeUndefined();
    expect(titleOf('<title>   </title>')).toBeUndefined();
  });

  it('reads tags as pages really write them', () => {
    expect(titleOf('<TITLE data-x="a>b">One</TITLE><title>Two</title>')).toBe('One');
    expect(titleOf("<meta name=x property='og:title' content='Say \"hi\"' /><title>No</title>")).toBe('Say "hi"');
    expect(titleOf('<meta property="og:title" content="Don\'t > Do">')).toBe("Don't > Do");
    expect(titleOf('<meta property="og:title" content="Page"><meta property="og:site_name" content="Site">')).toBe('Site');
    expect(titleOf('<meta property="og:site_name" content=""><title>Fallback</title>')).toBe('Fallback');
    expect(titleOf(`<meta name="description" content="${'x'.repeat(10_000)}"><title>After a long one</title>`)).toBe('After a long one');
    expect(titleOf('<titles>no</titles><metadata>no</metadata><title>cut off')).toBeUndefined();
  });

  it('stays quick on pages made to be slow to read', () => {
    const size = 128 * 1024;
    for (const piece of [
      '<meta property="og:title" ', '<meta', '<title', '<meta ', '<title>', '<', ' ', '<meta' + ' '.repeat(4000) + '=', '<meta a="', "<meta a='b=\"", '&', '&a',
    ]) {
      const page = piece.repeat(Math.ceil(size / piece.length)).slice(0, size);
      for (const html of [page, `<meta ${page}`, `<title>${page}</title>`]) {
        const from = performance.now();
        titleOf(html);
        expect(performance.now() - from, piece.slice(0, 30)).toBeLessThan(100);
      }
    }
  });
});

describe('GET /api/check-link', () => {
  let server;
  let api;
  const calls = [];
  beforeAll(async () => {
    const check = async (url) => {
      calls.push(url);
      return { verdict: 'ok', reason: 'It works.', title: 'Stub' };
    };
    server = await start({ port: 0, host: '127.0.0.1', root: process.cwd(), linkCheck: { check, limit: 3 } });
    api = `http://127.0.0.1:${server.address().port}/api/check-link`;
  });
  afterAll(() => new Promise((ok) => server.close(ok)));

  it('answers with the verdict as JSON, never cached by browsers, with the site headers', async () => {
    const res = await fetch(`${api}?url=${encodeURIComponent('https://example.com/a')}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ verdict: 'ok', reason: 'It works.', title: 'Stub' });
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('content-security-policy')).toContain("default-src 'self'");
  });

  it('keeps answers, so checking the same link again does not fetch it again', async () => {
    const before = calls.length;
    await fetch(`${api}?url=${encodeURIComponent('https://example.com/a')}`);
    expect(calls.length).toBe(before);
  });

  it('wants a url, and only GET', async () => {
    expect((await fetch(api)).status).toBe(400);
    expect((await fetch(`${api}?url=x`, { method: 'POST' })).status).toBe(405);
  });

  it('limits how many links one visitor checks a minute', async () => {
    // 3 a minute in this server; two requests above already counted
    const statuses = [];
    for (const n of [1, 2, 3]) statuses.push((await fetch(`${api}?url=https://example.com/${n}`)).status);
    expect(statuses).toContain(429);
    const limited = await fetch(`${api}?url=https://example.com/9`);
    expect(limited.status).toBe(429);
    expect(limited.headers.get('retry-after')).toBe('60');
  });
});
