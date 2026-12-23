// Users' own links (#15) in real browsers, served by the real server. The server's link check
// (/api/check-link, #16) is answered here, so each verdict can be tested without touching the internet;
// where it isn't answered, the real server has no such endpoint (404) and the page says it couldn't test.
import { expect, test } from '@playwright/test';

const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('dailies:v1') ?? 'null'));
const status = (page) => page.locator('.link-status');

/** Make /api/check-link answer `body` for every link, and record which links were asked about. */
async function serverSays(page, body, statusCode = 200) {
  const asked = [];
  await page.route('**/api/check-link?**', (route) => {
    asked.push(new URL(route.request().url()).searchParams.get('url'));
    return route.fulfill({ status: statusCode, contentType: 'application/json', body: JSON.stringify(body) });
  });
  return asked;
}

async function addLink(page, url, label = '') {
  await page.getByRole('textbox', { name: 'Link' }).fill(url);
  await page.getByRole('textbox', { name: /Name/ }).fill(label);
  await page.getByRole('button', { name: 'Check and add' }).click();
}

test.beforeEach(async ({ page, context }) => {
  await context.route(/^https?:\/\/(?!127\.0\.0\.1[:/])/, (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>site</title>' }),
  );
  await page.goto('/');
  await page.getByText('+ Add your own link').click();
});

test('a link that works is added, named from its page, and plays in the runner', async ({ page, context }) => {
  const asked = await serverSays(page, { verdict: 'ok', reason: 'It works.', title: 'Daily Thing' });
  await addLink(page, 'dailything.example.com/today');
  expect(asked).toEqual(['https://dailything.example.com/today']);
  await expect(status(page)).toContainText('Added Daily Thing. It works.');
  await expect(page.locator('.pl-name')).toHaveText(['Daily Thing']);
  await expect(page.locator('.pl-own')).toHaveText('Your link · dailything.example.com');
  await expect(page.getByRole('textbox', { name: 'Link' })).toHaveValue(''); // ready for the next one

  await page.reload();
  await expect(page.locator('.pl-name')).toHaveText(['Daily Thing']);

  const [player] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: /Play my playlist/ }).click()]);
  await expect(player).toHaveURL('https://dailything.example.com/today');
});

test('a name typed in is used instead of the page title', async ({ page }) => {
  await serverSays(page, { verdict: 'ok', reason: 'It works.', title: 'Long Official Title' });
  await addLink(page, 'https://dailything.example.com/', '  My   puzzle ');
  await expect(page.locator('.pl-name')).toHaveText(['My puzzle']);
});

test('a broken link is not added, and says why', async ({ page }) => {
  await serverSays(page, { verdict: 'broken', reason: "That page doesn't exist (404)." });
  await addLink(page, 'https://example.org/nope');
  await expect(status(page)).toHaveText("Not added: That page doesn't exist (404).");
  await expect(page.locator('.pl-item')).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: 'Link' })).toBeFocused();
  expect((await saved(page))?.links ?? []).toEqual([]);
});

test('a site that turns the check away is added, with a note', async ({ page }) => {
  await serverSays(page, { verdict: 'unverified', reason: "The site is there, but it doesn't let automated checks in." });
  await addLink(page, 'https://example.org/');
  await expect(status(page)).toContainText("didn't let us test the page itself");
  await expect(page.locator('.pl-name')).toHaveText(['example.org']); // no title: the site's name
});

test('without the server check, a valid address is added with a note', async ({ page }) => {
  // No route: the real server answers 404 for /api/check-link until #16 is deployed.
  await addLink(page, 'https://example.org/daily');
  await expect(status(page)).toContainText("couldn't test that it loads from here");
  await expect(page.locator('.pl-name')).toHaveText(['example.org']);
});

test('the check failing (rate limit, no connection) adds nothing', async ({ page }) => {
  await serverSays(page, { verdict: 'unchecked', reason: 'Too many checks; wait a minute.' }, 429);
  await addLink(page, 'https://example.org/');
  await expect(status(page)).toHaveText('Not added: Too many checks in a row. Wait a minute and try again.');
  await expect(page.locator('.pl-item')).toHaveCount(0);
});

test('bad addresses are refused before anything is asked of the server', async ({ page }) => {
  const asked = await serverSays(page, { verdict: 'ok', reason: 'It works.' });
  for (const [input, message] of [
    ['', 'Paste a link first.'],
    ['javascript:alert(1)', 'Only web links (http or https) work.'],
    ['localhost:3000', "Links to unusual ports can't be added."],
    ['http://192.168.1.1/', 'Use the site’s name, not a number address.'],
    ['nas.local', "That's an address on someone's own network, not a public website."],
    ['not a website', "That isn't a web address."],
  ]) {
    await addLink(page, input);
    await expect(status(page), input).toHaveText(message);
  }
  expect(asked).toEqual([]);
  await expect(page.locator('.pl-item')).toHaveCount(0);
});

test('a link to one of our games offers that game instead', async ({ page }) => {
  const asked = await serverSays(page, { verdict: 'ok', reason: 'It works.' });
  await addLink(page, 'nytimes.com/games/wordle');
  await expect(status(page)).toContainText("That's Wordle, one of our games.");
  await page.getByRole('button', { name: 'Add Wordle instead' }).click();
  await expect(page.locator('.pl-name')).toHaveText(['Wordle']);
  await expect(page.locator('.pl-own')).toHaveCount(0); // the real game, not a link
  expect(asked).toEqual([]);

  await addLink(page, 'https://www.nytimes.com/games/wordle/index.html');
  await expect(status(page)).toContainText("it's already in your playlist");
});

test('typing the next link while one is checked keeps what was typed', async ({ page }) => {
  let answer;
  const held = new Promise((resolve) => (answer = resolve));
  await page.route('**/api/check-link?**', async (route) => {
    await held;
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ verdict: 'ok', reason: 'It works.', title: 'First' }) });
  });
  await addLink(page, 'first.example.com');
  await expect(status(page)).toHaveText('Checking that the link works…');
  await page.getByRole('textbox', { name: 'Link' }).fill('second.example.com');
  await page.getByRole('textbox', { name: /Name/ }).fill('Second');
  answer();

  await expect(status(page)).toContainText('Added First.');
  await expect(page.locator('.pl-name')).toHaveText(['First']); // not the name typed for the next one
  await expect(page.getByRole('textbox', { name: 'Link' })).toHaveValue('second.example.com');
  await expect(page.getByRole('textbox', { name: /Name/ })).toHaveValue('Second');
});

test('the same link twice is refused, and ✕ removes a link for good', async ({ page }) => {
  await serverSays(page, { verdict: 'ok', reason: 'It works.', title: 'Thing' });
  await addLink(page, 'https://example.org/');
  await expect(status(page)).toContainText('Added Thing.');
  await addLink(page, 'example.org');
  await expect(status(page)).toHaveText('That link is already in your playlist.');

  await page.getByRole('button', { name: 'Remove Thing from your playlist' }).click();
  await expect(page.locator('.pl-item')).toHaveCount(0);
  expect((await saved(page)).links).toEqual([]);
});

test('a long name and address never push the playlist buttons off the screen', async ({ page }) => {
  await serverSays(page, { verdict: 'ok', reason: 'It works.', title: 'x' });
  await page.locator('[data-action="playlist"][data-id="wordle"]').click();
  await addLink(page, 'a-very-long-subdomain-for-testing.some-daily-puzzle-site.example.com/', 'Forty Characters Of Puzzle Name Right Here');
  await expect(page.locator('.pl-item')).toHaveCount(2);
  const width = page.viewportSize().width;
  for (const button of await page.locator('.pl-actions .icon-btn').all()) {
    const box = await button.boundingBox();
    expect(box.x + box.width, 'a button runs off the right edge').toBeLessThanOrEqual(width);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
});

test('a javascript: link put into storage by hand never becomes a button', async ({ page }) => {
  await page.evaluate(() =>
    localStorage.setItem(
      'dailies:v1',
      JSON.stringify({ playlist: ['link-x'], links: [{ id: 'link-x', name: 'Click me', url: 'javascript:alert(1)' }] }),
    ),
  );
  await page.reload();
  await expect(page.getByText('Click me')).toHaveCount(0);
  await expect(page.locator('.pl-item')).toHaveCount(0);
});

test('removing the link being played stops the run, and the page keeps working (#21)', async ({ page, context }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await serverSays(page, { verdict: 'ok', reason: 'It works.' });
  await addLink(page, 'dailything.example.com', 'Daily Thing');
  await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: /Play my playlist/ }).click()]);
  await expect(page.locator('.runner')).toContainText('Now playing Daily Thing');
  await page.getByRole('button', { name: 'Remove Daily Thing from your playlist' }).click();
  await expect(page.locator('.runner')).toBeHidden();
  await page.getByRole('link', { name: 'Explore' }).click();
  await expect(page.locator('.explore-title')).toBeVisible();
  expect(errors).toEqual([]);
});
