import { describe, expect, it } from 'vitest';
import { catalogueMatch, cleanLabel, hostLabel, linkId, parseLink, validStoredLink } from './links.js';
import { GAMES } from '../data/games.js';

const ok = (input) => parseLink(input);

describe('parseLink', () => {
  it('accepts web links and normalises them', () => {
    expect(ok('https://wafflegame.net')).toEqual({ ok: true, url: 'https://wafflegame.net/' });
    expect(ok('  http://Example.COM/Path?q=1#x  ')).toEqual({ ok: true, url: 'http://example.com/Path?q=1#x' });
  });

  it('adds https:// when no scheme was given', () => {
    expect(ok('wafflegame.net')).toEqual({ ok: true, url: 'https://wafflegame.net/' });
    expect(ok('www.example.org/games/daily')).toEqual({ ok: true, url: 'https://www.example.org/games/daily' });
  });

  it('refuses anything that is not an http(s) web link', () => {
    for (const bad of ['javascript:alert(1)', 'JavaScript:alert(1)', 'data:text/html,hi', 'file:///C:/x', 'mailto:a@b.co', 'ftp://example.com', 'vbscript:x']) {
      expect(ok(bad).ok, bad).toBe(false);
    }
    expect(ok('javascript:alert(1)').error).toBe('Only web links (http or https) work.');
  });

  it('refuses empty, overlong and unparseable input', () => {
    expect(ok('   ').error).toBe('Paste a link first.');
    expect(ok(`https://example.com/${'x'.repeat(2100)}`).error).toBe('That link is too long.');
    expect(ok('https://exa mple.com').error).toBe("That isn't a web address.");
    expect(ok('not a website').error).toBe("That isn't a web address.");
  });

  it('refuses credentials, ports, number addresses and local-network names', () => {
    expect(ok('https://user:pw@example.com').ok).toBe(false);
    expect(ok('example.com:8080').error).toMatch(/ports/);
    expect(ok('localhost:3000').error).toMatch(/ports/); // a name and a port, not a "localhost:" scheme
    expect(ok('localhost:3000/x').error).toMatch(/ports/);
    for (const bad of ['http://127.0.0.1', '192.168.1.1', 'http://[::1]/', 'http://2130706433/', 'localhost:3000', 'localhost', 'nas.local', 'router.home.arpa', 'printer.lan']) {
      expect(ok(bad).ok, bad).toBe(false);
    }
  });

  it("refuses hosts that can't be public websites", () => {
    for (const bad of ['notawebsite', 'https://intranet/', 'example.c', 'example.123']) expect(ok(bad).ok, bad).toBe(false);
    expect(ok('bücher.de').ok).toBe(true); // becomes xn--bcher-kva.de
  });
});

describe('labels', () => {
  it('cleanLabel tidies and shortens', () => {
    expect(cleanLabel('  My   daily\nthing  ')).toBe('My daily thing');
    expect(cleanLabel('x'.repeat(60))).toHaveLength(40);
    expect(cleanLabel(undefined)).toBe('');
  });

  it('hostLabel drops www.', () => {
    expect(hostLabel('https://www.example.org/a')).toBe('example.org');
  });
});

describe('catalogueMatch', () => {
  it('finds the catalogue game a link points at', () => {
    expect(catalogueMatch('https://www.nytimes.com/games/wordle/index.html', GAMES)?.id).toBe('wordle');
    expect(catalogueMatch('https://nytimes.com/games/wordle', GAMES)?.id).toBe('wordle');
    expect(catalogueMatch('https://www.nytimes.com/games/connections/', GAMES)?.id).toBe('connections');
    expect(catalogueMatch('https://wafflegame.net/daily', GAMES)?.id).toBe('waffle');
    expect(catalogueMatch('http://www.wafflegame.net/', GAMES)?.id).toBe('waffle');
  });

  it("doesn't match other pages on the same site, or other sites", () => {
    expect(catalogueMatch('https://www.nytimes.com/section/world', GAMES)).toBeNull();
    expect(catalogueMatch('https://www.nytimes.com/games/wordlebot', GAMES)).toBeNull();
    expect(catalogueMatch('https://example.com/', GAMES)).toBeNull();
  });
});

describe('linkId and stored links', () => {
  it('gives the same link the same id, and different links different ids', () => {
    expect(linkId('https://a.example/')).toBe(linkId('https://a.example/'));
    expect(linkId('https://a.example/')).not.toBe(linkId('https://b.example/'));
    expect(linkId('https://a.example/')).toMatch(/^link-[0-9a-z]+$/);
  });

  it('accepts a link as we stored it', () => {
    const url = 'https://example.org/daily';
    expect(validStoredLink({ id: linkId(url), name: ' Daily ', url })).toEqual({ id: linkId(url), name: 'Daily', url });
  });

  it('rejects stored links we would never have made', () => {
    const url = 'https://example.org/';
    for (const bad of [
      null,
      'x',
      { id: linkId('javascript:alert(1)'), name: 'x', url: 'javascript:alert(1)' },
      { id: 'link-1', name: 'x', url }, // id doesn't match the link
      { id: linkId(url), name: '   ', url }, // no name
      { id: linkId('example.org'), name: 'x', url: 'example.org' }, // not in the normalised form
    ]) {
      expect(validStoredLink(bad), JSON.stringify(bad)).toBeNull();
    }
  });
});
