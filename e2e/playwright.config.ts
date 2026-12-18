import { defineConfig } from '@playwright/test';

export const PORT = 3100;
export const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: 'tests',
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  use: {
    baseURL: BASE_URL,
    channel: 'chrome', // the installed Chrome, so nothing extra is downloaded
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'tsx startServer.ts',
    url: `${BASE_URL}/api/health`,
    timeout: 120_000, // the first run downloads MongoDB
    gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 },
  },
});
