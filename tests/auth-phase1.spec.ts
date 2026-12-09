import { expect, test, type Page, type Route } from '@playwright/test';

// Runs on Playwright's bundled Chromium (the `chromium` project).
const APP_ORIGIN = new URL(process.env.E2E_BASE_URL || 'http://localhost:3001').origin;

type MockState = {
  email: string;
  phone: string | null;
  display_name: string;
  role: 'BUYER' | 'OWNER' | 'BROKER' | null;
  profile_completed: boolean;
  available_roles: ('BUYER' | 'OWNER' | 'BROKER')[];
  owner_payment_prompt_seen_at: string | null;
  dealer_payment_prompt_seen_at: string | null;
  has_owner_sub: boolean;
  has_dealer_sub: boolean;
  payment_provider?: 'none' | 'razorpay';
  bypass_enabled?: boolean;
  access_token: string;
  refresh_token: string;
  refresh_calls: number;
  logout_calls: number;
  first_login_calls: string[];
  role_calls: string[];
  bypass_calls: string[];
  otp_requests: number;
};

function defaultState(overrides: Partial<MockState> = {}): MockState {
  return {
    email: 'user@example.com',
    phone: '+919876543210',
    display_name: 'Asha Raman',
    role: 'BUYER',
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
        providers: ['email'],
        is_admin: false,
        profile_completed: state.profile_completed,
        available_roles: state.available_roles,
        capabilities: null,
        owner_payment_prompt_seen_at: state.owner_payment_prompt_seen_at,
        dealer_payment_prompt_seen_at: state.dealer_payment_prompt_seen_at,
      });
    }

    if (path === '/auth/complete-registration' && method === 'POST') {
      const body = req.postDataJSON() as {
        display_name: string;
        email?: string | null;
        phone: string;
        role: 'BUYER' | 'OWNER' | 'BROKER' | 'DEALER';
      };
      if (hooks?.onCompleteRegistration) {
        const handled = await hooks.onCompleteRegistration(route, body);
        if (handled) return;
      }
      const mappedRole = body.role === 'DEALER' ? 'BROKER' : body.role;
      state.display_name = body.display_name;
      state.phone = body.phone;
      state.email = body.email ?? state.email;
      state.role = mappedRole;
      state.profile_completed = true;
      state.available_roles = mappedRole === 'BUYER' ? ['BUYER'] : ['BUYER', mappedRole];
      return fulfillJson(route, 200, {
        id: 101,
        display_name: state.display_name,
        phone: state.phone,
        email: state.email,
        email_verified: true,
        role: state.role,
        providers: ['email'],
        is_admin: false,
        profile_completed: true,
        available_roles: state.available_roles,
        capabilities: null,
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
        razorpay_key_id: state.payment_provider === 'razorpay' ? 'rzp_test_123' : null,
        bypass_enabled: !!state.bypass_enabled,
        demo_mode: false,
      });
    }

    if (path === '/subscriptions/bypass' && method === 'POST') {
      const body = req.postDataJSON() as { plan_code?: string };
      state.bypass_calls.push(body.plan_code || '');
      if (state.bypass_enabled) {
        if (state.role === 'BROKER') state.has_dealer_sub = true;
        if (state.role === 'OWNER') state.has_owner_sub = true;
        return fulfillJson(route, 200, { ok: true, id: 901, status: 'ACTIVE' });
      }
      return fulfillJson(route, 403, { detail: 'Payment bypass disabled' });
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
  expect(state.role_calls).toEqual(['BUYER']);
  expect(state.first_login_calls).toEqual([]);
});

test('new user registration enforces +91 Indian mobile, handles 409 conflict, then shows RoleSelector (Dealer -> BROKER)', async ({ page }) => {
  const state = defaultState({
    email: 'newdealer@example.com',
    phone: null,
    display_name: 'newdealer@example.com',
    role: null,
    profile_completed: false,
    available_roles: ['BUYER'],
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
  await page.getByLabel('Email address').fill('newdealer@example.com');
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
  await page.getByLabel('Full name').fill('Karthik Subramanian');
  await page.getByLabel(/Mobile number/).fill('1234567890');
  await page.getByRole('radio', { name: 'Dealer' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByTestId('login-error')).toContainText('10-digit Indian mobile');

  // 409 PHONE_ALREADY_REGISTERED
  await page.getByLabel(/Mobile number/).fill('9876543211');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByTestId('login-error')).toContainText('already registered');

  // Retry succeeds -> RoleSelector
  await page.getByLabel(/Mobile number/).fill('9876543212');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByTestId('role-option-BUYER')).toBeVisible();
  await expect(page.getByTestId('role-option-BROKER')).toContainText('Dealer');

  await page.getByTestId('role-option-BROKER').click();
  await page.getByTestId('role-continue-btn').click();
  await page.waitForURL('**/dealer/payment');
  expect(state.role_calls).toContain('BROKER');
  expect(state.first_login_calls).toEqual(['BROKER']);
});

test('first-login Owner payment Back returns to RoleSelector without reset, Skip opens dashboard persistently', async ({ page }) => {
  const state = defaultState({
    email: 'owner@example.com',
    available_roles: ['BUYER', 'OWNER', 'BROKER'],
    owner_payment_prompt_seen_at: null,
    dealer_payment_prompt_seen_at: null,
  });
  await installApiMock(page, state);

  await page.goto('/login');
  await page.getByLabel('Email address').fill('owner@example.com');
  await page.getByRole('button', { name: 'Get OTP' }).click();
  await fillOtp(page);
  await page.getByRole('button', { name: 'Verify & Continue' }).click();

  await expect(page.getByTestId('role-option-OWNER')).toBeVisible();
  await page.getByTestId('role-option-OWNER').click();
  await page.getByTestId('role-continue-btn').click();
  await page.waitForURL('**/owner/payment');
  expect(state.first_login_calls).toEqual(['OWNER']);
  expect(state.owner_payment_prompt_seen_at).not.toBeNull();

  // /owner/payment must NOT have Back to Role Selection; Skip opens Owner Dashboard directly and persists across reloads.
  await expect(page.getByTestId('owner-payment-back-btn')).toHaveCount(0);
  await expect(page.getByText('Back to Role Selection')).toHaveCount(0);
  expect(state.first_login_calls).toEqual(['OWNER']);
  await page.getByTestId('owner-payment-skip-btn').click();
  await page.waitForURL('**/owner/dashboard');
  await expect(page.getByText('Owner Plan')).toBeVisible();
  expect(state.bypass_calls).toEqual([]);

  // Reload keeps Owner on dashboard even without an active subscription
  await page.reload();
  await expect(page).toHaveURL(/\/owner\/dashboard/);
  await expect(page.getByText('No active plan', { exact: true })).toBeVisible();

  // Independent Dealer tracking: switching to an unpaid Dealer via Profile > Switch Role shows /dealer/payment first
  await page.goto('/profile');
  await expect(page.getByText('owner@example.com').first()).toBeVisible();
  await page.getByTestId('switch-role-btn').click();
  await page.getByTestId('switch-role-option-BROKER').click();
  await page.waitForURL('**/dealer/payment');
  expect(state.first_login_calls).toEqual(['OWNER', 'BROKER']);

  // Skip opens Dealer Dashboard cleanly without 9840123456 demo seed
  await page.getByTestId('dealer-payment-skip-btn').click();
  await page.waitForURL('**/dealer/dashboard');
  await expect(page.getByText('No active locations yet.')).toBeVisible();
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
  await expect(page.getByTestId('role-option-OWNER')).toBeVisible();
  await page.getByTestId('role-option-OWNER').click();
  await page.getByTestId('role-continue-btn').click();
  await page.waitForURL('**/owner/dashboard');

  expect(state.refresh_calls).toBe(1);

  await page.getByRole('button', { name: 'Logout' }).click();
  await page.waitForURL((u) => u.pathname === '/login');
  await expect.poll(() => state.logout_calls).toBe(1);
});


type UrlMatch = string | RegExp | ((url: URL) => boolean);

async function emailLogin(page: Page, email: string, role: 'BUYER' | 'OWNER' | 'BROKER', landing: UrlMatch) {
  await page.goto('/login');
  await page.getByLabel('Email address').fill(email);
  await page.getByRole('button', { name: 'Get OTP' }).click();
  await fillOtp(page);
  await page.getByRole('button', { name: 'Verify & Continue' }).click();
  await page.getByTestId(`role-option-${role}`).click();
  await page.getByTestId('role-continue-btn').click();
  await page.waitForURL(landing);
}

async function profileLinks(page: Page) {
  return (await page.locator('aside a, aside button').allTextContents()).map((t) => t.trim()).filter(Boolean);
}

async function switchFromProfile(page: Page, role: 'BUYER' | 'OWNER' | 'BROKER', expectedUrl: UrlMatch) {
  await page.goto('/profile');
  await page.getByTestId('switch-role-btn').click();
  await expect(page.getByTestId('switch-role-dialog')).toBeVisible();
  await page.getByTestId(`switch-role-option-${role}`).click();
  await page.waitForURL(expectedUrl);
}

test('Profile Switch Role: backend plan decides dashboard vs plan page, first-login markers untouched, Post Property is Owner-only', async ({ page }) => {
  test.setTimeout(60_000); // six full role switches (each: role POST, /auth/me, plan check, navigation)
  const OWNER_SEEN = '2026-11-01T10:00:00';
  const DEALER_SEEN = '2026-11-02T10:00:00';
  const state = defaultState({
    email: 'switch@example.com',
    role: 'BUYER',
    available_roles: ['BUYER', 'OWNER', 'BROKER'],
    owner_payment_prompt_seen_at: OWNER_SEEN,
    dealer_payment_prompt_seen_at: DEALER_SEEN,
    has_owner_sub: false,
    has_dealer_sub: false,
  });
  await installApiMock(page, state);
  await emailLogin(page, 'switch@example.com', 'BUYER', (u) => u.pathname === '/');

  // Buyer: canonical profile, no Post Property, popup lists backend roles with Buyer as current (not selectable).
  await page.goto('/profile');
  await expect(page.getByTestId('workspace-role')).toHaveText('Buyer');
  expect(await profileLinks(page)).toEqual(['My Activity', 'Saved Homes', 'New Projects', 'Logout']);
  await page.getByTestId('switch-role-btn').click();
  await expect(page.getByTestId('switch-role-dialog')).toBeVisible();
  await expect(page.getByTestId('switch-role-option-BUYER')).toBeDisabled();
  await expect(page.getByTestId('switch-role-option-BUYER')).toContainText('Current');
  await expect(page.getByTestId('switch-role-option-OWNER')).toBeEnabled();
  await expect(page.getByTestId('switch-role-option-BROKER')).toBeEnabled();
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByTestId('switch-role-dialog')).toHaveCount(0);

  // Owner without an active plan -> Owner plan purchase page.
  await switchFromProfile(page, 'OWNER', '**/owner/payment');

  // Owner with an active backend plan: sidebar shows exact Owner Console items (no Buyer links).
  state.has_owner_sub = true;
  await page.goto('/profile');
  await expect(page.getByTestId('workspace-role')).toHaveText('Owner');
  expect(await profileLinks(page)).toEqual(['Dashboard', 'Add Property', 'My Properties', 'Leads', 'Logout']);
  // Profile sidebar (the Owner header carries its own Dashboard/Add Property links too).
  await expect(page.locator('aside').getByRole('link', { name: 'Dashboard', exact: true })).toHaveAttribute('href', '/owner/dashboard');
  await expect(page.locator('aside').getByRole('link', { name: 'Add Property' })).toHaveAttribute('href', '/owner/dashboard/add-property');

  // Dealer without an active plan -> Dealer plan purchase page.
  await switchFromProfile(page, 'BROKER', '**/dealer/payment');

  // Dealer profile: no Post Property. Owner (paid) -> Owner Dashboard.
  await page.goto('/profile');
  await expect(page.getByTestId('workspace-role')).toHaveText('Dealer');
  expect(await profileLinks(page)).toEqual(['My Hub', 'My Ads', 'Leads', 'Plan & Payments', 'Logout']);
  await switchFromProfile(page, 'OWNER', '**/owner/dashboard');

  // Dealer with an active backend plan -> Dealer Dashboard; Buyer -> Buyer Home.
  state.has_dealer_sub = true;
  await switchFromProfile(page, 'BROKER', '**/dealer/dashboard');
  await switchFromProfile(page, 'BUYER', (u) => u.pathname === '/');

  expect(state.role_calls).toEqual(['BUYER', 'OWNER', 'BROKER', 'OWNER', 'BROKER', 'BUYER']);
  // Switching never wrote or reset first-login tracking.
  expect(state.first_login_calls).toEqual([]);
  expect(state.owner_payment_prompt_seen_at).toBe(OWNER_SEEN);
  expect(state.dealer_payment_prompt_seen_at).toBe(DEALER_SEEN);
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

test('Switch Role: plan status alone decides the destination; first-login timestamp is recorded once and never grants access', async ({ page }) => {
  test.setTimeout(90_000);
  const state = defaultState({
    email: 'plancheck@example.com',
    role: 'BUYER',
    available_roles: ['BUYER', 'OWNER', 'BROKER'],
    owner_payment_prompt_seen_at: null,
    dealer_payment_prompt_seen_at: null,
    has_owner_sub: true,
    has_dealer_sub: true,
  });
  await installApiMock(page, state);
  await emailLogin(page, 'plancheck@example.com', 'BUYER', (u) => u.pathname === '/');

  // Active plan + no first-login timestamp -> dashboard, and the dashboard guard
  // keeps the user there (no first-time payment prompt, no timestamp written).
  await switchFromProfile(page, 'OWNER', '**/owner/dashboard');
  await expect(page.locator('button[aria-label="Open menu"]')).toBeAttached();
  await expect(page).toHaveURL(/\/owner\/dashboard$/);
  await switchFromProfile(page, 'BROKER', '**/dealer/dashboard');
  await expect(page.locator('button[aria-label="Open navigation menu"]')).toBeAttached();
  await expect(page).toHaveURL(/\/dealer\/dashboard$/);
  expect(state.first_login_calls).toEqual([]);
  expect(state.owner_payment_prompt_seen_at).toBeNull();
  expect(state.dealer_payment_prompt_seen_at).toBeNull();

  // Plans lapse. The first switch that actually shows a plan page records the
  // timestamp once; later switches re-check the plan and still land on the plan
  // page although the timestamp now exists, and never rewrite it.
  state.has_owner_sub = false;
  state.has_dealer_sub = false;
  await switchFromProfile(page, 'OWNER', '**/owner/payment');
  expect(state.first_login_calls).toEqual(['OWNER']);
  const ownerSeen = state.owner_payment_prompt_seen_at;
  expect(ownerSeen).not.toBeNull();
  await switchFromProfile(page, 'BROKER', '**/dealer/payment');
  expect(state.first_login_calls).toEqual(['OWNER', 'BROKER']);
  const dealerSeen = state.dealer_payment_prompt_seen_at;
  expect(dealerSeen).not.toBeNull();

  await switchFromProfile(page, 'OWNER', '**/owner/payment');
  await switchFromProfile(page, 'BROKER', '**/dealer/payment');
  expect(state.first_login_calls).toEqual(['OWNER', 'BROKER']);
  expect(state.owner_payment_prompt_seen_at).toBe(ownerSeen);
  expect(state.dealer_payment_prompt_seen_at).toBe(dealerSeen);

  // Plan renewed -> dashboard again, timestamps untouched.
  state.has_owner_sub = true;
  await switchFromProfile(page, 'OWNER', '**/owner/dashboard');
  await expect(page.locator('button[aria-label="Open menu"]')).toBeAttached();
  await expect(page).toHaveURL(/\/owner\/dashboard$/);

  expect(state.role_calls).toEqual(['BUYER', 'OWNER', 'BROKER', 'OWNER', 'BROKER', 'OWNER', 'BROKER', 'OWNER']);
  expect(state.first_login_calls).toEqual(['OWNER', 'BROKER']);
  expect(state.owner_payment_prompt_seen_at).toBe(ownerSeen);
  expect(state.dealer_payment_prompt_seen_at).toBe(dealerSeen);
});

async function switchFromHeader(page: Page, role: 'BUYER' | 'OWNER' | 'BROKER', expectedUrl: UrlMatch) {
  await page.getByRole('button', { name: 'User Account' }).click();
  await page.getByTestId(`header-switch-role-${role}`).click();
  await page.waitForURL(expectedUrl);
}

test('Unified role navigation via login and Header follows backend plan status', async ({ page }) => {
  test.setTimeout(90_000);
  const state = defaultState({
    email: 'unified@example.com',
    role: 'BUYER',
    available_roles: ['BUYER', 'OWNER', 'BROKER'],
    owner_payment_prompt_seen_at: null,
    dealer_payment_prompt_seen_at: null,
    has_owner_sub: true,
    has_dealer_sub: true,
  });
  await installApiMock(page, state);

  // Active Owner via login (even with null first-login timestamp) -> Owner Dashboard
  await emailLogin(page, 'unified@example.com', 'OWNER', '**/owner/dashboard');
  await expect(page.locator('button[aria-label="Open menu"]')).toBeAttached();
  expect(state.first_login_calls).toEqual([]);

  // Buyer via Header -> Buyer Home
  await page.goto('/');
  await switchFromHeader(page, 'BUYER', (u) => u.pathname === '/');

  // Active Dealer via Header (even with null first-login timestamp) -> Dealer Dashboard
  await switchFromHeader(page, 'BROKER', '**/dealer/dashboard');
  await expect(page.locator('button[aria-label="Open navigation menu"]')).toBeAttached();
  expect(state.first_login_calls).toEqual([]);

  // Unpaid Owner & Dealer via Header and login
  state.has_owner_sub = false;
  state.has_dealer_sub = false;
  await page.goto('/');
  await switchFromHeader(page, 'BUYER', (u) => u.pathname === '/');
  await switchFromHeader(page, 'OWNER', '**/owner/payment');
  expect(state.first_login_calls).toEqual(['OWNER']);

  // Second login as unpaid Dealer -> Dealer Payment
  await emailLogin(page, 'unified@example.com', 'BROKER', '**/dealer/payment');
  expect(state.first_login_calls).toEqual(['OWNER', 'BROKER']);

  // Switching via Header back to Buyer -> Buyer Home
  await page.goto('/');
  await switchFromHeader(page, 'BUYER', (u) => u.pathname === '/');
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

  // 1. Guest: no List Your Property in Header or mobile drawer; direct /sell redirects to login
  await page.goto('/');
  await expect(page.getByTestId('header-list-property-btn')).toHaveCount(0);
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await expect(page.getByTestId('drawer-list-property-btn')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.goto('/sell');
  await expect(page).toHaveURL(/\/login\?role=owner/);

  // 2. Buyer: no List Your Property in header, Buy mega-menu, or mobile drawer; direct /sell blocked
  await emailLogin(page, 'sellgate@example.com', 'BUYER', (u) => u.pathname === '/');
  await expect(page.getByTestId('header-list-property-btn')).toHaveCount(0);
  await page.locator('header nav a', { hasText: 'Buy' }).hover();
  await expect(page.locator('header a[href^="/sell"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await expect(page.getByTestId('drawer-list-property-btn')).toHaveCount(0);
  await page.goto('/sell');
  await expect(page.getByTestId('sell-owner-only-guard')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Complete your property listing' })).toHaveCount(0);

  // 3. Dealer (BROKER): no List Your Property anywhere in Header; direct /sell blocked
  await page.goto('/');
  await switchFromHeader(page, 'BROKER', '**/dealer/dashboard');
  await page.goto('/');
  await expect(page.getByTestId('header-list-property-btn')).toHaveCount(0);
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await expect(page.getByTestId('drawer-list-property-btn')).toHaveCount(0);
  await page.goto('/sell');
  await expect(page.getByTestId('sell-owner-only-guard')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Complete your property listing' })).toHaveCount(0);

  // 4. Owner: List Your Property visible in desktop header & mobile drawer; /sell loads Property Studio.
  // The Owner header shows Owner workspace links instead of the Buy/Rent/Resale mega-menus.
  await page.goto('/');
  await switchFromHeader(page, 'OWNER', '**/owner/dashboard');
  await page.goto('/');
  await expect(page.getByTestId('header-list-property-btn')).toBeVisible();
  await expect(page.locator('header nav a', { hasText: 'Buy' })).toHaveCount(0);
  await expect(page.locator('header nav a[href="/owner/dashboard/add-property"]')).toBeVisible();
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await expect(page.getByTestId('drawer-list-property-btn')).toBeVisible();
  await page.goto('/sell');
  await expect(page.getByRole('heading', { name: 'Complete your property listing' })).toBeVisible();
});

test('Owner profile hides Owner Plan card and Dealer payment removes fake gateway forms & verifies backend', async ({ page }) => {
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

  // Switch to unpaid Dealer -> /dealer/payment
  await switchFromProfile(page, 'BROKER', '**/dealer/payment');
  await expect(page.getByRole('button', { name: 'UPI / QR' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Card' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Net Banking' })).toHaveCount(0);
  await expect(page.getByTestId('dealer-payment-unavailable')).toBeVisible();

  // Unavailable gateway disables payment submission and never hits bypass
  await expect(page.getByTestId('dealer-pin-card-600021')).toBeVisible();
  await page.getByTestId('dealer-pin-card-600021').click();
  await expect(page.getByTestId('dealer-payment-submit-btn')).toBeDisabled();
  await expect(page).toHaveURL(/\/dealer\/payment/);
  expect(state.bypass_calls).toHaveLength(0);

  // Razorpay configured UI copy renders cleanly without fake card/UPI inputs
  state.payment_provider = 'razorpay';
  await page.reload();
  await expect(page.getByText('Razorpay Secure Checkout')).toBeVisible();
  await expect(page.getByTestId('dealer-payment-submit-btn')).toContainText('Proceed to Pay');

  // Backend-confirmed activation when bypass is enabled -> calls /subscriptions/bypass/dealer-pins once & shows success
  state.payment_provider = 'none';
  state.bypass_enabled = true;
  await page.reload();
  await page.getByTestId('dealer-pin-card-600021').click();
  await page.getByTestId('dealer-payment-submit-btn').click();
  await expect(page.getByTestId('dealer-payment-success')).toBeVisible();
  await page.getByTestId('dealer-success-dashboard-btn').click();
  await page.waitForURL('**/dealer/dashboard');
  expect(state.bypass_calls).toHaveLength(1);
});
