import { describe, expect, it } from 'vitest';
import { KEY, loadState, saveState, todayKey, toggleIn } from './storage.js';

function memoryStorage(initial = {}) {
  const data = { ...initial };
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => {
      data[k] = String(v);
    },
    data,
  };
}

describe('todayKey', () => {
  it('formats a date as its local calendar day, zero-padded', () => {
    // Built from local components, so the result doesn't depend on the machine's zone.
    expect(todayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(todayKey(new Date(2026, 11, 31, 0, 0))).toBe('2026-12-31');
  });
});

describe('loadState', () => {
  it('starts empty when nothing is stored', () => {
    expect(loadState({ storage: memoryStorage(), today: '2026-12-11' })).toEqual({
      favorites: [],
      played: { date: '2026-12-11', ids: [] },
    });
  });

  it("keeps today's played games", () => {
    const storage = memoryStorage();
    saveState({ favorites: ['waffle'], played: { date: '2026-12-11', ids: ['wordle'] } }, { storage });
    const state = loadState({ storage, today: '2026-12-11' });
    expect(state.played.ids).toEqual(['wordle']);
    expect(state.favorites).toEqual(['waffle']);
  });

  it('clears played games from an earlier day but keeps pins', () => {
    const storage = memoryStorage();
    saveState({ favorites: ['waffle'], played: { date: '2026-12-10', ids: ['wordle'] } }, { storage });
    const state = loadState({ storage, today: '2026-12-11' });
    expect(state.played).toEqual({ date: '2026-12-11', ids: [] });
    expect(state.favorites).toEqual(['waffle']);
  });

  it('survives corrupt or wrongly shaped storage', () => {
    for (const bad of ['{not json', '"a string"', '{"favorites":"x","played":{"date":"2026-12-11","ids":3}}']) {
      const state = loadState({ storage: memoryStorage({ [KEY]: bad }), today: '2026-12-11' });
      expect(state).toEqual({ favorites: [], played: { date: '2026-12-11', ids: [] } });
    }
  });

  it('keeps working when storage throws', () => {
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('full');
      },
    };
    expect(loadState({ storage: broken, today: '2026-12-11' }).played.ids).toEqual([]);
    expect(() => saveState({ favorites: [], played: { date: '2026-12-11', ids: [] } }, { storage: broken })).not.toThrow();
  });
});

describe('toggleIn', () => {
  it('adds a missing id and removes a present one', () => {
    expect(toggleIn(['a'], 'b')).toEqual(['a', 'b']);
    expect(toggleIn(['a', 'b'], 'a')).toEqual(['b']);
  });
});
