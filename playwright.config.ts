import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

/**
 * Local-only test variables (account phones for the real-backend buyer
 * specs) live in the git-ignored .env.e2e.local; real environment variables
 * win. Nothing secret is committed. See tests/buyer-real-backend.spec.ts.
 */
const e2eEnvFile = path.join(__dirname, '.env.e2e.local');
if (existsSync(e2eEnvFile)) {
  for (const line of readFileSync(e2eEnvFile, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}

const PORT = Number(process.env.E2E_PORT || 3001);
const BASE_URL = `http://localhost:${PORT}`;
process.env.E2E_BASE_URL = BASE_URL;

export default defineConfig({
  testDir: './tests',
  // Runs after the webServer is ready: warms the cold production server.
  globalSetup: './tests/global-setup.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: BASE_URL,
    trace: 'on-first-retry',
  },
  // Production build of the working tree served from an isolated temp copy
  // (scripts/e2e-server.mjs): never shares .next with `next dev` on :3000,
  // no per-route dev compilation, no dev error overlay. A server already on
  // the port is NOT reused, so every run tests the current code.
  webServer: {
    command: 'node scripts/e2e-server.mjs',
    url: BASE_URL,
    env: { E2E_PORT: String(PORT) },
    reuseExistingServer: false,
    timeout: 300_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },

    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'] },
    },

    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'] },
    },
  ],
});
