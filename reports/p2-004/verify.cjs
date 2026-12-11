const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, expect } = require('@playwright/test');

const before = process.argv.includes('--before');
const stage = before ? 'before' : 'after';
const base = 'http://127.0.0.1:' + (before ? '3196' : '3197');
const viewports = [[320, 800], [360, 800], [390, 844], [430, 932], [768, 1024], [1024, 768], [1366, 768], [1440, 900], [1920, 1080], [2560, 1440]];
const items = Array.from({ length: 9 }, (_, i) => ({
  listing_id: i + 1,
  title: 'Synthetic apartment ' + (i + 1),
  price_paise: 650000000,
  price_display: '₹65 Lac',
  transaction_type: 'SALE',
  property_type: 'APARTMENT',
  area_value: 1100,
  area_unit: 'SQFT',
  bedrooms: 2,
  bathrooms: 2,
  locality: 'Anna Nagar',
  city: 'Chennai',
  location_label: 'Anna Nagar, Chennai',
  cover_image_url: base + '/images/cat-buy.jpg',
}));

const hit = (locator) => locator.evaluate((el) => {
  const box = el.getBoundingClientRect();
  return el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
});

function measure(image, sourceWidth, sourceHeight, labelBounds) {
  return image.evaluate((el, { sourceWidth, sourceHeight, labelBounds }) => {
    const header = document.querySelector('header').getBoundingClientRect().toJSON();
    const img = el.getBoundingClientRect().toJSON();
    const section = el.closest('section').getBoundingClientRect().toJSON();
    const search = el.closest('section').nextElementSibling.firstElementChild.getBoundingClientRect().toJSON();
    const scale = Math.max(img.width / sourceWidth, img.height / sourceHeight);
    const renderedWidth = sourceWidth * scale;
    const renderedHeight = sourceHeight * scale;
    const imageLeft = img.x + (img.width - renderedWidth) / 2;
    const imageTop = img.y + (img.height - renderedHeight) / 2;
    const points = labelBounds.map(([x, y]) => {
      const left = imageLeft + x * scale;
      const top = imageTop + y * scale;
      return {
        x: left, y: top,
        inBanner: left >= section.left && left <= section.right && top >= section.top && top <= section.bottom,
        reachable: document.elementFromPoint(left, top) === el,
      };
    });
    return {
      header, img, section, search,
      source: new URL(el.currentSrc).searchParams.get('url') || new URL(el.currentSrc).pathname,
      objectFit: getComputedStyle(el).objectFit,
      objectPosition: getComputedStyle(el).objectPosition,
      cropX: Math.max(0, (renderedWidth - img.width) / (2 * scale)),
      cropY: Math.max(0, (renderedHeight - img.height) / (2 * scale)),
      renderedWidth, renderedHeight, points,
      documentWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      heroImages: el.closest('section').querySelectorAll('img').length,
      heroButtons: el.closest('section').querySelectorAll('button').length,
    };
  }, { sourceWidth, sourceHeight, labelBounds });
}

async function checkListingCarousels(page) {
  const names = ['Recommended Projects', 'Recently added properties', 'Verified properties'];
  for (const name of names) {
    const section = page.locator('main section').filter({ has: page.getByRole('heading', { name, exact: true }) });
    const track = section.locator('.snap-x');
    await section.getByRole('button', { name: /^Next/ }).click();
    await expect.poll(() => track.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
    await section.getByRole('button', { name: /^Previous/ }).click();
    await expect.poll(() => track.evaluate(el => el.scrollLeft)).toBe(0);
  }
  return names;
}

async function checkDrawer(page) {
  const trigger = page.getByRole('button', { name: 'Open navigation', exact: true });
  const close = page.getByRole('dialog', { name: 'Navigation' }).getByRole('button', { name: 'Close navigation' });
  await trigger.tap();
  await expect(close).toBeFocused();
  await expect.poll(() => hit(close)).toBe(true);
  await close.tap();
  await expect(trigger).toBeFocused();
  assert(await page.evaluate(() => document.body.style.overflow !== 'hidden'));
  return true;
}

async function checkMegaMenus(page) {
  const nav = page.locator('header nav');
  const counts = {};
  for (const name of ['Buy', 'Rent', 'Resale']) {
    const toggle = nav.getByRole('button', { name: name + ' menu', exact: true });
    const panel = page.locator('#desktop-panel-' + name);
    await nav.getByRole('link', { name, exact: true }).hover();
    await expect(panel).toBeVisible();
    await page.mouse.move(1, 898);
    await expect(panel).toBeHidden();
    await toggle.click();
    await expect(panel).toBeVisible();
    await toggle.click();
    await expect(panel).toBeHidden();
    await page.mouse.move(1, 898);
    await toggle.press('Space');
    await expect(panel).toBeVisible();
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
  }
  return counts;
}

async function verifyViewport(browser, width, height) {
  const viewport = width + 'x' + height;
  const wide = width > 1440;
  const tablet = width >= 768 && width < 1280;
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: width <= 1024, isMobile: width <= 430, serviceWorkers: 'block' });
  try {
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.hostname !== '127.0.0.1' || !['3196', '3197', '3198'].includes(url.port)) return route.abort();
      if (url.pathname.endsWith('/buyer/listings')) {
        return route.fulfill({ json: { items, page: 1, page_size: 100, total: items.length } });
      }
      return route.continue();
    });
    const page = await context.newPage();
    page.setDefaultNavigationTimeout(90_000);
    const response = await page.goto(base);
    assert.equal(response.status(), 200);
    await page.waitForFunction(() => {
      const button = document.querySelector('header button[aria-label="Open navigation"]');
      return button && Object.keys(button).some(key => key.startsWith('__reactProps'));
    });
    const hero = page.locator('main > section').first();
    const image = hero.locator('picture img');
    await image.evaluate(el => el.decode());
    await page.evaluate(() => document.fonts.ready);
    await expect(page.getByRole('heading', { name: 'Recommended Projects' })).toBeAttached();
    const form = page.locator('main form').first();
    await form.evaluate(el => Promise.all(el.parentElement.parentElement.getAnimations().map(animation => animation.finished)));
    const sourceWidth = wide ? 2048 : 1440;
    // Outer safe bounds of the six feature badges, measured on each original asset.
    const labels = wide ? [[1355, 309], [1693, 309], [1355, 514], [1693, 514]] : [[977, 308], [1307, 308], [977, 514], [1307, 514]];
    const result = await measure(image, sourceWidth, 600, labels);
    assert.equal(result.source, '/images/restamp-web-banner-' + (wide ? '12' : '2') + '.png');
    assert.equal(result.heroImages, 1);
    assert.equal(result.heroButtons, 0);
    assert.equal(result.clientWidth, width);
    if (width === 320) assert(result.documentWidth >= 340 && result.documentWidth <= 344);
    else assert.equal(result.documentWidth, width);
    assert.equal(result.section.width, width);
    assert(Math.abs(result.renderedWidth / result.renderedHeight - sourceWidth / 600) < 0.00001);
    assert(Math.abs(result.search.x + result.search.width / 2 - width / 2) < 1);
    if (!before && tablet) {
      assert(Math.abs(result.section.height - width * 600 / 1440) < 1);
      assert(result.cropX < 1 && result.cropY < 1);
      assert(result.points.every(point => point.inBanner && point.reachable));
      assert(Math.abs(result.section.bottom - result.search.top - 24) < 1);
    }
    if (before && width === 1024) assert(result.points.some(point => !point.inBanner));
    await page.screenshot({ path: path.join(__dirname, stage + '-' + viewport + '.png'), animations: 'disabled' });

    const reva = page.getByRole('button', { name: 'Ask Reva AI', exact: true });
    const revaBounds = await reva.boundingBox();
    assert(revaBounds && await hit(reva));
    const textInput = form.locator('input[type=text]');
    const select = form.locator('select');
    const searchButton = form.getByRole('button', { name: 'Search', exact: true });
    const searchControls = {};
    for (const [name, control] of Object.entries({ textInput, select, searchButton })) {
      await control.scrollIntoViewIfNeeded();
      if (!before) await expect.poll(() => hit(control), { message: name + ' hit target' }).toBe(true);
      searchControls[name] = await hit(control);
    }
    await textInput.focus();
    await expect(textInput).toBeFocused();
    await page.keyboard.press('Escape');

    const regression = {};
    if (!before && width === 1024) {
      regression.listingCarousels = await checkListingCarousels(page);
      await page.evaluate(() => scrollTo(0, 0));
      regression.drawer = await checkDrawer(page);
      assert(await hit(reva));
      await textInput.fill('Anna Nagar');
      await searchButton.click();
      await page.waitForURL(url => url.pathname === '/buy' && url.searchParams.get('q') === 'Anna Nagar');
      regression.searchSubmission = true;
    }
    if (!before && width === 1440) regression.desktopMenus = await checkMegaMenus(page);
    return { viewport, ...result, revaBounds, searchControls, regression };
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.P2004_CHROMIUM,
    args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--disable-quic'],
  });
  const results = [];
  try {
    for (const [width, height] of viewports) {
      if (process.env.P2004_WIDTH && Number(process.env.P2004_WIDTH) !== width) continue;
      try {
        const result = await verifyViewport(browser, width, height);
        results.push(result);
        console.log(stage, result.viewport, result.source, result.section.height, 'PASS');
      } catch (error) {
        results.push({ viewport: width + 'x' + height, error: String(error) });
        console.error(stage, width + 'x' + height, error);
      }
    }
  } finally {
    await browser.close();
  }
  fs.writeFileSync(path.join(__dirname, stage + (process.env.P2004_WIDTH || '') + '.json'), JSON.stringify(results, null, 2) + '\n');
  if (results.some(result => result.error)) process.exitCode = 1;
})().catch(error => { console.error(error); process.exitCode = 1; });
