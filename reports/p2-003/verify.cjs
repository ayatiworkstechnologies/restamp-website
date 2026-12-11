const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, expect } = require('@playwright/test');

const before = process.argv.includes('--before');
const stage = before ? 'before' : 'after';
const viewports = [[320, 800], [360, 800], [390, 844], [430, 932], [768, 1024], [1024, 768], [1440, 900]];
const base = 'http://127.0.0.1:' + (before ? '3196' : '3197');
const output = __dirname;
const results = [];

function takeScreenshot(page, viewport, subject) {
  return page.screenshot({
    path: path.join(output, stage + '-' + viewport + (process.env.P2003_HOME_320 === '1' ? '-home' : '') + '-' + subject + '.png'),
    animations: 'disabled',
  });
}

function hitTest(locator) {
  return locator.evaluate((element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    const hit = document.elementFromPoint(x + width / 2, y + height / 2);
    return {
      reachable: element.contains(hit),
      target: hit?.closest('button, a, aside')?.tagName ?? hit?.tagName,
      width,
      height,
    };
  });
}

const readScroll = (page) => page.evaluate(() => scrollY);
const readOverflow = (page) => page.evaluate(() => [
  document.documentElement.style.overflow,
  document.body.style.overflow,
  document.documentElement.style.scrollbarGutter,
]);
const readLayout = (page) => page.evaluate(() => {
  const header = document.querySelector('header').getBoundingClientRect();
  const main = document.querySelector('main').getBoundingClientRect();
  return [innerWidth, document.documentElement.scrollWidth, header.width, header.height, main.x, main.width];
});

async function checkDesktopMenus(page) {
  const nav = page.locator('header nav');
  const counts = {};
  for (const name of ['Buy', 'Rent', 'Resale']) {
    const toggle = nav.getByRole('button', { name: name + ' menu' });
    const panel = page.locator('#desktop-panel-' + name);
    await nav.getByRole('link', { name, exact: true }).hover();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await panel.getByRole('link').first().hover();
    await expect(panel).toBeVisible();
    await page.mouse.move(1, 899);
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');

    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await page.mouse.move(1, 899);
    await toggle.press('Space');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await toggle.press('Space');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await toggle.press('Enter');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const links = panel.getByRole('link');
    counts[name] = await links.count();
    for (let i = 0; i < counts[name]; i++) {
      await page.keyboard.press('Tab');
      await expect(links.nth(i)).toBeFocused();
    }
    await page.keyboard.press('Shift+Tab');
    await expect(links.nth(counts[name] - 2)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(toggle).toBeFocused();
    await expect(nav.getByRole('link', { name, exact: true })).toHaveAttribute('href', '/' + name.toLowerCase());
  }
  return counts;
}

async function verifyViewport(browser, width, height) {
  const viewport = width + 'x' + height;
  const touch = width <= 1024;
  const home320 = width === 320 && process.env.P2003_HOME_320 === '1';
  const startRoute = width === 320 && !home320 ? '/contact' : '/';
  const destination = startRoute === '/contact' ? '/about-us' : '/contact';
  const context = await browser.newContext({
    viewport: { width, height },
    hasTouch: touch,
    isMobile: width <= 430,
    serviceWorkers: 'block',
  });
  try {
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url());
      return url.hostname === '127.0.0.1' && ['3196', '3197', '3198'].includes(url.port)
        ? route.continue()
        : route.abort();
    });
    const page = await context.newPage();
    page.setDefaultNavigationTimeout(90_000);
    const response = await page.goto(base + startRoute);
    assert.equal(response.status(), 200);
    await page.waitForFunction(() => {
      const button = document.querySelector('header button[aria-label="Open navigation"]');
      return button && Object.keys(button).some((key) => key.startsWith('__reactProps'));
    });
    await page.evaluate(() => document.fonts.ready);
    const hamburger = page.getByRole('button', { name: 'Open navigation', exact: true });
    const reva = page.getByRole('button', { name: 'Ask Reva AI' });
    const revaBounds = await reva.boundingBox();
    assert(revaBounds && (await hitTest(reva)).reachable);
    const closedLayout = await readLayout(page);
    if (home320) {
      assert.equal(closedLayout[1], 344);
    } else {
      assert.deepEqual(closedLayout.slice(0, 2), [width, width]);
    }
    const assertClosedLayout = async () => {
      const current = await readLayout(page);
      if (home320) {
        assert.deepEqual(current.slice(2), closedLayout.slice(2));
        assert(current[1] <= closedLayout[1]);
      } else {
        assert.deepEqual(current, closedLayout);
      }
    };
    const initialOverflow = await readOverflow(page);

    if (before) {
      await page.evaluate(() => scrollTo(0, 180));
      await hamburger.click();
      const covered = page.getByRole('button', { name: 'Close navigation', exact: true });
      await expect(page.locator('header aside')).toBeVisible();
      await takeScreenshot(page, viewport, 'drawer');
      const blocked = await hitTest(covered);
      assert.equal(blocked.reachable, false);
      return { viewport, startRoute, blocked, revaBounds, documentWidth: closedLayout[1] };
    }

    const dialog = page.getByRole('dialog', { name: 'Navigation', exact: true });
    const panel = dialog.locator('aside');
    const close = dialog.getByRole('button', { name: 'Close navigation' });
    const destinationLink = dialog.getByRole('link', { name: destination === '/contact' ? 'Contact Us' : 'About Us', exact: true });
    const signIn = dialog.getByRole('link', { name: 'Sign in', exact: false }).last();

    await page.evaluate(() => scrollTo(0, 180));
    await expect.poll(() => readScroll(page)).toBe(180);
    await hamburger.click();
    await expect(close).toBeFocused();
    await takeScreenshot(page, viewport, 'drawer');
    const closeHit = await hitTest(close);
    assert(closeHit.reachable && closeHit.width >= 44 && closeHit.height >= 44);
    const openLayout = await readLayout(page);
    assert.deepEqual(openLayout.slice(2), closedLayout.slice(2));
    assert.equal(openLayout[1], width);
    assert.deepEqual((await readOverflow(page)).slice(0, 2), ['hidden', 'hidden']);
    await page.mouse.move(2, Math.floor(height / 2));
    await page.mouse.wheel(0, 500);
    await page.waitForTimeout(160);
    assert.equal(await readScroll(page), 180);
    await close.click();
    await expect(hamburger).toBeFocused();
    await expect(dialog).toBeHidden();
    assert.deepEqual(await readOverflow(page), initialOverflow);
    assert.equal(await readScroll(page), 180);
    await assertClosedLayout();
    await page.mouse.wheel(0, 200);
    await expect.poll(() => readScroll(page)).toBeGreaterThan(180);
    if (home320) {
      assert((await hitTest(reva)).reachable);
      return { viewport, startRoute, documentWidth: closedLayout[1], openDocumentWidth: openLayout[1], closeHit, pointer: true, scroll: true, revaBounds };
    }

    if (touch) {
      await hamburger.tap();
      await expect(close).toBeFocused();
      await close.tap();
      await expect(hamburger).toBeFocused();
      await expect(dialog).toBeHidden();
    }

    await hamburger.press('Enter');
    await expect(close).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(signIn).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(close).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(dialog.getByRole('link', { name: /login \/ register/i })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(hamburger).toBeFocused();
    assert.deepEqual(await readOverflow(page), initialOverflow);

    await hamburger.click();
    await expect(close).toBeFocused();
    if (touch) await page.touchscreen.tap(2, Math.floor(height / 2));
    else await page.mouse.click(2, Math.floor(height / 2));
    await expect(hamburger).toBeFocused();
    await expect(dialog).toBeHidden();

    await hamburger.click();
    await page.setViewportSize({ width, height: 210 });
    await expect(dialog).toBeVisible();
    assert(await panel.evaluate((element) => element.scrollHeight > element.clientHeight));
    await panel.evaluate((element) => { element.scrollTop = element.scrollHeight; });
    assert(await panel.evaluate((element) => element.scrollTop > 0));
    await expect.poll(async () => (await hitTest(close)).reachable).toBe(true);
    await takeScreenshot(page, viewport, 'internal-scroll');
    await page.setViewportSize({ width: width + 1, height });
    await expect(dialog).toBeHidden();
    await expect(hamburger).toBeFocused();
    assert.deepEqual(await readOverflow(page), initialOverflow);
    await page.setViewportSize({ width, height });
    await assertClosedLayout();
    assert.deepEqual(await reva.boundingBox(), revaBounds);
    assert((await hitTest(reva)).reachable);

    const desktop = width === 1440 ? await checkDesktopMenus(page) : undefined;
    await hamburger.click();
    await expect(destinationLink).toHaveAttribute('href', destination);
    await destinationLink.press('Enter');
    await page.waitForURL(base + destination);
    await expect(dialog).toBeHidden();
    assert.deepEqual(await readOverflow(page), initialOverflow);
    return { viewport, startRoute, documentWidth: closedLayout[1], openDocumentWidth: openLayout[1], closeHit, touch, pointer: true, keyboard: true, backdrop: true, scroll: true, resize: true, navigation: true, revaBounds, desktop };
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.P2003_CHROMIUM,
    args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--disable-quic'],
  });
  try {
    for (const [width, height] of viewports) {
      if (process.env.P2003_WIDTH && Number(process.env.P2003_WIDTH) !== width) continue;
      try {
        const result = await verifyViewport(browser, width, height);
        results.push(result);
        console.log(stage, result.viewport, 'PASS');
      } catch (error) {
        results.push({ viewport: width + 'x' + height, error: String(error) });
        console.error(stage, width + 'x' + height, error);
      }
    }
  } finally {
    await browser.close();
  }
  fs.writeFileSync(path.join(output, stage + (process.env.P2003_HOME_320 === '1' ? '-home' : '') + (process.env.P2003_WIDTH || '') + '.json'), JSON.stringify(results, null, 2) + '\n');
  if (results.some((result) => result.error)) process.exitCode = 1;
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
