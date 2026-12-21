import { defineConfig, devices } from '@playwright/test';

// The backend must already run on port 3000 and serve the web build (WEB_DIST_DIR).
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  retries: process.env.CI ? 1 : 0,
  workers: 2,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'https://localhost:3443',
    ignoreHTTPSErrors: true,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: {
    command: `node e2e/https-proxy.mjs 3443 ${process.env.E2E_BACKEND_PORT ?? '3000'}`,
    url: 'https://localhost:3443/api/v1/health',
    ignoreHTTPSErrors: true,
  },
});
