const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, expect } = require('@playwright/test');

const base = 'http://127.0.0.1:3197';
const labels = [3, 4, 5, 6].map(n => 'Mock ' + n + ' Bedroom Listing');
const bhkSelect = page => page.getByRole('combobox', { name: 'Filter by BHK', exact: true });
const filtersButton = page => page.getByRole('button', { name: /^All Filters/ });
const results = {};

async function isolatedContext(browser, width = 1440, height = 900) {
  const context = await browser.newContext({
    viewport: { width, height },
    hasTouch: width <= 1024,
    isMobile: width <= 430,
    serviceWorkers: 'block',
  });
  const requests = [];
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname !== '127.0.0.1' || !['3197', '3198'].includes(url.port)) return route.abort();
    if (url.pathname.endsWith('/buyer/listings')) {
      const params = Object.fromEntries(url.searchParams);
      requests.push(params);
      const monthly = params.deal === 'RENT' || params.deal === 'LEASE';
      const price = monthly ? 3500000 : 750000000;
      const items = [3, 4, 5, 6].filter(n => {
        if (params.construction_status === 'NEW_LAUNCH') return false;
        return (params.bedrooms === undefined || n === Number(params.bedrooms))
          && (params.bedrooms_min === undefined || n >= Number(params.bedrooms_min))
          && (params.min_price_paise === undefined || price >= Number(params.min_price_paise))
          && (params.max_price_paise === undefined || price <= Number(params.max_price_paise));
      }).map(n => ({
        listing_id: 95000 + n,
        title: 'Mock ' + n + ' Bedroom Listing',
        price_paise: price,
        price_display: monthly ? '₹35,000/mo' : '₹75 L',
        transaction_type: params.deal || 'BUY',
        property_type: 'APARTMENT',
        bedrooms: n,
        locality: 'Anna Nagar',
        city: 'Chennai',
        location_label: 'Anna Nagar, Chennai',
        cover_image_url: null,
      }));
      return route.fulfill({ json: { items, total: items.length, page: 1, page_size: 100 } });
    }
    return route.continue();
  });
  const page = await context.newPage();
  page.setDefaultNavigationTimeout(90_000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' || /hydrat/i.test(message.text())) errors.push(message.text());
  });
  return { context, page, requests, errors };
}

function expectsBedrooms(request, exact, minimum) {
  return request?.bedrooms === exact && request?.bedrooms_min === minimum;
}

async function state(session, { value, query = value, exact, minimum, visible, purpose = 'BUY', extra = {} }) {
  const { page, requests } = session;
  await expect(bhkSelect(page)).toHaveValue(value);
  await expect.poll(() => new URL(page.url()).searchParams.get('bhk')).toBe(query === 'any' ? null : query);
  if (query.includes('+')) assert(page.url().includes('%2B'));
  assert(!page.url().includes('%252B'));
  await expect.poll(() => requests.at(-1)?.deal).toBe(purpose);
  await expect.poll(() => expectsBedrooms(requests.at(-1), exact, minimum)).toBe(true);
  for (const [key, expected] of Object.entries(extra)) {
    await expect.poll(() => requests.at(-1)?.[key]).toBe(expected);
  }

  const visibleNames = visible.map(n => labels[n - 3]);
  await expect.poll(async () => (await page.getByRole('heading', { name: /Mock \d Bedroom Listing/ }).allTextContents()).sort()).toEqual(visibleNames);
  if (visibleNames.length === 0) await expect(page.getByRole('heading', { name: 'No properties found' })).toBeVisible();
  return {
    url: page.url().slice(base.length),
    value: await bhkSelect(page).inputValue(),
    request: requests.at(-1),
    visible: visibleNames,
  };
}

async function toolbarMatrix(browser) {
  const session = await isolatedContext(browser);
  const { page, context, errors } = session;
  try {
    await page.goto(base + '/buy');
    await state(session, { value: 'any', visible: [3, 4, 5, 6] });
    const rows = [];
    for (const [value, exact, minimum, visible] of [
      ['1', '1', undefined, []],
      ['2', '2', undefined, []],
      ['3', '3', undefined, [3]],
      ['4', '4', undefined, [4]],
      ['4+', undefined, '4', [4, 5, 6]],
      ['5', undefined, '5', [5, 6]],
      ['4', '4', undefined, [4]],
      ['any', undefined, undefined, [3, 4, 5, 6]],
    ]) {
      await bhkSelect(page).selectOption(value);
      rows.push(await state(session, { value, exact, minimum, visible }));
    }
    await bhkSelect(page).selectOption('4+');
    await state(session, { value: '4+', minimum: '4', visible: [4, 5, 6] });
    await page.getByRole('button', { name: 'Remove 4+ BHK filter' }).click();
    rows.push(await state(session, { value: 'any', visible: [3, 4, 5, 6] }));
    assert.deepEqual(errors, []);
    return rows;
  } finally { await context.close(); }
}

async function legacyLinks(browser) {
  const session = await isolatedContext(browser);
  const { page, context, errors } = session;
  try {
    const rows = [];
    for (const [route, purpose, value, exact, minimum, visible] of [
      ['/buy?bhk=4%2B', 'BUY', '4+', undefined, '4', [4, 5, 6]],
      ['/buy?bhk=4+&q=C%2B%2B&ref=A+B', 'BUY', '4+', undefined, '4', [4, 5, 6]],
      ['/buy?bhk=4', 'BUY', '4', '4', undefined, [4]],
      ['/rent?bhk=4+&locality=Anna+Nagar', 'RENT', '4+', undefined, '4', [4, 5, 6]],
      ['/resale?bhk=4+&locality=Anna+Nagar', 'RESALE', '4+', undefined, '4', [4, 5, 6]],
      ['/buy?purpose=Lease&bhk=4+', 'LEASE', '4+', undefined, '4', [4, 5, 6]],
      ['/buy?bhk=5%2B', 'BUY', '5', undefined, '5', [5, 6]],
      ['/buy?bhk=3,4+&q=C%2B%2B', 'BUY', 'multi', undefined, '3', [3, 4, 5, 6]],
    ]) {
      await page.goto(base + route);
      const query = value === 'multi' ? '3,4+' : value;
      const row = await state(session, { value, query, exact, minimum, purpose, visible });
      const params = new URL(page.url()).searchParams;
      if (route.includes('q=')) assert.equal(params.get('q'), 'C++');
      if (route.includes('ref=')) assert.equal(params.get('ref'), 'A B');
      if (route.includes('locality=')) {
        assert.equal(params.get('locality'), 'Anna Nagar');
        assert.equal(row.request.locality, 'Anna Nagar');
      }
      rows.push({ input: route, ...row });
    }
    assert.deepEqual(errors, []);
    return rows;
  } finally { await context.close(); }
}

async function homepage(browser) {
  const session = await isolatedContext(browser);
  const { page, context, errors } = session;
  try {
    const rows = [];
    for (const [name, purpose, link, route] of [
      ['Buy', 'BUY', '4+ BHK', '/buy'],
      ['Rent', 'RENT', /^4\+ BHK Penthouses/, '/rent'],
      ['Resale', 'RESALE', /^4\+ BHK Resale Villas/, '/resale'],
    ]) {
      await page.goto(base);
      const nav = page.locator('header nav');
      await nav.getByRole('link', { name, exact: true }).hover();
      const quick = nav.getByRole('link', { name: link, exact: typeof link === 'string' });
      await expect(quick).toHaveAttribute('href', route + '?bhk=4%2B');
      await quick.click();
      await page.waitForURL(url => url.pathname === '/buy' && url.searchParams.get('bhk') === '4+');
      rows.push(await state(session, { value: '4+', minimum: '4', visible: [4, 5, 6], purpose }));
    }
    await page.goto(base);
    const heroForm = page.locator('main form').first();
    await heroForm.getByRole('combobox', { name: 'Property type' }).selectOption('Apartments');
    await heroForm.locator('input[type=text]').fill('C++');
    await heroForm.getByRole('button', { name: 'Search', exact: true }).click();
    await page.waitForURL(url => url.pathname === '/buy' && url.searchParams.get('q') === 'C++');
    await state(session, { value: 'any', visible: [3, 4, 5, 6] });
    await bhkSelect(page).selectOption('4+');
    rows.push(await state(session, { value: '4+', minimum: '4', visible: [4, 5, 6], extra: { q: 'C++', property_type: 'APARTMENT' } }));
    assert.deepEqual(errors, []);
    return rows;
  } finally { await context.close(); }
}

async function modal(browser) {
  const session = await isolatedContext(browser, 768, 1024);
  const { page, context, errors } = session;
  try {
    const rows = [];
    await page.goto(base + '/buy?purpose=Rent&bhk=4');
    await state(session, { value: '4', exact: '4', visible: [4], purpose: 'RENT' });
    const dialog = page.getByRole('dialog', { name: 'All Filters' });
    const exact = dialog.getByRole('button', { name: '4 BHK', exact: true });
    const threshold = dialog.getByRole('button', { name: '4+ BHK', exact: true });
    const apply = dialog.getByRole('button', { name: /^Apply Filters/ });
    await filtersButton(page).click();
    await expect(exact).toHaveAttribute('aria-pressed', 'true');
    await exact.click();
    await threshold.click();
    await expect(threshold).toHaveAttribute('aria-pressed', 'true');
    await apply.click();
    rows.push(await state(session, { value: '4+', minimum: '4', visible: [4, 5, 6], purpose: 'RENT' }));
    await page.reload();
    await state(session, { value: '4+', minimum: '4', visible: [4, 5, 6], purpose: 'RENT' });

    await filtersButton(page).click();
    await expect(threshold).toHaveAttribute('aria-pressed', 'true');
    await threshold.click();
    await dialog.getByRole('button', { name: '3 BHK', exact: true }).click();
    await dialog.getByRole('button', { name: '5+ BHK', exact: true }).click();
    await apply.click();
    rows.push(await state(session, { value: 'multi', query: '3,5', minimum: '3', visible: [3, 5, 6], purpose: 'RENT' }));

    await filtersButton(page).click();
    await dialog.getByRole('button', { name: 'Clear All', exact: true }).click();
    await apply.click();
    rows.push(await state(session, { value: 'any', visible: [3, 4, 5, 6], purpose: 'RENT' }));
    assert.deepEqual(errors, []);
    return rows;
  } finally { await context.close(); }
}

async function historyAndCombinedFilters(browser) {
  const session = await isolatedContext(browser);
  const { page, context, errors } = session;
  try {
    const endpoint = '/buy?purpose=Rent&locality=Anna+Nagar&type=Apartments&minPrice=25000&maxPrice=50000&q=C%2B%2B&tracking=a&tracking=b#filters';
    await page.goto(base + endpoint);
    const expected = new URL(endpoint, base);
    const assertOtherParams = () => {
      const current = new URL(page.url());
      current.searchParams.delete('bhk');
      assert.deepEqual([...current.searchParams], [...expected.searchParams]);
      assert.equal(current.hash, expected.hash);
    };
    const urlFilters = { q: 'C++', locality: 'Anna Nagar', property_type: 'APARTMENT', min_price_paise: '2500000', max_price_paise: '5000000' };
    await state(session, { value: 'any', visible: [3, 4, 5, 6], purpose: 'RENT', extra: urlFilters });
    await page.evaluate(() => { window.p3002HistoryToken = 'same document'; });
    await bhkSelect(page).selectOption('4');
    await state(session, { value: '4', exact: '4', visible: [4], purpose: 'RENT', extra: urlFilters });
    assertOtherParams();
    await bhkSelect(page).selectOption('4+');
    await state(session, { value: '4+', minimum: '4', visible: [4, 5, 6], purpose: 'RENT', extra: urlFilters });
    assertOtherParams();
    await page.goBack();
    const back = await state(session, { value: '4', exact: '4', visible: [4], purpose: 'RENT', extra: urlFilters });
    assertOtherParams();
    await page.goForward();
    const forward = await state(session, { value: '4+', minimum: '4', visible: [4, 5, 6], purpose: 'RENT', extra: urlFilters });
    assertOtherParams();
    assert.equal(await page.evaluate(() => window.p3002HistoryToken), 'same document');
    await page.reload();
    const refresh = await state(session, { value: '4+', minimum: '4', visible: [4, 5, 6], purpose: 'RENT', extra: urlFilters });

    const locality = page.getByRole('combobox', { name: 'Filter by Chennai locality' });
    await locality.selectOption('Anna Nagar & Shenoy Nagar');
    await page.getByRole('combobox', { name: 'Filter by budget' }).selectOption('30k-60k');
    const stateFilters = { ...urlFilters, locality: 'Anna Nagar & Shenoy Nagar', min_price_paise: '3000000', max_price_paise: '6000000' };
    await bhkSelect(page).selectOption('4');
    const combined = await state(session, { value: '4', exact: '4', visible: [4], purpose: 'RENT', extra: stateFilters });
    assertOtherParams();
    await expect(locality).toHaveValue('Anna Nagar & Shenoy Nagar');
    await expect(page.getByRole('combobox', { name: 'Filter by budget' })).toHaveValue('30k-60k');
    await expect(page.getByRole('combobox', { name: 'Filter by property type' })).toHaveValue('Apartments');
    assert.deepEqual(errors, []);
    return { back, forward, refresh, combined };
  } finally { await context.close(); }
}

async function responsive(browser, width, height, purpose) {
  const session = await isolatedContext(browser, width, height);
  const { page, context, errors } = session;
  try {
    await page.goto(base + '/buy?purpose=' + purpose + '&bhk=4%2B');
    const selected = await state(session, { value: '4+', minimum: '4', visible: [4, 5, 6], purpose: purpose.toUpperCase() });
    const toolbar = page.getByRole('group', { name: 'Property filters' });
    await page.evaluate(() => document.fonts.ready);
    await toolbar.evaluate(el => Promise.all(el.closest('main').getAnimations().map(animation => animation.finished)));
    const metrics = await toolbar.evaluate(el => {
      const root = document.documentElement;
      const controls = [...el.querySelectorAll('button, select')].map(control => {
        const b = control.getBoundingClientRect();
        return { name: control.getAttribute('aria-label') || control.textContent.trim(), left: b.left, right: b.right, reachable: control.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)) };
      });
      return { clientWidth: root.clientWidth, scrollWidth: root.scrollWidth, controls };
    });
    assert.equal(metrics.clientWidth, width);
    assert.equal(metrics.scrollWidth, width);
    assert.equal(metrics.controls.length, 7);
    for (const control of metrics.controls) assert(control.left >= 0 && control.right <= width && control.reachable, JSON.stringify(control));
    await page.screenshot({ path: path.join(__dirname, 'after-' + purpose.toLowerCase() + '-' + width + 'x' + height + '.png'), animations: 'disabled' });
    assert.deepEqual(errors, []);
    return { viewport: width + 'x' + height, purpose, selected, ...metrics };
  } finally { await context.close(); }
}

async function phaseTwo(browser) {
  const session = await isolatedContext(browser, 1024, 768);
  const { page, context, errors } = session;
  try {
    await page.goto(base);
    const hero = page.locator('main > section').first();
    await hero.locator('picture img').evaluate(img => img.decode());
    const box = await hero.boundingBox();
    assert(box && box.width === 1024 && Math.abs(box.height - 1024 * 600 / 1440) < 1);
    const reva = page.getByRole('button', { name: 'Ask Reva AI' });
    assert(await reva.evaluate(el => {
      const rect = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(rect.right - 29, rect.top + 29));
    }));
    const drawerTrigger = page.getByRole('button', { name: 'Open navigation' });
    await drawerTrigger.tap();
    const close = page.getByRole('dialog', { name: 'Navigation' }).getByRole('button', { name: 'Close navigation' });
    await expect(close).toBeFocused();
    await close.tap();
    await expect(drawerTrigger).toBeFocused();

    await page.goto(base + '/projects');
    await expect(page.getByRole('heading', { name: 'No projects available right now' })).toBeVisible();

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(base + '/buy?purpose=Rent&bhk=4%2B');
    await state(session, { value: '4+', minimum: '4', visible: [4, 5, 6], purpose: 'RENT' });
    await expect(page).toHaveTitle('Properties for Rent in Chennai | Restamp');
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
  } finally { await context.close(); }
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.P3002_CHROMIUM,
    args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--disable-quic'],
  });
  let failed = false;
  const scenarios = {
    toolbarMatrix: () => toolbarMatrix(browser),
    legacyLinks: () => legacyLinks(browser),
    homepage: () => homepage(browser),
    modal: () => modal(browser),
    historyAndCombinedFilters: () => historyAndCombinedFilters(browser),
    mobileRent: () => responsive(browser, 390, 844, 'Rent'),
    portraitLease: () => responsive(browser, 768, 1024, 'Lease'),
    landscapeResale: () => responsive(browser, 1024, 768, 'Resale'),
    desktopBuy: () => responsive(browser, 1440, 900, 'Buy'),
    phaseTwo: () => phaseTwo(browser),
  };
  try {
    for (const [name, run] of Object.entries(scenarios)) {
      if (process.env.P3002_SCENARIO && process.env.P3002_SCENARIO !== name) continue;
      try {
        results[name] = await run();
        console.log(name, 'PASS');
      } catch (error) {
        failed = true;
        results[name] = { error: String(error) };
        console.error(name, error);
      }
    }
  } finally {
    await browser.close();
  }
  fs.writeFileSync(path.join(__dirname, 'after' + (process.env.P3002_SCENARIO ? '-' + process.env.P3002_SCENARIO : '') + '.json'), JSON.stringify(results, null, 2) + '\n');
  if (failed) process.exitCode = 1;
})().catch(error => { console.error(error); process.exitCode = 1; });
