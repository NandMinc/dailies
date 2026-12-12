import { describe, expect, it } from 'vitest';
import { explorePool, newRun, nextIndex, shuffle, upNext } from './explore.js';

/** A small seeded random source (mulberry32), so shuffles are repeatable in tests. */
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

describe('shuffle', () => {
  it('returns every item exactly once, without changing the input', () => {
    const input = [...ids];
    const out = shuffle(input, seeded(1));
    expect([...out].sort()).toEqual(ids);
    expect(input).toEqual(ids);
  });

  it('is repeatable with the same random source and differs with another', () => {
    expect(shuffle(ids, seeded(7))).toEqual(shuffle(ids, seeded(7)));
    expect(shuffle(ids, seeded(7))).not.toEqual(shuffle(ids, seeded(8)));
  });

  it('actually reorders (not the identity for most seeds)', () => {
    const unchanged = Array.from({ length: 50 }, (_, s) => shuffle(ids, seeded(s))).filter(
      (o) => o.join() === ids.join(),
    ).length;
    expect(unchanged).toBeLessThan(2);
  });

  it('puts each item first about equally often (no bias towards the ends)', () => {
    // Fisher–Yates done wrong (e.g. j from the whole array) is visibly biased over many runs.
    const random = seeded(42);
    const first = Object.fromEntries(ids.map((id) => [id, 0]));
    const runs = 8000;
    for (let i = 0; i < runs; i++) first[shuffle(ids, random)[0]]++;
    for (const id of ids) expect(first[id] / runs, id).toBeGreaterThan(0.1); // fair share is 0.125
    for (const id of ids) expect(first[id] / runs, id).toBeLessThan(0.15);
  });

  it('handles empty and single-item lists', () => {
    expect(shuffle([], seeded(1))).toEqual([]);
    expect(shuffle(['x'], seeded(1))).toEqual(['x']);
  });
});

describe('explorePool', () => {
  const games = [
    { id: 'wordle', category: 'word' },
    { id: 'globle', category: 'geography' },
    { id: 'worldle', category: 'geography' },
    { id: 'framed', category: 'movies' },
  ];

  it('offers every game not in the playlist', () => {
    expect(explorePool(games, ['wordle'])).toEqual(['globle', 'worldle', 'framed']);
  });

  it('narrows to one category', () => {
    expect(explorePool(games, ['globle'], 'geography')).toEqual(['worldle']);
  });

  it('is empty when every game is in the playlist', () => {
    expect(explorePool(games, games.map((g) => g.id))).toEqual([]);
  });
});

describe('newRun, nextIndex and upNext', () => {
  const always = () => true;

  it('starts on the first game of a shuffled order, or -1 with nothing to show', () => {
    expect(newRun(ids, seeded(3))).toEqual({ order: shuffle(ids, seeded(3)), pos: 0 });
    expect(newRun([], seeded(3))).toEqual({ order: [], pos: -1 });
  });

  it('steps through the run once, with no repeats, then reports the end', () => {
    const { order } = newRun(ids, seeded(5));
    const seen = [order[0]];
    let pos = 0;
    while ((pos = nextIndex(order, pos, always)) !== -1) seen.push(order[pos]);
    expect(seen).toEqual(order);
    expect(new Set(seen).size).toBe(ids.length);
  });

  it('passes over games added to the playlist since the run started', () => {
    const order = ['a', 'b', 'c', 'd'];
    const playlist = ['b', 'c'];
    const available = (id) => !playlist.includes(id);
    expect(nextIndex(order, 0, available)).toBe(3);
    expect(nextIndex(order, 3, available)).toBe(-1);
  });

  it('lists what comes next, skipping games no longer available', () => {
    const order = ['a', 'b', 'c', 'd', 'e', 'f'];
    expect(upNext(order, 0, always)).toEqual(['b', 'c', 'd']);
    expect(upNext(order, 0, (id) => id !== 'c', 2)).toEqual(['b', 'd']);
    expect(upNext(order, 5, always)).toEqual([]);
  });
});
