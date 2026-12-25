import { defineConfig, devices } from '@playwright/test';

const PORT = 3100;
const DATABASE_URL = process.env.E2E_DATABASE_URL ?? 'postgres://wg:wg@localhost:5432/wg_kasse_e2e';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    // Local runs can use an installed Chrome; CI installs Playwright's Chromium.
    ...(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}),
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    // Serves the production build of the web app from the API, like the Docker image does.
    command: 'node apps/api/dist/server.js',
    url: `http://localhost:${PORT}/health`,
    reuseExistingServer: !process.env.CI,
    env: {
      DATABASE_URL,
      PORT: String(PORT),
      WEB_ORIGIN: `http://localhost:${PORT}`,
      WEB_DIST: 'apps/web/dist',
      NODE_ENV: 'development',
    },
  },
});
