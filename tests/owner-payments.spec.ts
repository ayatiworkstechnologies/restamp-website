import { expect, test, type Page, type Route } from '@playwright/test';

/**
 * Owner Plan & Payments (mocked backend). Every plan/usage/history value the
 * page shows must come from these mocked endpoints; browser storage is seeded
 * with contradicting data in one test to prove it is never used.
 * Razorpay is replaced by an in-page stub: no network checkout, no charges.
 */

const APP_ORIGIN = new URL(process.env.E2E_BASE_URL || 'http://localhost:3001').origin;

type Sub = {
  id: number;
  plan: Record<string, unknown>;
  status: string;
  start_date: string | null;
  end_date: string | null;
  source: string;
  payment_verified: boolean;
  transaction_id?: string | null;
};

type State = {
  sub: Sub | null;
  usage: Record<string, number | null>;
  history: Record<string, unknown>[];
  config: { provider: 'razorpay' | 'none'; razorpay_key_id: string | null; bypass_enabled: boolean; demo_mode: boolean };
  failMe: boolean;
  failHistory: boolean;
  conflict: boolean;
  verifyActivates: boolean;
  calls: string[];
};

const PLAN = {
  id: 7,
  code: 'OWNER_BASIC',
  name: 'Owner Basic',
  description: null,
  role: 'OWNER',
  price_paise: 99900,
  duration_days: 90,
  billing_cycle: 'ONE_TIME',
  listing_limit: 3,
  lead_limit: null,
  location_limit: null,
  features: ['3 property listings', 'Verified buyer leads'],
  recommended: true,
  is_free: false,
  version: 1,
};

const ACTIVE_SUB: Sub = {
  id: 55,
  plan: PLAN,
  status: 'ACTIVE',
  start_date: '2026-11-01T10:00:00',
  end_date: '2027-01-30T10:00:00',
  source: 'PAYMENT',
  payment_verified: true,
  transaction_id: 'pay_TEST123',
};

function state(overrides: Partial<State> = {}): State {
  return {
    sub: null,
    usage: { listings_used: 0, listing_limit: null, listings_remaining: null },
    history: [],
    config: { provider: 'razorpay', razorpay_key_id: 'rzp_test_dummy', bypass_enabled: false, demo_mode: false },
    failMe: false,
    failHistory: false,
    conflict: false,
    verifyActivates: true,
    calls: [],
    ...overrides,
  };
}

const json = (route: Route, status: number, body: unknown) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

async function setup(page: Page, s: State, opts: { razorpay?: 'success' | 'fail' } = {}) {
  await page.addInitScript(() => {
    window.sessionStorage.setItem(
      'restamp_session',
      JSON.stringify({
        token: 'access-1',
        refreshToken: 'refresh-1',
        userId: 101,
        role: 'OWNER',
        displayName: 'Plan Owner',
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
  if (opts.razorpay) {
    // Stub checkout.js: "open" reports a signed success (verified server-side
    // by the mocked /payments/verify) or a payment failure.
    await page.addInitScript((mode) => {
      type Handlers = { handler: (r: unknown) => void; modal?: { ondismiss?: () => void } };
      class FakeRazorpay {
        private failed?: () => void;
        constructor(private opts: Handlers) {}
        on(event: string, cb: () => void) {
          if (event === 'payment.failed') this.failed = cb;
        }
        open() {
          setTimeout(() => {
            if (mode === 'success')
              this.opts.handler({ razorpay_order_id: 'order_TEST', razorpay_payment_id: 'pay_TEST999', razorpay_signature: 'sig' });
            else this.failed?.();
          }, 50);
        }
      }
      (window as unknown as { Razorpay: unknown }).Razorpay = FakeRazorpay;
    }, opts.razorpay);
  }

  await page.route(
    (url) => url.pathname.startsWith('/backend-api/') || url.origin !== APP_ORIGIN,
    async (route) => {
      const req = route.request();
      if (req.isNavigationRequest() || req.resourceType() === 'script' || req.resourceType() === 'image') return route.continue();
      const url = new URL(req.url());
      if (url.origin !== APP_ORIGIN && !/127\.0\.0\.1|localhost/.test(url.hostname)) return route.abort();
      const path = url.pathname.replace(/^\/backend-api/, '');
      const method = req.method();
      s.calls.push(`${method} ${path}`);

      if (path === '/auth/me')
        return json(route, 200, {
          id: 101,
          display_name: 'Plan Owner',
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
      if (path === '/subscriptions/me') {
        if (s.failMe) return json(route, 503, { detail: 'Service unavailable' });
        return json(route, 200, {
          current_role: 'OWNER',
          subscriptions: {
            OWNER: { subscription: s.sub, usage: s.usage },
            BUYER: { subscription: null, usage: {} },
            BROKER: { subscription: null, usage: {} },
          },
        });
      }
      if (path === '/payments/history') {
        if (s.failHistory) return json(route, 500, { detail: 'Internal error' });
        return json(route, 200, { items: s.history });
      }
      if (/^\/payments\/\d+\/invoice$/.test(path))
        return json(route, 200, {
          invoice_number: 'RST-INV-0001',
          issued_at: '2026-11-01T10:00:00',
          seller: { name: 'Restamp' },
          buyer: { user_id: 101, name: 'Plan Owner' },
          plan: { code: 'OWNER_BASIC', name: 'Owner Basic' },
          payment: { provider: 'RAZORPAY', provider_payment_id: 'pay_TEST123', paid_at: '2026-11-01T10:00:00' },
          amount_paise: 99900,
          currency: 'INR',
          note: 'Prices include GST.',
        });
      if (path === '/subscriptions/plans') return json(route, 200, { items: [PLAN] });
      if (path === '/payments/config') return json(route, 200, s.config);
      if (path === '/payments/checkout' && method === 'POST') {
        if (s.conflict)
          return json(route, 409, {
            detail: {
              code: 'OWNER_PLAN_ACTIVE_WITH_CREDITS',
              message: 'Your Owner Basic is still active with 2 posting credits remaining. You can purchase another Owner plan after your current posting allowance is exhausted.',
            },
          });
        return json(route, 200, {
          payment_id: 900,
          provider: 'razorpay',
          razorpay_key_id: 'rzp_test_dummy',
          razorpay_order_id: 'order_TEST',
          amount_paise: 99900,
          currency: 'INR',
          plan: { kind: 'owner', code: 'OWNER_BASIC', name: 'Owner Basic', price_paise: 99900, duration_days: 90 },
        });
      }
      if (path === '/payments/verify' && method === 'POST') {
        if (!s.verifyActivates) return json(route, 400, { detail: 'Payment verification failed' });
        s.sub = ACTIVE_SUB;
        s.usage = { listings_used: 0, listing_limit: 3, listings_remaining: 3 };
        s.history = [
          { payment_id: 900, provider: 'RAZORPAY', status: 'SUCCESS', amount_paise: 99900, currency: 'INR', plan_code: 'OWNER_BASIC', plan_name: 'Owner Basic', provider_payment_id: 'pay_TEST999', provider_order_id: 'order_TEST', created_at: '2026-12-08T09:00:00', paid_at: '2026-12-08T09:01:00' },
        ];
        return json(route, 200, { payment_id: 900, status: 'SUCCESS', activated: true, transaction_id: 'pay_TEST999', amount_paise: 99900 });
      }
      if (path === '/users/me/role') return json(route, 500, { detail: 'role switch must not happen here' });
      if (path.startsWith('/notifications')) return json(route, 200, { items: [], page: 1, page_size: 20, total: 0, unread: 0 });
      return json(route, 200, { items: [], page: 1, page_size: 20, total: 0 });
    },
  );
}

test('active plan: name, dates, listing allowance used/remaining and benefits come from /subscriptions/me', async ({ page }) => {
  const s = state({ sub: ACTIVE_SUB, usage: { listings_used: 1, listing_limit: 3, listings_remaining: 2 } });
  await setup(page, s);
  await page.goto('/owner/dashboard/payments');
  await expect(page.getByTestId('owner-plan-name')).toHaveText('Owner Basic');
  await expect(page.getByTestId('owner-plan-dates')).toContainText('Started');
  await expect(page.getByTestId('owner-plan-dates')).toContainText('Expires');
  await expect(page.getByTestId('owner-plan-usage')).toContainText('1 / 3');
  await expect(page.getByTestId('owner-plan-remaining')).toHaveText('2 listings remaining');
  await expect(page.getByTestId('owner-plan-features')).toContainText('Verified buyer leads');
  await expect(page.getByText('Transaction pay_TEST123')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Change plan' })).toHaveAttribute('href', '/owner/payment');
});

test('unlimited plan shows Unlimited, never a number invented by the page', async ({ page }) => {
  await setup(page, state({ sub: { ...ACTIVE_SUB, plan: { ...PLAN, listing_limit: null } }, usage: { listings_used: 4, listing_limit: null, listings_remaining: null } }));
  await page.goto('/owner/dashboard/payments');
  await expect(page.getByTestId('owner-plan-usage')).toContainText('4 / Unlimited');
  await expect(page.getByTestId('owner-plan-remaining')).toHaveText('Unlimited listings remaining');
});

test('no plan / expired plan (backend returns no current subscription) shows the choose-plan state', async ({ page }) => {
  await setup(page, state({ sub: null, usage: { listings_used: 0, listing_limit: null, listings_remaining: null } }));
  await page.goto('/owner/dashboard/payments');
  await expect(page.getByTestId('owner-plan-card').getByText('No active plan')).toBeVisible();
  await expect(page.getByTestId('owner-plan-none')).toContainText('may have expired');
  await expect(page.getByRole('link', { name: 'Choose plan' })).toHaveAttribute('href', '/owner/payment');
  await expect(page.getByTestId('owner-plan-usage')).toHaveCount(0);
});

test('payment history lists backend records with status, and details load the backend invoice', async ({ page }) => {
  const s = state({
    sub: ACTIVE_SUB,
    usage: { listings_used: 0, listing_limit: 3, listings_remaining: 3 },
    history: [
      { payment_id: 12, provider: 'RAZORPAY', status: 'SUCCESS', amount_paise: 99900, currency: 'INR', plan_code: 'OWNER_BASIC', plan_name: 'Owner Basic', provider_payment_id: 'pay_TEST123', provider_order_id: 'order_A', created_at: '2026-11-01T09:59:00', paid_at: '2026-11-01T10:00:00' },
      { payment_id: 11, provider: 'RAZORPAY', status: 'FAILED', amount_paise: 99900, currency: 'INR', plan_code: 'OWNER_BASIC', plan_name: 'Owner Basic', provider_payment_id: null, provider_order_id: 'order_B', created_at: '2026-10-30T09:00:00', paid_at: null },
    ],
  });
  await setup(page, s);
  await page.goto('/owner/dashboard/payments');
  const rows = page.getByTestId('payment-row');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText('pay_TEST123');
  await expect(rows.nth(0)).toContainText('SUCCESS');
  await expect(rows.nth(0)).toContainText('₹999');
  await expect(rows.nth(1)).toContainText('order_B');
  await expect(rows.nth(1)).toContainText('FAILED');

  // Keyboard: the floating Reva button can cover the last table column.
  await rows.nth(0).getByRole('button', { name: 'View' }).press('Enter');
  await expect(page.getByTestId('payment-details')).toContainText('order_A');
  await expect(page.getByTestId('payment-invoice')).toContainText('RST-INV-0001');
  await page.getByTestId('payment-details').getByRole('button', { name: 'Close' }).click();

  // A FAILED payment has no invoice; none is requested.
  // Keyboard: the floating Reva button can cover the last table column.
  await rows.nth(1).getByRole('button', { name: 'View' }).press('Enter');
  await expect(page.getByTestId('payment-details')).toContainText('FAILED');
  await expect(page.getByTestId('payment-invoice')).toHaveCount(0);
  expect(s.calls.filter((c) => c === 'GET /payments/11/invoice')).toEqual([]);
});

test('empty payment history', async ({ page }) => {
  await setup(page, state());
  await page.goto('/owner/dashboard/payments');
  await expect(page.getByTestId('payment-history-empty')).toHaveText('No payments yet.');
});

test('backend errors show Retry, never stored data; Retry reloads from the backend', async ({ page }) => {
  const s = state({ failMe: true, failHistory: true });
  await setup(page, s);
  await page.goto('/owner/dashboard/payments');
  await expect(page.getByTestId('owner-plan-error')).toBeVisible();
  await expect(page.getByTestId('payment-history-error')).toBeVisible();
  s.failMe = false;
  s.failHistory = false;
  s.sub = ACTIVE_SUB;
  s.usage = { listings_used: 2, listing_limit: 3, listings_remaining: 1 };
  await page.getByTestId('owner-plan-error').getByRole('button', { name: 'Retry' }).click();
  await expect(page.getByTestId('owner-plan-remaining')).toHaveText('1 listing remaining');
  await expect(page.getByTestId('payment-history-empty')).toBeVisible();
});

test('browser-stored plan and payments are never used as entitlement or history', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'restamp_owner_subscription',
      JSON.stringify({ planId: 'FAKE', planName: 'Stored Fake Plan', listingLimit: 99, startedAt: '2026-01-01T00:00:00Z', expiresAt: null }),
    );
    localStorage.setItem(
      'restamp_owner_payments',
      JSON.stringify([{ id: 'PAY123', planId: 'FAKE', planName: 'Stored Fake Plan', amount: 1, discount: 0, gst: 0, total: 1, method: 'UPI', paidAt: '2026-01-01T00:00:00Z' }]),
    );
  });
  await setup(page, state());
  await page.goto('/owner/dashboard/payments');
  await expect(page.getByTestId('owner-plan-card').getByText('No active plan')).toBeVisible();
  await expect(page.getByTestId('payment-history-empty')).toBeVisible();
  await expect(page.getByText('Stored Fake Plan')).toHaveCount(0);
  await expect(page.getByText('PAY123')).toHaveCount(0);
});

test('Razorpay: plan selection, checkout, server verification, then the refreshed backend plan is shown', async ({ page }) => {
  const s = state();
  await setup(page, s, { razorpay: 'success' });
  await page.goto('/owner/payment');
  await expect(page.getByText('Owner Basic').first()).toBeVisible();
  await page.getByText('Owner Basic').first().click();
  await page.getByRole('button', { name: 'Proceed to Pay' }).click();
  await page.waitForURL('**/owner/dashboard/payments?activated=1');
  await expect(page.getByTestId('plan-activated-banner')).toContainText('Owner Basic is active');
  await expect(page.getByTestId('owner-plan-remaining')).toHaveText('3 listings remaining');
  await expect(page.getByTestId('payment-row')).toContainText('pay_TEST999');

  const checkout = s.calls.indexOf('POST /payments/checkout');
  const verify = s.calls.indexOf('POST /payments/verify');
  expect(checkout).toBeGreaterThan(-1);
  expect(verify).toBeGreaterThan(checkout);
  // Subscription re-read from the backend after verification.
  expect(s.calls.slice(verify + 1)).toContain('GET /subscriptions/me');
  expect(s.calls).not.toContain('POST /subscriptions/bypass');
  expect(s.calls).not.toContain('POST /users/me/role');
});

test('Razorpay failure: plan is not activated and no success is shown', async ({ page }) => {
  const s = state();
  await setup(page, s, { razorpay: 'fail' });
  await page.goto('/owner/payment');
  await page.getByText('Owner Basic').first().click();
  await page.getByRole('button', { name: 'Proceed to Pay' }).click();
  await expect(page.getByTestId('owner-plan-error')).toContainText('Your plan was not activated');
  await expect(page).toHaveURL(/\/owner\/payment$/);
  expect(s.calls).not.toContain('POST /payments/verify');
  expect(s.sub).toBeNull();
});

test('server verification failure: no activation even though checkout reported success', async ({ page }) => {
  const s = state({ verifyActivates: false });
  await setup(page, s, { razorpay: 'success' });
  await page.goto('/owner/payment');
  await page.getByText('Owner Basic').first().click();
  await page.getByRole('button', { name: 'Proceed to Pay' }).click();
  await expect(page.getByTestId('owner-plan-error')).toContainText('Your plan was not activated');
  await expect(page).toHaveURL(/\/owner\/payment$/);
  expect(s.sub).toBeNull();
});

test('duplicate purchase 409 OWNER_PLAN_ACTIVE_WITH_CREDITS: explained, not a success, plan re-read', async ({ page }) => {
  const s = state({ sub: ACTIVE_SUB, usage: { listings_used: 1, listing_limit: 3, listings_remaining: 2 }, conflict: true });
  await setup(page, s, { razorpay: 'success' });
  await page.goto('/owner/payment');
  await page.getByText('Owner Basic').first().click();
  const before = s.calls.filter((c) => c === 'GET /subscriptions/me').length;
  await page.getByRole('button', { name: 'Proceed to Pay' }).click();
  await expect(page.getByTestId('owner-plan-conflict')).toContainText('2 posting credits remaining');
  await expect(page.getByTestId('owner-plan-error')).toHaveCount(0);
  await expect(page).toHaveURL(/\/owner\/payment$/);
  expect(s.calls).not.toContain('POST /payments/verify');
  expect(s.calls.filter((c) => c === 'GET /subscriptions/me').length).toBeGreaterThan(before);
  await page.getByRole('link', { name: 'View my current plan' }).click();
  await page.waitForURL('**/owner/dashboard/payments');
  await expect(page.getByTestId('owner-plan-remaining')).toHaveText('2 listings remaining');
});
