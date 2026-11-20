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

  test('never offers a way to take a prize out as money', async ({ page }) => {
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
