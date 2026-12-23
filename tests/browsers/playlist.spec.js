// The daily playlist and the playlist runner (#11) in real browsers, served by the real server with
// the headers visitors get. Game sites are stubs answered here; Queens' stub sends the
// Cross-Origin-Opener-Policy the real linkedin.com sends, which cuts the runner's link to its tab.
import { expect, test } from '@playwright/test';

const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('dailies:v1') ?? 'null'));
const names = (page) => page.locator('.pl-name');
const runnerButton = (page, name) => page.locator('.runner').getByRole('button', { name, exact: true });

test.beforeEach(async ({ context }) => {
  await context.route(/^https?:\/\/(?!127\.0\.0\.1[:/])/, (route) => {
    const headers = { 'content-type': 'text/html' };
    if (route.request().url().includes('linkedin.com')) headers['cross-origin-opener-policy'] = 'same-origin-allow-popups';
    return route.fulfill({ status: 200, headers, body: '<!doctype html><title>game</title>' });
  });
});

/** Add games to the playlist from their cards, in this order. */
async function addToPlaylist(page, ...ids) {
  for (const id of ids) await page.locator(`[data-action="playlist"][data-id="${id}"]`).click();
}

test('builds, reorders and trims the playlist, and keeps keyboard focus on the button used', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Add the games you play every day')).toBeVisible();
  await addToPlaylist(page, 'wordle', 'connections', 'globle');
  await expect(names(page)).toHaveText(['Wordle', 'Connections', 'Globle']);
  await expect(page.locator('.progress-text')).toHaveText('0 of 3 in your playlist done today');

  await page.getByRole('button', { name: 'Move Globle up' }).focus();
  await page.keyboard.press('Enter');
  await expect(names(page)).toHaveText(['Wordle', 'Globle', 'Connections']);
  await expect(page.getByRole('button', { name: 'Move Globle up' })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Move Wordle up' })).toBeDisabled();

  await page.getByRole('button', { name: 'Remove Wordle from your playlist' }).click();
  await expect(names(page)).toHaveText(['Globle', 'Connections']);
  expect((await saved(page)).playlist).toEqual(['globle', 'connections']);
});

test('old ★ pins become the playlist', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() =>
    localStorage.setItem('dailies:v1', JSON.stringify({ favorites: ['framed', 'quordle'], played: { date: '2000-01-01', ids: [] } })),
  );
  await page.reload();
  await expect(names(page)).toHaveText(['Framed', 'Quordle']);
});

test('the runner plays the whole playlist through one reused tab', async ({ page, context }) => {
  await page.goto('/');
  await addToPlaylist(page, 'wordle', 'connections', 'globle');

  const [player] = await Promise.all([
    context.waitForEvent('page'),
    page.getByRole('button', { name: /Play my playlist/ }).click(),
  ]);
  await expect(player).toHaveURL(/wordle/);
  await expect(page.locator('.runner')).toContainText('Now playing Wordle');

  // Done, next: the same tab goes on to Connections. This is what a COOP of `same-origin` on our own
  // site breaks: every game would open in a new tab (see server/headers.mjs).
  await runnerButton(page, 'Done, next ▶').click();
  await expect(player).toHaveURL(/connections/);
  await expect(page.locator('.pl-item').first()).toContainText('Done');

  // Skip: on to Globle, still the same tab; then Connections comes round again.
  await runnerButton(page, 'Skip').click();
  await expect(player).toHaveURL(/globle/);
  await runnerButton(page, 'Done, next ▶').click();
  await expect(player).toHaveURL(/connections/);
  expect(context.pages()).toHaveLength(2);

  await runnerButton(page, 'Done, next ▶').click();
  await expect(page.locator('.runner')).toContainText('All done for today');
  await expect(page.locator('.progress-text')).toHaveText('3 of 3 in your playlist done today');
  expect((await saved(page)).played.ids.sort()).toEqual(['connections', 'globle', 'wordle']);
  await runnerButton(page, 'Close').click();
  await expect(page.locator('.runner')).toBeHidden();
  await expect(page.locator('.playlist')).toContainText('All done for today');
});

test('a closed player tab, or a site that cuts the link, means the next game opens in a fresh tab', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await addToPlaylist(page, 'queens', 'wordle', 'globle');
  const [first] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: /Play my playlist/ }).click()]);
  await expect(first).toHaveURL(/queens/);

  // After Queens (COOP same-origin-allow-popups) Chromium opens the next game in a new tab and WebKit
  // reuses it; either way Wordle must open.
  const fresh = context.waitForEvent('page', { timeout: 5_000 }).catch(() => null);
  await runnerButton(page, 'Done, next ▶').click();
  const wordleTab = (await fresh) ?? first;
  await expect(wordleTab).toHaveURL(/wordle/);

  // Close the player tab, then Reopen: a new tab, still on Wordle.
  await wordleTab.close();
  const [reopened] = await Promise.all([context.waitForEvent('page'), runnerButton(page, 'Reopen').click()]);
  await expect(reopened).toHaveURL(/wordle/);
});

test('a blocked pop-up is reported, with a link to open the game', async ({ page }) => {
  await page.addInitScript(() => {
    window.open = () => null;
  });
  await page.goto('/');
  await addToPlaylist(page, 'framed');
  await page.getByRole('button', { name: /Play my playlist/ }).click();
  await expect(page.locator('.runner-blocked')).toContainText('Your browser blocked the game window');
  await expect(page.locator('.runner-blocked').getByRole('link', { name: 'Open Framed' })).toHaveAttribute(
    'target',
    'dailies-player',
  );
});

for (const [what, breakStorage] of [
  ['blocked', () => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Denied', 'SecurityError'); } })],
  ['full', () => { Storage.prototype.setItem = () => { throw new DOMException('Full', 'QuotaExceededError'); }; }],
]) {
  test(`with storage ${what}, the page works and remembers until it's closed (#21)`, async ({ page }) => {
    await page.addInitScript(breakStorage);
    await page.goto('/');
    await addToPlaylist(page, 'wordle', 'globle');
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); // back from a game's tab
    await expect(names(page)).toHaveText(['Wordle', 'Globle']);
  });
}
