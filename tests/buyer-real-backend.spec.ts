/**
 * Buyer flows against the REAL local development backend (no API mocks,
 * except one isolated Resale fixture because the dev DB holds no RESALE
 * listings and fixture rows must not be inserted into the shared DB).
 *
 * Requires (never hard-coded here — they are account identifiers; put them in
 * the git-ignored .env.e2e.local or the environment):
 *   E2E_AFFECTED_PHONE  the account whose false calls/messages were fixed
 *   E2E_ACTION_PHONE    a synthetic dev buyer used for genuine actions
 *   E2E_API_URL         backend base URL (default http://127.0.0.1:8000)
 * The website under test (playwright.config.ts webServer) calls the same
 * backend: directly in a production build, via /backend-api/* in `next dev`. Login uses the dev-only debug_code that the
 * backend returns from /auth/otp/request (never available in production).
 */
import { expect, test, type APIRequestContext, type Page, type Request } from '@playwright/test';

const API = (process.env.E2E_API_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');
const AFFECTED_PHONE = process.env.E2E_AFFECTED_PHONE || '';
const ACTION_PHONE = process.env.E2E_ACTION_PHONE || '';

test.describe.configure({ mode: 'serial' });
test.setTimeout(90_000);

type Login = { token: string; refresh: string | null; userId: number; role: string | null; roles: string[]; expiresIn: number };

async function login(request: APIRequestContext, phone: string): Promise<Login> {
  expect(phone, 'E2E phone env var must be set').toMatch(/^\+91[6-9]\d{9}$/);
  const req = await request.post(`${API}/auth/otp/request`, { data: { phone } });
  expect(req.status()).toBe(200);
  const code = (await req.json()).debug_code;
  expect(code, 'dev backend must return debug_code').toMatch(/^\d{6}$/);
  const ver = await request.post(`${API}/auth/otp/verify`, { data: { phone, code } });
  expect(ver.status()).toBe(200);
  const t = await ver.json();
  let role = t.role;
  if (role !== 'BUYER') {
    const r = await request.post(`${API}/users/me/role`, {
      data: { role: 'BUYER' },
      headers: { Authorization: `Bearer ${t.access_token}` },
    });
    expect(r.status()).toBe(200);
    role = 'BUYER';
  }
  return { token: t.access_token, refresh: t.refresh_token ?? null, userId: t.user_id, role, roles: t.available_roles ?? [], expiresIn: t.expires_in };
}

async function signIn(page: Page, s: Login) {
  const session = {
    token: s.token, refreshToken: s.refresh, userId: s.userId, role: s.role, displayName: 'E2E', email: null,
    phone: null, profileCompleted: true, availableRoles: s.roles.length ? s.roles : ['BUYER'],
    ownerPaymentPromptSeenAt: null, dealerPaymentPromptSeenAt: null, isAdmin: false,
    expiresAt: Date.now() + s.expiresIn * 1000,
  };
  await page.addInitScript((v) => window.sessionStorage.setItem('restamp_session', v), JSON.stringify(session));
}

async function api(request: APIRequestContext, s: Login, path: string) {
  const r = await request.get(`${API}${path}`, { headers: { Authorization: `Bearer ${s.token}` } });
  expect(r.status(), path).toBe(200);
  return r.json();
}

const counts = async (request: APIRequestContext, s: Login) => ({
  calls: (await api(request, s, '/buyer/call-events?page_size=100')).total as number,
  messages: (await api(request, s, '/buyer/enquiries?has_messages=true&page_size=100')).total as number,
  visits: (await api(request, s, '/buyer/visits?page_size=100')).total as number,
  viewed: (await api(request, s, '/buyer/viewed?page_size=100')).total as number,
});

/** Writes the browser sends to activity-producing endpoints. */
function trackActivityWrites(page: Page) {
  const writes: string[] = [];
  page.on('request', (r: Request) => {
    if (r.method() !== 'POST') return;
    const p = new URL(r.url()).pathname.replace(/^\/backend-api/, '');
    if (/\/call-events$|^\/buyer\/enquiries$|\/contact$/.test(p)) writes.push(p);
  });
  return writes;
}

async function firstVisibleListing(request: APIRequestContext, deal = 'BUY') {
  const r = await request.get(`${API}/buyer/listings`, { params: { deal, page_size: 1 } });
  expect(r.status()).toBe(200);
  const body = await r.json();
  expect(body.total).toBeGreaterThan(0);
  return body.items[0];
}

async function activityCount(page: Page, key: string) {
  return Number((await page.getByTestId(`activity-count-${key}`).textContent())?.trim());
}

test('affected account: browsing creates no calls or messages; activity shows 0 calls / 0 messages', async ({ page, request }) => {
  const s = await login(request, AFFECTED_PHONE);
  const before = await counts(request, s);
  expect(before.calls).toBe(0);
  expect(before.messages).toBe(0);

  await signIn(page, s);
  const writes = trackActivityWrites(page);
  const listing = await firstVisibleListing(request);
  await page.goto('/buy');
  await page.goto('/buy?purpose=Rent');
  await page.goto(`/properties/${listing.listing_id}`);
  await expect(page.getByRole('button', { name: 'Save property' }).first()).toBeVisible();
  await page.goto('/saved');

  const after = await counts(request, s);
  expect(writes, 'browsing must not POST calls, enquiries or contact reveals').toEqual([]);
  expect(after.calls).toBe(0);
  expect(after.messages).toBe(0);
  expect(after.viewed).toBeGreaterThanOrEqual(1); // a genuine detail view is recorded

  await page.goto('/activity');
  await expect(page.getByTestId('activity-tab-visits')).toHaveText(/Site Visits/);
  await expect(page.getByTestId('activity-tab-dealers')).toHaveCount(0);
  await expect.poll(() => activityCount(page, 'calls')).toBe(0);
  await expect.poll(() => activityCount(page, 'messages')).toBe(0);
  await expect.poll(() => activityCount(page, 'visits')).toBe(after.visits);
  await expect.poll(() => activityCount(page, 'viewed')).toBe(after.viewed);
});

test('profile: buyer credits come from the backend and navigation order is correct', async ({ page, request }) => {
  const s = await login(request, AFFECTED_PHONE);
  const credits = await api(request, s, '/buyer/contact-credits');
  await signIn(page, s);
  const creditsCall = page.waitForResponse((r) => r.url().includes('/buyer/contact-credits') && r.status() === 200);
  await page.goto('/profile');
  await creditsCall;
  await expect(page.getByText(`Remaining Credits: ${credits.total_credits_remaining}`)).toBeVisible();

  const labels = (await page.locator('aside a, aside button').allTextContents()).map((t) => t.trim()).filter(Boolean);
  // Buyers do not get Post Property (Owner-only); exact order of the account links.
  expect(labels).toEqual(['My Activity', 'Saved Homes', 'New Projects', 'Logout']);
  await expect(page.getByRole('link', { name: 'Post Property' })).toHaveCount(0);
});

test('Buy and Rent filters send the real backend query and show its results', async ({ page, request }) => {
  const cases = [
    { url: '/buy?purpose=Rent&bhk=2&furnished=semi-furnished', expect: { deal: 'RENT', furnishing: 'SEMI_FURNISHED' } },
    { url: '/buy?type=Apartments', expect: { deal: 'BUY', property_type: 'APARTMENT' } },
  ];
  for (const c of cases) {
    const resp = page.waitForResponse((r) => {
      if (!r.url().includes('/buyer/listings?') || r.url().includes('count_only')) return false;
      const q = new URL(r.url()).searchParams;
      return Object.entries(c.expect).every(([k, v]) => q.get(k) === v);
    });
    await page.goto(c.url);
    const r = await resp;
    expect(r.status()).toBe(200);
    const body = await r.json();
    for (const item of body.items) {
      expect(item.transaction_type).toBe(c.expect.deal);
      if ('property_type' in c.expect) expect(item.property_type).toBe(c.expect.property_type);
    }
    // Same query straight to the backend gives the same total (no client-side fabrication).
    const direct = await request.get(`${API}/buyer/listings?${new URL(r.url()).searchParams.toString()}`);
    expect((await direct.json()).total).toBe(body.total);
    const purpose = c.expect.deal === 'RENT' ? 'Rent' : 'Buy';
    await expect(page.getByText(new RegExp(`^${body.items.length} ${purpose} properties in`))).toBeVisible();
  }
});

test('Resale sends deal=RESALE and renders backend cards (isolated fixture)', async ({ page, request }) => {
  const real = await firstVisibleListing(request, 'BUY');
  const fixture = { ...real, title: 'E2E FIXTURE Resale Flat', transaction_type: 'RESALE' };
  const seen: string[] = [];
  // Matches both the dev proxy (/backend-api/buyer/listings) and a production build's direct backend call.
  await page.route((url) => /\/buyer\/listings$/.test(url.pathname), async (route) => {
    const q = new URL(route.request().url()).searchParams;
    if (q.get('deal') !== 'RESALE') return route.continue();
    seen.push(q.get('deal')!);
    await route.fulfill({ json: { items: [fixture], page: 1, page_size: Number(q.get('page_size') || 20), total: 1 } });
  });
  await page.goto('/resale');
  await expect(page).toHaveURL(/purpose=Resale/);
  await expect(page.getByText('E2E FIXTURE Resale Flat').first()).toBeVisible();
  await expect(page.getByText(/^1 Resale properties in/)).toBeVisible();
  expect(seen.length).toBeGreaterThan(0);
});

test('genuine actions: save/unsave persists, View Number is not a call, tel: tap is, Send Enquiry is a message', async ({ page, request }) => {
  const s = await login(request, ACTION_PHONE);
  const listing = await firstVisibleListing(request, 'RENT');
  const id = listing.listing_id as number;
  const before = await counts(request, s);
  const savedBefore = (await api(request, s, '/buyer/saved?page_size=100')).items.map((i: { listing_id: number }) => i.listing_id);
  await signIn(page, s);
  const writes = trackActivityWrites(page);

  // Saved Homes: backend-persisted across reload.
  if (savedBefore.includes(id)) {
    await request.delete(`${API}/buyer/saved/${id}`, { headers: { Authorization: `Bearer ${s.token}` } });
  }
  await page.goto(`/properties/${id}`);
  const saveResp = page.waitForResponse((r) => r.url().includes(`/buyer/saved/${id}`) && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Save property' }).first().click();
  expect((await saveResp).status()).toBe(201);
  await page.goto('/saved');
  await page.reload();
  await expect(page.getByText(listing.title).first()).toBeVisible();
  expect((await api(request, s, '/buyer/saved?page_size=100')).items.map((i: { listing_id: number }) => i.listing_id)).toContain(id);

  // View Number: reveal only — no call event.
  await page.goto(`/properties/${id}`);
  const reveal = page.waitForResponse((r) => r.url().endsWith(`/buyer/listings/${id}/contact`));
  await page.getByTestId('details-view-number').click();
  expect((await reveal).status()).toBe(200);
  const telLink = page.getByTestId('details-call-owner');
  await expect(telLink).toBeVisible();
  expect(writes.filter((w) => w.endsWith('/call-events'))).toEqual([]);
  expect((await counts(request, s)).calls).toBe(before.calls);
  expect((await counts(request, s)).messages).toBe(before.messages);

  // Tapping the revealed number records exactly one call tap.
  const callResp = page.waitForResponse((r) => r.url().endsWith(`/buyer/listings/${id}/call-events`));
  await telLink.evaluate((a: HTMLAnchorElement) => {
    a.addEventListener('click', (e) => e.preventDefault(), { once: true }); // don't hand tel: to the OS
    a.click();
  });
  expect([200, 201]).toContain((await callResp).status());
  const calls = await api(request, s, '/buyer/call-events?page_size=100');
  expect(calls.items.some((c: { property_listing_id: number }) => c.property_listing_id === id)).toBe(true);

  // Send Enquiry with a message: becomes a Messages entry.
  await page.getByRole('button', { name: 'Send Enquiry' }).first().click();
  await page.getByPlaceholder('e.g. Arun Kumar').fill('E2E Buyer');
  await page.getByPlaceholder('+91 98765 43210').fill(ACTION_PHONE);
  const enqResp = page.waitForResponse((r) => new URL(r.url()).pathname.endsWith('/buyer/enquiries') && r.request().method() === 'POST');
  await page.locator('form').getByRole('button', { name: 'Send Enquiry' }).click();
  expect([200, 201]).toContain((await enqResp).status());
  const msgs = await api(request, s, '/buyer/enquiries?has_messages=true&page_size=100');
  expect(msgs.items.some((m: { property_listing_id: number }) => m.property_listing_id === id)).toBe(true);

  await page.goto('/activity');
  const after = await counts(request, s);
  await expect.poll(() => activityCount(page, 'calls')).toBe(after.calls);
  await expect.poll(() => activityCount(page, 'messages')).toBe(after.messages);

  // Unsave through the UI; reload confirms removal from the backend.
  await page.goto(`/properties/${id}`);
  const unsave = page.waitForResponse((r) => r.url().includes(`/buyer/saved/${id}`) && r.request().method() === 'DELETE');
  await page.getByRole('button', { name: 'Save property' }).first().click();
  expect([200, 204]).toContain((await unsave).status());
  expect((await api(request, s, '/buyer/saved?page_size=100')).items.map((i: { listing_id: number }) => i.listing_id)).not.toContain(id);
});
