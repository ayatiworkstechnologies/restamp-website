import { test, expect, type Page, type Route } from '@playwright/test';

/**
 * Admin Locations (PIN-group master) UI regression test. Backend is mocked;
 * verifies PIN Groups view keeps Area - PIN Code, District / Zone, Status and
 * Actions while hiding the Coordinates column and row action.
 */
const EMAIL = 's.roshan0202@gmail.com';
const TN = 23;
const KA = 11;

function requireTestAdminPassword(): string {
  const pwd = process.env.RESTAMP_TEST_ADMIN_PASSWORD?.trim();
  if (!pwd) {
    throw new Error('Missing RESTAMP_TEST_ADMIN_PASSWORD environment variable for mocked admin login tests.');
  }
  return pwd;
}

function json(route: Route, status: number, body: unknown) {
  return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
}

const DISTRICTS: Record<number, Array<Record<string, unknown>>> = {
  [TN]: [
    { id: 1, state_id: TN, state: 'Tamil Nadu', district: 'Chennai', district_key: 'chennai', selected: true, is_active: true,
      eligible_pins: 112, eligible_areas: 298, verified_localities: 298, pending_records: 0, rejected_records: 0, unpublished_records: 0 },
    { id: null, state_id: TN, state: 'Tamil Nadu', district: 'Coimbatore', district_key: 'coimbatore', selected: false, is_active: false,
      eligible_pins: 0, eligible_areas: 0, verified_localities: 0, pending_records: 2, rejected_records: 1, unpublished_records: 3 },
  ],
  [KA]: [
    { id: null, state_id: KA, state: 'Karnataka', district: 'Bengaluru Urban', district_key: 'bengaluruurban', selected: false, is_active: false,
      eligible_pins: 0, eligible_areas: 0, verified_localities: 0, pending_records: 0, rejected_records: 0, unpublished_records: 0 },
    { id: null, state_id: KA, state: 'Karnataka', district: 'Mysuru', district_key: 'mysuru', selected: false, is_active: false,
      eligible_pins: 0, eligible_areas: 0, verified_localities: 0, pending_records: 0, rejected_records: 0, unpublished_records: 0 },
  ],
};

async function installMocks(page: Page) {
  const calls = { save: [] as Array<Record<string, unknown>>, publish: 0, districtQueries: [] as string[] };
  await page.route(
    (url) => url.pathname.startsWith('/backend-api/') || url.pathname.startsWith('/admin/') || url.pathname.startsWith('/auth/'),
    async (route) => {
      const url = new URL(route.request().url());
      const path = url.pathname.replace(/^\/backend-api/, '');
      const method = route.request().method();
      if (path === '/admin/auth/login' && method === 'POST') {
        return json(route, 200, {
          access_token: 'admin-jwt-roshan', token_type: 'bearer', expires_in: 1800, user_id: 115355,
          admin_role: 'SUPER_ADMIN', role_label: 'Super Admin', permissions: ['locations.manage'],
        });
      }
      if (path === '/admin/me') {
        return json(route, 200, { user_id: 115355, display_name: 'Roshan Admin', admin_role: 'SUPER_ADMIN',
          role_label: 'Super Admin', permissions: ['locations.manage'] });
      }
      if (path === '/admin/dealer-coverage/states') {
        return json(route, 200, { items: [
          { state_id: KA, name: 'Karnataka', code: 'KA', selected: false, is_active: false, selected_districts: 0, active_districts: 0 },
          { state_id: TN, name: 'Tamil Nadu', code: 'TN', selected: true, is_active: true, selected_districts: 1, active_districts: 1 },
        ] });
      }
      if (path === '/admin/dealer-coverage/districts') {
        const ids = (url.searchParams.get('state_ids') || '').split(',').map(Number);
        calls.districtQueries.push(url.searchParams.get('state_ids') || '');
        const items = ids.flatMap((i) => DISTRICTS[i] || []);
        return json(route, 200, { items, total: items.length });
      }
      if (path === `/admin/dealer-coverage/states/${TN}/areas`) {
        return json(route, 200, { total: 3, items: [
          { id: 1, name: 'Anna Nagar', pincode: '600040', status: 'ELIGIBLE' },
          { id: 2, name: 'New Colony', pincode: '600041', status: 'PENDING' },
          { id: 3, name: 'Old Street', pincode: '600042', status: 'REJECTED' },
        ] });
      }
      const overview = {
        live_pin_count: 112, unpublished_changes: calls.save.length > calls.publish,
        states: [{ state_id: TN, state: 'Tamil Nadu', selected: true, is_active: true, districts: [
          { id: 1, district: 'Chennai', selected: true, is_active: true, live: true, eligible_pins: 112,
            pending_records: 0, published_at: null, deactivated_at: null }] }],
      };
      if (path === '/admin/dealer-coverage/selection' && method === 'PUT') {
        calls.save.push(JSON.parse(route.request().postData() || '{}'));
        return json(route, 200, overview);
      }
      if (path === '/admin/dealer-coverage/publish' && method === 'POST') {
        calls.publish += 1;
        return json(route, 200, overview);
      }
      if (path === '/admin/dealer-coverage') return json(route, 200, overview);
      if (path === '/admin/location-master/groups') {
        return json(route, 200, {
          items: [
            {
              id: 1,
              pincode: '600021',
              primary_name: 'Tondiarpet',
              district: 'Chennai',
              zone: 'North Chennai',
              locality_count: 5,
              localities: ['Tondiarpet'],
              display_name: 'Tondiarpet - 600021',
              verification_status: 'VERIFIED',
              is_active: true,
              latitude: 13.126,
              longitude: 80.289,
              coordinate_source: 'VERIFIED_ADMIN',
            },
          ],
          total: 1,
          version: 1,
          districts: ['Chennai'],
        });
      }
      if (path.startsWith('/admin/location-master')) {
        return json(route, 200, { items: [], total: 0, page: 1, page_size: 25, published_version: 1, version: 1,
          committed_version: 1, blocked_reason: null, pending_publications: 0, records: 0, groups: 1, storage_problem: null });
      }
      return json(route, 200, {});
    },
  );
  return calls;
}

test('Admin locations: restores AgentLocationsPanel PIN-group master and hides Coordinates UI', async ({ page }) => {
  test.setTimeout(90_000);
  const password = requireTestAdminPassword();
  await installMocks(page);
  await page.goto('/admin-login');
  await page.getByTestId('admin-login-email').fill(EMAIL);
  await page.getByTestId('admin-login-password').fill(password);
  await page.getByTestId('admin-login-submit').click();
  await page.waitForURL('**/admin-dashboard**');
  await page.goto('/admin-dashboard/locations');

  await expect(page.getByTestId('coverage-district-list')).toHaveCount(0);
  await expect(page.getByText(/Location Master|Agent Locations|PIN/i).first()).toBeVisible();
  await page.getByRole('button', { name: /PIN Groups/i }).click();
  await expect(page.locator('thead th', { hasText: 'Area – PIN Code' })).toBeVisible();
  await expect(page.locator('thead th', { hasText: 'District / Zone' })).toBeVisible();
  await expect(page.locator('thead th', { hasText: 'Status' })).toBeVisible();
  await expect(page.locator('thead th', { hasText: 'Actions' })).toBeVisible();
  await expect(page.locator('thead th', { hasText: 'Coordinates' })).toHaveCount(0);
  await expect(page.getByTestId('admin-edit-coords-600021')).toHaveCount(0);
});
