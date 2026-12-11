// Per-browser state, kept in localStorage.
// Bump the key's version if the shape changes incompatibly.
// Storage and today's date can be passed in, so tests don't depend on the clock or a browser.

export const KEY = 'dailies:v1';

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

/** Load state, clearing the played list if it belongs to a day other than `today`. */
export function loadState({ storage = globalThis.localStorage, today = todayKey() } = {}) {
  const raw = read(storage);
  return {
    favorites: Array.isArray(raw.favorites) ? raw.favorites : [],
    played:
      raw.played?.date === today && Array.isArray(raw.played.ids)
        ? raw.played
        : { date: today, ids: [] },
  };
}

export function saveState(state, { storage = globalThis.localStorage } = {}) {
  try {
    storage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Storage full or unavailable (e.g. private mode): the site still works, it just won't remember.
  }
}

export function toggleIn(list, id) {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}
