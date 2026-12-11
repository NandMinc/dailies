import { describe, expect, it } from 'vitest';
import { frameVerdict, sourceAllows } from './check-embeddable.mjs';

const headers = (h) => (name) => h[name] ?? null;
const verdict = (h) => frameVerdict(headers(h), ['pacificfish.ca']).embeddable;

describe('frameVerdict', () => {
  it('allows a page with no frame-blocking headers', () => {
    expect(verdict({})).toBe(true);
    expect(verdict({ 'content-security-policy': "default-src 'self'" })).toBe(true);
  });

  it('blocks X-Frame-Options DENY and SAMEORIGIN, in any case', () => {
    expect(verdict({ 'x-frame-options': 'DENY' })).toBe(false);
    expect(verdict({ 'x-frame-options': 'sameorigin' })).toBe(false);
  });

  it('blocks when any repeated X-Frame-Options blocks', () => {
    expect(verdict({ 'x-frame-options': 'ALLOWALL, DENY' })).toBe(false);
  });

  it('ignores obsolete or invalid X-Frame-Options values, as browsers do', () => {
    expect(verdict({ 'x-frame-options': 'ALLOW-FROM https://pacificfish.ca' })).toBe(true);
    expect(verdict({ 'x-frame-options': 'ALLOWALL' })).toBe(true);
  });

  it("blocks frame-ancestors 'none' and 'self'", () => {
    expect(verdict({ 'content-security-policy': "frame-ancestors 'none'" })).toBe(false);
    expect(verdict({ 'content-security-policy': "default-src 'self'; frame-ancestors 'self'" })).toBe(false);
  });

  it('blocks a frame-ancestors list of other sites (as Waffle and Queens send)', () => {
    expect(
      verdict({ 'content-security-policy': "frame-ancestors 'self' https://puzzlist.com https://*.puzzlist.com" }),
    ).toBe(false);
  });

  it('allows a frame-ancestors list that includes us, or anyone', () => {
    expect(verdict({ 'content-security-policy': "frame-ancestors 'self' https://pacificfish.ca" })).toBe(true);
    expect(verdict({ 'content-security-policy': 'frame-ancestors *' })).toBe(true);
    expect(verdict({ 'content-security-policy': 'frame-ancestors https:' })).toBe(true);
  });

  it('lets frame-ancestors override X-Frame-Options, as browsers do', () => {
    expect(verdict({ 'x-frame-options': 'DENY', 'content-security-policy': 'frame-ancestors *' })).toBe(true);
    expect(verdict({ 'x-frame-options': 'ALLOWALL', 'content-security-policy': "frame-ancestors 'none'" })).toBe(false);
  });

  it('needs every policy with frame-ancestors to allow us', () => {
    expect(verdict({ 'content-security-policy': "frame-ancestors *, frame-ancestors 'none'" })).toBe(false);
    expect(verdict({ 'content-security-policy': "default-src 'self', frame-ancestors *" })).toBe(true);
  });

  it('says why', () => {
    expect(frameVerdict(headers({ 'x-frame-options': 'DENY' })).reason).toBe('X-Frame-Options DENY');
  });
});

describe('sourceAllows', () => {
  const ours = ['pacificfish.ca'];

  it('matches our host with or without a scheme, port or path', () => {
    for (const s of ['pacificfish.ca', 'https://pacificfish.ca', 'https://pacificfish.ca:443', 'pacificfish.ca/x']) {
      expect(sourceAllows(s, ours), s).toBe(true);
    }
  });

  it('matches wildcards that cover us', () => {
    expect(sourceAllows('https://*', ours)).toBe(true);
    expect(sourceAllows('*.ca', ours)).toBe(true);
  });

  it("doesn't match other hosts, http-only sources, keywords, or *.us for the bare domain", () => {
    for (const s of ['example.com', 'http://pacificfish.ca', "'self'", "'none'", '*.pacificfish.ca', 'evilpacificfish.ca']) {
      expect(sourceAllows(s, ours), s).toBe(false);
    }
  });
});
