import { chromium, type FullConfig } from '@playwright/test';

/**
 * Warm the freshly started production test server before any test runs.
 *
 * The homepage hero is a next/image (priority, quality 85). Its FIRST
 * optimisation on a cold server could stall for 30 s+ when the whole suite's
 * parallel workers hit the server at once, so every homepage test timed out
 * waiting for the `load` event while the same tests passed on a warm server.
 * Loading `/` once here fills the image cache; tests keep their normal
 * timeouts and assertions.
 */
export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0]?.use?.baseURL || process.env.E2E_BASE_URL || 'http://localhost:3001';
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    for (const path of ['/', '/buy', '/login']) {
      await page.goto(new URL(path, baseURL).toString(), { waitUntil: 'load', timeout: 120_000 });
    }
  } finally {
    await browser.close();
  }
}
