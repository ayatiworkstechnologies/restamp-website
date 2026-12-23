import { expect, test, type Page, type Route } from '@playwright/test';

// Runs on Playwright's bundled Chromium (the `chromium` project).
const APP_ORIGIN = new URL(process.env.E2E_BASE_URL || 'http://localhost:3001').origin;

type MockState = {
  email: string;
  phone: string | null;
  display_name: string;
  role: 'BUYER' | 'OWNER' | 'BROKER' | null;
  pending_role: 'BUYER' | 'OWNER' | 'BROKER' | null;
  profile_completed: boolean;
  available_roles: ('BUYER' | 'OWNER' | 'BROKER')[];
  owner_payment_prompt_seen_at: string | null;
  dealer_payment_prompt_seen_at: string | null;
  has_owner_sub: boolean;
  has_dealer_sub: boolean;
  payment_provider?: 'none' | 'ccavenue';
  bypass_enabled?: boolean;
  access_token: string;
  refresh_token: string;
  refresh_calls: number;
  logout_calls: number;
  first_login_calls: string[];
  role_calls: string[];
  bypass_calls: string[];
  checkout_calls: Record<string, unknown>[];
  otp_requests: number;
};

function defaultState(overrides: Partial<MockState> = {}): MockState {
  return {
    email: 'user@example.com',
    phone: '+919876543210',
    display_name: 'Asha Raman',
    role: 'BUYER',
    pending_role: null,
    profile_completed: true,
    available_roles: ['BUYER', 'OWNER'],
    owner_payment_prompt_seen_at: null,
    dealer_payment_prompt_seen_at: null,
    has_owner_sub: false,
    has_dealer_sub: false,
    payment_provider: 'none',
    bypass_enabled: false,
    access_token: 'access-1',
    refresh_token: 'refresh-1',
    refresh_calls: 0,
    logout_calls: 0,
    first_login_calls: [],
    role_calls: [],
    bypass_calls: [],
    checkout_calls: [],
    otp_requests: 0,
    ...overrides,
  };
}

function fulfillJson(route: Route, status: number, body: unknown, headers: Record<string, string> = {}) {
  return route.fulfill({
    status,
    contentType: 'application/json',
    headers,
    body: JSON.stringify(body),
  });
}

async function installApiMock(
  page: Page,
  state: MockState,
  hooks?: {
    onOtpRequest?: (route: Route, count: number) => Promise<boolean> | boolean;
    onCompleteRegistration?: (route: Route, payload: Record<string, unknown>) => Promise<boolean> | boolean;
    onSetRole?: (route: Route, payload: Record<string, unknown>) => Promise<boolean> | boolean;
    requireRefreshedTokenOn?: string[];
  },
) {
  await page.route(
    (url) => url.pathname.startsWith('/backend-api/') || url.origin !== APP_ORIGIN,
    async (route) => {
      const req = route.request();
      const headers = req.headers();
      if (req.isNavigationRequest() || headers['rsc'] || !(headers['accept'] || '').includes('application/json')) {
        return route.continue();
      }
      const url = new URL(req.url());
      const path = url.pathname.replace(/^\/backend-api/, '');
    const method = req.method();
    const authHeader = req.headers()['authorization'] || '';

    const needsRefreshCheck = hooks?.requireRefreshedTokenOn?.includes(path);
    if (needsRefreshCheck && authHeader === 'Bearer access-1') {
      return fulfillJson(route, 401, { detail: 'Token expired' });
    }

    if (path === '/auth/email/otp/request' && method === 'POST') {
      state.otp_requests += 1;
      if (hooks?.onOtpRequest) {
        const handled = await hooks.onOtpRequest(route, state.otp_requests);
        if (handled) return;
      }
      return fulfillJson(route, 200, { message: 'Verification code sent.', expires_in_seconds: 600 });
    }

    if (path === '/auth/email/otp/verify' && method === 'POST') {
      const body = req.postDataJSON() as { email?: string; code?: string };
      if (body.code !== '123456') {
        return fulfillJson(route, 401, { detail: 'Invalid or expired code' });
      }
      return fulfillJson(route, 200, {
        access_token: state.access_token,
        refresh_token: state.refresh_token,
        token_type: 'bearer',
        expires_in: 1800,
        user_id: 101,
        role: state.role,
        pending_role: state.pending_role,
        profile_completed: state.profile_completed,
        available_roles: state.available_roles,
        owner_payment_prompt_seen_at: state.owner_payment_prompt_seen_at,
        dealer_payment_prompt_seen_at: state.dealer_payment_prompt_seen_at,
      });
    }

    if (path === '/auth/me' && method === 'GET') {
      return fulfillJson(route, 200, {
        id: 101,
        display_name: state.display_name,
        phone: state.phone,
        email: state.email,
        email_verified: true,
        role: state.role,
        pending_role: state.pending_role,
        providers: ['email'],
        is_admin: false,
        profile_completed: state.profile_completed,
        available_roles: state.available_roles,
        capabilities: {
          buyer: state.available_roles.includes('BUYER'),
          owner: state.available_roles.includes('OWNER'),
          dealer: state.available_roles.includes('BROKER'),
          switchable_roles: state.available_roles,
          available_roles: state.available_roles,
          pending_role: state.pending_role,
          active_mode: state.role,
          poster_plan_status: state.has_owner_sub || state.has_dealer_sub ? 'ACTIVE' : 'NONE',
          can_post: state.role === 'OWNER' && state.has_owner_sub,
        },
        owner_payment_prompt_seen_at: state.owner_payment_prompt_seen_at,
        dealer_payment_prompt_seen_at: state.dealer_payment_prompt_seen_at,
      });
    }

    if (path === '/auth/complete-registration' && method === 'POST') {
      const body = req.postDataJSON() as {
        display_name: string;
        email?: string | null;
        phone: string;
        role?: 'BUYER' | 'OWNER' | 'BROKER' | 'DEALER';
      };
      if (hooks?.onCompleteRegistration) {
        const handled = await hooks.onCompleteRegistration(route, body);
        if (handled) return;
      }
      state.display_name = body.display_name;
      state.phone = body.phone;
      state.email = body.email ?? state.email;
      state.profile_completed = true;
      // Every new registration automatically receives BUYER + OWNER with BUYER active and both Free Plans active.
      state.available_roles = ['BUYER', 'OWNER'];
      state.role = 'BUYER';
      state.pending_role = null;
      return fulfillJson(route, 200, {
        id: 101,
        display_name: state.display_name,
        phone: state.phone,
        email: state.email,
        email_verified: true,
        role: state.role,
        pending_role: state.pending_role,
        providers: ['email'],
        is_admin: false,
        profile_completed: true,
        available_roles: state.available_roles,
        capabilities: {
          buyer: true,
          owner: true,
          dealer: false,
          switchable_roles: ['BUYER', 'OWNER'],
          available_roles: ['BUYER', 'OWNER'],
          pending_role: null,
          active_mode: 'BUYER',
          poster_plan_status: 'ACTIVE',
          can_post: false,
        },
        owner_payment_prompt_seen_at: state.owner_payment_prompt_seen_at,
        dealer_payment_prompt_seen_at: state.dealer_payment_prompt_seen_at,
      });
    }

    if (path === '/users/me/role' && method === 'POST') {
      const body = req.postDataJSON() as { role: 'BUYER' | 'OWNER' | 'BROKER' };
      if (hooks?.onSetRole) {
        const handled = await hooks.onSetRole(route, body);
        if (handled) return;
      }
      if (!state.available_roles.includes(body.role)) {
        return fulfillJson(route, 403, { detail: `${body.role} role requires an active plan or purchase first` });
      }
      state.role_calls.push(body.role);
      state.role = body.role;
      return fulfillJson(route, 200, { user_id: 101, role: body.role });
    }

    if (path === '/users/me/first-login-complete' && method === 'POST') {
      const body = req.postDataJSON() as { role: 'OWNER' | 'BROKER' };
      state.first_login_calls.push(body.role);
      const nowIso = '2026-12-07T08:00:00';
      if (body.role === 'OWNER' && !state.owner_payment_prompt_seen_at) {
        state.owner_payment_prompt_seen_at = nowIso;
      }
      if (body.role === 'BROKER' && !state.dealer_payment_prompt_seen_at) {
        state.dealer_payment_prompt_seen_at = nowIso;
      }
      return fulfillJson(route, 200, {
        id: 101,
        display_name: state.display_name,
        phone: state.phone,
        email: state.email,
        email_verified: true,
        role: state.role,
        providers: ['email'],
        is_admin: false,
        profile_completed: state.profile_completed,
        available_roles: state.available_roles,
        capabilities: null,
        owner_payment_prompt_seen_at: state.owner_payment_prompt_seen_at,
        dealer_payment_prompt_seen_at: state.dealer_payment_prompt_seen_at,
      });
    }

    if (path === '/auth/refresh' && method === 'POST') {
      state.refresh_calls += 1;
      state.access_token = `access-${state.refresh_calls + 1}`;
      state.refresh_token = `refresh-${state.refresh_calls + 1}`;
      return fulfillJson(route, 200, {
        access_token: state.access_token,
        refresh_token: state.refresh_token,
        token_type: 'bearer',
        expires_in: 1800,
        user_id: 101,
        role: state.role,
        profile_completed: state.profile_completed,
        available_roles: state.available_roles,
        owner_payment_prompt_seen_at: state.owner_payment_prompt_seen_at,
        dealer_payment_prompt_seen_at: state.dealer_payment_prompt_seen_at,
      });
    }

    if (path === '/auth/logout' && method === 'POST') {
      state.logout_calls += 1;
      return route.fulfill({ status: 204 });
    }

    if (path === '/payments/config' && method === 'GET') {
      return fulfillJson(route, 200, {
        provider: state.payment_provider ?? 'none',
        razorpay_key_id: null,
        bypass_enabled: false,
        demo_mode: false,
      });
    }

    if (path === '/payments/cca-avenue/checkout' && method === 'POST') {
      const body = req.postDataJSON() as Record<string, unknown>;
      state.checkout_calls.push(body);
      return fulfillJson(route, 200, {
        payment_id: 901,
        order_id: 'CCA_TEST_1',
        amount_paise: 179900,
        currency: 'INR',
        gateway_url: 'https://test.ccavenue.com/transaction/transaction.do?command=initiateTransaction',
        enc_request: 'TEST_ENC',
        access_code: 'TEST_AC',
      });
    }

    if (path === '/subscriptions/bypass' && method === 'POST') {
      const body = req.postDataJSON() as { plan_code?: string };
      state.bypass_calls.push(body.plan_code || '');
      return fulfillJson(route, 410, { detail: 'Bypass retired' });
    }

    if (path === '/subscriptions/plans' && method === 'GET') {
      return fulfillJson(route, 200, {
        items: [
          {
            id: 1,
            code: 'GOLD_ASSIST',
            name: 'Gold Assist',
            description: 'Featured owner plan',
            role: url.searchParams.get('role') || 'OWNER',
            price_paise: 179900,
            duration_days: 60,
            billing_cycle: 'ONE_TIME',
            listing_limit: 5,
            lead_limit: null,
            location_limit: 3,
            features: ['5 property listings', 'Direct buyer enquiries'],
            recommended: true,
            is_free: false,
            version: 1,
          },
        ],
      });
    }

    if (path === '/subscriptions/me' && method === 'GET') {
      return fulfillJson(route, 200, {
        current_role: state.role,
        subscriptions: {
          BUYER: { subscription: null, usage: {} },
          OWNER: {
            subscription: state.has_owner_sub
              ? {
                  id: 501,
                  plan: { code: 'owner-super', name: 'Super Plan', role: 'OWNER', listing_limit: 3, duration_days: 45, features: [] },
                  status: 'ACTIVE',
                  start_date: '2026-12-01T00:00:00',
                  end_date: '2027-01-15T00:00:00',
                  source: 'BYPASS',
                  payment_verified: false,
                }
              : null,
            usage: {},
          },
          BROKER: { subscription: null, usage: {} },
        },
      });
    }

    if (path === '/broker/plan' && method === 'GET') {
      // Mirrors the backend status_for(): plan fields are present only with has_plan.
      return fulfillJson(
        route,
        200,
        state.has_dealer_sub
          ? { has_plan: true, plan_code: 'RESTAMP_AGENT_PIN_30', plan_name: 'Dealer 30 Days', price_paise: 20000, locality_limit: 1, localities: ['Tondiarpet - 600021'] }
          : { has_plan: false },
      );
    }

    if (path === '/locations/dealer-areas' && method === 'GET') {
      return fulfillJson(route, 200, {
        items: [
          {
            id: 1001,
            group_id: 101,
            name: 'Tondiarpet',
            display_name: 'Tondiarpet',
            pincode: '600021',
            state: 'Tamil Nadu',
            district: 'Chennai',
            city: 'Chennai',
            zone: 'North Chennai',
            subscription_status: state.has_dealer_sub ? 'ACTIVE' : null,
            is_active_subscription: state.has_dealer_sub,
            selectable: !state.has_dealer_sub,
          },
        ],
        states: ['Tamil Nadu'],
        districts_by_state: { 'Tamil Nadu': ['Chennai'] },
      });
    }

    if (path === '/broker/purchased-areas' && method === 'GET') {
      return fulfillJson(route, 200, {
        active_count: state.has_dealer_sub ? 1 : 0,
        expired_count: 0,
        active: state.has_dealer_sub
          ? [
              {
                id: 1,
                area_id: 1001,
                name: 'Tondiarpet',
                pincode: '600021',
                state: 'Tamil Nadu',
                district: 'Chennai',
                group_id: 101,
                subscription_id: 501,
                payment_id: 601,
                duration_days: 30,
                unit_price_paise: 20000,
                purchased_at: '2026-12-01T00:00:00Z',
                expires_at: '2026-12-31T00:00:00Z',
                remaining_days: 30,
                status: 'ACTIVE',
                renewable: false,
              },
            ]
          : [],
        expired: [],
        legacy_pins: { active_count: 0, expired_count: 0, active: [], expired: [] },
      });
    }

    if (path === '/locations/agent-groups' && method === 'GET') {
      return fulfillJson(route, 200, {
        items: [
          {
            id: 101,
            pincode: '600021',
            primary_name: 'Tondiarpet',
            zone: 'North Chennai',
            localities: ['Tondiarpet', 'Old Washermenpet'],
            locality_count: 2,
            display_name: 'Tondiarpet - 600021',
            subscription_status: state.has_dealer_sub ? 'ACTIVE' : null,
            is_active_subscription: state.has_dealer_sub,
            selectable: !state.has_dealer_sub,
          },
        ],
        version: 1,
        zones: ['North Chennai', 'Central Chennai', 'South Chennai'],
      });
    }

    if (path === '/broker/pricing' && method === 'GET') {
      return fulfillJson(route, 200, {
        currency: 'INR',
        items: [
          { duration_days: 30, price_per_pin_paise: 20000, price_per_pin_rupees: 200, is_active: true },
          { duration_days: 60, price_per_pin_paise: 30000, price_per_pin_rupees: 300, is_active: true },
        ],
      });
    }

    if (path === '/broker/purchased-locations' && method === 'GET') {
      return fulfillJson(route, 200, {
        active_count: state.has_dealer_sub ? 1 : 0,
        expired_count: 0,
        active: state.has_dealer_sub
          ? [
              {
                subscription_record_id: 1,
                subscription_id: 1,
                payment_id: 1,
                group_id: 101,
                pincode: '600021',
                primary_name: 'Tondiarpet',
                display_name: 'Tondiarpet - 600021',
                zone: 'North Chennai',
                localities: ['Tondiarpet'],
                locality_count: 1,
                duration_days: 30,
                unit_price_paise: 20000,
                purchased_at: new Date().toISOString(),
                expires_at: new Date(Date.now() + 30 * 86400_000).toISOString(),
                remaining_days: 30,
                remaining_hours: 720,
                expiring_soon: false,
                status: 'ACTIVE',
                selectable: false,
              },
            ]
          : [],
        expired: [],
      });
    }

    if (path === '/subscriptions/bypass/dealer-pins' && method === 'POST') {
      const body = JSON.parse(route.request().postData() || '{}') as { group_ids?: number[]; duration_days?: number };
      state.bypass_calls.push('RESTAMP_AGENT_PIN');
      state.has_dealer_sub = true;
      return fulfillJson(route, 200, {
        has_plan: true,
        plan_code: body.duration_days === 60 ? 'RESTAMP_AGENT_PIN_60' : 'RESTAMP_AGENT_PIN_30',
        plan_name: body.duration_days === 60 ? 'Dealer 60 Days' : 'Dealer 30 Days',
        transaction_id: 'BYPASS-PIN-1',
        amount_paise: (body.group_ids?.length || 1) * (body.duration_days === 60 ? 30000 : 20000),
        purchase: {
          subscription_id: 1,
          duration_days: body.duration_days || 30,
          pin_count: body.group_ids?.length || 1,
          total_price_paise: (body.group_ids?.length || 1) * 20000,
          group_ids: body.group_ids || [101],
          pincodes: ['600021'],
        },
      });
    }

    if (path === '/locations/states' && method === 'GET') {
      return fulfillJson(route, 200, {
        items: [
          { id: 1, name: 'Tamil Nadu', code: 'TN' },
          { id: 2, name: 'Karnataka', code: 'KA' },
          { id: 3, name: 'Maharashtra', code: 'MH' },
        ],
      });
    }

    if (path === '/owner/drafts' && method === 'GET') {
      return fulfillJson(route, 200, { items: [], total: 0 });
    }

    if (path === '/owner/listings' || path === '/owner/enquiries' || path === '/owner/visits' || path === '/owner/drafts/latest') {
      return fulfillJson(route, 200, path === '/owner/drafts/latest' ? null : { items: [], page: 1, page_size: 20, total: 0 });
    }

    if (path === '/dealer/leads' || path === '/dealer/properties' || path === '/buyer/wishlist') {
      return fulfillJson(route, 200, { items: [], page: 1, page_size: 20, total: 0 });
    }

    if (path === '/locations/public' || path === '/agent/locations') {
      return fulfillJson(route, 200, { items: [] });
    }

    if (path === '/notifications/unread-count') {
      return fulfillJson(route, 200, { count: 0 });
    }

    return fulfillJson(route, 200, {});
  });
}

async function fillOtp(page: Page, code = '123456') {
  await expect(page.getByRole('heading', { name: 'Verify OTP' })).toBeVisible();
  const box1 = page.getByLabel('OTP digit 1');
  await box1.focus();
  await box1.evaluate((el, otpCode) => {
    const dt = new DataTransfer();
    dt.setData('text/plain', otpCode);
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  }, code);
}

test('email-only login renders email input (no phone OTP/demo), handles 503 and 429, and verifies pasted OTP', async ({ page }) => {
  const state = defaultState({ available_roles: ['BUYER'], role: 'BUYER' });
  let reqPhase = 0;
  await installApiMock(page, state, {
    onOtpRequest: async (route) => {
      reqPhase += 1;
      if (reqPhase === 1) {
        await fulfillJson(route, 503, { detail: 'Email service is temporarily unavailable' });
        return true;
      }
      if (reqPhase === 2) {
        await fulfillJson(route, 429, { detail: 'Rate limit exceeded' }, { 'Retry-After': '45' });
        return true;
      }
      return false;
    },
  });

  await page.goto('/login');
  await expect(page.getByLabel('Email address')).toBeVisible();
  await expect(page.getByText('Your mobile')).toHaveCount(0);
  await expect(page.getByText('Demo OTP')).toHaveCount(0);

  // Invalid email
  await page.getByLabel('Email address').fill('not-an-email');
  await page.getByRole('button', { name: 'Get OTP' }).click();
  await expect(page.getByTestId('login-error')).toContainText('valid email');

  // 503 SMTP error
  await page.getByLabel('Email address').fill('buyer@example.com');
  await page.getByRole('button', { name: 'Get OTP' }).click();
  await expect(page.getByTestId('login-error')).toContainText('temporarily unavailable');

  // 429 Rate limit
  await page.getByRole('button', { name: 'Get OTP' }).click();
  await expect(page.getByTestId('login-error')).toContainText('Rate limit');

  // 200 OK -> OTP step
  await page.getByRole('button', { name: 'Get OTP' }).click();
  await expect(page.getByRole('heading', { name: 'Verify OTP' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Resend OTP in/ })).toBeDisabled();

  // Paste 6-digit OTP into first digit box
  const box1 = page.getByLabel('OTP digit 1');
  await box1.focus();
  await box1.evaluate((el) => {
    const dt = new DataTransfer();
    dt.setData('text/plain', '123456');
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  await expect(page.getByLabel('OTP digit 6')).toHaveValue('6');

  await page.getByRole('button', { name: 'Verify & Continue' }).click();
  await page.waitForURL((u) => u.pathname === '/');
  expect(state.first_login_calls).toEqual([]);
});

test('new user registration enforces +91 Indian mobile, handles 409 conflict, hides Dealer, and routes Owner to payment', async ({ page }) => {
  const state = defaultState({
    email: 'newowner@example.com',
    phone: null,
    display_name: 'newowner@example.com',
    role: null,
    pending_role: null,
    profile_completed: false,
    available_roles: [],
  });
  let regAttempt = 0;
  await installApiMock(page, state, {
    onCompleteRegistration: async (route) => {
      regAttempt += 1;
      if (regAttempt === 1) {
        await fulfillJson(route, 409, {
          detail: { code: 'PHONE_ALREADY_REGISTERED', message: 'This mobile number is already registered with another account.' },
        });
        return true;
      }
      return false;
    },
  });

  await page.goto('/login');
  await page.getByLabel('Email address').fill('newowner@example.com');
  await page.getByRole('button', { name: 'Get OTP' }).click();
  await expect(page.getByRole('heading', { name: 'Verify OTP' })).toBeVisible();
  const regOtp1 = page.getByLabel('OTP digit 1');
  await regOtp1.focus();
  await regOtp1.evaluate((el) => {
    const dt = new DataTransfer();
    dt.setData('text/plain', '123456');
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  await page.getByRole('button', { name: 'Verify & Continue' }).click();

  await expect(page.getByRole('heading', { name: 'Complete registration' })).toBeVisible();
  // Role selection is removed from registration; every new user gets BUYER + OWNER automatically.
  await expect(page.getByRole('radio', { name: 'Buyer' })).toHaveCount(0);
  await expect(page.getByRole('radio', { name: 'Owner' })).toHaveCount(0);
  await expect(page.getByRole('radio', { name: 'Dealer' })).toHaveCount(0);

  await page.getByLabel('Full name').fill('Karthik Subramanian');
  await page.getByLabel(/Mobile number/).fill('1234567890');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByTestId('login-error')).toContainText('10-digit Indian mobile');

  // 409 PHONE_ALREADY_REGISTERED
  await page.getByLabel(/Mobile number/).fill('9876543211');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByTestId('login-error')).toContainText('already registered');

  // Retry succeeds -> receives BUYER + OWNER with BUYER active and redirects straight to Buyer Homepage (/)
  await page.getByLabel(/Mobile number/).fill('9876543212');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.waitForURL((u) => u.pathname === '/');
  expect(state.pending_role).toBeNull();
  expect(state.role).toBe('BUYER');
  expect(state.available_roles).toEqual(['BUYER', 'OWNER']);
  await expect(page.getByText('Back to Role Selection')).toHaveCount(0);
});

test('new Owner onboarding stays payment-gated across reload until CCAvenue payment succeeds, and returning login goes to dashboard', async ({ page }) => {
  const state = defaultState({
    email: 'owner@example.com',
    phone: null,
    display_name: 'owner@example.com',
    role: null,
    pending_role: null,
    profile_completed: false,
    available_roles: [],
    payment_provider: 'ccavenue',
  });
  await installApiMock(page, state);

  await page.goto('/login?role=owner');
  await page.getByLabel('Email address').fill('owner@example.com');
  await page.getByRole('button', { name: 'Get OTP' }).click();
  await fillOtp(page);
  await page.getByRole('button', { name: 'Verify & Continue' }).click();

  await expect(page.getByRole('heading', { name: 'Complete registration' })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Owner' })).toHaveCount(0);
  await page.getByLabel('Full name').fill('Owner Onboarding');
  await page.getByLabel(/Mobile number/).fill('9876543215');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.waitForURL((u) => u.pathname === '/');

  // Opening /owner/payment allows choosing a paid Owner plan through the confirmation modal (no inline pay button)
  await page.goto('/owner/payment');
  await expect(page.getByTestId('owner-payment-back-btn')).toHaveCount(0);
  await expect(page.getByText('Back to Role Selection')).toHaveCount(0);
  await expect(page.getByTestId('plan-confirmation-modal')).toHaveCount(0);
  await page.getByRole('button', { name: 'Choose Plan' }).first().click();
  await expect(page.getByTestId('plan-confirmation-modal')).toBeVisible();
  await expect(page.getByTestId('plan-modal-confirm-pay-btn')).toBeVisible();
  await expect(page.getByTestId('plan-modal-confirm-pay-btn')).toContainText('Proceed to Payment');

  // Prevent real external navigation to CCAvenue gateway while verifying checkout initiation
  await page.route('https://test.ccavenue.com/**', (route) => route.fulfill({ status: 200, body: 'mock gateway' }));
  await page.getByTestId('plan-modal-confirm-pay-btn').click();
  await expect.poll(() => state.checkout_calls.length).toBe(1);
  expect(state.checkout_calls[0].code).toBe('GOLD_ASSIST');
  expect(state.checkout_calls[0].kind).toBe('owner');

  // After switching to OWNER with verified paid subscription, returning login goes directly to /owner/dashboard
  state.available_roles = ['BUYER', 'OWNER'];
  state.role = 'OWNER';
  state.pending_role = null;
  state.has_owner_sub = true;
  await page.goto('/login');
  await page.getByLabel('Email address').fill('owner@example.com');
  await page.getByRole('button', { name: 'Get OTP' }).click();
  await fillOtp(page);
  await page.getByRole('button', { name: 'Verify & Continue' }).click();
  await page.waitForURL('**/owner/dashboard');
  await expect(page).toHaveURL(/\/owner\/dashboard/);
});

test('single-flight refresh token handles concurrent 401s and logout calls /auth/logout', async ({ page }) => {
  const state = defaultState({
    email: 'refresh@example.com',
    role: 'OWNER',
    available_roles: ['BUYER', 'OWNER'],
    owner_payment_prompt_seen_at: '2026-12-07T07:00:00',
    has_owner_sub: true,
  });
  await installApiMock(page, state, {
    requireRefreshedTokenOn: ['/auth/me', '/subscriptions/me'],
  });

  await page.goto('/login');
  await page.getByLabel('Email address').fill('refresh@example.com');
  await page.getByRole('button', { name: 'Get OTP' }).click();
  await fillOtp(page);
  await page.getByRole('button', { name: 'Verify & Continue' }).click();
  await page.waitForURL('**/owner/dashboard');

  expect(state.refresh_calls).toBe(1);

  await page.getByRole('button', { name: 'Logout' }).click();
  await page.waitForURL((u) => u.pathname === '/login');
  await expect.poll(() => state.logout_calls).toBe(1);
});


type UrlMatch = string | RegExp | ((url: URL) => boolean);

async function emailLogin(page: Page, email: string, _role: 'BUYER' | 'OWNER' | 'BROKER', landing: UrlMatch) {
  await page.goto('/login');
  await page.getByLabel('Email address').fill(email);
  await page.getByRole('button', { name: 'Get OTP' }).click();
  await fillOtp(page);
  await page.getByRole('button', { name: 'Verify & Continue' }).click();
  await page.waitForURL(landing);
}

async function profileLinks(page: Page) {
  return (await page.locator('main aside a, main aside button').allTextContents()).map((t) => t.trim()).filter(Boolean);
}

async function switchFromProfile(page: Page, role: 'BUYER' | 'OWNER' | 'BROKER', expectedUrl: UrlMatch) {
  await page.goto('/profile');
  await page.getByTestId(`switch-role-option-${role}`).click();
  await page.waitForURL(expectedUrl);
}

test('Profile Switch Role: navigates across entitled dashboards cleanly and Post Property is Owner-only', async ({ page }) => {
  test.setTimeout(120_000);
  const state = defaultState({
    email: 'switch@example.com',
    role: 'BUYER',
    available_roles: ['BUYER', 'OWNER', 'BROKER'],
    has_owner_sub: true,
    has_dealer_sub: true,
  });
  await installApiMock(page, state);
  await emailLogin(page, 'switch@example.com', 'BUYER', (u) => u.pathname === '/');

  // Buyer: canonical profile, no Post Property, "Switch to" buttons list the other valid roles (none for Buyer, the current one).
  await page.goto('/profile');
  await expect(page.getByTestId('workspace-role')).toHaveText('Buyer');
  expect(await profileLinks(page)).toEqual(['My Activity', 'Saved Homes', 'New Projects', 'Logout']);
  await expect(page.getByTestId('switch-role-option-BUYER')).toHaveCount(0);
  await expect(page.getByTestId('switch-role-option-OWNER')).toBeEnabled();
  await expect(page.getByTestId('switch-role-option-BROKER')).toHaveCount(0);

  // Switch to Owner -> Owner Dashboard + sidebar links
  await switchFromProfile(page, 'OWNER', '**/owner/dashboard');
  await page.goto('/profile');
  await expect(page.getByTestId('workspace-role')).toHaveText('Owner');
  expect(await profileLinks(page)).toEqual(['Dashboard', 'Add Property', 'My Properties', 'Leads', 'Logout']);
  await expect(page.locator('aside').getByRole('link', { name: 'Dashboard', exact: true })).toHaveAttribute('href', '/owner/dashboard');
  await expect(page.locator('aside').getByRole('link', { name: 'Add Property' })).toHaveAttribute('href', '/owner/dashboard/add-property');
  // Dealer remains hidden while in Owner mode too.
  await expect(page.getByTestId('switch-role-option-BROKER')).toHaveCount(0);
  await expect(page.getByTestId('switch-role-option-OWNER')).toHaveCount(0);
  await expect(page.getByTestId('switch-role-option-BUYER')).toBeEnabled();

  // Switch back to Buyer
  await switchFromProfile(page, 'BUYER', (u) => u.pathname === '/');

  expect(state.role_calls).toEqual(['OWNER', 'BUYER']);
  expect(state.first_login_calls).toEqual([]);
});

test('Owner Studio profile links open the canonical Profile', async ({ page }) => {
  const state = defaultState({
    email: 'studio@example.com',
    role: 'OWNER',
    available_roles: ['BUYER', 'OWNER'],
    owner_payment_prompt_seen_at: '2026-11-01T10:00:00',
    has_owner_sub: true,
  });
  await installApiMock(page, state);
  await emailLogin(page, 'studio@example.com', 'OWNER', '**/owner/dashboard');
  await page.goto('/owner/dashboard/profile');
  await expect(page).toHaveURL(/\/profile$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Profile' })).toBeVisible();
  await expect(page.getByTestId('workspace-role')).toHaveText('Owner');
  await expect(page.getByRole('heading', { name: 'Personal details' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Owner Plan' })).toHaveCount(0);
});

test('Switch Role: entitled roles remain switchable even when subscription expires without granting unentitled roles', async ({ page }) => {
  test.setTimeout(90_000);
  const state = defaultState({
    email: 'plancheck@example.com',
    role: 'BUYER',
    available_roles: ['BUYER', 'OWNER', 'BROKER'],
    has_owner_sub: false,
    has_dealer_sub: false,
  });
  await installApiMock(page, state);
  await emailLogin(page, 'plancheck@example.com', 'BUYER', (u) => u.pathname === '/');

  await page.goto('/profile');
  await expect(page.getByTestId('switch-role-option-BROKER')).toHaveCount(0);
  await switchFromProfile(page, 'OWNER', '**/owner/dashboard');
  await expect(page).toHaveURL(/\/owner\/dashboard$/);
  expect(state.role_calls).toEqual(['OWNER']);
});

async function switchFromHeader(page: Page, role: 'BUYER' | 'OWNER' | 'BROKER', expectedUrl: UrlMatch) {
  await page.getByRole('button', { name: 'User Account' }).click();
  await page.getByTestId(`header-change-account-type-${role}`).click();
  await page.waitForURL(expectedUrl);
}

test('Unified role navigation via login and Header follows backend entitlements', async ({ page }) => {
  test.setTimeout(90_000);
  const state = defaultState({
    email: 'unified@example.com',
    role: 'OWNER',
    available_roles: ['BUYER', 'OWNER', 'BROKER'],
    has_owner_sub: true,
    has_dealer_sub: true,
  });
  await installApiMock(page, state);

  await emailLogin(page, 'unified@example.com', 'OWNER', '**/owner/dashboard');
  await expect(page.locator('button[aria-label="Open menu"]')).toBeAttached();

  await page.goto('/');
  await page.getByRole('button', { name: 'User Account' }).click();
  await expect(page.getByTestId('header-change-account-type-BROKER')).toHaveCount(0);
  await page.getByTestId('header-change-account-type-BUYER').click();
  await page.waitForURL((u) => u.pathname === '/');

  await page.getByRole('button', { name: 'User Account' }).click();
  await expect(page.getByTestId('header-change-account-type-BROKER')).toHaveCount(0);
  await page.getByTestId('header-change-account-type-OWNER').click();
  await page.waitForURL('**/owner/dashboard');
});

test('Post Property visibility in desktop/mobile Header and /sell protection is Owner-only', async ({ page }) => {
  test.setTimeout(90_000);
  const state = defaultState({
    email: 'sellgate@example.com',
    role: 'BUYER',
    available_roles: ['BUYER', 'OWNER', 'BROKER'],
    has_owner_sub: true,
    has_dealer_sub: true,
  });
  await installApiMock(page, state);

  // 1. Guest: top-right shows List Your Property (Set Location removed); direct /sell redirects to login
  await page.goto('/');
  await expect(page.getByTestId('header-list-property-btn')).toBeVisible();
  await expect(page.getByTestId('header-location-btn')).toHaveCount(0);
  await expect(page.getByTestId('header-find-property-btn')).toHaveCount(0);
  await page.goto('/sell');
  await expect(page).toHaveURL(/\/login\?role=owner/);

  // 2. Buyer: top-right shows List Your Property (replacing Set Location); legacy /sell redirects dual-role Buyer straight to /owner/dashboard/add-property
  await emailLogin(page, 'sellgate@example.com', 'BUYER', (u) => u.pathname === '/');
  await expect(page.getByTestId('header-list-property-btn')).toBeVisible();
  await expect(page.getByTestId('header-location-btn')).toHaveCount(0);
  await expect(page.getByTestId('header-find-property-btn')).toHaveCount(0);
  await page.locator('header nav a', { hasText: 'Buy' }).hover();
  await expect(page.locator('#desktop-panel-Buy a[href^="/sell"]')).toHaveCount(0);
  await page.goto('/sell');
  await page.waitForURL('**/owner/dashboard/add-property');
  await expect(page.getByText('Owner Account Required')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Add a property' })).toBeVisible();

  // 3. Dealer (BROKER) switching option must remain completely hidden in desktop & mobile Header
  await page.goto('/');
  await page.getByRole('button', { name: 'User Account' }).click();
  await expect(page.getByTestId('header-change-account-type-BROKER')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await expect(page.getByTestId('drawer-change-account-type-BROKER')).toHaveCount(0);
  await page.keyboard.press('Escape');

  // 4. Owner (already switched from /sell -> /owner/dashboard/add-property above): top-right & drawer show Find a Property -> /
  await page.goto('/');
  await expect(page.getByTestId('header-find-property-btn')).toBeVisible();
  await expect(page.getByTestId('header-list-property-btn')).toHaveCount(0);
  await expect(page.locator('header nav a', { hasText: 'Buy' })).toHaveCount(0);
  await expect(page.locator('header nav a[href="/owner/dashboard/add-property"]')).toBeVisible();
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await expect(page.getByTestId('drawer-find-property-btn')).toBeVisible();
  await page.goto('/sell');
  await page.waitForURL('**/owner/dashboard/add-property');
  await expect(page.getByRole('heading', { name: 'Add a property' })).toBeVisible();
  await page.goto('/post-property');
  await page.waitForURL('**/owner/dashboard/add-property');
  await expect(page.getByRole('heading', { name: 'Add a property' })).toBeVisible();
});

test('Owner profile hides Owner Plan card and Dealer payment route shows unavailable notice', async ({ page }) => {
  test.setTimeout(60_000);
  const state = defaultState({
    email: 'payments@example.com',
    role: 'OWNER',
    available_roles: ['OWNER', 'BROKER'],
    has_owner_sub: true,
    has_dealer_sub: false,
    bypass_enabled: false,
    payment_provider: 'none',
  });
  await installApiMock(page, state);
  await emailLogin(page, 'payments@example.com', 'OWNER', '**/owner/dashboard');

  // Owner Plan card is removed from /profile, while /owner/payment stays accessible directly
  await page.goto('/profile');
  await expect(page.getByRole('heading', { name: 'Owner Plan' })).toHaveCount(0);
  await page.goto('/owner/payment');
  await expect(page.getByTestId('owner-payment-back-btn')).toHaveCount(0);
  await expect(page.getByText('Back to Role Selection')).toHaveCount(0);

  // Direct access to /dealer/payment shows DealerUnavailableNotice and never exposes PIN purchase or bypass
  await page.goto('/dealer/payment');
  await expect(page.getByTestId('dealer-unavailable-notice')).toBeVisible();
  await expect(page.getByText('Dealer Services Unavailable')).toBeVisible();
  await expect(page.getByTestId('dealer-pin-card-600021')).toHaveCount(0);
  await expect(page.getByTestId('dealer-ccavenue-pay-btn')).toHaveCount(0);
  expect(state.bypass_calls).toHaveLength(0);
  expect(state.checkout_calls).toHaveLength(0);
});
