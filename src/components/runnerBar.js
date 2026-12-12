import { escapeHtml } from '../lib/html.js';

/**
 * The "now playing" bar shown while the playlist runner is going.
 * `runner`: { current: game | null, finished, blocked, position, total, left }.
 */
export function runnerBar(runner) {
  if (runner.finished) {
    return `
      <p class="runner-text"><strong>All done for today.</strong> That's your whole playlist.</p>
      <div class="runner-actions">
        <button class="btn" type="button" data-run="stop">Close</button>
      </div>`;
  }

  const game = runner.current;
  const name = escapeHtml(game.name);
  const blocked = runner.blocked
    ? `<p class="runner-blocked" role="alert">Your browser blocked the game window.
         <a href="${escapeHtml(game.url)}" target="dailies-player" data-run="manual">Open ${name}</a>
         or allow pop-ups for this site.</p>`
    : '';

  return `
    <p class="runner-text">
      Now playing <strong>${name}</strong>
      <span class="runner-meta">${runner.position ? `${runner.position} of ${runner.total} · ` : ''}${
        runner.left === 0 ? 'the last one' : `${runner.left} left after this`
      }</span>
    </p>
    ${blocked}
    <div class="runner-actions">
      <button class="btn btn-play" type="button" data-run="done">Done, next ▶</button>
      <button class="btn" type="button" data-run="skip">Skip</button>
      <button class="btn" type="button" data-run="reopen">Reopen</button>
      <button class="btn" type="button" data-run="stop">Stop</button>
    </div>`;
}
