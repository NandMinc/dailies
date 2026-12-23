// Per-browser state, kept in localStorage.
// Bump the key's version if the shape changes incompatibly.
// Storage and today's date can be passed in, so tests don't depend on the clock or a browser.

import { validStoredLink } from './links.js';

export const KEY = 'dailies:v1';

/**
 * The browser's storage, or a stand-in that remembers until the page is closed (#21). Reading `localStorage`
 * throws when the browser blocks site data, and saving throws when it's full; without the stand-in the page was blank,
 * or went back to the older saved state each time its tab came back into view.
 */
export function browserStorage(get = () => globalThis.localStorage) {
  const memory = new Map();
  return {
    getItem(key) {
      if (memory.has(key)) return memory.get(key);
      try {
        return get().getItem(key);
      } catch {
        return null;
      }
    },
    setItem(key, value) {
      try {
        get().setItem(key, value);
        memory.delete(key);
      } catch {
        memory.set(key, value);
      }
    },
  };
}
const browser = browserStorage();

/** A date's calendar day in the local time zone, as YYYY-MM-DD. */
export function todayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function read(storage) {
  try {
    return JSON.parse(storage.getItem(KEY)) ?? {};
  } catch {
    return {};
  }
}

const ids = (list) => (Array.isArray(list) ? [...new Set(list.filter((x) => typeof x === 'string'))] : null);

/**
 * Load state: { playlist: [ids in order], links: [{ id, name, url }], played: { date, ids } }.
 * The played list is cleared if it belongs to a day other than `today`. Pins saved before playlists
 * existed (`favorites`) become the playlist, in the order they were pinned. Users' own links (#15) are
 * checked again as they load: one we'd never have made (a `javascript:` link put in by hand) is dropped,
 * and so is its place in the playlist.
 */
export function loadState({ storage = browser, today = todayKey() } = {}) {
  const raw = read(storage);
  const links = [];
  for (const link of Array.isArray(raw.links) ? raw.links.map(validStoredLink).filter(Boolean) : []) {
    if (!links.some((l) => l.id === link.id)) links.push(link);
  }
  const playlist = (ids(raw.playlist) ?? ids(raw.favorites) ?? []).filter(
    (id) => !id.startsWith('link-') || links.some((l) => l.id === id),
  );
  return {
    playlist,
    links,
    played:
      raw.played?.date === today && Array.isArray(raw.played.ids)
        ? raw.played
        : { date: today, ids: [] },
  };
}

export function saveState(state, { storage = browser } = {}) {
  try {
    storage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Can't be saved: the site still works, it just won't remember.
  }
}

export function toggleIn(list, id) {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

/**
 * The state as of `today`: if its played list is from another day, start today's empty.
 * Every change below rolls over first, so a tab left open past midnight never shows
 * yesterday's games as played, nor saves today's plays under yesterday's date.
 */
export function rollOver(state, today) {
  return state.played.date === today ? state : { ...state, played: { date: today, ids: [] } };
}

/** Mark a game played today (no change if it already is). */
export function markPlayed(state, id, today) {
  const s = rollOver(state, today);
  return s.played.ids.includes(id) ? s : { ...s, played: { ...s.played, ids: [...s.played.ids, id] } };
}

/** Flip a game between played and not played today. */
export function togglePlayed(state, id, today) {
  const s = rollOver(state, today);
  return { ...s, played: { ...s.played, ids: toggleIn(s.played.ids, id) } };
}

/** Add a game to the end of the daily playlist, or take it out. (Rolls over too, so what's saved is current.) */
export function togglePlaylist(state, id, today) {
  const s = rollOver(state, today);
  return { ...s, playlist: toggleIn(s.playlist, id) };
}

/** Add one of the user's own links ({ id, name, url }, already checked) to the end of the playlist. */
export function addLink(state, link, today) {
  const s = rollOver(state, today);
  if (s.links.some((l) => l.id === link.id)) return s;
  return { ...s, links: [...s.links, link], playlist: [...s.playlist, link.id] };
}

/** Take one of the user's own links out of the playlist; it only lives there, so it's gone. */
export function removeLink(state, id, today) {
  const s = rollOver(state, today);
  return { ...s, links: s.links.filter((l) => l.id !== id), playlist: s.playlist.filter((x) => x !== id) };
}

/** Move a game in the playlist by `by` places (-1 up, 1 down); no change past either end. */
export function moveInPlaylist(state, id, by, today) {
  const s = rollOver(state, today);
  const from = s.playlist.indexOf(id);
  const to = from + by;
  if (from === -1 || to < 0 || to >= s.playlist.length) return s;
  const playlist = [...s.playlist];
  playlist.splice(from, 1);
  playlist.splice(to, 0, id);
  return { ...s, playlist };
}

/** Milliseconds from `now` until the next local midnight (DST-safe: built from calendar fields). */
export function msUntilNextMidnight(now) {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return next.getTime() - now.getTime();
}
