import { expect, test } from '@playwright/test';
import { formatRupees, readBalance, register, rewards, uniqueUsername } from './helpers';

test.describe('signing up and the wallet', () => {
  test('shows the coin notice before anyone can sign up', async ({ page }) => {
    await page.goto('/register');
    await expect(
      page.getByText(/Rupees are monetary value, and can be purchased/i).first(),
    ).toBeVisible();
  });

  test('will not create an account without the age and terms confirmation', async ({ page }) => {
    await page.goto('/register');
    await page.getByLabel('Username').fill(uniqueUsername());
    await page.getByLabel('Password', { exact: true }).fill('supersecret1');
    await page.getByRole('button', { name: 'Create account' }).click();

    await expect(page.getByText(/confirm you are 18 or older/i)).toBeVisible();
    await expect(page).toHaveURL('/register');
  });

  test('gives a new player the signup bonus', async ({ page }) => {
    await register(page);
    expect(await readBalance(page)).toBe(1000);
  });

  test('pays the Deposit Money once and then refuses', async ({ page }) => {
    // Read what the reward is rather than assuming: both figures are configurable from
    // the admin panel, and hardcoding them made this spec fail whenever somebody used
    // that panel for its intended purpose.
    const economy = await rewards();
    const expected = BigInt(economy.signup) + BigInt(economy.daily);

    await register(page);
    await page.goto('/wallet');

    // The reward is claimed from its tile on the wallet screen.
    const claim = page.getByRole('button', { name: 'Deposit Money' });
    await claim.click();
    await expect(page.getByText(`+${formatRupees(economy.daily)} Rupees`)).toBeVisible();
    await expect(page.getByTestId('wallet-balance')).toHaveText(formatRupees(expected));

    // The second claim is prevented in the UI rather than refused by the server: the
    // tile disables and the panel says when it will be ready again.
    await expect(claim).toBeDisabled();
    await expect(page.getByText(/Deposit Money: ready in \d+h \d{2}m/)).toBeVisible();
  });

  test('the wallet settles instead of reloading itself', async ({ page }) => {
    await register(page);

    let calls = 0;
    page.on('request', (request) => {
      if (/\/api\/wallet/.test(request.url())) calls += 1;
    });

    await page.goto('/wallet');
    await expect(page.getByTestId('wallet-balance')).toBeVisible();
    // Reading the wallet writes the balance back into the session. If that counted as a
    // change, the effect watching the player would run again and the screen would fetch
    // forever — which it did, thousands of times a minute.
    await page.waitForTimeout(4_000);

    expect(calls, `the wallet made ${calls} requests while sitting still`).toBeLessThanOrEqual(4);
  });

  test('offers no way to deposit or withdraw', async ({ page }) => {
    await register(page);

    // Checking interactive elements rather than raw page text: the required notice
    // legitimately contains the word "withdrawn", and the page source carries the
    // framework's hydration payload too.
    for (const path of ['/wallet', '/profile', '/']) {
      await page.goto(path);
      const actions = await page.getByRole('button').allInnerTexts();
      const links = await page.getByRole('link').allInnerTexts();
      for (const label of [...actions, ...links]) {
        expect(label).not.toMatch(/deposit|withdraw|cash ?out|add funds|buy Rupees|redeem/i);
      }
    }

    await page.goto('/wallet');
    await expect(page.getByText(/Rupees are monetary value, and can be purchased/i).first()).toBeVisible();
  });

  test('keeps the session across a reload', async ({ page }) => {
    const username = await register(page);
    await page.reload();
    await page.goto('/profile');
    await expect(page.getByText(`@${username}`)).toBeVisible();
  });

  test('shows every coin movement in the history', async ({ page }) => {
    await register(page);
    await page.goto('/wallet');
    await expect(page.getByText('Welcome bonus')).toBeVisible();
    await expect(page.getByText('1,000').first()).toBeVisible();
  });
});
