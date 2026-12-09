import { test, expect, type Page, type Route } from '@playwright/test';

type MockGroup = {
  id: number;
  pincode: string;
  primary_name: string;
  zone?: 'North Chennai' | 'Central Chennai' | 'South Chennai';
  state?: string;
  district?: string;
  localities: string[];
  locality_count: number;
  display_name: string;
  subscription_status?: string | null;
  is_active_subscription?: boolean;
  selectable?: boolean;
  expires_at?: string | null;
};

type DealerMockState = {
  groups: MockGroup[];
  /** Group ids bought in this test run (mocked /payments/verify and bypass). */
  boughtGroupIds: number[];
  groupsError: boolean;
  pricingError: boolean;
  paymentProvider: 'razorpay' | 'none';
  bypassEnabled: boolean;
  razorpayOutcome: 'success' | 'cancelled' | 'failed';
  checkoutConflict: boolean;
  checkoutCalls: Array<Record<string, unknown>>;
  verifyCalls: Array<Record<string, unknown>>;
  bypassCalls: Array<Record<string, unknown>>;
  purchased: {
    active_count: number;
    expired_count: number;
    active: Array<Record<string, unknown>>;
    expired: Array<Record<string, unknown>>;
  };
  authMeRefreshes: number;
  brokerPlanRefreshes: number;
  purchasedRefreshes: number;
  role?: 'BROKER' | 'BUYER' | 'OWNER';
  activityError?: boolean;
  viewedPosts?: number[];
  savedItems?: Array<Record<string, unknown>>;
  viewedItems?: Array<Record<string, unknown>>;
};

function build55Groups(): MockGroup[] {
  const base: MockGroup[] = [
    {
      id: 1,
      pincode: '600021',
      primary_name: 'Tondiarpet',
      zone: 'North Chennai',
      localities: ['Tondiarpet', 'Old Washermenpet', 'Korukkupet'],
      locality_count: 5,
      display_name: 'Tondiarpet - 600021',
    },
    {
      id: 2,
      pincode: '600001',
      primary_name: 'George Town',
      zone: 'North Chennai',
      localities: ['George Town', 'Parrys', 'Broadway'],
      locality_count: 5,
      display_name: 'George Town - 600001',
    },
    {
      id: 3,
      pincode: '600040',
      primary_name: 'Anna Nagar',
      zone: 'Central Chennai',
      localities: ['Anna Nagar', 'Shenoy Nagar'],
      locality_count: 4,
      display_name: 'Anna Nagar - 600040',
      subscription_status: 'ACTIVE',
      is_active_subscription: true,
      selectable: false,
      expires_at: '2027-02-01T00:00:00Z',
    },
    {
      id: 4,
      pincode: '600020',
      primary_name: 'Adyar',
      zone: 'South Chennai',
      localities: ['Adyar', 'Gandhi Nagar', 'Indira Nagar'],
      locality_count: 4,
      display_name: 'Adyar - 600020',
      subscription_status: 'EXPIRED',
      is_active_subscription: false,
      selectable: true,
      expires_at: '2026-10-01T00:00:00Z',
    },
    {
      id: 5,
      pincode: '600099',
      primary_name: 'Hidden Valley',
      zone: 'South Chennai',
      localities: ['Hidden Valley', 'Secret Cove Locality'],
      locality_count: 1,
      display_name: 'Hidden Valley - 600099',
    },
  ];
  for (let i = 6; i <= 55; i++) {
    base.push({
      id: i,
      pincode: String(600100 + i),
      primary_name: `Area ${i}`,
      zone: i % 2 === 0 ? 'Central Chennai' : 'South Chennai',
      localities: [`Area ${i}`, `SubArea ${i}`],
      locality_count: i <= 12 ? 3 : 2,
      display_name: `Area ${i} - ${600100 + i}`,
    });
  }
  // The backend always sends the parent state/district of each PIN.
  return base.map((g) => ({ state: 'Tamil Nadu', district: 'Chennai', ...g }));
}

function defaultState(): DealerMockState {
  return {
    groups: build55Groups(),
    boughtGroupIds: [],
    groupsError: false,
    pricingError: false,
    paymentProvider: 'razorpay',
    bypassEnabled: false,
    razorpayOutcome: 'success',
    checkoutConflict: false,
    checkoutCalls: [],
    verifyCalls: [],
    bypassCalls: [],
    purchased: {
      active_count: 1,
      expired_count: 1,
      active: [
        {
          subscription_record_id: 301,
          subscription_id: 31,
          payment_id: 91,
          group_id: 3,
          pincode: '600040',
          primary_name: 'Anna Nagar',
          display_name: 'Anna Nagar - 600040',
          zone: 'Central Chennai',
          localities: ['Anna Nagar', 'Shenoy Nagar'],
          locality_count: 2,
          duration_days: 30,
          unit_price_paise: 20000,
          purchased_at: '2026-12-01T00:00:00Z',
          expires_at: '2027-02-01T00:00:00Z',
          remaining_days: 3,
          remaining_hours: 72,
          expiring_soon: true,
          status: 'ACTIVE',
          selectable: false,
        },
      ],
      expired: [
        {
          subscription_record_id: 302,
          subscription_id: 32,
          payment_id: 92,
          group_id: 4,
          pincode: '600020',
          primary_name: 'Adyar',
          display_name: 'Adyar - 600020',
          zone: 'South Chennai',
          localities: ['Adyar'],
          locality_count: 1,
          duration_days: 30,
          unit_price_paise: 20000,
          purchased_at: '2026-09-01T00:00:00Z',
          expires_at: '2026-10-01T00:00:00Z',
          remaining_days: 0,
          remaining_hours: 0,
          expiring_soon: false,
          status: 'EXPIRED',
          selectable: true,
        },
      ],
    },
    authMeRefreshes: 0,
    brokerPlanRefreshes: 0,
    purchasedRefreshes: 0,
    role: 'BROKER',
    activityError: false,
    viewedPosts: [],
    savedItems: [],
    viewedItems: [],
  };
}

function fulfillJson(route: Route, status: number, body: unknown) {
  return route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
}

async function installDealerMocks(page: Page, state: DealerMockState) {
  // Stub Razorpay checkout.js cleanly so no external payment script is needed
  await page.route('https://checkout.razorpay.com/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/javascript',
      body: `
        window.Razorpay = function(opts) {
          this._opts = opts;
          this._events = {};
          this.on = function(ev, cb) { this._events[ev] = cb; };
          this.open = function() {
            var outcome = window.__TEST_RAZORPAY_OUTCOME || 'success';
            setTimeout(function() {
              if (outcome === 'cancelled') {
                opts.modal && opts.modal.ondismiss && opts.modal.ondismiss();
              } else if (outcome === 'failed') {
                this._events['payment.failed'] && this._events['payment.failed']();
              } else {
                opts.handler && opts.handler({
                  razorpay_order_id: opts.order_id,
                  razorpay_payment_id: 'pay_test_123',
                  razorpay_signature: 'sig_test_123'
                });
              }
            }.bind(this), 20);
          };
        };
      `,
    });
  });

  const API_PREFIXES = ['/auth/', '/users/', '/locations/', '/broker/', '/buyer/', '/payments/', '/subscriptions/', '/notifications/'];
  await page.route(
    (url) => {
      if (url.hostname === 'checkout.razorpay.com') return false;
      const p = url.pathname.replace(/^\/backend-api/, '');
      return url.pathname.startsWith('/backend-api/') || API_PREFIXES.some((prefix) => p.startsWith(prefix));
    },
    async (route) => {
      const reqUrl = new URL(route.request().url());
      const path = reqUrl.pathname.replace(/^\/backend-api/, '');
      const method = route.request().method();

      if (path === '/auth/me' && method === 'GET') {
        state.authMeRefreshes += 1;
        return fulfillJson(route, 200, {
          id: 901,
          display_name: 'Karthik Dealer',
          email: 'dealer@example.com',
          phone: '+919840111222',
          role: state.role ?? 'BROKER',
          available_roles: ['BUYER', 'OWNER', 'BROKER'],
          providers: ['email'],
          is_admin: false,
          profile_completed: true,
          owner_payment_prompt_seen_at: null,
          dealer_payment_prompt_seen_at: '2026-12-01T00:00:00Z',
          capabilities: { has_dealer_plan: state.purchased.active_count > 0 },
        });
      }

      if (path === '/users/me/role' && method === 'POST') {
        return fulfillJson(route, 200, { role: 'BROKER' });
      }

      if (path === '/locations/dealer-areas' || path === '/broker/purchased-areas') {
        throw new Error(`Deprecated area endpoint called by website: ${path}`);
      }

      if (path === '/locations/agent-groups' && method === 'GET') {
        if (state.groupsError) {
          return fulfillJson(route, 500, { detail: 'Location catalogue unavailable' });
        }
        return fulfillJson(route, 200, {
          items: state.groups,
          version: 1,
          zones: ['North Chennai', 'Central Chennai', 'South Chennai'],
        });
      }

      if (path === '/broker/pricing' && method === 'GET') {
        if (state.pricingError) {
          return fulfillJson(route, 500, { detail: 'Pricing service error' });
        }
        return fulfillJson(route, 200, {
          currency: 'INR',
          items: [
            { duration_days: 30, price_per_pin_paise: 20000, price_per_pin_rupees: 200, is_active: true },
            { duration_days: 60, price_per_pin_paise: 30000, price_per_pin_rupees: 300, is_active: true },
          ],
        });
      }

      if (path === '/broker/plan' && method === 'GET') {
        state.brokerPlanRefreshes += 1;
        return fulfillJson(
          route,
          200,
          state.purchased.active_count > 0
            ? {
                has_plan: true,
                plan_code: 'RESTAMP_AGENT_PIN_30',
                plan_name: 'Dealer 30 Days',
                price_paise: 20000,
                locality_limit: state.purchased.active_count,
                localities: state.purchased.active.map((a) => `${a.primary_name} - ${a.pincode}`),
                start_date: '2026-12-01T00:00:00Z',
                valid_until: '2027-02-01T00:00:00Z',
              }
            : { has_plan: false },
        );
      }

      if (path === '/broker/purchased-locations' && method === 'GET') {
        state.purchasedRefreshes += 1;
        return fulfillJson(route, 200, state.purchased);
      }

      if (path === '/payments/config' && method === 'GET') {
        return fulfillJson(route, 200, {
          provider: state.paymentProvider,
          razorpay_key_id: state.paymentProvider === 'razorpay' ? 'rzp_test_123' : null,
          bypass_enabled: state.bypassEnabled,
          demo_mode: false,
        });
      }

      if (path === '/payments/checkout' && method === 'POST') {
        const body = JSON.parse(route.request().postData() || '{}') as Record<string, unknown>;
        state.checkoutCalls.push(body);
        if (state.checkoutConflict) {
          return fulfillJson(route, 409, {
            detail: { code: 'PIN_ALREADY_ACTIVE', message: 'Selected PIN code is already active on your account.' },
          });
        }
        const ids = Array.isArray(body.group_ids) ? body.group_ids : [];
        const unit = body.duration_days === 60 ? 30000 : 20000;
        return fulfillJson(route, 200, {
          payment_id: 500,
          provider: 'razorpay',
          razorpay_key_id: 'rzp_test_123',
          razorpay_order_id: 'order_test_500',
          amount_paise: ids.length * unit,
          currency: 'INR',
          plan: {
            kind: 'agent',
            code: body.code,
            name: body.duration_days === 60 ? 'Dealer 60 Days' : 'Dealer 30 Days',
            price_paise: unit,
            duration_days: body.duration_days,
          },
        });
      }

      if (path === '/payments/verify' && method === 'POST') {
        const body = JSON.parse(route.request().postData() || '{}') as Record<string, unknown>;
        state.verifyCalls.push(body);
        const lastCheckout = state.checkoutCalls[state.checkoutCalls.length - 1] || {};
        const groupIds = (lastCheckout.group_ids as number[]) || [];
        state.boughtGroupIds.push(...groupIds);
        const unit = lastCheckout.duration_days === 60 ? 30000 : 20000;
        state.purchased.active_count += groupIds.length;
        for (const gid of groupIds) {
          const g = state.groups.find((item) => item.id === gid);
          if (g) {
            g.subscription_status = 'ACTIVE';
            g.is_active_subscription = true;
            g.selectable = false;
            state.purchased.active.unshift({
              subscription_record_id: 900 + gid,
              subscription_id: 90,
              payment_id: 500,
              group_id: gid,
              pincode: g.pincode,
              primary_name: g.primary_name,
              display_name: g.display_name,
              zone: g.zone,
              localities: g.localities,
              locality_count: g.locality_count,
              duration_days: Number(lastCheckout.duration_days || 30),
              unit_price_paise: unit,
              purchased_at: new Date().toISOString(),
              expires_at: '2027-02-01T00:00:00Z',
              remaining_days: Number(lastCheckout.duration_days || 30),
              remaining_hours: 720,
              expiring_soon: false,
              status: 'ACTIVE',
              selectable: false,
            });
          }
        }
        return fulfillJson(route, 200, {
          payment_id: 500,
          status: 'SUCCESS',
          activated: true,
          transaction_id: 'pay_test_123',
          amount_paise: groupIds.length * unit,
          pin_count: groupIds.length,
        });
      }

      if (path === '/subscriptions/bypass/dealer-pins' && method === 'POST') {
        const body = JSON.parse(route.request().postData() || '{}') as Record<string, unknown>;
        state.bypassCalls.push(body);
        const ids = (body.group_ids as number[]) || [];
        state.boughtGroupIds.push(...ids);
        const unit = body.duration_days === 60 ? 30000 : 20000;
        const pincodes = ids
          .map((gid) => state.groups.find((g) => g.id === gid)?.pincode)
          .filter((p): p is string => Boolean(p));
        return fulfillJson(route, 200, {
          has_plan: true,
          plan_code: body.duration_days === 60 ? 'RESTAMP_AGENT_PIN_60' : 'RESTAMP_AGENT_PIN_30',
          plan_name: body.duration_days === 60 ? 'Dealer 60 Days' : 'Dealer 30 Days',
          transaction_id: 'BYPASS-PIN-999',
          amount_paise: ids.length * unit,
          purchase: {
            subscription_id: 88,
            duration_days: body.duration_days,
            pin_count: ids.length,
            total_price_paise: ids.length * unit,
            group_ids: ids,
            pincodes,
          },
        });
      }

      if (path === '/payments/history' && method === 'GET') {
        return fulfillJson(route, 200, { items: [] });
      }

      if (path === '/broker/dashboard' && method === 'GET') {
        return fulfillJson(route, 200, {
          available_property_count: 25,
          covered_location_count: state.purchased.active_count,
          covered_localities: state.purchased.active.map((a) => `${a.primary_name} - ${a.pincode}`),
        });
      }

      if (path === '/broker/listings' && method === 'GET') {
        const reqPage = Number(reqUrl.searchParams.get('page') || '1');
        const qParam = (reqUrl.searchParams.get('q') || '').toLowerCase();
        const pinParam = (reqUrl.searchParams.get('pincodes') || '').trim();
        const dealParam = (reqUrl.searchParams.get('deal') || '').trim();
        const allCards = Array.from({ length: 22 }, (_, i) => ({
          listing_id: 7000 + i,
          title: i === 0 ? '3 BHK Sea-View Flat in Tondiarpet' : `2 BHK Apartment #${i + 1}`,
          price_paise: (55 + i) * 10000000,
          price_period: 'TOTAL',
          price_display: `₹${55 + i} Lac`,
          transaction_type: i % 2 === 0 ? 'BUY' : 'RENT',
          property_type: 'APARTMENT',
          construction_status: 'READY_TO_MOVE',
          description: 'Verified owner listing',
          area_value: 1150,
          area_unit: 'SQFT',
          bedrooms: i === 0 ? 3 : 2,
          bathrooms: 2,
          address_line: 'Main Road',
          locality: i % 2 === 0 ? 'Tondiarpet' : 'Anna Nagar',
          city: 'Chennai',
          pincode: i % 2 === 0 ? '600021' : '600040',
          location_label: i % 2 === 0 ? 'Tondiarpet, Chennai' : 'Anna Nagar, Chennai',
          cover_image_url: null,
        })).filter((c) => {
          if (pinParam && c.pincode !== pinParam) return false;
          if (dealParam && c.transaction_type !== dealParam) return false;
          if (qParam && !`${c.title} ${c.locality} ${c.pincode}`.toLowerCase().includes(qParam)) return false;
          return true;
        });
        const start = (reqPage - 1) * 20;
        return fulfillJson(route, 200, {
          items: allCards.slice(start, start + 20),
          page: reqPage,
          page_size: 20,
          total: allCards.length,
        });
      }

      if (path === '/buyer/listings/7000' && method === 'GET') {
        return fulfillJson(route, 200, {
          listing_id: 7000,
          title: '3 BHK Sea-View Flat in Tondiarpet',
          price_paise: 55000000,
          price_period: 'TOTAL',
          price_display: '₹55 Lac',
          transaction_type: 'BUY',
          property_type: 'APARTMENT',
          construction_status: 'READY_TO_MOVE',
          description: 'Verified owner listing',
          area_value: 1150,
          area_unit: 'SQFT',
          bedrooms: 3,
          bathrooms: 2,
          address_line: 'Main Road',
          locality: 'Tondiarpet',
          city: 'Chennai',
          pincode: '600021',
          location_label: 'Tondiarpet, Chennai',
          images: [],
          amenities: [],
        });
      }

      if (path === '/buyer/listings/7000/similar' && method === 'GET') {
        return fulfillJson(route, 200, { items: [] });
      }

      if (path === '/buyer/viewed/7000' && method === 'POST') {
        state.viewedPosts?.push(7000);
        return fulfillJson(route, 200, { recorded: true });
      }

      if (path === '/buyer/wishlist' || path === '/buyer/saved') {
        if (state.activityError) {
          return fulfillJson(route, 500, { detail: 'Activity service unavailable' });
        }
        const items = state.savedItems ?? [];
        return fulfillJson(route, 200, { items, page: 1, page_size: 100, total: items.length });
      }

      if (path.startsWith('/buyer/saved/') && method === 'DELETE') {
        const delId = Number(path.split('/').pop());
        state.savedItems = (state.savedItems ?? []).filter((item) => item.listing_id !== delId);
        return fulfillJson(route, 200, { ok: true });
      }

      if (path === '/buyer/viewed' && method === 'GET') {
        if (state.activityError) {
          return fulfillJson(route, 500, { detail: 'Activity service unavailable' });
        }
        const items = state.viewedItems ?? [];
        return fulfillJson(route, 200, { items, page: 1, page_size: 50, total: items.length });
      }

      if (path === '/buyer/call-events' || path === '/buyer/enquiries' || path === '/buyer/visits') {
        if (state.activityError) {
          return fulfillJson(route, 500, { detail: 'Activity service unavailable' });
        }
        return fulfillJson(route, 200, { items: [], page: 1, page_size: 50, total: 0 });
      }

      if (path === '/users/me' && method === 'PATCH') {
        const body = JSON.parse(route.request().postData() || '{}') as { display_name?: string };
        return fulfillJson(route, 200, {
          id: 901,
          display_name: body.display_name || 'Karthik Dealer',
          email: 'dealer@example.com',
          phone: '+919840111222',
          role: state.role ?? 'BROKER',
          available_roles: ['BUYER', 'OWNER', 'BROKER'],
          providers: ['email'],
          is_admin: false,
          profile_completed: true,
        });
      }

      if (path === '/notifications/unread-count') {
        return fulfillJson(route, 200, { count: 0 });
      }

      return fulfillJson(route, 200, {});
    },
  );
}

async function seedDealerSession(page: Page, outcome: DealerMockState['razorpayOutcome'] = 'success') {
  await page.addInitScript((rzpOutcome) => {
    (window as unknown as { __TEST_RAZORPAY_OUTCOME?: string }).__TEST_RAZORPAY_OUTCOME = rzpOutcome;
    sessionStorage.setItem(
      'restamp_session',
      JSON.stringify({
        token: 'test-token-dealer',
        userId: 901,
        role: 'BROKER',
        displayName: 'Karthik Dealer',
        email: 'dealer@example.com',
        phone: '+919840111222',
        profileCompleted: true,
        availableRoles: ['BUYER', 'OWNER', 'BROKER'],
        dealerPaymentPromptSeenAt: '2026-12-01T00:00:00Z',
        isAdmin: false,
        expiresAt: Date.now() + 3600_000,
      }),
    );
    localStorage.setItem(
      'restamp_profile',
      JSON.stringify({
        name: 'Karthik Dealer',
        mobile: '9840111222',
        email: 'dealer@example.com',
        role: 'dealer',
      }),
    );
  }, outcome);
}

test('Dealer PIN selection: PIN-primary cards, localities, search, multi-select pricing, Razorpay checkout/verify', async ({ page }) => {
  test.setTimeout(60_000);
  const state = defaultState();
  await installDealerMocks(page, state);
  await seedDealerSession(page, 'success');

  await page.goto('/dealer/payment');
  const search = page.getByTestId('dealer-pin-search-input');

  // 1. PIN-group cards display PIN prominently + localities; no area cards and no promo box.
  await search.fill('Tondiarpet');
  await expect(page.getByTestId('dealer-pin-card-600021')).toContainText('600021');
  await expect(page.getByTestId('dealer-pin-card-600021')).toContainText('Tondiarpet');
  await expect(page.locator('[data-testid^="dealer-area-card-"]')).toHaveCount(0);
  await expect(page.getByPlaceholder(/PARTNER500/i)).toHaveCount(0);

  // Active PIN disabled with expiry; expired PIN selectable for renewal.
  await search.fill('Anna Nagar');
  await expect(page.getByTestId('dealer-pin-card-600040')).toBeDisabled();
  await expect(page.getByTestId('dealer-pin-card-600040')).toContainText('Already Active');
  await search.fill('Adyar');
  await expect(page.getByTestId('dealer-pin-card-600020')).toBeEnabled();
  await expect(page.getByTestId('dealer-pin-card-600020')).toContainText('Expired · Renew');

  // 2. Search by associated locality and by PIN code.
  await search.fill('Secret Cove');
  await expect(page.getByTestId('dealer-pin-card-600099')).toContainText('Secret Cove Locality');
  await search.fill('600099');
  await expect(page.getByTestId('dealer-pin-card-600099')).toBeVisible();

  // 3. Multi-select 3 PINs: 30d 3 x ₹200 = ₹600; 60d 3 x ₹300 = ₹900.
  await search.fill('Tondiarpet');
  await page.getByTestId('dealer-pin-card-600021').click();
  await search.fill('George Town');
  await page.getByTestId('dealer-pin-card-600001').click();
  await search.fill('Adyar');
  await page.getByTestId('dealer-pin-card-600020').click();
  await expect(page.getByTestId('summary-selected-count')).toContainText('Selected PIN Groups (3)');
  await expect(page.getByTestId('summary-selected-list')).toContainText('600001');
  await expect(page.getByTestId('summary-total-price')).toHaveText('₹600');
  await page.getByTestId('dealer-duration-60').click();
  await expect(page.getByTestId('summary-unit-price')).toHaveText('₹300');
  await expect(page.getByTestId('summary-total-price')).toHaveText('₹900');

  // Remove before checkout -> 2 PINs, ₹600.
  await page.getByTestId('remove-selected-pin-600020').click();
  await expect(page.getByTestId('summary-selected-count')).toContainText('Selected PIN Groups (2)');
  await expect(page.getByTestId('summary-total-price')).toHaveText('₹600');

  // 4. Checkout sends group_ids only (no area_ids, no client price); verify; success.
  await page.getByTestId('dealer-payment-submit-btn').click();
  await expect(page.getByTestId('dealer-payment-success')).toBeVisible();
  expect(state.checkoutCalls).toHaveLength(1);
  expect(state.checkoutCalls[0]).toMatchObject({
    kind: 'agent',
    code: 'RESTAMP_AGENT_PIN_60',
    duration_days: 60,
    group_ids: [1, 2],
  });
  expect(state.checkoutCalls[0]).not.toHaveProperty('area_ids');
  expect(state.verifyCalls).toHaveLength(1);
  expect(state.brokerPlanRefreshes).toBeGreaterThan(0);
  expect(state.purchasedRefreshes).toBeGreaterThan(0);

  // 5. Subscription history: bought PINs with expiry.
  await page.getByTestId('dealer-success-dashboard-btn').click();
  await page.waitForURL('**/dealer/dashboard');
  await page.goto('/dealer/dashboard/payments');
  await expect(page.getByTestId('purchased-active-600021')).toBeVisible();
  await expect(page.getByTestId('purchased-active-600040')).toBeVisible();
});

test('Dealer PIN payment cancellation, failure, duplicate 409, max 50, bypass, empty & error/retry states', async ({ page }) => {
  test.setTimeout(90_000);
  const state = defaultState();
  await installDealerMocks(page, state);
  await seedDealerSession(page, 'cancelled');

  await page.goto('/dealer/payment');

  // Max 50 selection enforcement
  const search = page.getByTestId('dealer-pin-search-input');
  await search.fill('6001');
  for (let g = 6; g <= 55; g++) {
    await page.getByTestId(`dealer-pin-card-${String(600100 + g)}`).click();
  }
  await expect(page.getByTestId('summary-selected-count')).toContainText('Selected PIN Groups (50)');
  await search.fill('Tondiarpet');
  await expect(page.getByTestId('dealer-pin-card-600021')).toBeDisabled();

  await page.reload();
  await page.getByTestId('dealer-pin-search-input').fill('Tondiarpet');
  await page.getByTestId('dealer-pin-card-600021').click();

  // Razorpay cancelled -> stays on page with message
  await page.getByTestId('dealer-payment-submit-btn').click();
  await expect(page.locator('main [role="alert"]')).toContainText(/cancelled/i);
  await expect(page).toHaveURL(/\/dealer\/payment/);

  // Razorpay failed -> stays on page with error
  await page.evaluate(() => {
    (window as unknown as { __TEST_RAZORPAY_OUTCOME?: string }).__TEST_RAZORPAY_OUTCOME = 'failed';
  });
  await page.getByTestId('dealer-payment-submit-btn').click();
  await expect(page.locator('main [role="alert"]')).toContainText(/could not be completed/i);

  // Duplicate 409 from checkout -> alert shown, stays on page
  state.checkoutConflict = true;
  await page.getByTestId('dealer-payment-submit-btn').click();
  await expect(page.locator('main [role="alert"]')).toContainText(/already active/i);
  state.checkoutConflict = false;

  // Bypass flow sends group_ids with an idempotency_key
  state.paymentProvider = 'none';
  state.bypassEnabled = true;
  await page.reload();
  await page.getByTestId('dealer-pin-search-input').fill('Tondiarpet');
  await page.getByTestId('dealer-pin-card-600021').click();
  await page.getByTestId('dealer-payment-submit-btn').click();
  await expect(page.getByTestId('dealer-payment-success')).toBeVisible();
  expect(state.bypassCalls).toHaveLength(1);
  expect(state.bypassCalls[0]).toMatchObject({ group_ids: [1], duration_days: 30 });
  expect(state.bypassCalls[0]).not.toHaveProperty('area_ids');
  expect(typeof state.bypassCalls[0].idempotency_key).toBe('string');

  // Error + Retry states & empty catalogue
  state.groupsError = true;
  state.pricingError = true;
  await page.goto('/dealer/payment');
  await expect(page.getByRole('button', { name: 'Retry', exact: true })).toBeVisible();
  await expect(page.getByTestId('dealer-pricing-error')).toBeVisible();
  state.groupsError = false;
  state.pricingError = false;
  state.groups = [];
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await page.getByTestId('dealer-pricing-retry-btn').click();
  await expect(page.getByText('No PIN-code groups match your search.')).toBeVisible();
});

test('PIN selection: direct PIN display without state/district filters and map discovery feed checkout', async ({ page }) => {
  test.setTimeout(60_000);
  const state = defaultState();
  state.groups.push({
    id: 201,
    pincode: '641002',
    primary_name: 'RS Puram',
    localities: ['RS Puram', 'Lawley Road'],
    locality_count: 2,
    display_name: 'RS Puram - 641002',
    state: 'Tamil Nadu',
    district: 'Coimbatore',
    ...({ city: 'Coimbatore', latitude: 11.0089, longitude: 76.9504, coordinate_source: 'VERIFIED_ADMIN' } as Record<string, unknown>),
  } as MockGroup);
  await installDealerMocks(page, state);
  await seedDealerSession(page, 'success');

  await page.goto('/dealer/payment');
  // State/district filter chips ("All states", "Tamil Nadu") must not be rendered
  await expect(page.getByRole('button', { name: 'All states' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Tamil Nadu' })).toHaveCount(0);
  await page.getByTestId('dealer-pin-search-input').fill('641002');
  await expect(page.getByTestId('dealer-pin-card-641002')).toContainText('RS Puram');
  await expect(page.getByTestId('dealer-pin-card-600021')).toHaveCount(0);

  // Map: one marker per PIN; selecting marker toggles that PIN group.
  await page.getByTestId('dealer-view-map-btn').click();
  await expect(page.getByTestId('dealer-location-map')).toBeVisible();
  await page.getByTestId('dealer-map-marker-641002').click();
  await expect(page.getByTestId('dealer-map-inspector')).toContainText('Coimbatore');
  await page.getByTestId('dealer-map-select-btn').click();

  await expect(page.getByTestId('summary-selected-count')).toContainText('Selected PIN Groups (1)');
  await expect(page.getByTestId('summary-total-price')).toHaveText('₹200');
});

test('Dealer Parity: My Hub, My Ads discovery & pagination, Leads/Activity, and canonical Profile', async ({ page }) => {
  test.setTimeout(60_000);
  const state = defaultState();
  await installDealerMocks(page, state);
  await seedDealerSession(page, 'success');

  // 1. My Hub (/dealer/dashboard) uses real /broker/dashboard + /broker/purchased-locations
  await page.goto('/dealer/dashboard');
  await expect(page.getByTestId('dealer-my-hub')).toBeVisible();
  await expect(page.getByTestId('dealer-hub-hero-count')).toContainText('25 owner properties live');
  await expect(page.getByTestId('dealer-hub-plan-card')).toContainText('Anna Nagar – 600040');

  // 2. My Ads (/dealer/dashboard/properties) uses real /broker/listings + filters + Load more
  await page.goto('/dealer/dashboard/properties');
  await expect(page.getByTestId('dealer-my-ads')).toBeVisible();
  await expect(page.getByText('3 BHK Sea-View Flat in Tondiarpet')).toBeVisible();
  await expect(page.getByTestId('dealer-ads-load-more')).toContainText('20 of 22');
  await page.getByTestId('dealer-ads-load-more').click();
  await expect(page.getByText('2 BHK Apartment #22')).toBeVisible();

  // Filter by Buy + Search by PIN 600021
  await page.getByTestId('dealer-ads-deal-buy').click();
  await page.getByTestId('dealer-ads-search').fill('600021');
  await expect(page.getByText('3 BHK Sea-View Flat in Tondiarpet')).toBeVisible();

  // 3. Leads / My Activity (/dealer/dashboard/leads) has 5 activity tabs + real covered PIN chips
  await page.goto('/dealer/dashboard/leads');
  await expect(page.getByTestId('dealer-leads-activity')).toBeVisible();
  await expect(page.getByRole('tab', { name: /Wishlist/i })).toBeVisible();
  await expect(page.getByRole('tab', { name: /Calls/i })).toBeVisible();
  await expect(page.getByRole('tab', { name: /Messages/i })).toBeVisible();
  await expect(page.getByRole('tab', { name: /Visits/i })).toBeVisible();
  await expect(page.getByRole('tab', { name: /Viewed/i })).toBeVisible();

  // 4. Canonical Profile (/dealer/dashboard/profile redirects -> /profile preserving BROKER role, no Owner Add Property)
  await page.goto('/dealer/dashboard/profile');
  await page.waitForURL('**/profile');
  await expect(page.getByTestId('workspace-role')).toHaveText('Dealer');
  const sidebarLinks = (await page.locator('aside a, aside button').allTextContents()).map((t) => t.trim()).filter(Boolean);
  expect(sidebarLinks).toEqual(['My Hub', 'My Ads', 'Leads', 'Plan & Payments', 'Logout']);
  expect(sidebarLinks).not.toContain('Add Property');
});

test('recordView tracks property views for BROKER and BUYER, and skips OWNER', async ({ page }) => {
  test.setTimeout(60_000);
  for (const role of ['BROKER', 'BUYER', 'OWNER'] as const) {
    const state = defaultState();
    state.role = role;
    await installDealerMocks(page, state);
    await page.addInitScript((r) => {
      sessionStorage.setItem(
        'restamp_session',
        JSON.stringify({
          token: `test-token-${r.toLowerCase()}`,
          userId: 901,
          role: r,
          displayName: 'Test User',
          email: 'user@example.com',
          phone: '+919840111222',
          profileCompleted: true,
          availableRoles: ['BUYER', 'OWNER', 'BROKER'],
          dealerPaymentPromptSeenAt: '2026-12-01T00:00:00Z',
          isAdmin: false,
          expiresAt: Date.now() + 3600_000,
        }),
      );
    }, role);

    await page.goto('/properties/7000');
    await expect(page.getByRole('heading', { name: '3 BHK Sea-View Flat in Tondiarpet' })).toBeVisible();
    await page.waitForTimeout(300);

    if (role === 'OWNER') {
      expect(state.viewedPosts).toEqual([]);
    } else {
      expect(state.viewedPosts).toEqual([7000]);
    }
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  }
});

test('Dealer activity displays API error and Retry recovers cleanly without masking as empty', async ({ page }) => {
  test.setTimeout(60_000);
  const state = defaultState();
  state.activityError = true;
  await installDealerMocks(page, state);
  await seedDealerSession(page);

  await page.goto('/dealer/dashboard/leads');
  await expect(page.getByTestId('dealer-leads-activity')).toBeVisible();

  // Calls tab (or any activity tab) shows error + retry, never empty state
  for (const tabName of [/Wishlist/i, /Calls/i, /Messages/i, /Visits/i, /Viewed/i]) {
    await page.getByRole('tab', { name: tabName }).click();
    await expect(page.getByTestId('dealer-activity-error')).toBeVisible();
    await expect(page.getByTestId('dealer-activity-retry')).toBeVisible();
    await expect(page.getByTestId('dealer-activity-empty')).toHaveCount(0);
  }

  // Flip mock back to 200 and click Retry -> empty state renders cleanly
  state.activityError = false;
  await page.getByTestId('dealer-activity-retry').click();
  await expect(page.getByTestId('dealer-activity-empty')).toBeVisible();
  await expect(page.getByTestId('dealer-activity-error')).toHaveCount(0);
});

test('Orphaned dealer lead detail shows unavailable state and profile distinguishes local City', async ({ page }) => {
  test.setTimeout(60_000);
  const state = defaultState();
  await installDealerMocks(page, state);
  await seedDealerSession(page);

  await page.goto('/dealer/dashboard/leads/old-seed-1');
  await expect(page.getByTestId('dealer-lead-detail-unavailable')).toBeVisible();
  await page.getByTestId('dealer-lead-detail-back').click();
  await page.waitForURL('**/dealer/dashboard/leads');

  await page.goto('/profile');
  await expect(page.getByTestId('profile-city-local-note')).toHaveText('Saved on this browser only (not synced to server).');
});

test('Dealer Leads PropertyTile renders valid images, placeholders for empty/null/undefined/whitespace, and preserves interactions', async ({ page }) => {
  test.setTimeout(60_000);
  const state = defaultState();
  const makeCard = (id: number, title: string, coverImageUrl: unknown) => ({
    listing_id: id,
    title,
    price_paise: 55000000,
    price_period: 'TOTAL',
    price_display: '₹55 Lac',
    transaction_type: 'BUY',
    property_type: 'APARTMENT',
    construction_status: 'READY_TO_MOVE',
    description: 'Verified owner listing',
    area_value: 1150,
    area_unit: 'SQFT',
    bedrooms: 3,
    bathrooms: 2,
    address_line: 'Main Road',
    locality: 'Tondiarpet',
    city: 'Chennai',
    pincode: '600021',
    location_label: 'Tondiarpet, Chennai',
    ...(coverImageUrl !== undefined ? { cover_image_url: coverImageUrl } : {}),
  });

  state.savedItems = [
    makeCard(7001, 'Valid Image Flat', 'https://cdn.example.com/valid-flat.jpg'),
    makeCard(7002, 'Empty Image Flat', ''),
    makeCard(7003, 'Null Image Flat', null),
    makeCard(7004, 'Undefined Image Flat', undefined),
    makeCard(7005, 'Whitespace Image Flat', '   '),
  ];
  state.viewedItems = [
    {
      property_listing_id: 7000,
      viewed_at: '2026-12-08T10:00:00Z',
      listing: makeCard(7000, '3 BHK Sea-View Flat in Tondiarpet', ''),
    },
    {
      property_listing_id: 7007,
      viewed_at: '2026-12-08T09:00:00Z',
      listing: makeCard(7007, 'Viewed Valid Image Flat', 'https://cdn.example.com/viewed.jpg'),
    },
  ];

  await page.route('https://cdn.example.com/**', async (route) => {
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64',
    );
    await route.fulfill({ status: 200, contentType: 'image/png', body: png });
  });

  await installDealerMocks(page, state);
  await seedDealerSession(page);

  await page.goto('/dealer/dashboard/leads');
  await expect(page.getByTestId('dealer-leads-activity')).toBeVisible();

  // Wishlist tab: 1 valid image + 4 neutral placeholders, never an empty <img src="">
  await expect(page.locator('img[src="https://cdn.example.com/valid-flat.jpg"]')).toHaveCount(1);
  await expect(page.getByTestId('dealer-property-image-placeholder')).toHaveCount(4);
  const emptySrcImgs = await page.locator('img').evaluateAll((imgs) =>
    imgs.filter((img) => !(img.getAttribute('src') || '').trim()).length,
  );
  expect(emptySrcImgs).toBe(0);

  // Card without image remains visible and wishlist removal still works
  await expect(page.getByText('Empty Image Flat')).toBeVisible();
  await page.getByRole('button', { name: 'Remove Empty Image Flat from wishlist' }).click();
  await expect(page.getByText('Empty Image Flat')).toHaveCount(0);

  // Viewed tab: valid image + placeholder for empty image, and clicking card navigates to property detail
  await page.getByRole('tab', { name: /Viewed/i }).click();
  await expect(page.locator('img[src="https://cdn.example.com/viewed.jpg"]')).toHaveCount(1);
  await expect(page.getByTestId('dealer-property-image-placeholder')).toHaveCount(1);
  await page.getByText('3 BHK Sea-View Flat in Tondiarpet').click();
  await page.waitForURL('**/properties/7000');
  await expect(page.getByRole('heading', { name: '3 BHK Sea-View Flat in Tondiarpet' })).toBeVisible();
});


test('PIN groups: displayed directly without state filters or Chennai zone UI, multi-PIN search & select', async ({ page }) => {
  test.setTimeout(60_000);
  const state = defaultState();
  state.groups.push(
    {
      id: 301, pincode: '641002', primary_name: 'RS Puram', state: 'Tamil Nadu', district: 'Coimbatore',
      localities: ['RS Puram'], locality_count: 1, display_name: 'RS Puram - 641002',
    },
    {
      id: 302, pincode: '560001', primary_name: 'MG Road', state: 'Karnataka', district: 'Bengaluru Urban',
      localities: ['MG Road', 'Brigade Road'], locality_count: 2, display_name: 'MG Road, Brigade Road - 560001',
    },
  );
  await installDealerMocks(page, state);
  await seedDealerSession(page, 'success');
  await page.goto('/dealer/payment');

  // No retired zone selection or All states / Tamil Nadu filter chips anywhere on the Dealer page.
  await expect(page.getByText('North Chennai')).toHaveCount(0);
  await expect(page.getByText('South Chennai')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'All states' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Tamil Nadu' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Karnataka' })).toHaveCount(0);

  // PIN groups display directly with localities grouped underneath
  await expect(page.getByTestId('dealer-pin-card-560001')).toContainText('MG Road');
  await expect(page.getByTestId('dealer-pin-card-560001')).toContainText('Brigade Road');
  await expect(page.getByTestId('dealer-pin-card-641002')).toBeVisible();

  // Multi-PIN selection across PINs with search
  await page.getByTestId('dealer-pin-card-560001').click();
  await page.getByTestId('dealer-pin-search-input').fill('RS Puram');
  await page.getByTestId('dealer-pin-card-641002').click();
  await expect(page.getByTestId('summary-selected-count')).toContainText('Selected PIN Groups (2)');
  await expect(page.getByTestId('summary-total-price')).toHaveText('₹400');
});

test('PIN groups: removed district disappears from Dealer list on reload (backend-driven)', async ({ page }) => {
  test.setTimeout(60_000);
  const state = defaultState();
  state.groups.push({
    id: 301, pincode: '641002', primary_name: 'RS Puram', state: 'Tamil Nadu', district: 'Coimbatore',
    localities: ['RS Puram'], locality_count: 1, display_name: 'RS Puram - 641002',
  });
  await installDealerMocks(page, state);
  await seedDealerSession(page, 'success');
  await page.goto('/dealer/payment');
  await page.getByTestId('dealer-pin-search-input').fill('RS Puram');
  await expect(page.getByTestId('dealer-pin-card-641002')).toBeVisible();

  // Admin deactivates Coimbatore: the backend stops returning its PINs.
  state.groups = state.groups.filter((g) => g.district !== 'Coimbatore');
  await page.reload();
  await page.getByTestId('dealer-pin-search-input').fill('RS Puram');
  await expect(page.getByTestId('dealer-pin-card-641002')).toHaveCount(0);
  await expect(page.getByText('No PIN-code groups match your search.')).toBeVisible();
});
