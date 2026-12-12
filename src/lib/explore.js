// Explore's rules, kept free of the browser so they can be tested. The random source is passed in,
// so tests can use a seeded one.

/** A shuffled copy of `items` (Fisher–Yates). `random` returns a number in [0, 1), like Math.random. */
export function shuffle(items, random = Math.random) {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Ids of the games Explore offers: those not in the playlist, in `category` ('all' for any). */
export function explorePool(games, playlist, category = 'all') {
  return games
    .filter((g) => !playlist.includes(g.id) && (category === 'all' || g.category === category))
    .map((g) => g.id);
}

/**
 * A new Explore run over `pool`: { order, pos } with pos on the first game, or -1 if there are none.
 * No game repeats within a run.
 */
export function newRun(pool, random = Math.random) {
  const order = shuffle(pool, random);
  return { order, pos: order.length ? 0 : -1 };
}

/**
 * The position of the next game in `order` after `pos` that `isAvailable` still accepts (games
 * added to the playlist mid-run drop out), or -1 when the run has none left.
 */
export function nextIndex(order, pos, isAvailable) {
  for (let i = pos + 1; i < order.length; i++) if (isAvailable(order[i])) return i;
  return -1;
}

/** Up to `n` ids that come after `pos`, skipping those no longer available. */
export function upNext(order, pos, isAvailable, n = 3) {
  return order.slice(pos + 1).filter(isAvailable).slice(0, n);
}
