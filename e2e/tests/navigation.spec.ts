import { expect, test } from '@playwright/test';
import { register } from './helpers';

test.describe('getting around', () => {
  test('the coin notice is in the footer on every page', async ({ page }) => {
    for (const path of ['/', '/help', '/leaderboard', '/verify']) {
      await page.goto(path);
      await expect(page.getByText(/Coins are virtual, have no monetary value/i).first()).toBeVisible();
    }
  });

  test('no screen scrolls sideways on a phone', async ({ page }) => {
    for (const path of ['/', '/missions', '/leaderboard', '/profile', '/register', '/login']) {
      await page.goto(path);
      // A flex child that cannot shrink below its content widens the whole document,
      // which is how the lobby once pushed the fixed navigation off the screen.
      const overflow = await page.evaluate(() => {
        const doc = document.documentElement;
        return doc.scrollWidth - doc.clientWidth;
      });
      expect(overflow, `${path} overflows by ${overflow}px`).toBeLessThanOrEqual(1);
    }
  });

  test('the notification screen stands on its own', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: 'Notifications' }).click();

    await expect(page).toHaveURL(/\/notifications$/);
    // Its own title bar, and none of the site's chrome around it.
    await expect(page.getByRole('heading', { name: 'Notification' })).toBeVisible();
    await expect(page.locator('header')).toHaveCount(0);
    await expect(page.locator('nav.fixed')).toHaveCount(0);
    await expect(page.locator('footer')).toHaveCount(0);
  });

  test('the lobby links to every game', async ({ page }) => {
    await page.goto('/');
    for (const name of ['Colour Prediction 30s', 'Skyward', 'Dice', 'Mines', 'Plinko', 'Keno']) {
      await expect(page.getByText(name).first()).toBeVisible();
    }
  });

  test('missions show progress and referrals', async ({ page }) => {
    await register(page);
    await page.goto('/missions');

    await expect(page.getByText('Play 10 rounds')).toBeVisible();
    await expect(page.getByText('Invite a friend')).toBeVisible();
    // A brand-new account has claimed nothing.
    await expect(page.getByRole('button', { name: 'Claim' }).first()).toBeDisabled();
  });

  test('a mission completes and pays after playing', async ({ page }) => {
    await register(page);

    await page.goto('/games/dice');
    await page.getByRole('button', { name: /^Roll 100$/ }).click();
    await expect(page.getByText(/Won |No win this time/)).toBeVisible();

    await page.goto('/profile/seeds');
    await page.getByRole('button', { name: 'Rotate and reveal' }).click();
    await expect(page.getByText(/now revealed/i)).toBeVisible();

    await page.goto('/missions');
    const claim = page
      .locator('li')
      .filter({ hasText: 'Check our working' })
      .getByRole('button', { name: 'Claim' });
    await expect(claim).toBeEnabled();
    await claim.click();
    await expect(page.getByText('+250 coins')).toBeVisible();
  });

  test('profile shows play history and stats', async ({ page }) => {
    await register(page);
    await page.goto('/games/dice');
    await page.getByRole('button', { name: /^Roll 100$/ }).click();
    await expect(page.getByText(/Won |No win this time/)).toBeVisible();

    await page.goto('/profile');
    await expect(page.getByText('Recent play')).toBeVisible();
    await expect(page.getByText('dice').first()).toBeVisible();
  });

  test('the leaderboard loads and explains what it counts', async ({ page }) => {
    await page.goto('/leaderboard');
    await expect(page.getByText(/Bonuses and free top-ups do not count/i)).toBeVisible();
  });

  test('help pages are reachable', async ({ page }) => {
    await page.goto('/help');
    await page.getByRole('main').getByRole('link', { name: 'Provably fair' }).click();
    await expect(page.getByRole('heading', { name: /Provably Fair/i })).toBeVisible();
  });
});
