import './styles.css';
import { CATEGORIES, GAMES } from './data/games.js';
import {
  loadState,
  markPlayed,
  moveInPlaylist,
  msUntilNextMidnight,
  rollOver,
  saveState,
  todayKey,
  togglePlaylist,
  togglePlayed,
  addLink,
  removeLink,
} from './lib/storage.js';
import { catalogueMatch, cleanLabel, hostLabel, linkId, parseLink } from './lib/links.js';
import { nextGame, playlistProgress } from './lib/playlist.js';
import { explorePool, newRun, nextIndex, upNext } from './lib/explore.js';
import { escapeHtml } from './lib/html.js';
import { gameCard } from './components/gameCard.js';
import { playlistPanel } from './components/playlistPanel.js';
import { runnerBar } from './components/runnerBar.js';
import { explorePanel } from './components/explorePanel.js';

/** The named tab every game in a playlist run opens in, so the run reuses one tab. */
const PLAYER_TAB = 'dailies-player';

const GAME_BY_ID = new Map(GAMES.map((g) => [g.id, g]));

/** A playlist entry by id: a catalogue game, or one of the user's own links (#15). */
function itemById(id) {
  const game = GAME_BY_ID.get(id);
  if (game) return game;
  const link = state.links.find((l) => l.id === id);
  return link && { ...link, own: true, host: hostLabel(link.url) };
}

let state = loadState();
const ui = { query: '', category: 'all' };

// The playlist runner, for this page visit only. `current` is the game in the player tab;
// `skipped` holds games skipped this run, which come round again after the rest.
const runner = { current: null, skipped: [], finished: false, blocked: false };

// Explore, for this page visit only: a shuffled `order` of games outside the playlist and the
// position in it. Started the first time Explore is shown, and again on "Shuffle again" or a new
// category. (Rules in src/lib/explore.js.)
const explore = { category: 'all', order: [], pos: -1, started: false, blocked: false };

/** Which view the URL asks for: #explore, or Today for anything else. */
const viewFromHash = () => (location.hash === '#explore' ? 'explore' : 'today');
ui.view = viewFromHash();

// Only offer filters for categories that actually have games.
const usedCategories = Object.keys(CATEGORIES).filter((key) =>
  GAMES.some((g) => g.category === key),
);

const app = document.getElementById('app');
app.innerHTML = `
  <header class="site-header">
    <div class="container header-inner">
      <h1 class="logo">Dailies</h1>
      <p class="tagline">All your daily puzzles in one place.</p>
      <nav class="views" aria-label="Views">
        <a class="view-link" href="#today" data-view="today">Today</a>
        <a class="view-link" href="#explore" data-view="explore">Explore</a>
      </nav>
      <div class="progress" aria-live="polite">
        <div class="progress-text"></div>
        <div class="progress-bar"><span></span></div>
      </div>
    </div>
  </header>
  <main class="container">
    <section class="view-explore" aria-label="Explore" hidden></section>
    <div class="view-today">
    <section class="playlist" aria-label="Your daily playlist"></section>
    <details class="add-link">
      <summary>+ Add your own link</summary>
      <form class="link-form" novalidate>
        <div class="link-fields">
          <label class="field"><span>Link</span>
            <input name="url" type="text" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false"
              placeholder="e.g. wafflegame.net" /></label>
          <label class="field"><span>Name <em>(optional)</em></span>
            <input name="label" type="text" maxlength="40" autocomplete="off" placeholder="We'll use the page's title" /></label>
        </div>
        <button class="btn btn-play" type="submit">Check and add</button>
        <p class="link-status" role="status" aria-live="polite"></p>
      </form>
      <p class="link-note">Your links are yours alone and open in a tab. Before adding one we check that
        it really loads, so every button goes somewhere.</p>
    </details>
    <h2 class="section-title">All games</h2>
    <div class="toolbar">
      <input class="search" type="search" placeholder="Search games…" aria-label="Search games" />
      <div class="filters" role="group" aria-label="Filter by category">
        ${['all', ...usedCategories]
          .map(
            (key) => `<button type="button" class="filter" data-category="${key}">
              ${escapeHtml(key === 'all' ? 'All' : CATEGORIES[key].label)}
            </button>`,
          )
          .join('')}
      </div>
    </div>
    <section class="grid" aria-label="Games"></section>
    <p class="empty" hidden>No games match that search.</p>
    </div>
  </main>
  <footer class="site-footer container">
    <p>Progress resets at midnight. Your playlist and progress are saved in this browser only, for now.</p>
  </footer>
  <aside class="runner" aria-label="Playlist runner" aria-live="polite" hidden></aside>
`;

const els = {
  playlist: app.querySelector('.playlist'),
  linkForm: app.querySelector('.link-form'),
  linkStatus: app.querySelector('.link-status'),
  today: app.querySelector('.view-today'),
  explore: app.querySelector('.view-explore'),
  viewLinks: app.querySelectorAll('.view-link'),
  runner: app.querySelector('.runner'),
  grid: app.querySelector('.grid'),
  empty: app.querySelector('.empty'),
  search: app.querySelector('.search'),
  filters: app.querySelector('.filters'),
  progressText: app.querySelector('.progress-text'),
  progressBar: app.querySelector('.progress-bar span'),
};

/** The playlist's games, in order, skipping any id no longer in the catalogue. */
function playlistGames() {
  return state.playlist.map(itemById).filter(Boolean);
}

function playlistIds() {
  return playlistGames().map((g) => g.id);
}

function matches(game) {
  if (ui.category !== 'all' && game.category !== ui.category) return false;
  const q = ui.query.trim().toLowerCase();
  if (!q) return true;
  const haystack = [game.name, game.description, CATEGORIES[game.category]?.label, ...(game.tags ?? [])]
    .join(' ')
    .toLowerCase();
  return haystack.includes(q);
}

// Redrawing replaces buttons, so remember which one had focus and put focus back on its successor.
const FOCUS_KEYS = ['action', 'pl', 'run', 'category', 'ex', 'exploreCategory'];
function focusKey() {
  const el = document.activeElement;
  if (!el || !app.contains(el) || !el.dataset) return null;
  const key = FOCUS_KEYS.find((k) => el.dataset[k]);
  return key ? { key, value: el.dataset[key], id: el.dataset.id } : null;
}
function restoreFocus(f) {
  if (!f || app.contains(document.activeElement)) return;
  const attr = (k) => `data-${k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}`;
  let sel = `[${attr(f.key)}="${CSS.escape(f.value)}"]`;
  if (f.id) sel += `[data-id="${CSS.escape(f.id)}"]`;
  const el = app.querySelector(sel);
  if (el && !el.disabled) el.focus();
}

function render() {
  const focused = focusKey();

  // Never draw yesterday's progress, even if the day changed while the tab sat open.
  state = rollOver(state, todayKey());
  // The game being played can go: one of the user's own links, removed here or in another tab (#21)
  if (runner.current && !itemById(runner.current)) stopRunner();
  const playedIds = state.played.ids;
  const games = playlistGames();

  els.playlist.innerHTML = playlistPanel(games, { playedIds, running: Boolean(runner.current) });

  els.grid.innerHTML = GAMES.filter(matches)
    .map((game) =>
      gameCard(game, {
        categoryLabel: CATEGORIES[game.category]?.label ?? game.category,
        played: playedIds.includes(game.id),
        inPlaylist: state.playlist.includes(game.id),
      }),
    )
    .join('');
  els.empty.hidden = els.grid.children.length > 0;

  // The header counts the playlist once there is one; until then, every game.
  const { done, total } = games.length
    ? playlistProgress(playlistIds(), playedIds)
    : { done: GAMES.filter((g) => playedIds.includes(g.id)).length, total: GAMES.length };
  els.progressText.textContent = games.length
    ? `${done} of ${total} in your playlist done today`
    : `${done} of ${total} played today`;
  els.progressBar.style.width = `${total ? (done / total) * 100 : 0}%`;

  const showRunner = Boolean(runner.current) || runner.finished;
  els.runner.hidden = !showRunner;
  app.classList.toggle('has-runner', showRunner);
  if (showRunner) {
    const ids = playlistIds();
    const current = runner.current && itemById(runner.current);
    els.runner.innerHTML = runnerBar({
      current,
      finished: runner.finished,
      blocked: runner.blocked,
      position: current ? ids.indexOf(current.id) + 1 : 0,
      total: ids.length,
      left: ids.filter((id) => id !== runner.current && !playedIds.includes(id)).length,
    });
  }

  // Views: Today (the playlist and every game) or Explore.
  els.today.hidden = ui.view !== 'today';
  els.explore.hidden = ui.view !== 'explore';
  for (const link of els.viewLinks) {
    if (link.dataset.view === ui.view) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (ui.view === 'explore') els.explore.innerHTML = explorePanel(exploreView());

  for (const btn of els.filters.querySelectorAll('.filter')) {
    const on = btn.dataset.category === ui.category;
    btn.classList.toggle('is-active', on);
    btn.setAttribute('aria-pressed', on);
  }

  restoreFocus(focused);
}

/** Apply a change from storage.js (each takes state, id, [extra,] today) and save it. */
function apply(change, id, ...extra) {
  state = change(state, id, ...extra, todayKey());
  saveState(state);
}

// --- The playlist runner ---

/**
 * Open a game in the player tab. Must run inside the click handler, or pop-up blockers stop it.
 * Reusing the tab name sends the same tab to each game. If that tab was closed, or a game's site
 * cut the link to it (Cross-Origin-Opener-Policy, as LinkedIn's Queens does), the browser opens
 * a fresh tab instead.
 */
function openInPlayer(id) {
  const game = itemById(id);
  runner.current = id;
  runner.finished = false;
  const win = window.open(game.url, PLAYER_TAB);
  runner.blocked = !win;
  win?.focus();
}

/** Move on from the current game: open the next one, or finish if the playlist is done. */
function advance() {
  const id = nextGame(playlistIds(), state.played.ids, { after: runner.current, skipped: runner.skipped });
  if (id) {
    openInPlayer(id);
  } else {
    runner.current = null;
    runner.finished = true;
    runner.blocked = false;
  }
}

function stopRunner() {
  Object.assign(runner, { current: null, skipped: [], finished: false, blocked: false });
}

function onRun(action) {
  if (action === 'start') {
    stopRunner();
    advance();
  } else if (action === 'done') {
    apply(markPlayed, runner.current);
    advance();
  } else if (action === 'skip') {
    if (!runner.skipped.includes(runner.current)) runner.skipped.push(runner.current);
    const id = nextGame(playlistIds(), state.played.ids, { after: runner.current, skipped: runner.skipped });
    if (id && id !== runner.current) openInPlayer(id); // otherwise it's the only game left: stay on it
  } else if (action === 'reopen') {
    openInPlayer(runner.current);
  } else if (action === 'stop') {
    stopRunner();
  } else if (action === 'manual') {
    // The "Open <game>" link shown when the pop-up was blocked: let it open, then clear the notice.
    setTimeout(() => {
      runner.blocked = false;
      render();
    });
    return;
  }
  render();
}

// --- Explore ---

const notInPlaylist = (id) => !state.playlist.includes(id);

function startExplore() {
  Object.assign(explore, newRun(explorePool(GAMES, state.playlist, explore.category)), {
    started: true,
    blocked: false,
  });
}

/** What the Explore panel shows now (see src/components/explorePanel.js). */
function exploreView() {
  if (!explore.started) startExplore();
  const categories = usedCategories.map((key) => ({ key, label: CATEGORIES[key].label }));
  const base = { categories, category: explore.category, total: explore.order.length };
  if (explore.order.length === 0) return { ...base, status: 'empty' };
  if (explore.pos === -1) return { ...base, status: 'finished' };

  const game = GAME_BY_ID.get(explore.order[explore.pos]);
  return {
    ...base,
    status: 'showing',
    game,
    categoryLabel: CATEGORIES[game.category]?.label ?? game.category,
    played: state.played.ids.includes(game.id),
    inPlaylist: state.playlist.includes(game.id),
    position: explore.pos + 1,
    upNext: upNext(explore.order, explore.pos, notInPlaylist).map((id) => GAME_BY_ID.get(id)),
    blocked: explore.blocked,
  };
}

function onExplore(action, id) {
  const current = explore.order[explore.pos];
  if (action === 'play') {
    // In the same player tab the runner uses; from the click itself, so pop-up blockers allow it.
    const win = window.open(GAME_BY_ID.get(current).url, PLAYER_TAB);
    explore.blocked = !win;
    win?.focus();
    apply(markPlayed, current);
  } else if (action === 'playlist') {
    apply(togglePlaylist, current);
  } else if (action === 'next') {
    explore.pos = nextIndex(explore.order, explore.pos, notInPlaylist);
    explore.blocked = false;
  } else if (action === 'jump') {
    explore.pos = explore.order.indexOf(id);
    explore.blocked = false;
  } else if (action === 'reshuffle') {
    startExplore();
  } else if (action === 'manual') {
    setTimeout(() => {
      explore.blocked = false;
      render();
    });
    return;
  }
  render();
}

// --- Users' own links (#15) ---

let linkBusy = false;

/** Show where adding a link got to. kind: busy | error | ok | warn | match. `html` is already escaped. */
function linkStatus(kind, html) {
  els.linkStatus.className = `link-status is-${kind}`;
  els.linkStatus.innerHTML = html;
}

/**
 * Ask our server whether a link really loads (/api/check-link, #16). Resolves with its verdict, or
 * { verdict: 'unchecked' } where the server has no such endpoint (the dev server, or before #16 is
 * deployed), or { verdict: 'error' } when the check itself couldn't be made.
 */
async function checkLinkRemotely(url) {
  try {
    const res = await fetch(`/api/check-link?url=${encodeURIComponent(url)}`, { headers: { accept: 'application/json' } });
    const type = res.headers.get('content-type') ?? '';
    if (res.status === 404 || !type.includes('application/json')) return { verdict: 'unchecked' };
    if (res.status === 429) return { verdict: 'error', reason: 'Too many checks in a row. Wait a minute and try again.' };
    const body = await res.json();
    if (!res.ok) return { verdict: 'error', reason: body.reason ?? "Couldn't check that link right now. Try again." };
    return body;
  } catch {
    return { verdict: 'error', reason: "Couldn't check that link right now. Check your connection and try again." };
  }
}

async function onAddLink(e) {
  e.preventDefault();
  if (linkBusy) return;
  const { url: urlInput, label: labelInput } = els.linkForm.elements;
  // Read both now: the user may type the next link while this one is checked.
  const typed = { url: urlInput.value, label: labelInput.value };
  const parsed = parseLink(typed.url);
  if (!parsed.ok) {
    linkStatus('error', escapeHtml(parsed.error));
    return urlInput.focus();
  }

  // One of our games? Then add that: it gets Explore, embedding and everything else ours do.
  const match = catalogueMatch(parsed.url, GAMES);
  if (match) {
    const name = escapeHtml(match.name);
    return state.playlist.includes(match.id)
      ? linkStatus('match', `That's <strong>${name}</strong>, one of our games, and it's already in your playlist.`)
      : linkStatus(
          'match',
          `That's <strong>${name}</strong>, one of our games.
           <button class="btn" type="button" data-lf="add-game" data-id="${escapeHtml(match.id)}">Add ${name} instead</button>`,
        );
  }

  const id = linkId(parsed.url);
  if (state.links.some((l) => l.id === id)) return linkStatus('error', 'That link is already in your playlist.');

  linkBusy = true;
  els.linkForm.querySelector('[type="submit"]').disabled = true;
  linkStatus('busy', 'Checking that the link works…');
  const result = await checkLinkRemotely(parsed.url);
  linkBusy = false;
  els.linkForm.querySelector('[type="submit"]').disabled = false;

  if (!['ok', 'unverified', 'unchecked'].includes(result.verdict)) {
    linkStatus('error', `Not added: ${escapeHtml(result.reason ?? "that link doesn't work.")}`);
    return urlInput.focus();
  }
  const name = cleanLabel(typed.label) || cleanLabel(result.title) || hostLabel(parsed.url);
  apply(addLink, { id, name, url: parsed.url });
  // Clear what was added, but not anything typed since.
  if (urlInput.value === typed.url) urlInput.value = '';
  if (labelInput.value === typed.label) labelInput.value = '';
  render();
  const added = `Added <strong>${escapeHtml(name)}</strong>.`;
  if (result.verdict === 'ok') linkStatus('ok', `${added} It works.`);
  else if (result.verdict === 'unverified') {
    linkStatus('warn', `${added} The site is there, but it didn't let us test the page itself.`);
  } else linkStatus('warn', `${added} It's a valid web address, but we couldn't test that it loads from here.`);
  urlInput.focus();
}

els.linkForm.addEventListener('submit', onAddLink);
els.linkForm.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-lf="add-game"]');
  if (!btn) return;
  const game = GAME_BY_ID.get(btn.dataset.id);
  if (!state.playlist.includes(game.id)) apply(togglePlaylist, game.id);
  els.linkForm.reset();
  render();
  linkStatus('ok', `Added <strong>${escapeHtml(game.name)}</strong> to your playlist.`);
  els.linkForm.elements.url.focus();
});

// --- Events ---

window.addEventListener('hashchange', () => {
  ui.view = viewFromHash();
  render();
  window.scrollTo(0, 0);
});

els.explore.addEventListener('click', (e) => {
  const chip = e.target.closest('[data-explore-category]');
  if (chip) {
    explore.category = chip.dataset.exploreCategory;
    startExplore();
    return render();
  }
  const btn = e.target.closest('[data-ex]');
  if (btn) onExplore(btn.dataset.ex, btn.dataset.id);
});


els.search.addEventListener('input', (e) => {
  ui.query = e.target.value;
  render();
});

els.filters.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-category]');
  if (!btn) return;
  ui.category = btn.dataset.category;
  render();
});

els.grid.addEventListener('click', (e) => {
  const target = e.target.closest('[data-action]');
  if (!target) return;
  const { action, id } = target.dataset;

  if (action === 'play') {
    // Let the link open normally, then record that it was played. Deferred so the
    // re-render doesn't replace the link while the browser is still following it.
    setTimeout(() => {
      apply(markPlayed, id);
      render();
    });
    return;
  }
  if (action === 'played') apply(togglePlayed, id);
  else if (action === 'playlist') apply(togglePlaylist, id);
  render();
});

els.playlist.addEventListener('click', (e) => {
  const run = e.target.closest('[data-run]');
  if (run) return onRun(run.dataset.run);
  const btn = e.target.closest('[data-pl]');
  if (!btn) return;
  const { pl, id } = btn.dataset;
  if (pl === 'up') apply(moveInPlaylist, id, -1);
  else if (pl === 'down') apply(moveInPlaylist, id, 1);
  else if (pl === 'remove') apply(id.startsWith('link-') ? removeLink : togglePlaylist, id);
  render();
});

els.runner.addEventListener('click', (e) => {
  const run = e.target.closest('[data-run]');
  if (run) onRun(run.dataset.run);
});

// Pick up a new day (or changes from another tab) when the user comes back.
function refresh() {
  state = loadState();
  render();
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') refresh();
});
window.addEventListener('storage', refresh);

// Redraw just after each local midnight, for a tab left open and visible overnight.
// (Background tabs may delay the timer; the visibilitychange refresh covers those.)
function scheduleMidnight() {
  setTimeout(() => {
    refresh();
    scheduleMidnight();
  }, msUntilNextMidnight(new Date()) + 1000);
}
scheduleMidnight();

render();
