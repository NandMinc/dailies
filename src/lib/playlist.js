// The playlist runner's rules, kept free of the browser so they can be tested.

/**
 * The next game to play from `playlist` (ids in order), or null when every game in it is done.
 *
 * Starts looking just after `after` (the game being left; null to start from the top) and wraps
 * round, so the game being left comes last. Games not yet played and not skipped come first; games
 * skipped this session come round again only after those, in the same order.
 */
export function nextGame(playlist, playedIds, { after = null, skipped = [] } = {}) {
  const start = after === null ? 0 : playlist.indexOf(after) + 1; // indexOf -1 (gone) → from the top
  const rotated = [...playlist.slice(start), ...playlist.slice(0, start)];
  const todo = rotated.filter((id) => !playedIds.includes(id));
  return todo.find((id) => !skipped.includes(id)) ?? todo[0] ?? null;
}

/** How far through the playlist today is: { done, total }. */
export function playlistProgress(playlist, playedIds) {
  return { done: playlist.filter((id) => playedIds.includes(id)).length, total: playlist.length };
}
