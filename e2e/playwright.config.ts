import { defineConfig, devices } from '@playwright/test';

const WEB = process.env.E2E_WEB_URL ?? 'http://localhost:3000';
const API = process.env.E2E_API_URL ?? 'http://localhost:4000/api';

export default defineConfig({
  testDir: './tests',
  // The colour rounds run on a real clock, so some specs wait a full round out.
  timeout: 120_000,
  expect: { timeout: 20_000 },
  // Shared state is a real database; serial keeps failures readable.
  workers: 1,
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: WEB,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // The low-end Android profile the APK has to work on.
    ...devices['Pixel 5'],
  },
  metadata: { api: API },
});
