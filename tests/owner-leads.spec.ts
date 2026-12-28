import { expect, test, type Page, type Route } from '@playwright/test';

/**
 * Owner Leads + Lead Detail (mocked backend). Every mutation is applied to
 * the mock state, so assertions reflect what the page re-read from the backend.
 */

const APP_ORIGIN = new URL(process.env.E2E_BASE_URL || 'http://localhost:3001').origin;
type Obj = Record<string, any>;

type State = {
  leads: Obj[];
  visits: Obj[];
  listings: Obj[];
  notes: Record<number, Obj[]>;
  messages: Record<number, Obj[]>;
  phones: Record<number, string | null>;
  failLeads: boolean;
  replyStatus: number;
  calls: string[];
  bodies: Obj[];
};

const lead = (id: number, over: Obj = {}): Obj => ({
  id,
  property_listing_id: 1,
  buyer_user_id: 200 + id,
  buyer_display_name: `Buyer ${id}`,
  source_role: 'BUYER',
  listing_removed: false,
  message: `Interested in the flat (${id})`,
  status: 'NEW',
  closing_reason: null,
  created_at: `2026-12-0${(id % 7) + 1}T10:00:00`,
  message_count: 1,
  last_message: null,
  last_message_at: null,
  listing: { title: 'Sea View Flat', property_type: 'APARTMENT', locality: 'Adyar', city: 'Chennai' },
  ...over,
});

const noActions = { can_confirm: false, can_reject: false, can_decline: false, can_cancel: false, can_complete: false };
const visit = (id: number, leadObj: Obj, status: string, actions: Obj = {}): Obj => ({
  id,
  property_listing_id: leadObj.property_listing_id,
  buyer_user_id: leadObj.buyer_user_id,
  owner_user_id: 101,
  buyer_display_name: leadObj.buyer_display_name,
  scheduled_at: '2026-12-20T05:30:00',
  status,
  note: null,
  requester_role: 'BUYER',
  rescheduled_at: null,
  created_at: '2026-12-05T10:00:00',
  updated_at: '2026-12-05T10:00:00',
  actions: { ...noActions, ...actions },
});

const listing = (id: number, over: Obj = {}) => ({ listing_id: id, title: id === 1 ? 'Sea View Flat' : `Listing ${id}`, verification_status: 'VERIFIED', listing_status: 'AVAILABLE', removed: false, ...over });

function state(over: Partial<State> = {}): State {
  const leads = [
    lead(1),
    lead(2, { status: 'CONTACTED', buyer_display_name: 'Priya', message_count: 3, last_message: 'Can I visit Sunday?', last_message_at: '2026-12-06T09:00:00' }),
    lead(3, { status: 'CLOSED', closing_reason: 'Rented', buyer_display_name: 'Closed Carl' }),
    lead(4, { property_listing_id: 2, buyer_display_name: null, source_role: 'BROKER', listing: { title: 'Pending Villa' } }),
  ];
  return {
    leads,
    visits: [visit(901, leads[1], 'PENDING', { can_confirm: true, can_reject: true })],
    listings: [listing(1), listing(2, { title: 'Pending Villa', verification_status: 'PENDING' })],
    notes: { 1: [{ id: 1, body: 'Prefers mornings', created_at: '2026-12-05T10:00:00' }] },
    messages: { 1: [{ id: 11, body: 'Interested in the flat (1)', sender: 'BUYER', created_at: '2026-12-02T10:00:00' }] },
    phones: { 1: '+919876543210', 2: '+919876500000', 4: null },
    failLeads: false,
    replyStatus: 200,
    calls: [],
    bodies: [],
    ...over,
  };
}

const json = (route: Route, status: number, body: unknown) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const paged = (items: Obj[], url: URL) => {
  const page = Number(url.searchParams.get('page') || 1);
  const size = Number(url.searchParams.get('page_size') || 20);
  return { items: items.slice((page - 1) * size, page * size), page, page_size: size, total: items.length };
};

async function setup(page: Page, s: State) {
  await page.addInitScript(() => {
    window.sessionStorage.setItem(
      'restamp_session',
      JSON.stringify({
        token: 'access-1', refreshToken: 'refresh-1', userId: 101, role: 'OWNER', displayName: 'Prop Owner',
        email: 'owner@example.com', phone: null, profileCompleted: true, availableRoles: ['BUYER', 'OWNER'],
        ownerPaymentPromptSeenAt: '2026-11-01T10:00:00', dealerPaymentPromptSeenAt: null, isAdmin: false,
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
      const body = () => (req.postData() ? (req.postDataJSON() as Obj) : {});
      const byId = (id: string) => s.leads.find((l) => l.id === Number(id));
      let m: RegExpMatchArray | null;

      if (path === '/auth/me')
        return json(route, 200, {
          id: 101, display_name: 'Prop Owner', phone: null, email: 'owner@example.com', email_verified: true, role: 'OWNER',
          providers: ['email'], is_admin: false, profile_completed: true, available_roles: ['BUYER', 'OWNER'], capabilities: null,
          owner_payment_prompt_seen_at: '2026-11-01T10:00:00', dealer_payment_prompt_seen_at: null,
        });
      if (path === '/subscriptions/me')
        return json(route, 200, {
          current_role: 'OWNER',
          subscriptions: {
            OWNER: {
              subscription: { id: 1, plan: { code: 'OB', name: 'Owner Basic', listing_limit: 10, features: [] }, status: 'ACTIVE', start_date: null, end_date: null, source: 'PAYMENT', payment_verified: true },
              usage: { listings_used: 2, listing_limit: 10, listings_remaining: 8 },
            },
            BUYER: { subscription: null, usage: {} },
            BROKER: { subscription: null, usage: {} },
          },
        });
      if (path === '/owner/listings' && method === 'GET') return json(route, 200, paged(s.listings, url));
      if (path === '/owner/leads' && method === 'GET') {
        if (s.failLeads) return json(route, 503, { detail: 'Service unavailable' });
        const pl = url.searchParams.get('property_listing_id');
        return json(route, 200, paged(s.leads.filter((l) => !pl || l.property_listing_id === Number(pl)), url));
      }
      if ((m = path.match(/^\/owner\/leads\/(\d+)$/))) {
        const l = byId(m[1]);
        if (!l) return json(route, 404, { detail: 'Not found' });
        if (method === 'PATCH') {
          const b = body();
          s.bodies.push({ lead: l.id, ...b });
          if (l.status === 'CLOSED') return json(route, 422, { detail: 'Lead is already closed' });
          l.status = b.status;
          if (b.status === 'CLOSED') {
            l.closing_reason = b.closing_reason;
            s.visits.filter((v) => v.buyer_user_id === l.buyer_user_id && ['PENDING', 'REQUESTED', 'PROPOSED', 'CONFIRMED'].includes(v.status))
              .forEach((v) => { v.status = 'CANCELLED'; v.actions = { ...noActions }; });
          }
          return json(route, 200, l);
        }
        return json(route, 200, { ...l, messages: s.messages[l.id] || [] });
      }
      if ((m = path.match(/^\/owner\/leads\/(\d+)\/contact$/))) {
        const phone = s.phones[Number(m[1])];
        return phone ? json(route, 200, { phone }) : json(route, 404, { detail: 'Contact not available' });
      }
      if ((m = path.match(/^\/owner\/leads\/(\d+)\/messages$/))) {
        if (s.replyStatus !== 200) return json(route, s.replyStatus, { detail: s.replyStatus === 429 ? 'Too many messages' : 'Lead is closed' });
        const msg = { id: Date.now(), body: body().message, sender: 'OWNER', created_at: '2026-12-08T10:00:00' };
        (s.messages[Number(m[1])] ||= []).push(msg);
        return json(route, 200, msg);
      }
      if ((m = path.match(/^\/owner\/leads\/(\d+)\/notes$/))) {
        const id = Number(m[1]);
        if (method === 'POST') {
          const n = { id: Date.now(), body: body().body, created_at: '2026-12-08T10:00:00' };
          (s.notes[id] ||= []).push(n);
          return json(route, 201, n);
        }
        return json(route, 200, { items: s.notes[id] || [], total: (s.notes[id] || []).length });
      }
      if (path === '/owner/visits' && method === 'GET') {
        const pl = url.searchParams.get('property_listing_id');
        return json(route, 200, paged(s.visits.filter((v) => !pl || v.property_listing_id === Number(pl)), url));
      }
      if (path === '/owner/visits' && method === 'POST') {
        const b = body();
        s.bodies.push({ visit: 'new', ...b });
        const l = s.leads.find((x) => x.buyer_user_id === b.buyer_user_id)!;
        const v = visit(950, l, 'PROPOSED', { can_cancel: true });
        s.visits.push(v);
        return json(route, 201, v);
      }
      if ((m = path.match(/^\/owner\/visits\/(\d+)$/)) && method === 'PATCH') {
        const b = body();
        s.bodies.push({ visit: Number(m[1]), ...b });
        const v = s.visits.find((x) => x.id === Number(m![1]))!;
        v.status = b.status;
        v.actions = b.status === 'CONFIRMED' ? { ...noActions, can_cancel: true, can_complete: true } : { ...noActions };
        return json(route, 200, v);
      }
      if (path === '/users/me/role') return json(route, 500, { detail: 'role switch must not happen on Leads' });
      if (path.startsWith('/notifications')) return json(route, 200, { items: [], page: 1, page_size: 20, total: 0, unread: 0 });
      return json(route, 200, { items: [], page: 1, page_size: 20, total: 0 });
    },
  );
}

const noRoleSwitch = (s: State) => expect(s.calls.some((c) => c.includes('/users/me/role'))).toBe(false);

test('list: real backend data, exact tab counts, no Negotiating/Views, search, sort', async ({ page }) => {
  const s = state();
  await setup(page, s);
  await page.goto('/owner/dashboard/leads');
  const counts = { all: '4', new: '2', contacted: '1', visit: '1', closed: '1' };
  for (const [t, n] of Object.entries(counts)) await expect(page.getByTestId(`leads-tab-${t}`)).toContainText(n);
  await expect(page.getByText('Negotiating')).toHaveCount(0);
  await expect(page.getByText(/views/i)).toHaveCount(0);

  await expect(page.getByTestId('lead-card-2')).toContainText('Can I visit Sunday?');
  await expect(page.getByTestId('lead-card-2')).toContainText('3 messages');
  await expect(page.getByTestId('lead-visit-2')).toContainText('Awaiting your decision');
  await expect(page.getByTestId('lead-card-4')).toContainText('Dealer #204');
  await expect(page.getByTestId('lead-blocked-4')).toContainText("isn't live yet (under review)");
  await expect(page.getByTestId('lead-card-3')).toContainText('Closed · Rented');
  await expect(page.getByTestId('lead-more-3')).toHaveCount(0); // closed: nothing left in the overflow menu
  await expect(page.getByTestId('propose-visit-3')).toHaveCount(0);

  await page.getByTestId('leads-tab-visit').click();
  await expect(page.getByTestId('lead-card-2')).toBeVisible();
  await expect(page.getByTestId('lead-card-1')).toHaveCount(0);
  await page.getByTestId('leads-tab-all').click();
  await page.getByPlaceholder('Search name, message or property...').fill('priya');
  await expect(page.getByTestId('lead-card-2')).toBeVisible();
  await expect(page.getByTestId('lead-card-1')).toHaveCount(0);
  await page.getByPlaceholder('Search name, message or property...').fill('');
  await page.getByLabel('Sort leads').selectOption('oldest');
  await expect(page.locator('[data-testid^="lead-card-"]').first()).toHaveAttribute('data-testid', 'lead-card-1');
  noRoleSwitch(s);
});

test('property filter uses property_listing_id and Show all clears it', async ({ page }) => {
  const s = state();
  await setup(page, s);
  await page.goto('/owner/dashboard/leads?listing=2');
  await expect(page.getByTestId('leads-property-filter')).toContainText('Pending Villa');
  await expect(page.getByTestId('lead-card-4')).toBeVisible();
  await expect(page.getByTestId('lead-card-1')).toHaveCount(0);
  expect(s.calls.some((c) => c.startsWith('GET /owner/leads?') && c.includes('property_listing_id=2'))).toBe(true);
  await page.getByRole('link', { name: 'Show all leads' }).click();
  await expect(page.getByTestId('lead-card-1')).toBeVisible();
});

test('pagination over more than one page of leads', async ({ page }) => {
  const s = state({ leads: Array.from({ length: 130 }, (_, i) => lead(i + 1)), visits: [] });
  await setup(page, s);
  await page.goto('/owner/dashboard/leads');
  await expect(page.getByTestId('leads-tab-all')).toContainText('130');
  await expect(page.getByTestId('leads-pagination')).toContainText('Page 1 of 11');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByTestId('leads-pagination')).toContainText('Page 2 of 11');
});

test('loading, error with Retry, and empty states', async ({ page }) => {
  const s = state({ failLeads: true });
  await setup(page, s);
  await page.goto('/owner/dashboard/leads');
  await expect(page.getByTestId('leads-error')).toBeVisible();
  s.failLeads = false;
  s.leads = [];
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(page.getByTestId('leads-empty')).toContainText('No leads yet');
});

test('contact: Call/WhatsApp only after the audited reveal; NEW becomes CONTACTED after dialing; no phone shows honest copy', async ({ page }) => {
  const s = state();
  await setup(page, s);
  await page.goto('/owner/dashboard/leads');
  await expect(page.getByTestId('call-1')).toHaveCount(0);
  await page.getByTestId('reveal-contact-1').click();
  await expect(page.getByTestId('call-1')).toHaveAttribute('href', 'tel:+919876543210');
  await expect(page.getByTestId('whatsapp-1')).toHaveAttribute('href', 'https://wa.me/919876543210');
  expect(s.calls).toContain('POST /owner/leads/1/contact');
  await page.getByTestId('call-1').evaluate((a: HTMLAnchorElement) => {
    a.addEventListener('click', (e) => e.preventDefault(), { once: true });
    a.click();
  });
  await expect(page.getByTestId('lead-status-1')).toHaveText('Contacted');
  expect(s.bodies).toContainEqual({ lead: 1, status: 'CONTACTED' });

  await page.getByTestId('reveal-contact-4').click();
  await expect(page.getByTestId('contact-error-4')).toHaveText("This buyer hasn't added a phone number to their account.");
  await expect(page.getByTestId('call-4')).toHaveCount(0);
});

test('close lead: outcome required, server-confirmed, then read-only and no reopen', async ({ page }) => {
  const s = state();
  await setup(page, s);
  await page.goto('/owner/dashboard/leads');
  await page.getByTestId('lead-more-2').click();
  await page.getByTestId('close-lead-2').click();
  await expect(page.getByTestId('close-lead-submit')).toBeDisabled();
  await page.getByTestId('close-lead-dialog').getByText('Sold', { exact: true }).click();
  await page.getByTestId('close-lead-submit').click();
  await expect(page.getByTestId('lead-status-2')).toHaveText('Closed');
  expect(s.bodies).toContainEqual({ lead: 2, status: 'CLOSED', closing_reason: 'Sold' });
  await expect(page.getByTestId('lead-more-2')).toHaveCount(0);
  await expect(page.getByTestId('lead-visit-2')).toHaveCount(0); // open visit cancelled by the backend

  await page.goto('/owner/dashboard/leads/2');
  await expect(page.getByTestId('lead-readonly')).toHaveText('This lead is read-only.');
  await expect(page.getByTestId('lead-detail-status')).toContainText('Closed · Sold');
  await expect(page.getByTestId('lead-reply')).toHaveCount(0);
  await expect(page.getByTestId('lead-close')).toHaveCount(0);
  await expect(page.locator('select[aria-label="Lead status"]')).toHaveCount(0);
});

test('propose visit from the list posts to /owner/visits; blocked reasons replace the button', async ({ page }) => {
  const s = state();
  await setup(page, s);
  await page.goto('/owner/dashboard/leads');
  await expect(page.getByTestId('propose-visit-2')).toHaveCount(0); // already has an open visit
  await page.getByTestId('propose-visit-1').click();
  await page.getByTestId('propose-visit-when').fill('2027-01-15T11:00');
  await page.getByTestId('propose-visit-submit').click();
  await expect(page.getByTestId('lead-visit-1')).toContainText('Proposed');
  const posted = s.bodies.find((b) => b.visit === 'new')!;
  expect(posted.property_listing_id).toBe(1);
  expect(posted.buyer_user_id).toBe(201);
});

test('detail: buyer, enquiry, thread reply, notes, NEW↔CONTACTED', async ({ page }) => {
  const s = state();
  await setup(page, s);
  await page.goto('/owner/dashboard/leads');
  await page.getByTestId('lead-open-1').click();
  await page.waitForURL('**/owner/dashboard/leads/1');
  await expect(page.getByTestId('lead-detail-name')).toHaveText('Buyer 1');
  await expect(page.getByText('Sea View Flat')).toBeVisible();
  await expect(page.getByTestId('lead-notes')).toContainText('Prefers mornings');

  await page.getByTestId('lead-reply').fill('Sure, Saturday works.');
  await page.getByTestId('lead-reply-send').click();
  await expect(page.getByTestId('lead-thread')).toContainText('Sure, Saturday works.');
  expect(s.calls).toContain('POST /owner/leads/1/messages');

  await page.getByTestId('lead-note-input').fill('Call after 6pm');
  await page.getByTestId('lead-note-save').click();
  await expect(page.getByTestId('lead-notes')).toContainText('Call after 6pm');

  await page.getByTestId('lead-detail-status').selectOption('CONTACTED');
  await expect.poll(() => s.bodies.some((b) => b.lead === 1 && b.status === 'CONTACTED')).toBe(true);
  await page.getByTestId('lead-detail-status').selectOption('NEW');
  await expect.poll(() => s.bodies.some((b) => b.lead === 1 && b.status === 'NEW')).toBe(true);
  noRoleSwitch(s);
});

test('detail: reply 429 and 422 show honest errors', async ({ page }) => {
  const s = state({ replyStatus: 429 });
  await setup(page, s);
  await page.goto('/owner/dashboard/leads/1');
  await page.getByTestId('lead-reply').fill('hello');
  await page.getByTestId('lead-reply-send').click();
  await expect(page.getByTestId('lead-reply-error')).toHaveText('This conversation has reached its message limit.');
  s.replyStatus = 422;
  await page.getByTestId('lead-reply-send').click();
  await expect(page.getByTestId('lead-reply-error')).toHaveText('Lead is closed');
});

test('detail: visit buttons come only from backend actions; confirm dialog then refresh', async ({ page }) => {
  const s = state();
  // A PENDING visit whose backend flags allow nothing must show no buttons.
  s.visits.push(visit(902, s.leads[0], 'PENDING'));
  await setup(page, s);
  await page.goto('/owner/dashboard/leads/1');
  await expect(page.getByTestId('visit-status-902')).toHaveText('Awaiting your decision');
  await expect(page.getByTestId('visit-902').getByRole('button')).toHaveCount(0);
  await expect(page.getByTestId('lead-propose-visit')).toHaveCount(0); // open visit exists

  await page.goto('/owner/dashboard/leads/2');
  await expect(page.getByTestId('visit-901-confirm')).toBeVisible();
  await expect(page.getByTestId('visit-901-reject')).toBeVisible();
  await expect(page.getByTestId('visit-901-cancel')).toHaveCount(0);
  await expect(page.getByTestId('visit-901-complete')).toHaveCount(0);

  await page.getByTestId('visit-901-confirm').click();
  await page.getByRole('button', { name: 'Not Now' }).click();
  expect(s.bodies.some((b) => b.visit === 901)).toBe(false);

  await page.getByTestId('visit-901-confirm').click();
  await page.getByRole('button', { name: 'Confirm', exact: true }).last().click();
  await expect(page.getByTestId('visit-status-901')).toHaveText('Confirmed');
  expect(s.bodies).toContainEqual({ visit: 901, status: 'CONFIRMED' });
  await expect(page.getByTestId('visit-901-complete')).toBeVisible();
  await expect(page.getByTestId('visit-901-cancel')).toBeVisible();
  await expect(page.getByTestId('visit-901-confirm')).toHaveCount(0);
  expect(s.calls.some((c) => /PATCH \/owner\/visits/.test(c) && c.includes('scheduled_at'))).toBe(false);
});

test('detail: missing lead shows unavailable copy', async ({ page }) => {
  const s = state();
  await setup(page, s);
  await page.goto('/owner/dashboard/leads/999');
  await expect(page.getByTestId('lead-detail-error')).toContainText('This lead is no longer available.');
});

test('Owner sidebar has no Site Visits entry; owner header unchanged', async ({ page }) => {
  const s = state();
  await setup(page, s);
  await page.goto('/owner/dashboard/leads');
  await expect(page.getByTestId('lead-card-1')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Site Visits' })).toHaveCount(0);
  await expect(page.locator('header').getByRole('link', { name: 'Buy', exact: true })).toHaveCount(0);
  noRoleSwitch(s);
});

test('dashboard home: plan and quota come from the backend, not a stale browser copy; no fake Views', async ({ page }) => {
  const s = state();
  await page.addInitScript(() =>
    window.localStorage.setItem('restamp_owner_subscription', JSON.stringify({ planId: 'OLD', planName: 'Stale Local Plan', listingLimit: 1, startedAt: '2025-01-01T00:00:00Z', expiresAt: '2025-02-01T00:00:00Z' })),
  );
  await setup(page, s);
  await page.goto('/owner/dashboard');
  await expect(page.getByTestId('dashboard-plan-name')).toHaveText('Owner Basic');
  await expect(page.getByText('2 of 10 used')).toBeVisible();
  await expect(page.getByText('Stale Local Plan')).toHaveCount(0);
  await expect(page.getByText(/Views/)).toHaveCount(0);
  noRoleSwitch(s);
});

test('legacy Visits page: buttons only from backend actions, PENDING is awaiting, never a reschedule', async ({ page }) => {
  const s = state();
  s.visits.push(visit(903, s.leads[0], 'PENDING')); // no flags → no buttons
  await setup(page, s);
  await page.goto('/owner/dashboard/visits');
  await expect(page.getByRole('tab', { name: /Awaiting/ }).or(page.getByRole('button', { name: /^Awaiting/ }))).toContainText('2');
  const v901 = page.locator('article', { hasText: 'Priya' });
  await expect(v901.getByRole('button', { name: 'Confirm' })).toBeVisible();
  await expect(v901.getByRole('button', { name: 'Reject' })).toBeVisible();
  await expect(page.locator('article', { hasText: 'Buyer 1' }).getByRole('button')).toHaveCount(0);
  await v901.getByRole('button', { name: 'Confirm' }).click();
  await page.getByRole('button', { name: 'Confirm', exact: true }).last().click();
  await expect.poll(() => s.bodies.some((b) => b.visit === 901 && b.status === 'CONFIRMED')).toBe(true);
  expect(s.bodies.some((b) => 'scheduled_at' in b && b.visit !== 'new')).toBe(false);
  await expect(page.getByRole('link', { name: 'Site Visits' })).toHaveCount(0);
  noRoleSwitch(s);
});
