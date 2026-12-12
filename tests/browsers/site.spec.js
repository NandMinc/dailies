// The built site in real browsers (desktop Chromium, Android Chromium, iPhone WebKit), served by the
// real server with the headers visitors get (playwright.config.js). Game sites are never contacted:
// every request to another site is answered here with a blank page.
import { expect, test } from '@playwright/test';
import { GAMES } from '../../src/data/games.js';

const TOTAL = GAMES.length;

/** Each game's card, by its id. */
const card = (page, id) => page.locator(`article.card[data-id="${id}"]`);

/** What the page saved, as the page itself reads it. */
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('dailies:v1') ?? 'null'));

test.beforeEach(async ({ context }) => {
  await context.route(/^https?:\/\/(?!127\.0\.0\.1[:/])/, (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>game</title>' }),
  );
});

test('loads every game with no errors and nothing blocked by the policy', async ({ page }) => {
  const problems = [];
  page.on('console', (msg) => msg.type() === 'error' && problems.push(msg.text()));
  page.on('pageerror', (err) => problems.push(err.message));
  const response = await page.goto('/');
  expect(response.headers()['content-security-policy']).toContain("default-src 'self'");
  await expect(page.locator('article.card')).toHaveCount(TOTAL);
  await expect(page.locator('.progress-text')).toHaveText(`0 of ${TOTAL} played today`);
  expect(problems).toEqual([]);
});

test('search and category filters narrow the list', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('searchbox', { name: 'Search games' }).fill('globle');
  await expect(page.locator('article.card')).toHaveCount(1);
  await expect(card(page, 'globle')).toBeVisible();

  await page.getByRole('searchbox', { name: 'Search games' }).fill('zzzz-no-such-game');
  await expect(page.locator('article.card')).toHaveCount(0);
  await expect(page.getByText('No games match that search.')).toBeVisible();

  await page.getByRole('searchbox', { name: 'Search games' }).fill('');
  await page.getByRole('button', { name: 'Music', exact: true }).click();
  const music = GAMES.filter((g) => g.category === 'music').length;
  await expect(page.locator('article.card')).toHaveCount(music);
  await expect(page.getByRole('button', { name: 'Music', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('Mark done and pins are remembered after a reload', async ({ page }) => {
  await page.goto('/');
  await card(page, 'waffle').getByRole('button', { name: 'Mark done' }).click();
  await expect(page.locator('.progress-text')).toHaveText(`1 of ${TOTAL} played today`);
  await card(page, 'globle').getByRole('button', { name: 'Pin Globle' }).click();
  await expect(page.locator('article.card').first()).toHaveAttribute('data-id', 'globle');

  await page.reload();
  await expect(card(page, 'waffle')).toHaveClass(/is-played/);
  await expect(page.locator('.progress-text')).toHaveText(`1 of ${TOTAL} played today`);
  await expect(page.locator('article.card').first()).toHaveAttribute('data-id', 'globle');
  await expect(card(page, 'globle').getByRole('button', { name: 'Unpin Globle' })).toHaveAttribute('aria-pressed', 'true');
});

test('Play opens the game in a new tab and counts it as played', async ({ page }) => {
  await page.goto('/');
  const popup = page.waitForEvent('popup');
  await card(page, 'wordle').getByRole('link', { name: 'Play' }).click();
  await (await popup).close();
  await expect(card(page, 'wordle')).toHaveClass(/is-played/);
  await expect(page.locator('.progress-text')).toHaveText(`1 of ${TOTAL} played today`);
});

// The bug fixed in #5: a tab left open and visible past midnight kept yesterday's ticks, and saved
// new plays under yesterday's date. A fixed zone and a fake clock, so it never depends on the machine.
// Honolulu: UTC-10 all year for decades, so every browser's zone data agrees on it (on Dec 11, 2026
// Chromium put America/Edmonton at UTC-6 in December and WebKit at UTC-7), and its date differs from
// UTC's at 23:59, so a local-vs-UTC mix-up would show.
test.describe('a tab left open past midnight', () => {
  test.use({ timezoneId: 'Pacific/Honolulu' });

  test('clears the ticks at midnight and saves new plays under the new day', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-11T23:59:00-10:00') });
    await page.goto('/');
    await card(page, 'waffle').getByRole('button', { name: 'Mark done' }).click();
    await expect(page.locator('.progress-text')).toHaveText(`1 of ${TOTAL} played today`);
    expect((await saved(page)).played).toEqual({ date: '2026-12-11', ids: ['waffle'] });

    await page.clock.runFor('02:00'); // past midnight; the page's midnight timer fires
    await expect(card(page, 'waffle')).not.toHaveClass(/is-played/);
    await expect(page.locator('.progress-text')).toHaveText(`0 of ${TOTAL} played today`);

    await card(page, 'globle').getByRole('button', { name: 'Mark done' }).click();
    expect((await saved(page)).played).toEqual({ date: '2026-12-12', ids: ['globle'] });
  });
});
