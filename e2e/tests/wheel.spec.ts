import { expect, test } from '@playwright/test';
import { API, register, uniqueUsername } from './helpers';

test.describe('the invite wheel', () => {
  test('sits in the middle of the navigation', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByRole('link', { name: 'Invite wheel' })).toBeVisible();
    // It replaced the free-coins shortcut; both must not be there at once.
    await expect(page.getByText('Free coins')).toHaveCount(0);
  });

  test('asks a signed-out visitor to sign in', async ({ page }) => {
    await page.goto('/wheel');
    await expect(page.getByRole('dialog')).toBeVisible();
  });

  test('shows what the wheel pays before anyone signs in', async ({ page }) => {
    await page.goto('/wheel');
    await page.getByRole('button', { name: /continue browsing/i }).click();

    // The prizes are what the wheel advertises; a blank wheel gives nobody a reason to
    // want a spin, so they load without an account.
    await expect(page.getByText('5,000', { exact: true })).toBeVisible();
    await expect(page.getByText(/averages [\d,]+ coins/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Log in to spin' })).toBeEnabled();
  });

  test('offers no spins until somebody has been invited', async ({ page }) => {
    await register(page);
    await page.goto('/wheel');

    await expect(page.getByText('Spins available')).toBeVisible();
    await expect(page.getByRole('button', { name: 'No spins left' })).toBeDisabled();
  });

  test('pays a spin earned by a referral into the balance', async ({ page, request }) => {
    const username = await register(page);

    // A friend joins with their code, which is what earns the spin. The code is read
    // off the promotion screen rather than the API: the access token lives in memory,
    // so a fetch from inside the page would not carry it.
    await page.goto('/promotion');
    const code = (await page.locator('code').first().innerText()).trim();
    expect(code).toMatch(/^[A-Z0-9]{6,}$/);

    const joined = await request.post(`${API}/auth/register`, {
      data: {
        username: uniqueUsername('friend'),
        password: 'supersecret1',
        acceptedTerms: true,
        confirmedAge: true,
        referralCode: code,
      },
    });
    expect(joined.ok()).toBe(true);

    // The wheel is a screen of its own with no header, so the balance is read where it
    // is actually shown.
    await page.goto('/wallet');
    const before = Number(
      ((await page.getByTestId('wallet-balance').innerText()) ?? '0').replace(/[^\d]/g, ''),
    );

    await page.goto('/wheel');
    await expect(page.getByRole('button', { name: /^Spin \(1 left\)$/ })).toBeEnabled();
    await page.getByRole('button', { name: /^Spin \(1 left\)$/ }).click();

    // The wheel turns for four seconds before the prize is announced.
    await expect(page.getByText(/You won [\d,]+ coins|No prize that time/)).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByRole('button', { name: 'No spins left' })).toBeDisabled();

    await page.goto('/wallet');
    const after = Number(
      ((await page.getByTestId('wallet-balance').innerText()) ?? '0').replace(/[^\d]/g, ''),
    );
    expect(after).toBeGreaterThan(before);
  });

  test('the question mark explains the rules', async ({ page }) => {
    await page.goto('/wheel');
    // The sheet covers the page when signed out; dismiss it to reach the header.
    await page.getByRole('button', { name: /continue browsing/i }).click();

    await page.getByRole('button', { name: 'Rules' }).click();
    const rules = page.getByRole('dialog', { name: 'Rules' });

    await expect(rules).toBeVisible();
    await expect(rules.getByText(/invite code gives you one spin/)).toBeVisible();
    // Each rule has to be one this platform actually enforces.
    await expect(rules.getByText(/pays coins into your balance/)).toBeVisible();

    await rules.getByRole('button', { name: 'OK' }).click();
    await expect(rules).toHaveCount(0);
  });

  test('tapping the wheel itself asks a signed-out visitor to sign in', async ({ page }) => {
    await page.goto('/wheel');
    await page.getByRole('button', { name: /continue browsing/i }).click();

    await page.getByRole('button', { name: /Spin the wheel/ }).click();

    await expect(page.getByRole('dialog', { name: 'Sign in to play' })).toBeVisible();
  });

  // The wheel pays coins into the balance and does nothing else with them. Whatever the
  // platform supports elsewhere, no prize on this screen converts itself into money.
  test('the wheel screen offers no cash-out of its own', async ({ page }) => {
    await register(page);
    await page.goto('/wheel');

    const labels = [
      ...(await page.getByRole('button').allInnerTexts()),
      ...(await page.getByRole('link').allInnerTexts()),
    ];
    for (const label of labels) {
      expect(label).not.toMatch(/cash ?out|withdraw|deposit|₹|rupee/i);
    }
  });
});
