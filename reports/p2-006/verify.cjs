const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, expect, request } = require('@playwright/test');

const before = process.argv.includes('--before');
const stage = before ? 'before' : 'after';
const port = before ? '3196' : '3197';
const base = 'http://127.0.0.1:' + port;
const purposes = {
  Buy: {
    title: 'Buy Properties in Chennai - Verified Homes, Apartments & Villas | Restamp',
    description: 'Explore homes, apartments, and residential properties listed across Chennai on Restamp.',
    heading: 'Find a place to call your own in Chennai',
  },
  Rent: {
    title: 'Properties for Rent in Chennai | Restamp',
    description: 'Explore homes, apartments, and other properties for rent across Chennai on Restamp.',
    heading: 'Find your ideal rental home in Chennai',
  },
  Resale: {
    title: 'Resale Properties in Chennai | Restamp',
    description: 'Explore resale homes, apartments, and other properties across Chennai on Restamp.',
    heading: 'Discover homes worth owning in Chennai',
  },
  Lease: {
    title: 'Properties for Lease in Chennai | Restamp',
    description: 'Explore offices, commercial spaces, and other properties for lease across Chennai on Restamp.',
    heading: 'Executive spaces & commercial leases in Chennai',
  },
};
const routes = [
  ['/buy', 'Buy'],
  ['/buy?purpose=Buy', 'Buy'],
  ['/buy?purpose=Rent', 'Rent'],
  ['/buy?purpose=Resale', 'Resale'],
  ['/buy?purpose=Lease', 'Lease'],
  ['/buy?purpose=Unknown', 'Buy'],
  ['/buy?purpose=rent', 'Buy'],
  ['/buy?purpose=', 'Buy'],
  ['/buy?purpose=Rent&purpose=Lease', 'Rent'],
  ['/buy?purpose=&purpose=Rent', 'Buy'],
];
const dealName = { BUY: 'Buy', RENT: 'Rent', RESALE: 'Resale', LEASE: 'Lease' };

function getMetadata(html) {
  const decode = value => value.replaceAll('&amp;', '&');
  const meta = [...html.matchAll(/<meta\b[^>]*>/gi)].map(match => match[0]);
  const named = name => meta.filter(tag => tag.includes('name="' + name + '"')).map(tag => decode(tag.match(/content="([^"]*)"/)?.[1] || ''));
  return {
    titles: [...html.matchAll(/<title\b[^>]*>([^<]*)<\/title>/gi)].map(match => decode(match[1])),
    descriptions: named('description'),
    robots: named('robots'),
    canonicals: [...html.matchAll(/<link\b[^>]*\brel="canonical"[^>]*>/gi)].map(match => match[0]),
  };
}

function assertMetadata(metadata, purpose) {
  const expected = purposes[before ? 'Buy' : purpose];
  assert.deepEqual(metadata.titles, [expected.title]);
  assert.deepEqual(metadata.descriptions, [expected.description]);
}

async function serverMetadata(api, route, purpose) {
  const result = {};
  for (const [name, headers] of Object.entries({ browser: {}, crawler: { 'User-Agent': 'Twitterbot/1.0' } })) {
    const response = await api.get(route, { headers, timeout: 90_000 });
    assert.equal(response.status(), 200);
    const html = await response.text();
    const metadata = getMetadata(html);
    assertMetadata(metadata, purpose);
    if (name === 'crawler') {
      const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1];
      assert(head);
      assertMetadata(getMetadata(head), purpose);
    }
    result[name] = metadata;
  }
  return result;
}

function listingFixture(params) {
  const purpose = dealName[params.deal] || 'Buy';
  const monthly = purpose === 'Rent' || purpose === 'Lease';
  return {
    listing_id: 95001,
    title: 'Mock ' + purpose + ' listing',
    price_paise: monthly ? 3000000 : 750000000,
    price_display: monthly ? '₹30,000/mo' : '₹75.00 L',
    price_period: monthly ? 'MONTHLY' : 'TOTAL',
    transaction_type: params.deal || 'BUY',
    property_type: 'APARTMENT',
    construction_status: 'READY_TO_MOVE',
    area_value: 1100,
    area_unit: 'SQFT',
    bedrooms: 2,
    bathrooms: 2,
    locality: 'Anna Nagar',
    city: 'Chennai',
    location_label: 'Anna Nagar, Chennai',
    cover_image_url: null,
  };
}

async function isolatedContext(browser, options = {}) {
  const context = await browser.newContext({ serviceWorkers: 'block', ...options });
  const listingRequests = [];
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname !== '127.0.0.1' || ![port, '3198'].includes(url.port)) return route.abort();
    if (url.pathname.endsWith('/buyer/listings')) {
      const params = Object.fromEntries(url.searchParams);
      listingRequests.push(params);
      const items = params.construction_status === 'NEW_LAUNCH' ? [] : [listingFixture(params)];
      return route.fulfill({ json: { items, total: items.length, page: 1, page_size: Number(params.page_size || 100) } });
    }
    return route.continue();
  });
  return { context, listingRequests };
}

function watchErrors(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' || /hydrat/i.test(message.text())) errors.push(message.text());
  });
  return errors;
}

async function browserMetadata(page, purpose) {
  const expected = purposes[before ? 'Buy' : purpose];
  await expect(page).toHaveTitle(expected.title);
  await expect(page.locator('title')).toHaveCount(1);
  const description = page.locator('meta[name=description]');
  await expect(description).toHaveCount(1);
  await expect(description).toHaveAttribute('content', expected.description);
  await expect(page.getByRole('heading', { level: 1, name: purposes[purpose].heading })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Mock ' + purpose + ' listing', exact: true })).toBeVisible();
  return { title: await page.title(), description: await description.getAttribute('content') };
}

async function navigationRegression(page, listingRequests) {
  await page.goto(base + '/buy?locality=Anna+Nagar&type=Apartments&bhk=2&q=Garden');
  await browserMetadata(page, 'Buy');
  await page.evaluate(() => { window.p2006NavigationToken = 'same-document'; });
  const main = page.locator('main');
  const updates = [];
  for (const purpose of ['Rent', 'Resale', 'Lease', 'Buy']) {
    const start = listingRequests.length;
    await main.getByRole('button', { name: purpose, exact: true }).first().click();
    await page.waitForURL(url => url.pathname === '/buy' && (url.searchParams.get('purpose') || 'Buy') === purpose);
    const actual = await browserMetadata(page, purpose);
    const query = new URL(page.url()).searchParams;
    assert.equal(query.get('locality'), 'Anna Nagar');
    assert.equal(query.get('type'), 'Apartments');
    assert.equal(query.get('bhk'), '2');
    assert.equal(query.get('q'), 'Garden');
    await expect.poll(() => listingRequests.slice(start).some(request =>
      request.deal === purpose.toUpperCase() &&
      request.locality === 'Anna Nagar' &&
      request.property_type === 'APARTMENT' &&
      request.bedrooms === '2' &&
      request.q === 'Garden'
    )).toBe(true);
    assert.equal(await page.evaluate(() => window.p2006NavigationToken), 'same-document');
    updates.push({ purpose, ...actual });
  }

  // Footer links push history entries. The existing purpose tabs replace them.
  await page.locator('footer').getByRole('link', { name: 'Property for rent', exact: true }).click();
  await page.waitForURL(url => url.pathname === '/buy' && url.searchParams.get('purpose') === 'Rent');
  await browserMetadata(page, 'Rent');
  await main.getByRole('button', { name: 'Lease', exact: true }).first().click();
  await page.waitForURL(url => url.searchParams.get('purpose') === 'Lease');
  await browserMetadata(page, 'Lease');
  await page.locator('footer').getByRole('link', { name: 'Property for sale', exact: true }).click();
  await page.waitForURL(base + '/buy');
  await browserMetadata(page, 'Buy');
  await page.goBack();
  const back = await browserMetadata(page, 'Lease');
  await page.goForward();
  const forward = await browserMetadata(page, 'Buy');
  assert.equal(await page.evaluate(() => window.p2006NavigationToken), 'same-document');
  return { updates, history: { back, forward }, filtersPreserved: true };
}

async function previousFixes(browser, page) {
  const result = {};
  await page.goto(base + '/projects');
  await expect(page.getByRole('heading', { name: 'No projects available right now' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Explore Properties' })).toHaveAttribute('href', '/buy');
  result.projectsEmptyState = true;

  await page.goto(base + '/buy');
  const nav = page.locator('header nav');
  const rentToggle = nav.getByRole('button', { name: 'Rent menu', exact: true });
  await rentToggle.press('Space');
  await expect(rentToggle).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Tab');
  await expect(page.locator('#desktop-panel-Rent').getByRole('link').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(rentToggle).toBeFocused();
  await expect(rentToggle).toHaveAttribute('aria-expanded', 'false');
  result.megaMenu = true;

  const { context } = await isolatedContext(browser, { viewport: { width: 1024, height: 768 }, hasTouch: true });
  try {
    const tablet = await context.newPage();
    await tablet.goto(base);
    const hero = tablet.locator('main > section').first();
    await hero.locator('picture img').evaluate(img => img.decode());
    const box = await hero.boundingBox();
    assert(box && box.width === 1024 && Math.abs(box.height - 1024 * 600 / 1440) < 1);
    result.tabletHero = true;
    const reva = tablet.getByRole('button', { name: 'Ask Reva AI' });
    assert(await reva.evaluate(el => {
      const rect = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(rect.right - 29, rect.top + 29));
    }));
    result.revaReachable = true;
    const trigger = tablet.getByRole('button', { name: 'Open navigation' });
    await trigger.tap();
    const close = tablet.getByRole('dialog', { name: 'Navigation' }).getByRole('button', { name: 'Close navigation' });
    await expect(close).toBeFocused();
    await close.tap();
    await expect(trigger).toBeFocused();
    result.drawer = true;
  } finally {
    await context.close();
  }
  return result;
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.P2006_CHROMIUM,
    args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--disable-quic'],
  });
  const api = await request.newContext({ baseURL: base });
  const { context, listingRequests } = await isolatedContext(browser, { viewport: { width: 1440, height: 900 } });
  const result = { routes: [], aliases: [] };
  let failed = false;
  try {
    const page = await context.newPage();
    page.setDefaultNavigationTimeout(90_000);
    const errors = watchErrors(page);
    for (const [route, purpose] of routes) {
      try {
        const server = await serverMetadata(api, route, purpose);
        const response = await page.goto(base + route);
        assert.equal(response.status(), 200);
        const direct = await browserMetadata(page, purpose);
        await page.reload();
        const refresh = await browserMetadata(page, purpose);
        result.routes.push({ route, purpose, server, direct, refresh });
        console.log(stage, route, 'PASS');
      } catch (error) {
        failed = true;
        result.routes.push({ route, purpose, error: String(error) });
        console.error(stage, route, error);
      }
    }

    if (!before) {
      for (const [route, purpose] of [['/rent?locality=Anna+Nagar', 'Rent'], ['/resale?locality=Anna+Nagar', 'Resale'], ['/lease', 'Lease']]) {
        try {
          await page.goto(base + route);
          const url = new URL(page.url());
          assert.equal(url.pathname, '/buy');
          assert.equal(url.searchParams.get('purpose'), purpose);
          if (route.includes('locality')) assert.equal(url.searchParams.get('locality'), 'Anna Nagar');
          result.aliases.push({ route, final: url.pathname + url.search, ...await browserMetadata(page, purpose) });
          console.log(stage, route, 'PASS');
        } catch (error) {
          failed = true;
          result.aliases.push({ route, error: String(error) });
          console.error(stage, route, error);
        }
      }
      for (const [name, run] of Object.entries({
        navigation: () => navigationRegression(page, listingRequests),
        previousFixes: () => previousFixes(browser, page),
      })) {
        try {
          result[name] = await run();
          console.log(stage, name, 'PASS');
        } catch (error) {
          failed = true;
          result[name] = { error: String(error) };
          console.error(stage, name, error);
        }
      }
    }
    result.consoleErrors = errors;
    if (errors.length) {
      failed = true;
      console.error(stage, errors);
    }
  } finally {
    await context.close();
    await api.dispose();
    await browser.close();
  }
  fs.writeFileSync(path.join(__dirname, stage + '.json'), JSON.stringify(result, null, 2) + '\n');
  if (failed) process.exitCode = 1;
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
