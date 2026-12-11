import { escapeHtml } from '../lib/html.js';

/**
 * Markup for one game card. Buttons carry data-action / data-id;
 * main.js handles the clicks with one delegated listener.
 */
export function gameCard(game, { categoryLabel, played, favorite }) {
  const id = escapeHtml(game.id);
  const name = escapeHtml(game.name);
  return `
    <article class="card${played ? ' is-played' : ''}" data-id="${id}">
      <header class="card-head">
        <span class="chip chip-${escapeHtml(game.category)}">${escapeHtml(categoryLabel)}</span>
        <button class="icon-btn fav${favorite ? ' is-on' : ''}" type="button"
          data-action="favorite" data-id="${id}"
          aria-pressed="${favorite}" aria-label="${favorite ? 'Unpin' : 'Pin'} ${name}"
          title="${favorite ? 'Unpin' : 'Pin to top'}">★</button>
      </header>
      <h2 class="card-title">${name}</h2>
      <p class="card-desc">${escapeHtml(game.description ?? '')}</p>
      <footer class="card-foot">
        <a class="btn btn-play" href="${escapeHtml(game.url)}" target="_blank" rel="noopener noreferrer"
          data-action="play" data-id="${id}">Play</a>
        <button class="btn btn-done" type="button"
          data-action="played" data-id="${id}" aria-pressed="${played}">
          ${played ? '✓ Done' : 'Mark done'}
        </button>
      </footer>
    </article>
  `;
}
