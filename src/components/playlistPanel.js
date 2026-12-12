import { escapeHtml } from '../lib/html.js';

/**
 * The daily playlist: its games in order with today's status, controls to reorder or remove
 * them, and the button that starts the runner. `games` are catalogue entries or the user's own links
 * ({ own: true, host }), in playlist order.
 */
export function playlistPanel(games, { playedIds, running }) {
  const done = games.filter((g) => playedIds.includes(g.id)).length;
  const left = games.length - done;

  let start = '';
  if (games.length > 0 && !running) {
    start =
      left === 0
        ? `<span class="playlist-finished">All done for today</span>`
        : `<button class="btn btn-play" type="button" data-run="start">
             ▶ ${done === 0 ? 'Play my playlist' : `Continue (${left} left)`}
           </button>`;
  }

  const items = games
    .map((g, i) => {
      const id = escapeHtml(g.id);
      const name = escapeHtml(g.name);
      const isDone = playedIds.includes(g.id);
      return `
        <li class="pl-item${isDone ? ' is-played' : ''}">
          <span class="pl-num">${i + 1}</span>
          <span class="pl-label">
            <span class="pl-name">${name}</span>
            ${g.own ? `<span class="pl-own" title="${escapeHtml(g.url)}">Your link · ${escapeHtml(g.host)}</span>` : ''}
          </span>
          <span class="pl-status">${isDone ? '✓ Done' : ''}</span>
          <span class="pl-actions">
            <button class="icon-btn" type="button" data-pl="up" data-id="${id}"
              aria-label="Move ${name} up"${i === 0 ? ' disabled' : ''}>↑</button>
            <button class="icon-btn" type="button" data-pl="down" data-id="${id}"
              aria-label="Move ${name} down"${i === games.length - 1 ? ' disabled' : ''}>↓</button>
            <button class="icon-btn" type="button" data-pl="remove" data-id="${id}"
              aria-label="Remove ${name} from your playlist">✕</button>
          </span>
        </li>`;
    })
    .join('');

  return `
    <div class="playlist-head">
      <h2 class="playlist-title">Your daily playlist</h2>
      ${games.length ? `<span class="playlist-count">${done} of ${games.length} done today</span>` : ''}
      ${start}
    </div>
    ${
      games.length
        ? `<ol class="pl-items">${items}</ol>`
        : `<p class="playlist-empty">Add the games you play every day with <strong>+ Playlist</strong> below,
             then play through them here in one go.</p>`
    }
  `;
}
