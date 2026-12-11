import { describe, expect, it } from 'vitest';
import { CATEGORIES, GAMES } from './games.js';

describe('games catalogue', () => {
  it('has unique, url-safe ids (they are storage keys)', () => {
    const ids = GAMES.map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it('puts every game in a known category', () => {
    for (const g of GAMES) expect(Object.keys(CATEGORIES), g.id).toContain(g.category);
  });

  it('gives every game a name, a description and an https link', () => {
    for (const g of GAMES) {
      expect(g.name, g.id).toBeTruthy();
      expect(g.description, g.id).toBeTruthy();
      expect(new URL(g.url).protocol, g.id).toBe('https:');
    }
  });

  it('says for every game whether it can be embedded (true or false, never missing)', () => {
    for (const g of GAMES) expect(typeof g.embeddable, g.id).toBe('boolean');
  });

  it('only uses tags that are lists of strings', () => {
    for (const g of GAMES.filter((g) => 'tags' in g)) {
      expect(Array.isArray(g.tags) && g.tags.every((t) => typeof t === 'string'), g.id).toBe(true);
    }
  });
});
