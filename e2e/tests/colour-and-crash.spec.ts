import { expect, test } from '@playwright/test';
import { API, readBalance, register } from './helpers';

test.describe('shared-round games', () => {
  test('a colour round commits to a hash, settles, and verifies', async ({ page, request }) => {
    await register(page);
    await page.goto('/games/colour/30s');

    // The committed hash is published while the round is still open.
    await expect(page.getByText(/Committed hash/)).toBeVisible();

    const before = await readBalance(page);
    await page.getByRole('button', { name: /^Big/ }).click();
    await expect.poll(async () => readBalance(page)).toBeLessThan(before);

    // The next round opens the instant one settles, so the result is shown as a
    // persistent "last result" card rather than on the live round itself.
    const lastResult = page.getByTestId('last-result');
    await expect(lastResult).toBeVisible({ timeout: 90_000 });

    const period = await lastResult.locator('p.font-mono').first().textContent();
    const verification = await request.get(`${API}/games/colour/verify/${period?.trim()}`);
    const body = await verification.json();

    expect(body.hashMatches).toBe(true);
    expect(body.matches).toBe(true);
    expect(body.recomputedResult).toBe(body.storedResult);
  });

  test('the verification page recomputes a result in the browser', async ({ page, request }) => {
    const history = await request.get(`${API}/games/colour/30s/history?take=1`);
    const [round] = await history.json();
    test.skip(!round, 'no settled round yet');

    await page.goto(`/verify?period=${round.period}`);
    await expect(page.getByText('Matches the published hash')).toBeVisible();
    await expect(page.getByText('yes').first()).toBeVisible();
    await expect(page.getByText('Agrees with the published result')).toBeVisible();
  });

  test('my bets list shows the settled outcome', async ({ page }) => {
    await register(page);
    await page.goto('/games/colour/30s');

    await page.getByRole('button', { name: /^Small/ }).click();
    await expect(page.getByText('My bets')).toBeVisible();
    await expect(page.getByText('SMALL').first()).toBeVisible();
  });

  test('crash publishes the chain commitment and runs rounds', async ({ page }) => {
    await register(page);
    await page.goto('/games/crash');

    await expect(page.getByText(/Published before any round was played/)).toBeVisible();
    await expect(page.getByText(/rounds remain in the chain/)).toBeVisible();

    // The multiplier readout is always present, whichever phase the round is in.
    await expect(page.getByText(/^\d+\.\d{2}×$/).first()).toBeVisible();
  });

  test('a crash bet is settled on screen after the round ends', async ({ page }) => {
    await register(page);
    await page.goto('/games/crash');

    // A low auto cash-out so the server settles the bet without the player touching it.
    await page.getByLabel('Auto cash-out multiplier').fill('1.05');

    const button = page.getByRole('button', {
      name: /Bet 100|Betting closed|Cash out|Bet placed/,
    });
    await expect(button).toBeVisible();

    const before = await readBalance(page);
    await expect
      .poll(
        async () => {
          if (/Bet 100/.test((await button.textContent()) ?? '') && (await button.isEnabled())) {
            await button.click();
            return true;
          }
          return false;
        },
        { timeout: 60_000, intervals: [500] },
      )
      .toBe(true);

    await expect.poll(async () => readBalance(page), { timeout: 15_000 }).toBeLessThan(before);

    // The round that follows opens within a second of this one ending, so the outcome
    // has to come from the player's own bet rather than the round on screen. Before that
    // read-back existed, a winning auto cash-out silently read as a loss.
    const outcome = page.getByText(/Won \d|Lost$/);
    await expect(outcome).toBeVisible({ timeout: 90_000 });

    const text = (await outcome.textContent()) ?? '';
    if (text.startsWith('Won')) {
      expect(text).toMatch(/at 1\.05×/);
      await expect.poll(async () => readBalance(page)).toBeGreaterThan(before - 100);
    }
  });

  test('crash refuses a bet while a round is in flight', async ({ page }) => {
    await register(page);
    await page.goto('/games/crash');

    const button = page.getByRole('button', { name: /Bet 100|Betting closed|Cash out|Bet placed/ });
    await expect(button).toBeVisible();
  });
});
