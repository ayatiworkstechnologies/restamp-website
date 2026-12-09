import { test, expect, type Page, type Route } from '@playwright/test';

const AUTHORIZED_EMAIL = 's.roshan0202@gmail.com';

function requireTestAdminPassword(): string {
  const pwd = process.env.RESTAMP_TEST_ADMIN_PASSWORD?.trim();
  if (!pwd) {
    throw new Error('Missing RESTAMP_TEST_ADMIN_PASSWORD environment variable for mocked admin login tests.');
  }
  return pwd;
}

function fulfillJson(route: Route, status: number, body: unknown) {
  return route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
}

async function installAdminMocks(page: Page, validPassword: string) {
  const loginCalls: Array<{ email?: string; password?: string }> = [];
  await page.route(
    (url) =>
      url.pathname.startsWith('/backend-api/') ||
      url.pathname.startsWith('/admin/') ||
      url.pathname.startsWith('/auth/'),
    async (route) => {
      const reqUrl = new URL(route.request().url());
      const path = reqUrl.pathname.replace(/^\/backend-api/, '');
      const method = route.request().method();

      if (path === '/admin/auth/login' && method === 'POST') {
        const body = JSON.parse(route.request().postData() || '{}') as {
          email?: string;
          username?: string;
          password?: string;
        };
        const ident = (body.email || body.username || '').trim().toLowerCase();
        loginCalls.push({ email: ident, password: body.password });
        if (ident !== AUTHORIZED_EMAIL) {
          return fulfillJson(route, 403, { detail: 'This email is not authorized for admin access.' });
        }
        if (body.password !== validPassword) {
          return fulfillJson(route, 401, { detail: 'Invalid admin credentials' });
        }
        return fulfillJson(route, 200, {
          access_token: 'admin-jwt-roshan',
          token_type: 'bearer',
          expires_in: 1800,
          user_id: 115355,
          admin_role: 'SUPER_ADMIN',
          role_label: 'Super Admin',
          permissions: ['listings.review', 'users.manage', 'locations.manage'],
        });
      }

      if (path === '/admin/me' && method === 'GET') {
        const auth = route.request().headers()['authorization'] || '';
        if (auth !== 'Bearer admin-jwt-roshan') {
          return fulfillJson(route, 403, { detail: 'Forbidden' });
        }
        return fulfillJson(route, 200, {
          user_id: 115355,
          display_name: 'Roshan Admin',
          admin_role: 'SUPER_ADMIN',
          role_label: 'Super Admin',
          permissions: ['listings.review', 'users.manage', 'locations.manage'],
        });
      }

      if (path === '/admin/dashboard' || path === '/admin/analytics') {
        return fulfillJson(route, 200, {
          total_users: 10,
          total_listings: 5,
          pending_listings: 1,
          verified_listings: 4,
        });
      }

      if (path === '/admin/listings') {
        return fulfillJson(route, 200, { items: [], page: 1, page_size: 20, total: 0 });
      }

      return fulfillJson(route, 200, {});
    },
  );
  return { loginCalls };
}

test('Admin login uses email + password (no phone/OTP), enforces s.roshan0202@gmail.com, supports show/hide & logout', async ({ page }) => {
  test.setTimeout(60_000);
  const validPassword = requireTestAdminPassword();
  const { loginCalls } = await installAdminMocks(page, validPassword);

  await page.goto('/admin-login');
  await expect(page.getByTestId('admin-login-email')).toBeVisible();
  await expect(page.getByTestId('admin-login-password')).toBeVisible();
  await expect(page.getByTestId('admin-login-submit')).toBeVisible();
  await expect(page.getByPlaceholder(/mobile/i)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Get Security OTP/i })).toHaveCount(0);

  // Show/hide password toggle
  await expect(page.getByTestId('admin-login-password')).toHaveAttribute('type', 'password');
  await page.getByTestId('admin-login-toggle-password').click();
  await expect(page.getByTestId('admin-login-password')).toHaveAttribute('type', 'text');
  await page.getByTestId('admin-login-toggle-password').click();
  await expect(page.getByTestId('admin-login-password')).toHaveAttribute('type', 'password');

  // 1. Unauthorized email is rejected without navigating
  await page.getByTestId('admin-login-email').fill('other.user@gmail.com');
  await page.getByTestId('admin-login-password').fill(validPassword);
  await page.getByTestId('admin-login-submit').click();
  await expect(page.getByTestId('admin-login-error')).toContainText('not authorized');
  expect(page.url()).toContain('/admin-login');

  // 2. Authorized email + wrong password is rejected
  await page.getByTestId('admin-login-email').fill(AUTHORIZED_EMAIL);
  await page.getByTestId('admin-login-password').fill('WrongPassword!1');
  await page.getByTestId('admin-login-submit').click();
  await expect(page.getByTestId('admin-login-error')).toContainText('Invalid email or password');
  expect(page.url()).toContain('/admin-login');

  // 3. Authorized email (with whitespace/uppercase) + correct password succeeds
  await page.getByTestId('admin-login-email').fill('  S.Roshan0202@GMAIL.COM  ');
  await page.getByTestId('admin-login-password').fill(validPassword);
  await page.getByTestId('admin-login-submit').click();
  await page.waitForURL('**/admin-dashboard**');
  expect(loginCalls.some((c) => c.email === AUTHORIZED_EMAIL)).toBe(true);

  // 4. Logout clears session and returns to /admin-login
  await page.getByRole('button', { name: /Sign Out|Logout/i }).first().click();
  await page.waitForURL('**/admin-login**');
  const sessionVal = await page.evaluate(() => sessionStorage.getItem('restamp_session'));
  expect(sessionVal).toBeNull();
});

test('Tampering with localStorage or non-admin token does not grant Admin dashboard access', async ({ page }) => {
  test.setTimeout(60_000);
  const validPassword = requireTestAdminPassword();
  await installAdminMocks(page, validPassword);

  await page.addInitScript(() => {
    localStorage.setItem('restamp_profile', JSON.stringify({ name: 'Fake', role: 'admin' }));
    sessionStorage.setItem(
      'restamp_session',
      JSON.stringify({
        token: 'normal-buyer-jwt',
        userId: 42,
        role: 'BUYER',
        isAdmin: true,
        expiresAt: Date.now() + 3600_000,
      }),
    );
  });

  await page.goto('/admin');
  await page.waitForURL('**/admin-login**');
  await expect(page.getByTestId('admin-login-email')).toBeVisible();
});
