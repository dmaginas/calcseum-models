import { defineConfig, devices } from '@playwright/test';
import { calcseumPort, guidePort, modelsPort } from './tests/ports.ts';

/** The browser tests run on the built models, so `npm run build` comes first. */
export default defineConfig({
  testDir: '.',
  testMatch: ['**/tests/*.e2e.ts', '**/models/*/*.e2e.ts'],
  testIgnore: '**/.test-sites/**',
  timeout: 180_000, // Some tests press many keys, and Firefox needs longest for a click.
  fullyParallel: true,
  forbidOnly: true,
  reporter: 'list',
  use: { baseURL: `http://127.0.0.1:${calcseumPort}/` },
  webServer: {
    command: `node tests/servers.ts ${calcseumPort} ${modelsPort} ${guidePort}`,
    port: calcseumPort,
    reuseExistingServer: false,
    timeout: 180_000, // It builds Calcseum first.
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5_000 },
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
});
