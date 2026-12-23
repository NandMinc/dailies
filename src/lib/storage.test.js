import { describe, expect, it } from 'vitest';
import { linkId } from './links.js';
import {
  KEY,
  loadState,
  markPlayed,
  moveInPlaylist,
  msUntilNextMidnight,
  rollOver,
  saveState,
  browserStorage,
  todayKey,
  togglePlaylist,
  addLink,
  removeLink,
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
      playlist: [],
      links: [],
      played: { date: '2026-12-11', ids: [] },
    });
  });

  it("keeps today's played games", () => {
    const storage = memoryStorage();
    saveState({ playlist: ['waffle'], played: { date: '2026-12-11', ids: ['wordle'] } }, { storage });
    const state = loadState({ storage, today: '2026-12-11' });
    expect(state.played.ids).toEqual(['wordle']);
    expect(state.playlist).toEqual(['waffle']);
  });

  it('clears played games from an earlier day but keeps the playlist', () => {
    const storage = memoryStorage();
    saveState({ playlist: ['waffle'], played: { date: '2026-12-10', ids: ['wordle'] } }, { storage });
    const state = loadState({ storage, today: '2026-12-11' });
    expect(state.played).toEqual({ date: '2026-12-11', ids: [] });
    expect(state.playlist).toEqual(['waffle']);
  });

  it('survives corrupt or wrongly shaped storage', () => {
    for (const bad of [
      '{not json',
      '"a string"',
      '{"favorites":"x","played":{"date":"2026-12-11","ids":3}}',
      '{"playlist":{"0":"wordle"},"favorites":[1,null]}',
    ]) {
      const state = loadState({ storage: memoryStorage({ [KEY]: bad }), today: '2026-12-11' });
      expect(state).toEqual({ playlist: [], links: [], played: { date: '2026-12-11', ids: [] } });
    }
  });

  it('turns pins saved before playlists existed into the playlist, in pin order', () => {
    const storage = memoryStorage({ [KEY]: '{"favorites":["globle","wordle"],"played":{"date":"2026-12-11","ids":[]}}' });
    expect(loadState({ storage, today: '2026-12-11' }).playlist).toEqual(['globle', 'wordle']);
  });

  it('prefers a saved playlist over old pins, and drops duplicates and non-ids', () => {
    const raw = { playlist: ['framed', 'framed', 7, 'quordle'], favorites: ['globle'] };
    expect(loadState({ storage: memoryStorage({ [KEY]: JSON.stringify(raw) }), today: '2026-12-11' }).playlist).toEqual([
      'framed',
      'quordle',
    ]);
  });

  it('saves the playlist and no longer writes pins', () => {
    const storage = memoryStorage({ [KEY]: '{"favorites":["globle"]}' });
    saveState(loadState({ storage, today: '2026-12-11' }), { storage });
    expect(JSON.parse(storage.data[KEY])).toEqual({ playlist: ['globle'], links: [], played: { date: '2026-12-11', ids: [] } });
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
    expect(() => saveState({ playlist: [], played: { date: '2026-12-11', ids: [] } }, { storage: broken })).not.toThrow();
  });
});

describe('toggleIn', () => {
  it('adds a missing id and removes a present one', () => {
    expect(toggleIn(['a'], 'b')).toEqual(['a', 'b']);
    expect(toggleIn(['a', 'b'], 'a')).toEqual(['b']);
  });
});

// A tab left open overnight: the state in memory is still yesterday's.
const yesterday = { playlist: ['waffle'], played: { date: '2026-12-10', ids: ['wordle', 'strands'] } };
const TODAY = '2026-12-11';

describe('rollOver', () => {
  it("leaves today's state alone", () => {
    const today = { playlist: [], played: { date: TODAY, ids: ['wordle'] } };
    expect(rollOver(today, TODAY)).toBe(today);
  });

  it("starts an empty played list on a new day and keeps the playlist", () => {
    expect(rollOver(yesterday, TODAY)).toEqual({ playlist: ['waffle'], played: { date: TODAY, ids: [] } });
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

  it("togglePlaylist saves today's date, not yesterday's progress", () => {
    expect(togglePlaylist(yesterday, 'globle', TODAY)).toEqual({
      playlist: ['waffle', 'globle'],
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
  const today = { playlist: [], played: { date: TODAY, ids: ['wordle'] } };

  it('markPlayed does not add a game twice', () => {
    expect(markPlayed(today, 'wordle', TODAY)).toBe(today);
  });

  it('togglePlayed unmarks a game played today', () => {
    expect(togglePlayed(today, 'wordle', TODAY).played.ids).toEqual([]);
  });
});

describe('togglePlaylist and moveInPlaylist', () => {
  const s0 = { playlist: ['wordle', 'connections', 'strands'], played: { date: TODAY, ids: [] } };

  it('adds a game to the end, and takes it out again', () => {
    expect(togglePlaylist(s0, 'globle', TODAY).playlist).toEqual(['wordle', 'connections', 'strands', 'globle']);
    expect(togglePlaylist(s0, 'connections', TODAY).playlist).toEqual(['wordle', 'strands']);
  });

  it('moves a game up or down one place', () => {
    expect(moveInPlaylist(s0, 'strands', -1, TODAY).playlist).toEqual(['wordle', 'strands', 'connections']);
    expect(moveInPlaylist(s0, 'wordle', 1, TODAY).playlist).toEqual(['connections', 'wordle', 'strands']);
  });

  it("doesn't move past either end, or move a game that isn't in the playlist", () => {
    expect(moveInPlaylist(s0, 'wordle', -1, TODAY)).toBe(s0);
    expect(moveInPlaylist(s0, 'strands', 1, TODAY)).toBe(s0);
    expect(moveInPlaylist(s0, 'globle', 1, TODAY)).toBe(s0);
  });

  it("rolls over to today, like every other change", () => {
    const old = { ...s0, played: { date: '2026-12-10', ids: ['wordle'] } };
    expect(moveInPlaylist(old, 'strands', -1, TODAY).played).toEqual({ date: TODAY, ids: [] });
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

describe("users' own links", () => {
  const url = 'https://example.org/daily';
  const link = { id: linkId(url), name: 'Daily', url };
  const s0 = { playlist: ['wordle'], links: [], played: { date: TODAY, ids: [] } };

  it('addLink puts the link at the end of the playlist, once', () => {
    const s1 = addLink(s0, link, TODAY);
    expect(s1.playlist).toEqual(['wordle', link.id]);
    expect(s1.links).toEqual([link]);
    expect(addLink(s1, link, TODAY)).toBe(s1);
  });

  it('removeLink takes it out of the playlist and forgets it', () => {
    const s2 = removeLink(addLink(s0, link, TODAY), link.id, TODAY);
    expect(s2.playlist).toEqual(['wordle']);
    expect(s2.links).toEqual([]);
  });

  it('a saved link survives a reload', () => {
    const storage = memoryStorage();
    saveState(addLink(s0, link, TODAY), { storage });
    const back = loadState({ storage, today: TODAY });
    expect(back.links).toEqual([link]);
    expect(back.playlist).toEqual(['wordle', link.id]);
  });

  it('drops stored links we would never have made, and their places in the playlist', () => {
    const evil = { id: linkId('javascript:alert(1)'), name: 'Click me', url: 'javascript:alert(1)' };
    const raw = { playlist: ['wordle', evil.id, link.id, 'link-orphan'], links: [evil, link, link] };
    const state = loadState({ storage: memoryStorage({ [KEY]: JSON.stringify(raw) }), today: TODAY });
    expect(state.links).toEqual([link]);
    expect(state.playlist).toEqual(['wordle', link.id]);
  });
});

describe('browserStorage (#21)', () => {
  it('remembers in memory while the real storage refuses, and goes back to it when it can', () => {
    const data = {};
    let full = true;
    const real = {
      getItem: (k) => data[k] ?? null,
      setItem(k, v) {
        if (full) throw new Error('full');
        data[k] = v;
      },
    };
    data.a = 'old';
    const s = browserStorage(() => real);
    s.setItem('a', 'new');
    expect(s.getItem('a')).toBe('new');
    full = false;
    s.setItem('a', 'newer');
    data.a = 'from another tab';
    expect(s.getItem('a')).toBe('from another tab');
    const blocked = browserStorage(() => {
      throw new Error('blocked');
    });
    expect(blocked.getItem('a')).toBeNull();
    blocked.setItem('a', '1');
    expect(blocked.getItem('a')).toBe('1');
  });
});
