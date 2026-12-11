const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, expect } = require('@playwright/test');

const before = process.argv.includes('--before');
const stage = before ? 'before' : 'after';
const base = 'http://127.0.0.1:' + (before ? '3196' : '3197');
const viewports = [[320, 800], [360, 800], [390, 844], [430, 932], [768, 1024], [1024, 768], [1366, 768], [1440, 900], [1920, 1080], [2560, 1440]];

function fixtureRecord(id, title, photo) {
  return {
    listing_id: id,
    title,
    price_paise: 720000000,
    price_display: '₹72.00 L',
    price_period: 'TOTAL',
    transaction_type: 'BUY',
    property_type: 'APARTMENT',
    construction_status: 'NEW_LAUNCH',
    area_value: 1050,
    area_unit: 'SQFT',
    bedrooms: 2,
    bathrooms: 2,
    locality: 'Test locality',
    city: 'Test city',
    location_label: 'Test locality, Test city',
    cover_image_url: photo,
  };
}

const photo = base + '/images/cat-buy.jpg';
const fixture = [
  fixtureRecord(90001, 'Mock New Launch A', photo),
  fixtureRecord(90002, 'Mock New Launch B', null),
  fixtureRecord(90003, 'Mock New Launch C', photo),
];

const screenshot = (page, label, state) => page.screenshot({
  path: path.join(__dirname, [stage, label, state].filter(Boolean).join('-') + '.png'),
  animations: 'disabled',
});
const hit = (locator) => locator.evaluate((el) => {
  const { x, y, width, height } = el.getBoundingClientRect();
  return el.contains(document.elementFromPoint(x + width / 2, y + height / 2));
});

async function verifyViewport(browser, width, height) {
  const viewport = width + 'x' + height;
  const context = await browser.newContext({
    viewport: { width, height },
    isMobile: width <= 430,
    hasTouch: width <= 1024,
    serviceWorkers: 'block',
  });
  try {
    let mode = 'empty';
    let releaseListings;
    let gate;
    const requests = [];
    const errors = [];
    const expectedFailures = [];
    await context.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.hostname !== '127.0.0.1' || !['3196', '3197', '3198'].includes(url.port)) return route.abort();
      if (url.pathname.endsWith('/buyer/listings')) {
        const params = Object.fromEntries(url.searchParams);
        const isProjectRequest = params.construction_status === 'NEW_LAUNCH' && params.deal === 'BUY';
        if (isProjectRequest) requests.push(params);
        if (isProjectRequest && mode === 'error') {
          return route.fulfill({ status: 503, json: { detail: 'Intentional test failure' } });
        }
        if (isProjectRequest && mode === 'loading') await gate;
        let items = [];
        let total = 0;
        if (isProjectRequest && mode === 'populated') {
          items = fixture;
          total = fixture.length;
        }
        if (isProjectRequest && mode === 'invalid-photo') {
          items = [fixtureRecord(90004, 'Mock Launch With Invalid Photo', base + '/invalid-project-photo')];
          total = items.length;
        }
        if (isProjectRequest && mode === 'paged') {
          items = params.page === '2' ? [fixtureRecord(90024, 'Mock Page Two Launch', null)] : fixture;
          total = 25;
        }
        return route.fulfill({ json: { items, total, page: Number(params.page || 1), page_size: Number(params.page_size || 24) } });
      }
      if (url.pathname === '/invalid-project-photo') {
        return route.fulfill({ status: 200, contentType: 'image/png', body: 'Intentional invalid photo fixture' });
      }
      return route.continue();
    });

    const page = await context.newPage();
    page.setDefaultNavigationTimeout(90_000);
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (message.type() !== 'error') return;
      if (mode === 'error' && message.text().includes('503') && message.location().url.includes('/buyer/listings')) {
        expectedFailures.push(message.text());
      } else {
        errors.push(message.text());
      }
    });

    const open = async (route = '/projects') => {
      const response = await page.goto(base + route);
      assert.equal(response.status(), 200);
      await page.evaluate(() => document.fonts.ready);
    };
    const title = page.getByRole('heading', { level: 1, name: 'New Projects', exact: true });
    const reva = page.getByRole('button', { name: 'Ask Reva AI', exact: true });
    const main = page.locator('main');
    const placeholder = main.getByText(/Lovable content|migrated/i);
    const empty = main.getByRole('heading', { name: 'No projects available right now', exact: true });
    const cta = main.getByRole('link', { name: 'Explore Properties', exact: true });
    const cards = main.locator('article');
    const assertWidth = async () => {
      const widths = await page.evaluate(() => [document.documentElement.clientWidth, document.documentElement.scrollWidth]);
      assert.deepEqual(widths, [width, width]);
    };
    const assertImages = async () => {
      const images = await page.locator('main img, header img, footer img').all();
      for (const image of images) {
        await image.scrollIntoViewIfNeeded();
        await expect.poll(() => image.evaluate(el => el.complete && el.naturalWidth > 0)).toBe(true);
      }
      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    };

    await open();
    await expect(page.locator('header')).toBeVisible();
    await expect(page.locator('footer').getByRole('link', { name: 'New residential projects' })).toHaveAttribute('href', '/projects');
    const revaBounds = await reva.boundingBox();
    assert(revaBounds && await hit(reva));

    if (before) {
      await expect(placeholder).toBeVisible();
      await screenshot(page, viewport);
      return { viewport, placeholder: true, revaBounds, documentWidth: await page.evaluate(() => document.documentElement.scrollWidth) };
    }

    await expect(title).toBeVisible();
    await expect(page).toHaveTitle('New Projects | Restamp');
    await expect(page.locator('meta[name=description]')).toHaveAttribute('content', 'Explore newly launched properties available on Restamp.');
    await expect(placeholder).toHaveCount(0);
    await expect(empty).toBeVisible();
    await expect(main.getByText('New projects will appear here once they become available.', { exact: true })).toBeVisible();
    await expect(cta).toHaveAttribute('href', '/buy');
    await expect(cards).toHaveCount(0);
    await assertWidth();
    await screenshot(page, viewport, 'empty');

    mode = 'populated';
    await open();
    await expect(cards).toHaveCount(3);
    await expect(cards.first().getByRole('heading', { name: fixture[0].title })).toBeVisible();
    await expect(cards.first().getByText(fixture[0].price_display)).toBeVisible();
    await expect(cards.first().getByText(fixture[0].location_label)).toBeVisible();
    await expect(cards.first().getByRole('link')).toHaveAttribute('href', '/properties/90001');
    await expect(cards.nth(1).getByText('No photo', { exact: true })).toBeVisible();
    await assertImages();
    await assertWidth();
    assert(requests.length > 0 && requests.every(params => params.deal === 'BUY' && params.construction_status === 'NEW_LAUNCH'));
    await screenshot(page, viewport, 'populated-mock');

    const checks = {};
    if (width === 390 || width === 1440) {
      mode = 'loading';
      gate = new Promise(resolve => { releaseListings = resolve; });
      const releaseTimer = setTimeout(releaseListings, 30_000);
      try {
        await open();
        await expect(main.getByRole('status')).toHaveText('Loading new projects…');
        await expect(empty).toHaveCount(0);
        await assertWidth();
        await screenshot(page, viewport, 'loading');
        mode = 'empty';
        releaseListings();
        await expect(empty).toBeVisible();
      } finally {
        clearTimeout(releaseTimer);
        releaseListings();
      }

      mode = 'error';
      await open();
      await expect(main.getByRole('alert')).toContainText('We couldn’t load new projects');
      await expect(empty).toHaveCount(0);
      await assertWidth();
      await screenshot(page, viewport, 'error');
      const retry = main.getByRole('button', { name: 'Try again' });
      mode = 'populated';
      await retry.press('Enter');
      await expect(cards).toHaveCount(3);
      checks.loadingErrorRetry = true;
    }

    if (width === 390) {
      const hamburger = page.getByRole('button', { name: 'Open navigation' });
      const drawer = page.getByRole('dialog', { name: 'Navigation' });
      await hamburger.tap();
      const close = drawer.getByRole('button', { name: 'Close navigation' });
      await expect(close).toBeFocused();
      await expect.poll(() => hit(close)).toBe(true);
      await close.tap();
      await expect(hamburger).toBeFocused();
      await expect(drawer).toBeHidden();
      assert(await hit(reva));
      checks.drawer = true;

      mode = 'empty';
      await open();
      await cta.tap();
      await page.waitForURL(base + '/buy');
      checks.browseCta = true;
    }

    if (width === 1024) {
      mode = 'empty';
      await open('/');
      const hero = main.locator('section').first();
      const asset = hero.locator('picture img');
      await asset.evaluate(img => img.decode());
      const box = await hero.boundingBox();
      assert(box && box.width === 1024 && Math.abs(box.height - 1024 * 600 / 1440) < 1);
      const search = main.getByRole('button', { name: 'Search', exact: true });
      await search.scrollIntoViewIfNeeded();
      assert(await hit(search));
      assert(await hit(reva));
      checks.tabletHeroAndSearch = true;
    }

    if (width === 1440) {
      mode = 'invalid-photo';
      await open();
      await expect(cards.getByText('No photo')).toBeVisible();
      await expect(cards.locator('img')).toHaveCount(0);
      checks.invalidPhotoFallback = true;

      mode = 'paged';
      await open('/projects?locality=OMR');
      await expect(cards).toHaveCount(3);
      await expect(main.getByText('Browse newly launched properties in OMR.')).toBeVisible();
      assert(requests.some(params => params.locality === 'OMR' && params.page === '1'));
      await page.getByRole('navigation', { name: 'Projects pagination' }).getByRole('link', { name: 'Next' }).click();
      await page.waitForURL(url => url.searchParams.get('page') === '2' && url.searchParams.get('locality') === 'OMR');
      await expect(main.getByRole('heading', { name: 'Mock Page Two Launch' })).toBeVisible();
      await page.getByRole('navigation', { name: 'Projects pagination' }).getByRole('link', { name: 'Previous' }).click();
      await expect(cards).toHaveCount(3);
      checks.localityAndPagination = true;

      const nav = page.locator('header nav');
      for (const name of ['Buy', 'Rent', 'Resale']) {
        const toggle = nav.getByRole('button', { name: name + ' menu', exact: true });
        await nav.getByRole('link', { name, exact: true }).hover();
        await expect(toggle).toHaveAttribute('aria-expanded', 'true');
        await page.mouse.move(1, 899);
        await expect(toggle).toHaveAttribute('aria-expanded', 'false');
        await toggle.press('Space');
        await expect(toggle).toHaveAttribute('aria-expanded', 'true');
        await page.keyboard.press('Tab');
        await expect(page.locator('#desktop-panel-' + name).getByRole('link').first()).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(toggle).toHaveAttribute('aria-expanded', 'false');
        await expect(toggle).toBeFocused();
      }
      checks.desktopMegaMenus = true;
    }

    assert.deepEqual(errors, []);
    return { viewport, documentWidth: width, empty: true, populated: true, revaBounds, request: requests[0], unexpectedConsoleErrors: errors, expectedFailures: expectedFailures.length, checks };
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.P2005_CHROMIUM,
    args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--disable-quic'],
  });
  const results = [];
  try {
    for (const [width, height] of viewports) {
      if (process.env.P2005_WIDTH && Number(process.env.P2005_WIDTH) !== width) continue;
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
  fs.writeFileSync(path.join(__dirname, stage + (process.env.P2005_WIDTH || '') + '.json'), JSON.stringify(results, null, 2) + '\n');
  if (results.some(result => result.error)) process.exitCode = 1;
})().catch(error => { console.error(error); process.exitCode = 1; });
