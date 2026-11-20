import { expect, type Page } from '@playwright/test';

export const API = process.env.E2E_API_URL ?? 'http://localhost:4000/api';

export function uniqueUsername(prefix = 'e2e'): string {
  return `${prefix}${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
}

/** Registers through the real signup form, so the age and terms gate is exercised too. */
export async function register(page: Page, username = uniqueUsername()): Promise<string> {
  await page.goto('/register');
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password', { exact: true }).fill('supersecret1');
  // The signup form asks for the password twice, as the design calls for.
  await page.getByLabel('Confirm password').fill('supersecret1');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL('/');
  return username;
}

/** The balance chip in the header, as a number. */
export async function readBalance(page: Page): Promise<number> {
  const chip = page.getByTestId('balance');
  await expect(chip).toBeVisible();
  const text = (await chip.textContent()) ?? '0';
  return Number(text.replace(/[^\d]/g, ''));
}
