import { describe, expect, it } from 'vitest';
import {
  KEY,
  loadState,
  markPlayed,
  msUntilNextMidnight,
  rollOver,
  saveState,
  todayKey,
  toggleFavorite,
  toggleIn,
  togglePlayed,
} from './storage.js';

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

// A tab left open overnight: the state in memory is still yesterday's.
const yesterday = { favorites: ['waffle'], played: { date: '2026-12-10', ids: ['wordle', 'strands'] } };
const TODAY = '2026-12-11';

describe('rollOver', () => {
  it("leaves today's state alone", () => {
    const today = { favorites: [], played: { date: TODAY, ids: ['wordle'] } };
    expect(rollOver(today, TODAY)).toBe(today);
  });

  it("starts an empty played list on a new day and keeps pins", () => {
    expect(rollOver(yesterday, TODAY)).toEqual({ favorites: ['waffle'], played: { date: TODAY, ids: [] } });
  });
});

describe('changes after midnight in a tab opened yesterday', () => {
  it('markPlayed records the play under today, without yesterday’s games', () => {
    expect(markPlayed(yesterday, 'connections', TODAY).played).toEqual({ date: TODAY, ids: ['connections'] });
  });

  it("markPlayed counts a game played yesterday as not yet played today", () => {
    expect(markPlayed(yesterday, 'wordle', TODAY).played).toEqual({ date: TODAY, ids: ['wordle'] });
  });

  it("togglePlayed marks (not unmarks) a game that was only played yesterday", () => {
    expect(togglePlayed(yesterday, 'wordle', TODAY).played).toEqual({ date: TODAY, ids: ['wordle'] });
  });

  it("toggleFavorite saves today's date, not yesterday's progress", () => {
    expect(toggleFavorite(yesterday, 'globle', TODAY)).toEqual({
      favorites: ['waffle', 'globle'],
      played: { date: TODAY, ids: [] },
    });
  });

  it('what gets saved after midnight survives the next load', () => {
    const storage = memoryStorage();
    saveState(markPlayed(yesterday, 'connections', TODAY), { storage });
    expect(loadState({ storage, today: TODAY }).played.ids).toEqual(['connections']);
  });
});

describe('changes on the same day', () => {
  const today = { favorites: [], played: { date: TODAY, ids: ['wordle'] } };

  it('markPlayed does not add a game twice', () => {
    expect(markPlayed(today, 'wordle', TODAY)).toBe(today);
  });

  it('togglePlayed unmarks a game played today', () => {
    expect(togglePlayed(today, 'wordle', TODAY).played.ids).toEqual([]);
  });
});

describe('msUntilNextMidnight', () => {
  // Dates are built from local calendar fields, so these hold in any time zone.
  it('counts to the next local midnight', () => {
    expect(msUntilNextMidnight(new Date(2026, 11, 11, 23, 59, 0))).toBe(60_000);
    expect(msUntilNextMidnight(new Date(2026, 11, 11, 0, 0, 0))).toBe(24 * 60 * 60 * 1000);
  });

  it('crosses month and year ends', () => {
    const now = new Date(2026, 11, 31, 23, 0, 0);
    expect(todayKey(new Date(now.getTime() + msUntilNextMidnight(now)))).toBe('2027-01-01');
  });

  it('always lands on a midnight, whatever the day length', () => {
    // Starting just after midnight on North American DST change days (clocks jump at 2 a.m.,
    // so the 23- and 25-hour days are crossed in zones that have DST; elsewhere they're normal days).
    for (const [now, day] of [
      [new Date(2026, 2, 8, 0, 30), '2026-03-09'],
      [new Date(2026, 10, 1, 0, 30), '2026-11-02'],
      [new Date(2026, 2, 29, 0, 30), '2026-03-30'], // the EU change day
    ]) {
      const next = new Date(now.getTime() + msUntilNextMidnight(now));
      expect([next.getHours(), next.getMinutes(), todayKey(next)]).toEqual([0, 0, day]);
    }
  });
});
