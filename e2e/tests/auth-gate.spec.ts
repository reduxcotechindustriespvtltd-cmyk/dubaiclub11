import { expect, test } from '@playwright/test';
import { register, uniqueUsername } from './helpers';

const GAMES = [
  '/games/dice',
  '/games/mines',
  '/games/limbo',
  '/games/plinko',
  '/games/keno',
  '/games/crash',
  '/games/colour/1m',
];

/** Anything that would only be on screen if a game screen had actually rendered. */
const GAME_CONTROLS = /Bet amount|Roll 100|Drop 100|Play 100|Committed hash|Bet 100|Published before any round/;

test.describe('games are behind sign-in', () => {
  for (const path of GAMES) {
    test(`${path} cannot be opened signed out`, async ({ page }) => {
      await page.goto(path);

      // Sent back to the lobby and asked to sign in, rather than into the game.
      await expect(page).toHaveURL(/\/$/);
      await expect(page.getByRole('dialog')).toBeVisible();
      await expect(page.getByText(GAME_CONTROLS)).toHaveCount(0);
    });
  }

  test('a game tile asks for a sign-in without leaving the lobby', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Dice' }).click();

    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { name: 'Sign in to play' })).toBeVisible();
  });

  test('signing in from the sheet opens the game that was asked for', async ({ page, request }) => {
    const username = uniqueUsername('sheet');
    const created = await request.post('http://localhost:4000/api/auth/register', {
      data: { username, password: 'supersecret1', acceptedTerms: true, confirmedAge: true },
    });
    expect(created.ok()).toBe(true);

    await page.goto('/games/keno');
    const sheet = page.getByRole('dialog');
    await expect(sheet).toBeVisible();

    await sheet.getByLabel('Username').fill(username);
    await sheet.getByLabel('Password', { exact: true }).fill('supersecret1');
    await sheet.getByRole('button', { name: 'Sign in', exact: true }).click();

    await expect(page).toHaveURL(/\/games\/keno$/);
    await expect(page.getByRole('button', { name: /^Play 100$/ })).toBeVisible();
  });

  test('a signed-in player opens a game directly', async ({ page }) => {
    await register(page);
    await page.goto('/games/dice');
    await expect(page.getByRole('button', { name: /^Roll 100$/ })).toBeVisible();
  });
});
