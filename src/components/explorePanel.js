import { escapeHtml } from '../lib/html.js';

/**
 * The Explore view. Buttons carry data-ex (play, playlist, next, reshuffle, jump) or
 * data-explore-category; main.js handles them.
 *
 * view: {
 *   status: 'showing' | 'finished' | 'empty',
 *   game, categoryLabel, played, inPlaylist,  (when showing)
 *   position, total,                          (how far through this run)
 *   upNext: [games], blocked,
 *   categories: [{ key, label }], category,
 * }
 */
export function explorePanel(view) {
  const chips = [{ key: 'all', label: 'All' }, ...view.categories]
    .map(
      ({ key, label }) => `<button type="button" class="filter${key === view.category ? ' is-active' : ''}"
        data-explore-category="${escapeHtml(key)}" aria-pressed="${key === view.category}">${escapeHtml(label)}</button>`,
    )
    .join('');

  return `
    <div class="explore-head">
      <h2 class="explore-title">Explore</h2>
      <p class="explore-sub">Games that aren't in your playlist, in a random order. Try one, keep going,
        and add any you like.</p>
      <div class="filters" role="group" aria-label="Explore a category">${chips}</div>
    </div>
    ${body(view)}
  `;
}

function body(view) {
  if (view.status === 'empty') {
    return `<div class="explore-card explore-message">
      <p>${
        view.category === 'all'
          ? "Every game is already in your playlist. Nothing left to discover, for now."
          : 'Every game in this category is already in your playlist.'
      }</p>
      <a class="btn" href="#today">Back to today</a>
    </div>`;
  }

  if (view.status === 'finished') {
    return `<div class="explore-card explore-message">
      <p><strong>You've seen them all.</strong> That's every game outside your playlist${
        view.category === 'all' ? '' : ' in this category'
      }.</p>
      <button class="btn btn-play" type="button" data-ex="reshuffle">↻ Shuffle again</button>
    </div>`;
  }

  const g = view.game;
  const name = escapeHtml(g.name);
  const blocked = view.blocked
    ? `<p class="runner-blocked" role="alert">Your browser blocked the game window.
         <a href="${escapeHtml(g.url)}" target="dailies-player" data-ex="manual">Open ${name}</a>
         or allow pop-ups for this site.</p>`
    : '';
  const next = view.upNext.length
    ? `<div class="up-next">
        <h3 class="up-next-title">Up next</h3>
        <ol class="up-next-list">${view.upNext
          .map(
            (n) => `<li><button class="link-btn" type="button" data-ex="jump" data-id="${escapeHtml(n.id)}"
              aria-label="Skip ahead to ${escapeHtml(n.name)}">${escapeHtml(n.name)}</button></li>`,
          )
          .join('')}</ol>
      </div>`
    : '';

  return `
    <article class="explore-card" data-id="${escapeHtml(g.id)}">
      <div class="explore-meta">
        <span class="chip">${escapeHtml(view.categoryLabel)}</span>
        <span class="explore-count">${view.position} of ${view.total}</span>
      </div>
      <h3 class="explore-name">${name}</h3>
      <p class="explore-desc">${escapeHtml(g.description ?? '')}</p>
      ${view.played ? '<p class="explore-played">✓ Played today</p>' : ''}
      ${blocked}
      <div class="explore-actions">
        <button class="btn btn-play" type="button" data-ex="play">▶ Play ${name}</button>
        <button class="btn${view.inPlaylist ? ' is-added' : ''}" type="button" data-ex="playlist"
          aria-pressed="${view.inPlaylist}">${view.inPlaylist ? '✓ In your playlist' : '+ Add to playlist'}</button>
        <button class="btn" type="button" data-ex="next">Next game →</button>
      </div>
    </article>
    ${next}
  `;
}
