import { expect, test, type Page, type Route } from '@playwright/test';

const APP_ORIGIN = new URL(process.env.E2E_BASE_URL || 'http://localhost:3001').origin;

const json = (route: Route, status: number, body: unknown) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

async function seedOwnerSession(page: Page) {
  await page.addInitScript(() => {
    window.sessionStorage.setItem(
      'restamp_session',
      JSON.stringify({
        token: 'access-ccav-1',
        refreshToken: 'refresh-ccav-1',
        userId: 101,
        role: 'OWNER',
        displayName: 'CCAvenue Owner',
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
}

test('owner checkout submits encrypted CCAvenue form POST without exposing secrets', async ({ page }) => {
  await seedOwnerSession(page);

  let postedFields: Record<string, string> | null = null;
  await page.route('**/*', async (route) => {
    const req = route.request();
    const url = req.url();
    if (url.startsWith(APP_ORIGIN)) return route.continue();

    if (url.startsWith('https://test.ccavenue.com/')) {
      postedFields = Object.fromEntries(new URLSearchParams(req.postData() || ''));
      return route.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>CCAvenue Stub</body></html>' });
    }
    if (url.endsWith('/auth/me')) {
      return json(route, 200, {
        user_id: 101,
        role: 'OWNER',
        available_roles: ['BUYER', 'OWNER'],
        profile_completed: true,
        display_name: 'CCAvenue Owner',
        email: 'owner@example.com',
      });
    }
    if (url.includes('/subscriptions/plans')) {
      return json(route, 200, {
        items: [
          {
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
            features: ['3 property listings'],
            recommended: true,
            is_free: false,
            version: 1,
          },
        ],
      });
    }
    if (url.endsWith('/subscriptions/me')) {
      return json(route, 200, {
        current_role: 'OWNER',
        subscriptions: {
          OWNER: { subscription: null, usage: { listings_used: 0, listing_limit: null, listings_remaining: null } },
          BUYER: { subscription: null, usage: {} },
          BROKER: { subscription: null, usage: {} },
        },
      });
    }
    if (url.endsWith('/payments/config')) {
      return json(route, 200, { provider: 'none', razorpay_key_id: null, bypass_enabled: false, demo_mode: false });
    }
    if (url.endsWith('/users/me/role')) {
      return json(route, 200, { user_id: 101, role: 'OWNER' });
    }
    if (url.endsWith('/payments/cca-avenue/checkout')) {
      return json(route, 200, {
        payment_id: 42,
        provider: 'cca_avenue',
        transaction_url: 'https://test.ccavenue.com/transaction/transaction.do?command=initiateTransaction',
        access_code: 'AVTEST1234',
        enc_request: 'deadbeef00112233445566778899aabb',
        order_id: 'RS42_abcdef123456',
        amount_paise: 99900,
        currency: 'INR',
        plan: { kind: 'owner', code: 'OWNER_BASIC', name: 'Owner Basic', price_paise: 99900, duration_days: 90 },
      });
    }
    return route.abort();
  });

  await page.goto('/owner/payment');
  const btn = page.getByTestId('owner-ccavenue-pay-btn');
  await expect(btn).toBeVisible();
  await btn.click();

  await expect.poll(() => postedFields).not.toBeNull();
  expect(postedFields).toEqual({
    encRequest: 'deadbeef00112233445566778899aabb',
    access_code: 'AVTEST1234',
  });
});

test('CCAvenue result page handles success, refresh, expired ref fallback, pending, failed, and 404', async ({ page }) => {
  await seedOwnerSession(page);

  let mode: 'success' | 'failed' | 'pending_then_success' | 'expired_ref' | 'not_found' = 'success';
  let statusCalls = 0;

  await page.route('**/*', async (route) => {
    const req = route.request();
    const url = req.url();
    if (url.startsWith(APP_ORIGIN)) return route.continue();

    if (url.endsWith('/subscriptions/me')) {
      return json(route, 200, {
        current_role: 'OWNER',
        subscriptions: {
          OWNER: {
            subscription: {
              id: 55,
              plan: {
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
                features: [],
                recommended: true,
                is_free: false,
                version: 1,
              },
              status: 'ACTIVE',
              start_date: '2026-12-09T10:00:00',
              end_date: '2027-03-09T10:00:00',
              source: 'PAYMENT',
              payment_verified: true,
            },
            usage: { listings_used: 0, listing_limit: 3, listings_remaining: 3 },
          },
          BUYER: { subscription: null, usage: {} },
          BROKER: { subscription: null, usage: {} },
        },
      });
    }

    if (url.includes('/payments/cca-avenue/status')) {
      statusCalls += 1;
      const u = new URL(url);
      const ref = u.searchParams.get('ref');
      const oid = u.searchParams.get('order_id');

      if (mode === 'expired_ref' && ref) {
        return json(route, 400, { detail: 'Invalid payment reference' });
      }
      if (mode === 'not_found') {
        return json(route, 404, { detail: 'Not found' });
      }
      if (mode === 'failed') {
        return json(route, 200, {
          payment_id: 42,
          order_id: oid || 'RS42_abc',
          status: 'FAILED',
          activated: false,
          amount_paise: 99900,
          currency: 'INR',
          plan_code: 'OWNER_BASIC',
        });
      }
      if (mode === 'pending_then_success' && statusCalls === 1) {
        return json(route, 200, {
          payment_id: 42,
          order_id: oid || 'RS42_abc',
          status: 'INITIATED',
          activated: false,
          amount_paise: 99900,
          currency: 'INR',
          plan_code: 'OWNER_BASIC',
        });
      }
      return json(route, 200, {
        payment_id: 42,
        order_id: oid || 'RS42_abc',
        status: 'SUCCESS',
        activated: true,
        transaction_id: 'CCAV_TRK_1',
        amount_paise: 99900,
        currency: 'INR',
        plan_code: 'OWNER_BASIC',
      });
    }
    return route.abort();
  });

  // 1. Success + page refresh
  await page.goto('/payments/cca-avenue/result?ref=opaque_valid_ref');
  await expect(page.getByTestId('ccav-result-success')).toBeVisible();
  await expect(page.getByTestId('ccav-result-success')).toContainText('CCAV_TRK_1');
  await page.reload();
  await expect(page.getByTestId('ccav-result-success')).toBeVisible();

  // 2. Expired ref falls back to stored order_id
  mode = 'expired_ref';
  await page.evaluate(() => {
    window.sessionStorage.setItem(
      'restamp_ccav_pending',
      JSON.stringify({
        order_id: 'RS42_fallback',
        payment_id: 42,
        role: 'OWNER',
        kind: 'owner',
        plan_code: 'OWNER_BASIC',
        plan_name: 'Owner Basic',
        amount_paise: 99900,
        return_to: '/owner/dashboard/payments?activated=1',
      }),
    );
  });
  await page.goto('/payments/cca-avenue/result?ref=expired_ref_token');
  await expect(page.getByTestId('ccav-result-success')).toContainText('RS42_fallback');

  // 3. Pending -> automatic backoff re-check (no click) -> Success
  statusCalls = 0;
  mode = 'pending_then_success';
  await page.goto('/payments/cca-avenue/result?ref=opaque_pending');
  await expect(page.getByTestId('ccav-result-pending')).toBeVisible();
  await expect(page.getByTestId('ccav-result-pending-text')).toContainText('updates automatically');
  await expect(page.getByTestId('ccav-result-refresh-btn')).toBeDisabled();
  await expect(page.getByTestId('ccav-result-success')).toBeVisible({ timeout: 10_000 });
  expect(statusCalls).toBeGreaterThanOrEqual(2);

  // 4. Failed
  mode = 'failed';
  await page.goto('/payments/cca-avenue/result?ref=opaque_failed');
  await expect(page.getByTestId('ccav-result-failed')).toBeVisible();

  // 5. Cross-user / 404
  mode = 'not_found';
  await page.goto('/payments/cca-avenue/result?ref=other_user_ref');
  await expect(page.getByTestId('ccav-result-error')).toContainText('No matching payment record');
});
