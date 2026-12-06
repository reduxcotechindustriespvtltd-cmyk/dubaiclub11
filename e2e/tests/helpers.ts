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

export interface Rewards {
  signup: string;
  daily: string;
  faucet: string;
  faucetBelowBalance: string;
  referral: string;
  referredSignup: string;
}

/**
 * What the economy pays right now, read from the public endpoint.
 *
 * These figures are admin-configurable, so a spec that hardcodes 200 fails the moment
 * somebody changes the Deposit Money — which is a feature working, not a regression.
 */
export async function rewards(): Promise<Rewards> {
  const response = await fetch(`${API}/content/rewards`);
  if (!response.ok) throw new Error(`rewards endpoint returned ${response.status}`);
  return (await response.json()) as Rewards;
}

/** 1234 -> "1,234", matching how the UI prints Rupees. */
export function formatRupees(value: bigint | number | string): string {
  return Number(value).toLocaleString('en-US');
}
