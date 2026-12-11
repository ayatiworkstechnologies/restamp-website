const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, expect } = require('@playwright/test');

const baselineApi = process.argv.includes('--baseline-api');
const port = baselineApi ? '3196' : '3197';
const base = 'http://127.0.0.1:' + port;
const viewports = [[320, 800], [360, 800], [390, 844], [430, 932], [768, 1024], [1024, 768], [1366, 768], [1440, 900], [1920, 1080], [2560, 1440]];
const titles = {
  Buy: 'Buy Properties in Chennai - Verified Homes, Apartments & Villas | Restamp',
  Rent: 'Properties for Rent in Chennai | Restamp',
  Resale: 'Resale Properties in Chennai | Restamp',
  Lease: 'Properties for Lease in Chennai | Restamp',
};
const locality = 'Anna Nagar & Shenoy Nagar';
const names = {
  purpose: 'Filter by purpose',
  locality: 'Filter by Chennai locality',
  type: 'Filter by property type',
  bhk: 'Filter by BHK',
  budget: 'Filter by budget',
  sort: 'Sort properties',
};

const filter = (page, key) => page.getByRole('combobox', { name: names[key], exact: true });
const revaButton = page => page.getByRole('button', { name: 'Ask Reva AI', exact: true });
const screenshot = (page, name) => page.screenshot({ path: path.join(__dirname, name + '.png'), animations: 'disabled' });

function hit(locator) {
  return locator.evaluate(el => {
    const b = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2));
  });
}

async function isolatedContext(browser, width, height, extra = {}) {
  const context = await browser.newContext({
    viewport: { width, height },
    isMobile: width <= 430,
    hasTouch: width <= 1024,
    serviceWorkers: 'block',
    ...extra,
  });
  const requests = [];
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname !== '127.0.0.1' || ![port, '3198'].includes(url.port)) return route.abort();
    if (url.pathname.endsWith('/buyer/listings')) {
      const params = Object.fromEntries(url.searchParams);
      requests.push(params);
      return route.fulfill({ json: { items: [], total: 0, page: 1, page_size: Number(params.page_size || 100) } });
    }
    return route.continue();
  });
  return { context, requests };
}

function watch(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' || /hydrat/i.test(message.text())) errors.push(message.text());
  });
  return errors;
}

async function openListing(page, purpose = 'Rent') {
  const route = purpose === 'Rent' ? '/rent' : '/buy?purpose=' + purpose;
  const response = await page.goto(base + route, { timeout: 90_000 });
  assert.equal(response.status(), 200);
  await expect(page).toHaveTitle(titles[purpose]);
  await expect(filter(page, 'budget')).toBeVisible();
  await page.waitForFunction(() => !!localStorage.getItem('restamp_locations'));
  await page.evaluate(() => document.fonts.ready);
  await filter(page, 'budget').evaluate(el => Promise.all(el.closest('main').getAnimations().map(animation => animation.finished)));
}

function measure(page) {
  return filter(page, 'budget').evaluate(el => {
    const root = document.documentElement;
    const section = el.closest('section');
    const read = control => {
      const b = control.getBoundingClientRect();
      return {
        left: b.left, right: b.right, width: b.width, top: b.top, height: b.height,
        reachable: control.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)),
      };
    };
    return {
      clientWidth: root.clientWidth,
      scrollWidth: root.scrollWidth,
      budget: read(el),
      controls: [...section.querySelectorAll('button, select')].slice(0, 7).map(control => [
        control.getAttribute('aria-label') || control.textContent.trim(), read(control),
      ]),
    };
  });
}

async function assertFits(page, width) {
  const metrics = await measure(page);
  assert.equal(metrics.clientWidth, width);
  assert.equal(metrics.scrollWidth, width);
  assert.equal(metrics.controls.length, 7);
  for (const [name, b] of metrics.controls) {
    assert(b.left >= 0 && b.right <= width + 0.5 && b.height >= 34, name + ' bounds ' + JSON.stringify(b));
    assert(b.reachable, name + ' center is covered or out of view ' + JSON.stringify(b));
  }
  return metrics;
}

async function viewportRegression(browser, width, height) {
  const viewport = width + 'x' + height;
  const { context } = await isolatedContext(browser, width, height);
  try {
    const page = await context.newPage();
    const errors = watch(page);
    const layouts = {};
    for (const purpose of ['Rent', 'Buy', 'Resale', 'Lease']) {
      await openListing(page, purpose);
      layouts[purpose] = await assertFits(page, width);
      if (purpose === 'Rent' || width === 768) {
        await screenshot(page, 'after-' + purpose.toLowerCase() + '-' + viewport);
      }
    }
    assert.deepEqual(errors, []);
    return { viewport, layouts, consoleErrors: errors };
  } finally {
    await context.close();
  }
}

async function applyFilters(page, requests) {
  await filter(page, 'locality').selectOption(locality);
  await filter(page, 'type').selectOption('Apartments');
  await filter(page, 'bhk').selectOption('2');
  await filter(page, 'budget').selectOption('25k-50k');
  await filter(page, 'sort').selectOption('price-asc');

  const expected = {
    deal: 'RENT',
    property_type: 'APARTMENT',
    locality,
    bedrooms: '2',
    min_price_paise: '2500000',
    max_price_paise: '5000000',
    sort: 'price_asc',
    page: '1',
    page_size: '100',
  };
  let matched;
  await expect.poll(() => {
    matched = requests.findLast(row => Object.entries(expected).every(([key, value]) => row[key] === value));
    return Boolean(matched);
  }).toBe(true);
  assert.deepEqual(matched, expected);
  return matched;
}

async function interactionRegression(browser) {
  const width = baselineApi ? 1440 : 768;
  const height = baselineApi ? 900 : 1024;
  const { context, requests } = await isolatedContext(browser, width, height);
  try {
    const page = await context.newPage();
    const errors = watch(page);
    await openListing(page);
    if (!baselineApi) {
      const budget = filter(page, 'budget');
      await page.getByRole('button', { name: /^All Filters/ }).focus();
      for (const key of ['purpose', 'locality', 'type', 'bhk', 'budget', 'sort']) {
        await page.keyboard.press('Tab');
        await expect(filter(page, key)).toBeFocused();
      }
      await page.keyboard.press('Shift+Tab');
      await expect(budget).toBeFocused();
      assert.equal(await budget.evaluate(el => getComputedStyle(el).outlineWidth), '2px');
      await budget.click();
      await expect(budget).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(budget).toBeFocused();
      await expect(budget).toHaveValue('any');
    }
    const api = await applyFilters(page, requests);
    if (baselineApi) return { api, consoleErrors: errors };

    const selected = () => Promise.all(Object.keys(names).map(key => filter(page, key).inputValue()));
    const original = await selected();
    const url = page.url();
    const requestCount = requests.length;
    const resized = [];
    for (const [w, h] of [[1024, 768], [390, 844], [320, 800], [768, 1024], [1440, 900]]) {
      await page.setViewportSize({ width: w, height: h });
      await assertFits(page, w);
      assert.deepEqual(await selected(), original);
      assert.equal(page.url(), url);
      assert.equal(requests.length, requestCount);
      resized.push(w + 'x' + h);
    }

    const modal = page.getByRole('dialog', { name: 'All Filters', exact: true });
    const allFilters = page.getByRole('button', { name: /^All Filters/ });
    const close = modal.getByRole('button', { name: 'Close modal' });
    const apply = modal.getByRole('button', { name: /^Apply Filters/ });
    for (const [w, h] of [[320, 800], [768, 1024], [1024, 768]]) {
      await page.setViewportSize({ width: w, height: h });
      await allFilters.click();
      await expect(modal).toBeVisible();
      await expect(close).toBeFocused();
      const panel = await modal.boundingBox();
      assert(panel && panel.x >= 0 && panel.x + panel.width <= w && panel.y >= 0 && panel.y + panel.height <= h);
      await expect.poll(() => hit(apply)).toBe(true);
      await expect.poll(() => hit(close)).toBe(true);
      const revaBlocked = !(await hit(revaButton(page)));
      assert(revaBlocked, 'Filter modal must be above Reva');
      if (w === 320) await screenshot(page, 'after-rent-320x800-all-filters');
      await page.keyboard.press('Shift+Tab');
      await expect(modal.getByRole('button', { name: 'Reset', exact: true })).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      await expect(apply).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(modal.getByRole('button', { name: 'Reset', exact: true })).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(modal).toBeHidden();
      await expect(allFilters).toBeFocused();

      await allFilters.press('Enter');
      await expect(modal).toBeVisible();
      await page.mouse.click(2, 2);
      await expect(modal).toBeHidden();
      await expect(allFilters).toBeFocused();

      await allFilters.click();
      await apply.click();
      await expect(modal).toBeHidden();
      await expect(allFilters).toBeFocused();
      assert.deepEqual(await selected(), original);
    }
    assert.deepEqual(errors, []);
    return { api, selected: original, resized, nativeBudgetKeyboard: true, modalPointerKeyboardAndReva: true, consoleErrors: errors };
  } finally {
    await context.close();
  }
}

async function phaseTwoRegression(browser) {
  const { context } = await isolatedContext(browser, 1024, 768);
  try {
    const page = await context.newPage();
    const errors = watch(page);
    await page.goto(base);
    const hero = page.locator('main > section').first();
    await hero.locator('picture img').evaluate(img => img.decode());
    const box = await hero.boundingBox();
    assert(box && Math.abs(box.height - 1024 * 600 / 1440) < 1);
    const reva = revaButton(page);
    assert(await reva.evaluate(el => {
      const b = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(b.right - 29, b.top + 29));
    }));
    const hamburger = page.getByRole('button', { name: 'Open navigation' });
    await hamburger.tap();
    const close = page.getByRole('dialog', { name: 'Navigation' }).getByRole('button', { name: 'Close navigation' });
    await expect(close).toBeFocused();
    await close.tap();
    await expect(hamburger).toBeFocused();

    await page.goto(base + '/projects');
    await expect(page.getByRole('heading', { name: 'No projects available right now' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Explore Properties' })).toHaveAttribute('href', '/buy');

    await page.setViewportSize({ width: 1440, height: 900 });
    await openListing(page);
    const rentToggle = page.locator('header nav').getByRole('button', { name: 'Rent menu', exact: true });
    await rentToggle.press('Space');
    await expect(rentToggle).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Tab');
    await expect(page.locator('#desktop-panel-Rent').getByRole('link').first()).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(rentToggle).toBeFocused();
    await expect(rentToggle).toHaveAttribute('aria-expanded', 'false');
    assert.deepEqual(errors, []);
    return { reva: true, megaMenu: true, drawer: true, tabletHero: true, projects: true, listingMetadata: true };
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.P3001_CHROMIUM,
    args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--disable-quic'],
  });
  const result = { viewports: [] };
  let failure = false;
  try {
    if (!baselineApi && !process.env.P3001_INTERACTIONS_ONLY) {
      for (const [width, height] of viewports) {
        if (process.env.P3001_WIDTH && Number(process.env.P3001_WIDTH) !== width) continue;
        try {
          const row = await viewportRegression(browser, width, height);
          result.viewports.push(row);
          console.log(row.viewport, 'all four purposes PASS');
        } catch (error) {
          failure = true;
          result.viewports.push({ viewport: width + 'x' + height, error: String(error) });
          console.error(width + 'x' + height, error);
        }
      }
    }
    if (!process.env.P3001_WIDTH) {
      for (const [name, run] of Object.entries(baselineApi
        ? { interactions: interactionRegression }
        : { interactions: interactionRegression, phaseTwo: phaseTwoRegression })) {
        try {
          result[name] = await run(browser);
          console.log(name, 'PASS');
        } catch (error) {
          failure = true;
          result[name] = { error: String(error) };
          console.error(name, error);
        }
      }
    }
  } finally {
    await browser.close();
  }
  const file = baselineApi ? 'baseline-api' : process.env.P3001_INTERACTIONS_ONLY ? 'after-interactions' : 'after' + (process.env.P3001_WIDTH || '');
  fs.writeFileSync(path.join(__dirname, file + '.json'), JSON.stringify(result, null, 2) + '\n');
  if (failure) process.exitCode = 1;
})().catch(error => { console.error(error); process.exitCode = 1; });
