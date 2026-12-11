import './styles.css';
import { CATEGORIES, GAMES } from './data/games.js';
import {
  loadState,
  markPlayed,
  msUntilNextMidnight,
  rollOver,
  saveState,
  todayKey,
  toggleFavorite,
  togglePlayed,
} from './lib/storage.js';
import { escapeHtml } from './lib/html.js';
import { gameCard } from './components/gameCard.js';

let state = loadState();
const ui = { query: '', category: 'all' };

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
      <div class="progress" aria-live="polite">
        <div class="progress-text"></div>
        <div class="progress-bar"><span></span></div>
      </div>
    </div>
  </header>
  <main class="container">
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
  </main>
  <footer class="site-footer container">
    <p>Progress resets at midnight and is saved in this browser only.</p>
  </footer>
`;

const els = {
  grid: app.querySelector('.grid'),
  empty: app.querySelector('.empty'),
  search: app.querySelector('.search'),
  filters: app.querySelector('.filters'),
  progressText: app.querySelector('.progress-text'),
  progressBar: app.querySelector('.progress-bar span'),
};

function matches(game) {
  if (ui.category !== 'all' && game.category !== ui.category) return false;
  const q = ui.query.trim().toLowerCase();
  if (!q) return true;
  const haystack = [game.name, game.description, CATEGORIES[game.category]?.label, ...(game.tags ?? [])]
    .join(' ')
    .toLowerCase();
  return haystack.includes(q);
}

function render() {
  // Never draw yesterday's progress, even if the day changed while the tab sat open.
  state = rollOver(state, todayKey());
  const { favorites, played } = state;

  // Pinned games first; otherwise keep the order from games.js.
  const visible = GAMES.filter(matches).sort(
    (a, b) => favorites.includes(b.id) - favorites.includes(a.id),
  );

  els.grid.innerHTML = visible
    .map((game) =>
      gameCard(game, {
        categoryLabel: CATEGORIES[game.category]?.label ?? game.category,
        played: played.ids.includes(game.id),
        favorite: favorites.includes(game.id),
      }),
    )
    .join('');
  els.empty.hidden = visible.length > 0;

  const done = GAMES.filter((g) => played.ids.includes(g.id)).length;
  els.progressText.textContent = `${done} of ${GAMES.length} played today`;
  els.progressBar.style.width = `${(done / GAMES.length) * 100}%`;

  for (const btn of els.filters.querySelectorAll('.filter')) {
    const on = btn.dataset.category === ui.category;
    btn.classList.toggle('is-active', on);
    btn.setAttribute('aria-pressed', on);
  }
}

/** Apply a change from storage.js (each takes state, id and today) and save it. */
function apply(change, id) {
  state = change(state, id, todayKey());
  saveState(state);
  render();
}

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
    setTimeout(() => apply(markPlayed, id));
  } else if (action === 'played') {
    apply(togglePlayed, id);
  } else if (action === 'favorite') {
    apply(toggleFavorite, id);
  }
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
