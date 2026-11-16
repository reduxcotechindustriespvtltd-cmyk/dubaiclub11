import { expect, test } from '@playwright/test';
import { readBalance, register } from './helpers';

test.describe('single-player games', () => {
  test('dice takes a stake and shows a roll', async ({ page }) => {
    await register(page);
    const before = await readBalance(page);

    await page.goto('/games/dice');
    await page.getByRole('button', { name: /^Roll 100$/ }).click();

    await expect(page.getByText(/Won |No win this time/)).toBeVisible();
    expect(await readBalance(page)).not.toBe(before);
  });

  test('limbo draws a multiplier', async ({ page }) => {
    await register(page);
    await page.goto('/games/limbo');
    await page.getByRole('button', { name: /^Play 100$/ }).click();
    await expect(page.getByText(/Won |No win this time/)).toBeVisible();
  });

  test('plinko lands in a bucket', async ({ page }) => {
    await register(page);
    await page.goto('/games/plinko');
    await page.getByRole('button', { name: /^Drop 100$/ }).click();
    await expect(page.getByText(/Landed on/)).toBeVisible();
  });

  test('keno needs picks before it will play', async ({ page }) => {
    await register(page);
    await page.goto('/games/keno');

    await expect(page.getByRole('button', { name: /^Play 100$/ })).toBeDisabled();
    for (const number of ['1', '2', '3']) {
      await page.getByRole('button', { name: number, exact: true }).click();
    }
    await page.getByRole('button', { name: /^Play 100$/ }).click();
    await expect(page.getByText(/hits? —/)).toBeVisible();
  });

  test('mines reveals the layout after the bet', async ({ page }) => {
    await register(page);
    await page.goto('/games/mines');

    const tiles = page.locator('div.grid-cols-5 > button');
    await tiles.nth(0).click();
    await tiles.nth(1).click();
    await page.getByRole('button', { name: /^Open 2 for 100$/ }).click();

    await expect(page.getByText(/All clear|Hit a mine/)).toBeVisible();
  });

  test('a player can rotate seeds and see the revealed server seed', async ({ page }) => {
    await register(page);

    await page.goto('/games/dice');
    await page.getByRole('button', { name: /^Roll 100$/ }).click();
    await expect(page.getByText(/Won |No win this time/)).toBeVisible();

    await page.goto('/profile/seeds');
    const publishedHash = await page
      .locator('span')
      .filter({ hasText: /^[0-9a-f]{64}$/ })
      .first()
      .textContent();

    await page.getByRole('button', { name: 'Rotate and reveal' }).click();
    await expect(page.getByText(/previous server seed is now revealed/i)).toBeVisible();

    // The hash published beforehand must now appear among the revealed pairs.
    await expect(page.getByText(publishedHash ?? 'missing').first()).toBeVisible();
  });
});
