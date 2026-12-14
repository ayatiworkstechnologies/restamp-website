import { expect, test, type Page, type Route } from '@playwright/test';

const APP_ORIGIN = new URL(process.env.E2E_BASE_URL || 'http://localhost:3001').origin;

const json = (route: Route, status: number, body: unknown) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

async function seedSession(
  page: Page,
  {
    role,
    availableRoles,
  }: {
    role: 'BUYER' | 'OWNER' | 'BROKER';
    availableRoles: Array<'BUYER' | 'OWNER' | 'BROKER'>;
  },
) {
  await page.addInitScript(
    ({ r, avail }) => {
      window.sessionStorage.setItem(
        'restamp_session',
        JSON.stringify({
          token: 'access-cross-role-1',
          refreshToken: 'refresh-cross-role-1',
          userId: 101,
          role: r,
          displayName: 'Cross Role User',
          email: 'user@example.com',
          phone: null,
          profileCompleted: true,
          availableRoles: avail,
          ownerPaymentPromptSeenAt: null,
          dealerPaymentPromptSeenAt: null,
          isAdmin: false,
          expiresAt: Date.now() + 30 * 60_000,
        }),
      );
    },
    { r: role, avail: availableRoles },
  );
}

async function mockBackendSession(page: Page, role: 'BUYER' | 'OWNER' | 'BROKER') {
  const origin = new URL(process.env.E2E_BASE_URL || 'http://localhost:3001').origin;
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (url.includes('/backend-api/') || url.startsWith('http://localhost:8000') || url.startsWith('https://api.restamp.in')) {
      if (url.endsWith('/auth/me')) {
        return json(route, 200, { id: 101, role, profile_completed: true });
      }
      if (url.includes('/subscriptions/plans?role=OWNER')) {
        return json(route, 200, {
          items: [
            {
              id: 7,
              code: 'OWNER_BASIC',
              name: 'Owner Basic',
              description: null,
              role: 'OWNER',
              price_paise: 99900,
              mrp_paise: 149900,
              duration_days: 90,
              billing_cycle: 'ONE_TIME',
              listing_limit: 3,
              lead_limit: null,
              location_limit: null,
              features: ['3 property listings', 'Relationship manager'],
              recommended: true,
              is_free: false,
              version: 1,
            },
          ],
        });
      }
      if (url.includes('/subscriptions/plans')) {
        return json(route, 200, {
          items: [
            {
              id: 1,
              code: 'BUYER_FREE',
              name: 'Buyer Free',
              description: '3 leads',
              role: 'BUYER',
              price_paise: 0,
              duration_days: null,
              billing_cycle: 'FREE',
              listing_limit: null,
              lead_limit: 3,
              location_limit: null,
              features: ['Contact property owners directly'],
              recommended: false,
              is_free: true,
              version: 1,
            },
          ],
        });
      }
      if (url.includes('/broker/pricing')) {
        return json(route, 200, {
          currency: 'INR',
          items: [
            { duration_days: 30, price_per_pin_paise: 20000, is_active: true, version: 1 },
            { duration_days: 60, price_per_pin_paise: 30000, is_active: true, version: 1 },
          ],
        });
      }
      return json(route, 200, {});
    }
    if (url.startsWith(origin) || url.startsWith('http://localhost:')) return route.continue();
    return json(route, 200, {});
  });
}

test('Owner on /pricing enters Dealer payment directly without role-switch redirect', async ({ page }) => {
  await seedSession(page, { role: 'OWNER', availableRoles: ['BUYER', 'OWNER'] });
  await mockBackendSession(page, 'OWNER');
  await page.goto('/pricing');
  await page.getByRole('button', { name: /^Dealer plans/i }).click();
  const cta = page.getByRole('link', { name: /Get started/i }).first();
  await expect(cta).toHaveAttribute('href', '/dealer/payment');
});

test('Dealer on /pricing enters Owner payment directly without role-switch redirect', async ({ page }) => {
  await seedSession(page, { role: 'BROKER', availableRoles: ['BUYER', 'BROKER'] });
  await mockBackendSession(page, 'BROKER');
  await page.goto('/pricing');
  await page.getByRole('button', { name: /^Owner plans/i }).click();
  const cta = page.getByRole('link', { name: /Get started/i }).first();
  await expect(cta).toHaveAttribute('href', '/owner/payment');
});

test('Buyer on /pricing enters Owner and Dealer payment directly without role-switch redirect', async ({ page }) => {
  await seedSession(page, { role: 'BUYER', availableRoles: ['BUYER'] });
  await mockBackendSession(page, 'BUYER');
  await page.goto('/pricing');

  await page.getByRole('button', { name: /^Owner plans/i }).click();
  await expect(page.getByRole('link', { name: /Get started/i }).first()).toHaveAttribute('href', '/owner/payment');

  await page.getByRole('button', { name: /^Dealer plans/i }).click();
  await expect(page.getByRole('link', { name: /Get started/i }).first()).toHaveAttribute('href', '/dealer/payment');
});

test('Owner visiting /plans loads Buyer plans cleanly without calling /buyer/plan', async ({ page }) => {
  await seedSession(page, { role: 'OWNER', availableRoles: ['BUYER', 'OWNER'] });
  let buyerPlanStatusCalled = false;

  await page.route('**/*', async (route) => {
    const url = route.request().url();
    if (url.startsWith(APP_ORIGIN)) return route.continue();
    if (url.includes('/buyer/plan')) {
      buyerPlanStatusCalled = true;
      return json(route, 403, { detail: 'BUYER role required' });
    }
    if (url.includes('/subscriptions/plans?role=BUYER')) {
      return json(route, 200, {
        items: [
          {
            code: 'RESTAMP_BUYER_PLUS',
            name: 'RESTAMP PLUS',
            price_paise: 149900,
            duration_days: 30,
            lead_limit: 10,
            description: '10 owner contacts',
            is_free: false,
          },
        ],
      });
    }
    if (url.endsWith('/payments/config')) {
      return json(route, 200, { enabled: true, bypass_enabled: false, cca_avenue_enabled: true });
    }
    return json(route, 200, {});
  });

  await page.goto('/plans');
  await expect(page.getByText('RESTAMP PLUS')).toBeVisible();
  expect(buyerPlanStatusCalled).toBe(false);
});

for (const tc of [
  {
    name: 'Dealer PIN SUCCESS routes Continue to /dealer/dashboard',
    planCode: 'RESTAMP_AGENT_PIN_30',
    expectedHref: '/dealer/dashboard',
    activeRole: 'OWNER' as const,
  },
  {
    name: 'Owner SUCCESS routes Continue to /owner/dashboard',
    planCode: 'RESTAMP_OWNER_SUPER',
    expectedHref: '/owner/dashboard',
    activeRole: 'BUYER' as const,
  },
  {
    name: 'Buyer SUCCESS routes Continue to /',
    planCode: 'RESTAMP_BUYER_PLUS',
    expectedHref: '/',
    activeRole: 'OWNER' as const,
  },
]) {
  test(tc.name, async ({ page }) => {
    await seedSession(page, { role: tc.activeRole, availableRoles: ['BUYER', 'OWNER', 'BROKER'] });

    await page.route('**/*', async (route) => {
      const url = route.request().url();
      if (url.startsWith(APP_ORIGIN)) return route.continue();
      if (url.includes('/payments/cca-avenue/status')) {
        return json(route, 200, {
          payment_id: 55,
          order_id: 'RS55_TEST',
          status: 'SUCCESS',
          activated: true,
          transaction_id: 'CCAV_TRK_55',
          amount_paise: 20000,
          currency: 'INR',
          plan_code: tc.planCode,
        });
      }
      return json(route, 200, { has_plan: true });
    });

    await page.goto('/payments/cca-avenue/result?ref=opaque_ref_55');
    const card = page.getByTestId('ccav-result-success');
    await expect(card).toBeVisible();
    await expect(card.getByRole('link', { name: /Continue/i })).toHaveAttribute('href', tc.expectedHref);
  });
}

test('FAILED and INITIATED results never link to purchased role dashboard', async ({ page }) => {
  await seedSession(page, { role: 'OWNER', availableRoles: ['BUYER', 'OWNER'] });

  await page.route('**/*', async (route) => {
    const url = route.request().url();
    if (url.startsWith(APP_ORIGIN)) return route.continue();
    if (url.includes('order_id=ORD_FAIL')) {
      return json(route, 200, {
        payment_id: 56,
        order_id: 'ORD_FAIL',
        status: 'FAILED',
        activated: false,
        amount_paise: 20000,
        currency: 'INR',
        plan_code: 'RESTAMP_AGENT_PIN_30',
      });
    }
    if (url.includes('order_id=ORD_PENDING')) {
      return json(route, 200, {
        payment_id: 57,
        order_id: 'ORD_PENDING',
        status: 'INITIATED',
        activated: false,
        amount_paise: 99900,
        currency: 'INR',
        plan_code: 'RESTAMP_OWNER_SUPER',
      });
    }
    return json(route, 200, {});
  });

  await page.goto('/payments/cca-avenue/result?order_id=ORD_FAIL');
  const failedCard = page.getByTestId('ccav-result-failed');
  await expect(failedCard).toBeVisible();
  await expect(failedCard.getByRole('link', { name: /Try Again/i })).toHaveAttribute('href', '/dealer/payment');
  await expect(failedCard.locator('a[href="/dealer/dashboard"]')).toHaveCount(0);

  await page.goto('/payments/cca-avenue/result?order_id=ORD_PENDING');
  const pendingCard = page.getByTestId('ccav-result-pending');
  await expect(pendingCard).toBeVisible();
  await expect(pendingCard.locator('a[href="/owner/dashboard"]')).toHaveCount(0);
});
