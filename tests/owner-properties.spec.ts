import { expect, test, type Page, type Route } from '@playwright/test';

/**
 * Owner My Properties (mocked backend). The mock applies each lifecycle call
 * to its own listing state, so every assertion after an action reflects what
 * the page re-read from the "backend", not a client-side flip.
 */

const APP_ORIGIN = new URL(process.env.E2E_BASE_URL || 'http://localhost:3001').origin;

type Listing = Record<string, unknown> & {
  listing_id: number;
  title: string;
  verification_status: string;
  listing_status: string;
};

type State = {
  listings: Listing[];
  drafts: Record<string, unknown>[];
  failListings: boolean;
  publishStatus: number;
  calls: string[];
  bodies: Record<string, unknown>[];
};

function listing(id: number, over: Partial<Listing> = {}): Listing {
  return {
    listing_id: id,
    title: `Listing ${id}`,
    transaction_type: 'RENT',
    property_type: 'APARTMENT',
    property_subtype: 'Apartment',
    price_paise: 2500000,
    price_period: 'MONTH',
    price_display: '₹25,000/month',
    construction_status: 'READY_TO_MOVE',
    verification_status: 'VERIFIED',
    listing_status: 'AVAILABLE',
    removed: false,
    description: 'Bright flat near the metro.',
    locality: 'Adyar',
    city: 'Chennai',
    pincode: '600020',
    address_line: '12 Beach Road',
    bedrooms: 2,
    bathrooms: 2,
    area_value: 1100,
    area_unit: 'sqft',
    furnishing: 'SEMI_FURNISHED',
    amenities: ['Lift', 'Gym'],
    property_features: [],
    cover_image_url: null,
    photos: [],
    enquiry_count: 0,
    visit_count: 0,
    photo_upload_pending: false,
    ...over,
  };
}

const BASE: Listing[] = [
  listing(1, {
    title: 'Sea View Flat',
    enquiry_count: 4,
    visit_count: 2,
    photos: [
      { id: 11, url: 'https://cdn.example.com/a.jpg', category: 'Living Room', order_index: 0, is_cover: true },
      { id: 12, url: 'https://cdn.example.com/b.jpg', category: 'Bedroom', order_index: 1, is_cover: false },
    ],
    cover_image_url: 'https://cdn.example.com/a.jpg',
  }),
  listing(2, { title: 'Pending Villa', verification_status: 'PENDING' }),
  listing(3, { title: 'Photo Pending Home', verification_status: 'PENDING', photo_upload_pending: true }),
  listing(4, { title: 'Rejected Plot', verification_status: 'REJECTED' }),
  listing(5, { title: 'Expired Office', listing_status: 'EXPIRED' }),
  listing(6, { title: 'Archived Studio', listing_status: 'CLOSED' }),
  listing(7, { title: 'Sold Bungalow', listing_status: 'SOLD', transaction_type: 'RESALE', price_display: '₹1.2 Cr' }),
  listing(8, { title: 'Removed Flat', removed: true }),
];

function state(over: Partial<State> = {}): State {
  return {
    listings: BASE.map((l) => ({ ...l })),
    drafts: [
      { id: 501, transaction_type: 'RENT', title: 'Half-done Rental', current_step: 3, form_data: {}, created_at: '2026-12-01T10:00:00', updated_at: '2026-12-02T10:00:00' },
      { id: 502, transaction_type: 'RESALE', title: 'Resale Draft', current_step: 2, form_data: {}, created_at: '2026-12-01T10:00:00', updated_at: '2026-12-01T11:00:00' },
    ],
    failListings: false,
    publishStatus: 200,
    calls: [],
    bodies: [],
    ...over,
  };
}

const json = (route: Route, status: number, body: unknown) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

async function setup(page: Page, s: State) {
  await page.addInitScript(() => {
    window.sessionStorage.setItem(
      'restamp_session',
      JSON.stringify({
        token: 'access-1',
        refreshToken: 'refresh-1',
        userId: 101,
        role: 'OWNER',
        displayName: 'Prop Owner',
        email: 'owner@example.com',
        phone: null,
        profileCompleted: true,
        availableRoles: ['BUYER', 'OWNER'],
        ownerPaymentPromptSeenAt: '2026-11-01T10:00:00',
        dealerPaymentPromptSeenAt: null,
        isAdmin: false,
        expiresAt: Date.now() + 30 * 60_000,
      }),
    );
  });
  await page.route(
    (url) => url.pathname.startsWith('/backend-api/') || url.origin !== APP_ORIGIN,
    async (route) => {
      const req = route.request();
      if (req.isNavigationRequest() || req.resourceType() === 'script' || req.resourceType() === 'image') return route.continue();
      const url = new URL(req.url());
      if (url.origin !== APP_ORIGIN && !/127\.0\.0\.1|localhost|api\.restamp\.in/.test(url.hostname)) return route.abort();
      const path = url.pathname.replace(/^\/backend-api/, '');
      const method = req.method();
      s.calls.push(`${method} ${path}${url.search}`);
      const byId = (id: string) => s.listings.find((l) => l.listing_id === Number(id));
      let m: RegExpMatchArray | null;

      if (path === '/auth/me')
        return json(route, 200, {
          id: 101,
          display_name: 'Prop Owner',
          phone: null,
          email: 'owner@example.com',
          email_verified: true,
          role: 'OWNER',
          providers: ['email'],
          is_admin: false,
          profile_completed: true,
          available_roles: ['BUYER', 'OWNER'],
          capabilities: null,
          owner_payment_prompt_seen_at: '2026-11-01T10:00:00',
          dealer_payment_prompt_seen_at: null,
        });
      if (path === '/subscriptions/me')
        return json(route, 200, {
          current_role: 'OWNER',
          subscriptions: {
            OWNER: {
              subscription: { id: 1, plan: { code: 'OB', name: 'Owner Basic', listing_limit: 10, features: [] }, status: 'ACTIVE', start_date: null, end_date: null, source: 'PAYMENT', payment_verified: true },
              usage: { listings_used: 3, listing_limit: 10, listings_remaining: 7 },
            },
            BUYER: { subscription: null, usage: {} },
            BROKER: { subscription: null, usage: {} },
          },
        });
      if (path === '/owner/listings' && method === 'GET') {
        if (s.failListings) return json(route, 503, { detail: 'Service unavailable' });
        const page = Number(url.searchParams.get('page') || 1);
        const size = Number(url.searchParams.get('page_size') || 20);
        return json(route, 200, { items: s.listings.slice((page - 1) * size, page * size), page, page_size: size, total: s.listings.length });
      }
      if ((m = path.match(/^\/owner\/listings\/(\d+)$/)) && method === 'GET') {
        const l = byId(m[1]);
        return l ? json(route, 200, l) : json(route, 404, { detail: 'Not found' });
      }
      if ((m = path.match(/^\/owner\/listings\/(\d+)\/archive$/))) {
        byId(m[1])!.listing_status = 'CLOSED';
        return json(route, 200, byId(m[1]));
      }
      if ((m = path.match(/^\/owner\/listings\/(\d+)\/publish$/))) {
        if (s.publishStatus === 402)
          return json(route, 402, { detail: { code: 'POSTER_PLAN_REQUIRED', message: 'An active Owner plan is required to publish listings.' } });
        byId(m[1])!.listing_status = 'AVAILABLE';
        return json(route, 200, byId(m[1]));
      }
      if ((m = path.match(/^\/owner\/listings\/(\d+)\/status$/))) {
        const body = req.postDataJSON() as { status: string };
        s.bodies.push({ id: Number(m[1]), ...body });
        byId(m[1])!.listing_status = body.status;
        return json(route, 200, byId(m[1]));
      }
      if ((m = path.match(/^\/owner\/listings\/(\d+)\/(verify|reject)$/))) return json(route, 403, { detail: 'ADMIN_VERIFICATION_REQUIRED' });
      if ((m = path.match(/^\/owner\/listings\/(\d+)$/)) && method === 'DELETE') {
        byId(m[1])!.removed = true;
        return route.fulfill({ status: 204, body: '' });
      }
      if (path === '/owner/drafts' && method === 'GET') return json(route, 200, { items: s.drafts, total: s.drafts.length });
      if ((m = path.match(/^\/owner\/drafts\/(\d+)$/))) {
        const d = s.drafts.find((x) => x.id === Number(m![1]));
        if (method === 'DELETE') {
          s.drafts = s.drafts.filter((x) => x.id !== Number(m![1]));
          return route.fulfill({ status: 204, body: '' });
        }
        return d ? json(route, 200, d) : json(route, 404, { detail: 'Not found' });
      }
      if (path === '/owner/leads') return json(route, 200, { items: [], page: 1, page_size: 100, total: 0 });
      if (path === '/users/me/role') return json(route, 500, { detail: 'role switch must not happen on My Properties' });
      if (path.startsWith('/notifications')) return json(route, 200, { items: [], page: 1, page_size: 20, total: 0, unread: 0 });
      return json(route, 200, { items: [], page: 1, page_size: 20, total: 0 });
    },
  );
}

const card = (page: Page, id: number) => page.getByTestId(`property-card-${id}`);
const confirm = (page: Page, label: string) => page.getByRole('button', { name: label, exact: true }).last().click();

async function openMenu(page: Page, id: number) {
  await page.getByTestId(`property-menu-${id}`).click();
  return page.getByTestId('property-menu');
}

test('tabs follow the backend states, counts are exact, removed listings are hidden, search works', async ({ page }) => {
  const s = state();
  await setup(page, s);
  await page.goto('/owner/dashboard/properties');
  const counts: Record<string, string> = { All: '9', Active: '1', Pending: '2', Rejected: '1', Expired: '1', Closed: '2', Draft: '2' };
  for (const [t, n] of Object.entries(counts)) await expect(page.getByTestId(`properties-tab-${t}`)).toContainText(n);

  await page.getByTestId('properties-tab-Closed').click();
  await expect(card(page, 6)).toBeVisible();
  await expect(page.getByTestId('property-status-7')).toHaveText('Sold');
  await expect(card(page, 1)).toHaveCount(0);
  await page.getByTestId('properties-tab-Expired').click();
  await expect(card(page, 5)).toBeVisible();
  await page.getByTestId('properties-tab-Rejected').click();
  await expect(card(page, 4)).toBeVisible();
  await page.getByTestId('properties-tab-Draft').click();
  await expect(page.getByTestId('draft-card-501')).toBeVisible();
  await expect(card(page, 1)).toHaveCount(0);
  await page.getByTestId('properties-tab-Pending').click();
  await expect(card(page, 2)).toBeVisible();
  await expect(card(page, 3)).toBeVisible();

  await page.getByTestId('properties-tab-All').click();
  await expect(card(page, 8)).toHaveCount(0); // removed
  await page.getByPlaceholder('Search by title, locality or address...').fill('sea view');
  await expect(card(page, 1)).toBeVisible();
  await expect(card(page, 2)).toHaveCount(0);
  await page.getByPlaceholder('Search by title, locality or address...').fill('no such place');
  await expect(page.getByTestId('properties-empty')).toBeVisible();
  expect(s.calls.some((c) => c.includes('/users/me/role'))).toBe(false);
});

test('loads every backend page (more than 100 listings)', async ({ page }) => {
  const many = Array.from({ length: 130 }, (_, i) => listing(1000 + i, { title: `Bulk ${1000 + i}` }));
  const s = state({ listings: many, drafts: [] });
  await setup(page, s);
  await page.goto('/owner/dashboard/properties');
  await expect(page.getByTestId('properties-tab-All')).toContainText('130');
  await page.getByPlaceholder('Search by title, locality or address...').fill('Bulk 1129');
  await expect(card(page, 1129)).toBeVisible();
  expect(s.calls).toContain('GET /owner/listings?page=1&page_size=100');
  expect(s.calls).toContain('GET /owner/listings?page=2&page_size=100');
});

test('cards: backend counts, status-specific actions, no admin Verify, rejected and photo-pending paths', async ({ page }) => {
  await setup(page, state());
  await page.goto('/owner/dashboard/properties');
  await expect(page.getByTestId('property-counts-1')).toContainText('4 Enquiries');
  await expect(page.getByTestId('property-counts-1')).toContainText('2 Visits');
  await expect(card(page, 1)).toContainText('₹25,000/month');
  await expect(card(page, 1)).toContainText('For Rent');
  await expect(card(page, 1).locator('img')).toHaveAttribute('src', 'https://cdn.example.com/a.jpg');
  await expect(page.getByText('Views')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /verify/i })).toHaveCount(0);

  await expect(page.getByTestId('locked-property-2')).toContainText('Editing locked during verification');
  await expect(page.getByTestId('edit-property-3')).toContainText('Finish Photo Upload');
  await expect(page.getByTestId('edit-property-3')).toHaveAttribute('href', '/owner/dashboard/add-property?edit=3&step=5');
  await expect(page.getByTestId('edit-property-4')).toContainText('Edit & Resubmit');
  await expect(page.getByTestId('rejected-notice-4')).toBeVisible();

  // Pending: menu has no Edit / Hide / Verify.
  const menu = await openMenu(page, 2);
  await expect(menu.getByText('Edit Property')).toHaveCount(0);
  await expect(menu.getByText('Hide Listing')).toHaveCount(0);
  await expect(menu.getByText(/verify/i)).toHaveCount(0);
  await page.keyboard.press('Escape');
  // Sold (final): no Publish Again, no Close.
  const sold = await openMenu(page, 7);
  await expect(sold.getByText('Publish Again')).toHaveCount(0);
  await expect(sold.getByText('Close Listing')).toHaveCount(0);
});

test('preview loads the backend listing with gallery, details and amenities; Edit and View Leads links', async ({ page }) => {
  const s = state();
  await setup(page, s);
  await page.goto('/owner/dashboard/properties');
  await page.getByTestId('preview-property-1').click();
  const p = page.getByTestId('property-preview');
  await expect(p).toContainText('Sea View Flat');
  await expect(p).toContainText('Bright flat near the metro.');
  await expect(p).toContainText('Semi Furnished');
  await expect(page.getByTestId('preview-amenities')).toContainText('Gym');
  await expect(page.getByTestId('preview-gallery').getByRole('button')).toHaveCount(2);
  await page.getByTestId('preview-gallery').getByRole('button', { name: 'Photo 2' }).click();
  await expect(page.getByTestId('preview-main-image')).toHaveAttribute('src', 'https://cdn.example.com/b.jpg');
  await expect(page.getByTestId('preview-edit')).toHaveAttribute('href', '/owner/dashboard/add-property?edit=1');
  expect(s.calls).toContain('GET /owner/listings/1');
  await page.keyboard.press('Escape');
  await expect(p).toHaveCount(0);
});

test('Hide listing: cancel sends nothing; confirm archives and the reloaded card moves to Closed', async ({ page }) => {
  const s = state();
  await setup(page, s);
  await page.goto('/owner/dashboard/properties');
  await (await openMenu(page, 1)).getByText('Hide Listing').click();
  await confirm(page, 'Cancel');
  expect(s.calls.some((c) => c.includes('/archive'))).toBe(false);

  await (await openMenu(page, 1)).getByText('Hide Listing').click();
  await confirm(page, 'Hide');
  await expect(page.getByTestId('property-status-1')).toHaveText('Closed');
  expect(s.calls).toContain('POST /owner/listings/1/archive');
  await expect(page.getByTestId('properties-tab-Closed')).toContainText('3');
});

test('Publish again: archived verified listing returns to Active; 402 shows the plan message and changes nothing', async ({ page }) => {
  const s = state({ publishStatus: 402 });
  await setup(page, s);
  await page.goto('/owner/dashboard/properties');
  await (await openMenu(page, 6)).getByText('Publish Again').click();
  await expect(page.getByText('An active Owner plan is required to publish listings.')).toBeVisible();
  await expect(page.getByTestId('property-status-6')).toHaveText('Closed');

  s.publishStatus = 200;
  await (await openMenu(page, 6)).getByText('Publish Again').click();
  await expect(page.getByTestId('property-status-6')).toHaveText('Active');
  expect(s.calls.filter((c) => c === 'POST /owner/listings/6/publish')).toHaveLength(2);
});

for (const [label, status, reason] of [
  ['Sold', 'SOLD', 'Sold'],
  ['Rented', 'RENTED', 'Rented out'],
  ['Leased', 'LEASED', 'Leased out'],
] as const) {
  test(`Close as ${label}: confirmed final outcome is sent to /status`, async ({ page }) => {
    const s = state();
    await setup(page, s);
    await page.goto('/owner/dashboard/properties');
    await (await openMenu(page, 1)).getByText('Close Listing').click();
    await page.getByTestId('close-listing-dialog').getByRole('button', { name: label, exact: true }).click();
    await confirm(page, `Mark ${label}`);
    await expect(page.getByTestId('property-status-1')).toHaveText(label);
    expect(s.bodies).toEqual([{ id: 1, status, closed_reason: reason }]);
  });
}

test('Close → Just Archive sends CLOSED; cancelling the outcome dialog sends nothing; unverified listing gets archive only', async ({ page }) => {
  const s = state();
  await setup(page, s);
  await page.goto('/owner/dashboard/properties');
  await (await openMenu(page, 1)).getByText('Close Listing').click();
  await page.getByTestId('close-listing-dialog').getByRole('button', { name: 'Cancel' }).click();
  expect(s.bodies).toEqual([]);

  // Pending (unverified) AVAILABLE listing: only Just Archive (deal outcomes need VERIFIED).
  await (await openMenu(page, 2)).getByText('Close Listing').click();
  await expect(page.getByTestId('close-listing-dialog').getByRole('button', { name: 'Sold' })).toHaveCount(0);
  await page.getByTestId('close-listing-dialog').getByRole('button', { name: 'Cancel' }).click();

  await (await openMenu(page, 1)).getByText('Close Listing').click();
  await page.getByTestId('close-listing-dialog').getByRole('button', { name: 'Just Archive' }).click();
  await confirm(page, 'Archive');
  await expect(page.getByTestId('property-status-1')).toHaveText('Closed');
  expect(s.bodies).toEqual([{ id: 1, status: 'CLOSED', closed_reason: 'Archived by Owner' }]);
});

test('Remove listing: confirm soft-deletes and the card disappears after reload', async ({ page }) => {
  const s = state();
  await setup(page, s);
  await page.goto('/owner/dashboard/properties');
  await (await openMenu(page, 5)).getByText('Remove Listing').click();
  await confirm(page, 'Remove');
  await expect(card(page, 5)).toHaveCount(0);
  expect(s.calls).toContain('DELETE /owner/listings/5');
});

test('View Leads opens Leads with the backend property filter', async ({ page }) => {
  const s = state();
  await setup(page, s);
  await page.goto('/owner/dashboard/properties');
  await page.getByTestId('view-leads-1').click();
  await page.waitForURL('**/owner/dashboard/leads?listing=1');
  await expect(page.getByTestId('leads-property-filter')).toBeVisible();
  await expect.poll(() => s.calls.some((c) => c.startsWith('GET /owner/leads?') && c.includes('property_listing_id=1'))).toBe(true);
});

test('drafts: every server draft listed; Continue opens that exact draft; Delete removes it', async ({ page }) => {
  const s = state();
  await setup(page, s);
  await page.goto('/owner/dashboard/properties');
  await page.getByTestId('properties-tab-Draft').click();
  await expect(page.getByTestId('draft-card-501')).toContainText('Half-done Rental');
  await expect(page.getByTestId('draft-card-502')).toContainText('Resale Draft');

  await page.getByTestId('delete-draft-502').click();
  await confirm(page, 'Delete Draft');
  await expect(page.getByTestId('draft-card-502')).toHaveCount(0);
  expect(s.calls).toContain('DELETE /owner/drafts/502');

  await page.getByTestId('continue-draft-501').click();
  await page.waitForURL('**/owner/dashboard/add-property?draft=501');
  await expect.poll(() => s.calls.includes('GET /owner/drafts/501')).toBe(true);
  // Resumed directly: no "unfinished draft" banner offering a different (latest) draft.
  await expect(page.getByText('You have an unfinished property draft')).toHaveCount(0);
  expect(s.calls.filter((c) => c === 'POST /owner/drafts')).toEqual([]);
});

test('API error shows Retry; Retry reloads from the backend', async ({ page }) => {
  const s = state({ failListings: true });
  await setup(page, s);
  await page.goto('/owner/dashboard/properties');
  await expect(page.getByTestId('properties-error')).toBeVisible();
  s.failListings = false;
  await page.getByTestId('properties-error').getByRole('button', { name: 'Retry' }).click();
  await expect(card(page, 1)).toBeVisible();
  await expect(page.getByTestId('properties-error')).toHaveCount(0);
});

test('Owner stays Owner: header has Owner links only and no action switches the role', async ({ page }) => {
  const s = state();
  await setup(page, s);
  await page.goto('/owner/dashboard/properties');
  await expect(card(page, 1)).toBeVisible();
  await expect(page.locator('header nav a', { hasText: 'Buy' })).toHaveCount(0);
  await expect(page.locator('header a[aria-label="Saved homes"]')).toHaveCount(0);
  await (await openMenu(page, 1)).getByText('Hide Listing').click();
  await confirm(page, 'Hide');
  await expect(page.getByTestId('property-status-1')).toHaveText('Closed');
  expect(s.calls.some((c) => c.includes('/users/me/role'))).toBe(false);
});
