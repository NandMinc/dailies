// Explore (#13) in real browsers, served by the real server. Game sites are blank stubs answered here.
import { expect, test } from '@playwright/test';
import { GAMES } from '../../src/data/games.js';

const TOTAL = GAMES.length;
const byName = new Map(GAMES.map((g) => [g.name, g]));
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('dailies:v1') ?? 'null'));

/** The game Explore is showing, as its catalogue entry. */
async function shown(page) {
  return byName.get((await page.locator('.explore-name').textContent()).trim());
}

test.beforeEach(async ({ context }) => {
  await context.route(/^https?:\/\/(?!127\.0\.0\.1[:/])/, (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>game</title>' }),
  );
});

test('the header switches between Today and Explore, with the URL and back button', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Today' })).toHaveAttribute('aria-current', 'page');
  await page.getByRole('link', { name: 'Explore' }).click();
  await expect(page).toHaveURL(/#explore$/);
  await expect(page.getByRole('heading', { name: 'Explore' })).toBeVisible();
  await expect(page.locator('.view-today')).toBeHidden();
  await expect(page.getByRole('link', { name: 'Explore' })).toHaveAttribute('aria-current', 'page');

  await page.goBack();
  await expect(page.locator('.view-today')).toBeVisible();
  await expect(page.locator('.view-explore')).toBeHidden();

  await page.goto('/#explore'); // a link straight to Explore works too
  await expect(page.locator('.explore-name')).toBeVisible();
});

test('shows every game outside the playlist once, then offers a new shuffle', async ({ page }) => {
  await page.goto('/');
  for (const id of ['wordle', 'connections']) await page.locator(`[data-action="playlist"][data-id="${id}"]`).click();
  await page.getByRole('link', { name: 'Explore' }).click();

  const seen = [];
  for (let i = 0; i < TOTAL - 2; i++) {
    const game = await shown(page);
    seen.push(game.id);
    await expect(page.locator('.explore-count')).toHaveText(`${i + 1} of ${TOTAL - 2}`);
    await page.getByRole('button', { name: 'Next game →' }).click();
  }
  expect(new Set(seen).size).toBe(TOTAL - 2); // no repeats
  expect(seen).not.toContain('wordle'); // nothing from the playlist
  expect(seen).not.toContain('connections');

  await expect(page.getByText("You've seen them all.")).toBeVisible();
  await page.getByRole('button', { name: '↻ Shuffle again' }).click();
  await expect(page.locator('.explore-count')).toHaveText(`1 of ${TOTAL - 2}`);
});

test('Play opens the game in the player tab and counts it as played', async ({ page, context }) => {
  await page.goto('/#explore');
  const game = await shown(page);
  const [player] = await Promise.all([
    context.waitForEvent('page'),
    page.getByRole('button', { name: `▶ Play ${game.name}` }).click(),
  ]);
  await expect(player).toHaveURL(game.url);
  await expect(page.locator('.explore-played')).toHaveText('✓ Played today');
  expect((await saved(page)).played.ids).toEqual([game.id]);

  // The next game reuses the same tab.
  await page.bringToFront();
  await page.getByRole('button', { name: 'Next game →' }).click();
  const second = await shown(page);
  await page.getByRole('button', { name: `▶ Play ${second.name}` }).click();
  await expect(player).toHaveURL(second.url);
  expect(context.pages()).toHaveLength(2);
});

test('adding to the playlist keeps the game on screen and drops it from what comes next', async ({ page }) => {
  await page.goto('/#explore');
  const firstUpNext = (await page.locator('.up-next-list button').first().textContent()).trim();

  // Skip ahead to the first "Up next" game and add it.
  await page.getByRole('button', { name: `Skip ahead to ${firstUpNext}` }).click();
  await expect(page.locator('.explore-name')).toHaveText(firstUpNext);
  await page.getByRole('button', { name: '+ Add to playlist' }).click();
  await expect(page.getByRole('button', { name: '✓ In your playlist' })).toHaveAttribute('aria-pressed', 'true');
  expect((await saved(page)).playlist).toEqual([byName.get(firstUpNext).id]);

  // Back on Today, it's in the playlist.
  await page.getByRole('link', { name: 'Today' }).click();
  await expect(page.locator('.pl-name')).toHaveText([firstUpNext]);
});

test('a category narrows Explore, and Next keeps keyboard focus', async ({ page }) => {
  await page.goto('/#explore');
  await page.locator('[data-explore-category="geography"]').click();
  const geography = GAMES.filter((g) => g.category === 'geography').length;
  await expect(page.locator('.explore-count')).toHaveText(`1 of ${geography}`);
  for (let i = 0; i < geography; i++) {
    expect((await shown(page)).category).toBe('geography');
    await page.getByRole('button', { name: 'Next game →' }).focus();
    await page.keyboard.press('Enter');
    if (i < geography - 1) await expect(page.getByRole('button', { name: 'Next game →' })).toBeFocused();
  }
  await expect(page.getByText("You've seen them all.")).toBeVisible();
});

test('says so when every game is already in the playlist', async ({ page }) => {
  await page.goto('/');
  await page.evaluate((ids) => localStorage.setItem('dailies:v1', JSON.stringify({ playlist: ids })), GAMES.map((g) => g.id));
  await page.goto('/#explore'); // only the hash changes, so reload to read the stored playlist
  await page.reload();
  await expect(page.getByText('Every game is already in your playlist.')).toBeVisible();
});
