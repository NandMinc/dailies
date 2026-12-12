import { describe, expect, it } from 'vitest';
import { nextGame, playlistProgress } from './playlist.js';

const list = ['wordle', 'connections', 'strands', 'globle'];

describe('nextGame', () => {
  it('starts with the first game in the playlist', () => {
    expect(nextGame(list, [])).toBe('wordle');
  });

  it('starts with the first game not yet played today', () => {
    expect(nextGame(list, ['wordle', 'connections'])).toBe('strands');
  });

  it('goes on to the game after the one being left', () => {
    expect(nextGame(list, ['wordle'], { after: 'wordle' })).toBe('connections');
  });

  it('carries on after the game being left, not from the top, even if that game is not done', () => {
    // Nothing played yet, leaving connections: strands is next, wordle only after wrapping round.
    expect(nextGame(list, [], { after: 'connections' })).toBe('strands');
  });

  it('puts skipped games after the rest even when they come first in the order', () => {
    expect(nextGame(list, ['wordle'], { after: 'globle', skipped: ['connections'] })).toBe('strands');
  });

  it('wraps round to games earlier in the list that are still to play', () => {
    expect(nextGame(list, ['strands', 'globle'], { after: 'globle' })).toBe('wordle');
  });

  it('passes over games already played', () => {
    expect(nextGame(list, ['wordle', 'connections'], { after: 'wordle' })).toBe('strands');
  });

  it('brings skipped games back only after the rest', () => {
    // Skipped connections, then played strands: globle comes before connections comes round again.
    expect(nextGame(list, ['wordle', 'strands'], { after: 'strands', skipped: ['connections'] })).toBe('globle');
    expect(nextGame(list, ['wordle', 'strands', 'globle'], { after: 'globle', skipped: ['connections'] })).toBe(
      'connections',
    );
  });

  it('offers the skipped game again when it is the only one left', () => {
    expect(nextGame(list, ['wordle', 'strands', 'globle'], { after: 'connections', skipped: ['connections'] })).toBe(
      'connections',
    );
  });

  it('returns null when everything is done, or the playlist is empty', () => {
    expect(nextGame(list, list, { after: 'globle' })).toBeNull();
    expect(nextGame([], [])).toBeNull();
  });

  it('starts from the top if the game being left was removed from the playlist', () => {
    expect(nextGame(list, [], { after: 'framed' })).toBe('wordle');
  });
});

describe('playlistProgress', () => {
  it("counts only the playlist's games", () => {
    expect(playlistProgress(list, ['wordle', 'framed'])).toEqual({ done: 1, total: 4 });
    expect(playlistProgress([], ['wordle'])).toEqual({ done: 0, total: 0 });
  });
});
