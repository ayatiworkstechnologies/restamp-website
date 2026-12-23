import { expect, test, type Page, type Route } from '@playwright/test';

const APP_ORIGIN = new URL(process.env.E2E_BASE_URL || 'http://localhost:3001').origin;

function fulfillJson(route: Route, status: number, body: unknown) {
  return route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
}

interface OwnerTestApiState {
  role: 'BUYER' | 'OWNER' | 'BROKER';
  createdPayloads: Record<string, unknown>[];
  updatedPayloads: { id: number; body: Record<string, unknown> }[];
  uploadedPhotos: { listingId: number; category: string; clientUploadId: string }[];
  completedListingIds: number[];
  submittedListingIds: number[];
  savedDrafts: Record<string, unknown>[];
  draftDeleted: boolean;
  existingListings: Record<string, unknown>[];
}

function defaultApiState(overrides: Partial<OwnerTestApiState> = {}): OwnerTestApiState {
  return {
    role: 'OWNER',
    createdPayloads: [],
    updatedPayloads: [],
    uploadedPhotos: [],
    completedListingIds: [],
    submittedListingIds: [],
    savedDrafts: [],
    draftDeleted: false,
    existingListings: [],
    ...overrides,
  };
}

const TAMIL_NADU_DISTRICTS = [
  'Ariyalur', 'Chengalpattu', 'Chennai', 'Coimbatore', 'Cuddalore', 'Dharmapuri', 'Dindigul', 'Erode',
  'Kallakurichi', 'Kanchipuram', 'Kanyakumari', 'Karur', 'Krishnagiri', 'Madurai', 'Mayiladuthurai',
  'Nagapattinam', 'Namakkal', 'Nilgiris', 'Perambalur', 'Pudukkottai', 'Ramanathapuram', 'Ranipet',
  'Salem', 'Sivaganga', 'Tenkasi', 'Thanjavur', 'Theni', 'Thoothukudi', 'Tiruchirappalli', 'Tirunelveli',
  'Tirupathur', 'Tiruppur', 'Tiruvallur', 'Tiruvannamalai', 'Tiruvarur', 'Vellore', 'Viluppuram', 'Virudhunagar',
];
const DISTRICTS_BY_STATE: Record<string, string[]> = {
  'tamil nadu': TAMIL_NADU_DISTRICTS,
  maharashtra: ['Mumbai Suburban', 'Mumbai City', 'Pune'],
};

async function installOwnerApiMock(page: Page, state: OwnerTestApiState) {
  await page.route(
    (url) => url.pathname.startsWith('/backend-api/') || url.origin !== APP_ORIGIN,
    async (route) => {
      const req = route.request();
      const headers = req.headers();
      if (req.isNavigationRequest() || headers['rsc']) {
        return route.continue();
      }
      const url = new URL(req.url());
      const path = url.pathname.replace(/^\/backend-api/, '');
      const method = req.method();

      if (path === '/auth/email/otp/request' && method === 'POST') {
        return fulfillJson(route, 200, { message: 'Verification code sent.', expires_in_seconds: 600 });
      }
      if (path === '/auth/email/otp/verify' && method === 'POST') {
        return fulfillJson(route, 200, {
          access_token: 'owner-access-1',
          refresh_token: 'owner-refresh-1',
          token_type: 'bearer',
          expires_in: 1800,
          user_id: 201,
          role: state.role,
          profile_completed: true,
          available_roles: ['BUYER', 'OWNER', 'BROKER'],
          owner_payment_prompt_seen_at: '2026-12-01T10:00:00',
          dealer_payment_prompt_seen_at: '2026-12-01T10:00:00',
        });
      }
      if (path === '/auth/me' && method === 'GET') {
        return fulfillJson(route, 200, {
          id: 201,
          display_name: 'Karthik Owner',
          phone: '+919840123456',
          email: 'owner.e2e@example.com',
          email_verified: true,
          role: state.role,
          providers: ['email'],
          is_admin: false,
          profile_completed: true,
          available_roles: ['BUYER', 'OWNER', 'BROKER'],
          capabilities: null,
          owner_payment_prompt_seen_at: '2026-12-01T10:00:00',
          dealer_payment_prompt_seen_at: '2026-12-01T10:00:00',
        });
      }
      if (path === '/users/me/role' && method === 'POST') {
        const body = req.postDataJSON() as { role: 'BUYER' | 'OWNER' | 'BROKER' };
        state.role = body.role;
        return fulfillJson(route, 200, { user_id: 201, role: body.role });
      }
      if (path === '/subscriptions/me' && method === 'GET') {
        return fulfillJson(route, 200, {
          current_role: state.role,
          subscriptions: {
            BUYER: { subscription: null, usage: {} },
            OWNER: {
              subscription: {
                id: 12,
                plan: { code: 'GOLD', name: 'Gold Plan', role: 'OWNER', listing_limit: 5, duration_days: 60, features: [] },
                status: 'ACTIVE',
                start_date: '2026-12-01T00:00:00',
                end_date: '2027-02-01T00:00:00',
              },
              usage: { listings_remaining: 4 },
            },
            BROKER: {
              subscription: {
                id: 13,
                plan: { code: 'DEALER_PRO', name: 'Dealer Pro', role: 'BROKER', listing_limit: 20, duration_days: 60, features: [] },
                status: 'ACTIVE',
                start_date: '2026-12-01T00:00:00',
                end_date: '2027-02-01T00:00:00',
              },
              usage: {},
            },
          },
        });
      }
      if (path === '/subscriptions/plans' && method === 'GET') {
        return fulfillJson(route, 200, {
          items: [
            {
              id: 1,
              code: 'GOLD',
              name: 'Gold Owner Plan',
              description: 'List up to 5 properties',
              role: 'OWNER',
              price_paise: 149900,
              duration_days: 60,
              billing_cycle: 'ONE_TIME',
              listing_limit: 5,
              features: ['5 active listings'],
              recommended: true,
              is_free: false,
            },
          ],
        });
      }
      if (path === '/payments/config') {
        return fulfillJson(route, 200, { provider: 'none', razorpay_key_id: null, bypass_enabled: true });
      }

      if (path === '/locations/states' && method === 'GET') {
        return fulfillJson(route, 200, {
          items: [
            { id: 1, name: 'Tamil Nadu', code: 'TN' },
            { id: 2, name: 'Maharashtra', code: 'MH' },
            { id: 3, name: 'Karnataka', code: 'KA' },
          ],
        });
      }
      if (path === '/owner/places/districts' && method === 'GET') {
        // Real backend contract (PlaceDistrictOptionOut): the district is `name`,
        // context is `secondary_text` / `full_text`; the backend filters by state + query.
        const st = (url.searchParams.get('state') || '').trim();
        const q = (url.searchParams.get('q') || '').trim().toLowerCase();
        const names = DISTRICTS_BY_STATE[st.toLowerCase()] || [];
        return fulfillJson(route, 200, {
          items: names
            .filter((n) => n.toLowerCase().includes(q))
            .map((n) => ({
              place_id: `dist-${n.toLowerCase().replace(/\s+/g, '-')}`,
              name: n,
              state: st,
              secondary_text: `${st}, India`,
              full_text: `${n}, ${st}, India`,
              types: ['administrative_area_level_3', 'political'],
            })),
        });
      }
      if (path === '/owner/places/autocomplete' && method === 'GET') {
        return fulfillJson(route, 200, {
          items: [
            {
              place_id: 'place-andheri-west',
              primary_text: 'Andheri West',
              secondary_text: 'Mumbai, Maharashtra, India',
              description: 'Andheri West, Mumbai, Maharashtra, India',
            },
          ],
        });
      }
      if (path.startsWith('/owner/places/dist-') && method === 'GET') {
        const id = path.slice('/owner/places/'.length);
        const all = Object.entries(DISTRICTS_BY_STATE).flatMap(([, names]) => names);
        const name = all.find((n) => `dist-${n.toLowerCase().replace(/\s+/g, '-')}` === id) || '';
        const isTn = TAMIL_NADU_DISTRICTS.includes(name);
        const mumbai = name === 'Mumbai Suburban';
        return fulfillJson(route, 200, {
          latitude: mumbai ? 19.1136 : 11.0168,
          longitude: mumbai ? 72.8697 : 76.9558,
          google_place_id: id,
          formatted_address: `${name}, ${isTn ? 'Tamil Nadu' : 'Maharashtra'}, India`,
          locality: null,
          sub_locality: null,
          city: mumbai ? 'Mumbai' : name,
          district: name,
          state: isTn ? 'Tamil Nadu' : 'Maharashtra',
          state_code: isTn ? 'TN' : 'MH',
          postal_code: null,
        });
      }
      if (path === '/owner/places/place-andheri-west' && method === 'GET') {
        return fulfillJson(route, 200, {
          latitude: 19.1364,
          longitude: 72.8296,
          google_place_id: 'place-andheri-west',
          formatted_address: 'Andheri West, Mumbai, Maharashtra 400053, India',
          establishment_name: 'Oberoi Springs',
          locality: 'Andheri West',
          sub_locality: 'Lokhandwala',
          city: 'Mumbai',
          district: 'Mumbai Suburban',
          state: 'Maharashtra',
          state_code: 'MH',
          postal_code: '400053',
        });
      }

      if (path === '/owner/drafts' && method === 'GET') {
        return fulfillJson(route, 200, { items: state.savedDrafts, total: state.savedDrafts.length });
      }
      if (path === '/owner/drafts' && method === 'POST') {
        const body = req.postDataJSON() as Record<string, unknown>;
        const draft = {
          id: 55,
          transaction_type: body.transaction_type,
          title: body.title,
          current_step: body.current_step,
          form_data: body.form_data,
          created_at: '2026-12-08T00:00:00Z',
          updated_at: '2026-12-08T00:00:00Z',
        };
        state.savedDrafts = [draft];
        return fulfillJson(route, 201, draft);
      }
      if (path.startsWith('/owner/drafts/') && method === 'PUT') {
        const body = req.postDataJSON() as Record<string, unknown>;
        const draft = {
          id: 55,
          transaction_type: body.transaction_type,
          title: body.title,
          current_step: body.current_step,
          form_data: body.form_data,
          created_at: '2026-12-08T00:00:00Z',
          updated_at: '2026-12-08T00:00:00Z',
        };
        state.savedDrafts = [draft];
        return fulfillJson(route, 200, draft);
      }
      if (path.startsWith('/owner/drafts/') && method === 'DELETE') {
        state.savedDrafts = [];
        state.draftDeleted = true;
        return route.fulfill({ status: 204 });
      }

      if (path === '/owner/listings' && method === 'GET') {
        return fulfillJson(route, 200, {
          items: state.existingListings,
          page: 1,
          page_size: 100,
          total: state.existingListings.length,
        });
      }
      if (path === '/owner/listings' && method === 'POST') {
        const body = req.postDataJSON() as Record<string, unknown>;
        state.createdPayloads.push(body);
        return fulfillJson(route, 201, {
          listing_id: 901,
          title: body.title || 'Property',
          transaction_type: body.transaction_type || 'RENT',
          property_type: body.property_type || 'APARTMENT',
          price_paise: Number(body.price_rupees || 0) * 100,
          price_period: body.price_period || 'MONTHLY',
          price_display: '₹35,000',
          construction_status: body.construction_status || null,
          verification_status: 'PENDING',
          listing_status: 'AVAILABLE',
          description: body.description || null,
          locality: body.locality || '',
          city: body.city || '',
          pincode: body.pincode || '',
          address_line: null,
          bedrooms: body.bedrooms ?? null,
          bathrooms: body.bathrooms ?? null,
          area_value: body.area_value ?? null,
          area_unit: body.area_unit || 'sqft',
          cover_image_url: null,
        });
      }

      const detailMatch = path.match(/^\/owner\/listings\/(\d+)$/);
      if (detailMatch && method === 'GET') {
        const id = Number(detailMatch[1]);
        const found = state.existingListings.find((x) => x.listing_id === id);
        return fulfillJson(route, found ? 200 : 404, found || { detail: 'Not found' });
      }
      if (detailMatch && method === 'PATCH') {
        const id = Number(detailMatch[1]);
        const body = req.postDataJSON() as Record<string, unknown>;
        state.updatedPayloads.push({ id, body });
        return fulfillJson(route, 200, {
          ...(state.existingListings.find((x) => x.listing_id === id) || {}),
          listing_id: id,
          title: body.title || 'Updated Property',
        });
      }

      const photoMatch = path.match(/^\/owner\/listings\/(\d+)\/photos$/);
      if (photoMatch && method === 'POST') {
        const listingId = Number(photoMatch[1]);
        const raw = req.postDataBuffer()?.toString('utf8') || '';
        const catMatch = raw.match(/name="category"\r\n\r\n([^\r\n]+)/);
        const keyMatch = raw.match(/name="client_upload_id"\r\n\r\n([^\r\n]+)/);
        state.uploadedPhotos.push({
          listingId,
          category: catMatch?.[1] || 'Living Room',
          clientUploadId: keyMatch?.[1] || '',
        });
        return fulfillJson(route, 201, {
          id: 700 + state.uploadedPhotos.length,
          url: 'https://cdn.example.com/photo1.png',
          category: catMatch?.[1] || 'Living Room',
          order_index: state.uploadedPhotos.length - 1,
          is_cover: state.uploadedPhotos.length === 1,
        });
      }

      const completeMatch = path.match(/^\/owner\/listings\/(\d+)\/photos\/complete$/);
      if (completeMatch && method === 'POST') {
        const id = Number(completeMatch[1]);
        state.completedListingIds.push(id);
        return fulfillJson(route, 200, {
          listing_id: id,
          title: 'Sea Breeze 2 BHK',
          transaction_type: 'RENT',
          property_type: 'APARTMENT',
          price_paise: 3500000,
          price_period: 'MONTHLY',
          price_display: '₹35,000',
          verification_status: 'PENDING',
          listing_status: 'AVAILABLE',
          locality: 'Andheri West',
          city: 'Mumbai',
          pincode: '400053',
          cover_image_url: 'https://cdn.example.com/photo1.png',
        });
      }

      const submitMatch = path.match(/^\/owner\/listings\/(\d+)\/submit$/);
      if (submitMatch && method === 'POST') {
        const id = Number(submitMatch[1]);
        state.submittedListingIds.push(id);
        return fulfillJson(route, 200, {
          listing_id: id,
          title: 'Resubmitted Property',
          transaction_type: 'RENT',
          property_type: 'APARTMENT',
          price_paise: 3500000,
          price_period: 'MONTHLY',
          price_display: '₹35,000',
          verification_status: 'PENDING',
          listing_status: 'AVAILABLE',
          locality: 'Andheri West',
          city: 'Mumbai',
          pincode: '400053',
          cover_image_url: 'https://cdn.example.com/photo1.png',
        });
      }

      if (path === '/notifications/unread-count') {
        return fulfillJson(route, 200, { count: 0 });
      }
      if (path === '/payments/history' || path === '/owner/leads' || path === '/owner/enquiries' || path === '/owner/visits' || path === '/locations/public') {
        return fulfillJson(route, 200, {
          items: [],
          counts: { all: 0, new: 0, contacted: 0, closed: 0, visit: 0 },
          page: 1,
          page_size: 20,
          total: 0,
        });
      }

      return fulfillJson(route, 200, {});
    },
  );
}

async function loginAsOwner(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Email address').fill('owner.e2e@example.com');
  await page.getByRole('button', { name: 'Get OTP' }).click();
  await expect(page.getByRole('heading', { name: 'Verify OTP' })).toBeVisible();
  const box1 = page.getByLabel('OTP digit 1');
  await box1.focus();
  await box1.evaluate((el) => {
    const dt = new DataTransfer();
    dt.setData('text/plain', '123456');
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  await page.getByRole('button', { name: 'Verify & Continue' }).click();
  await page.waitForURL('**/owner/dashboard');
}

// 1x1 tiny PNG for photo upload verification
const TINY_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

test('Owner Profile, Header dropdown, and Owner Payment match exact Phase 2-5 specifications while Buyer/Dealer stay unchanged', async ({ page }) => {
  test.setTimeout(60_000);
  const state = defaultApiState({ role: 'OWNER' });
  await installOwnerApiMock(page, state);
  await loginAsOwner(page);

  // Owner Profile sidebar exact links, NO Owner Plan card, and Owner routes work with 0 console errors
  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  // Verify /favicon.ico returns HTTP 200 (no conflicting public/page file error)
  const favRes = await page.request.get('/favicon.ico');
  expect(favRes.status()).toBe(200);

  // Owner top nav links are visible on other <Header /> routes (e.g. /owner/payment, /contact),
  // and Owner Studio routes (/owner/dashboard/*) keep their own layout unchanged.
  for (const headerRoute of ['/owner/payment', '/contact']) {
    await page.goto(headerRoute);
    await expect(page.locator('header').getByTestId('owner-header-link')).toHaveCount(6);
  }
  for (const studioRoute of [
    '/owner/dashboard',
    '/owner/dashboard/properties',
    '/owner/dashboard/add-property',
    '/owner/dashboard/leads',
    '/owner/dashboard/payments',
  ]) {
    await page.goto(studioRoute);
    await expect(page.getByRole('link', { name: 'My Properties' }).first()).toBeVisible({ timeout: 15_000 });
  }

  // Header top-right Profile Dropdown & Profile sidebar for OWNER:
  // On /profile, the 6 Owner top nav links are hidden because the left-side menu already has them.
  await page.goto('/profile');
  await expect(page.getByTestId('workspace-role')).toHaveText('Owner');
  await expect(page.locator('header').getByTestId('owner-header-link')).toHaveCount(0);
  // Logo always links to public homepage (/); Owner top-right shows Find a Property; Owner Dashboard link is inside the account menu.
  await expect(page.locator('header a.header-logo')).toHaveAttribute('href', '/');
  await expect(page.getByTestId('header-find-property-btn')).toBeVisible();
  await expect(page.getByTestId('header-list-property-btn')).toHaveCount(0);
  await expect(page.locator('header').getByRole('button', { name: /^Notifications/ })).toBeVisible();
  await expect(page.locator('header').getByRole('button', { name: 'User Account' })).toBeVisible();
  await page.locator('header').getByRole('button', { name: 'User Account' }).click();
  await expect(page.locator('[data-testid="user-dropdown-links"] a[href="/owner/dashboard"]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('header').getByRole('button', { name: 'Open navigation' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Owner Plan' })).toHaveCount(0);
  const ownerSidebar = (await page.locator('main aside a, main aside button').allTextContents())
    .map((t) => t.trim())
    .filter(Boolean);
  expect(ownerSidebar).toEqual(['Dashboard', 'Add Property', 'My Properties', 'Leads', 'Logout']);

  await page.getByRole('button', { name: 'User Account' }).click();
  const dropdown = page.getByTestId('user-dropdown-links');
  await expect(dropdown.getByRole('link', { name: 'My Profile' })).toHaveAttribute('href', '/profile');
  await expect(dropdown.getByRole('link', { name: 'Owner Dashboard' })).toHaveAttribute('href', '/owner/dashboard');
  await expect(dropdown.getByRole('link', { name: 'Add Property' })).toHaveAttribute('href', '/owner/dashboard/add-property');
  await expect(dropdown.getByRole('link', { name: 'My Properties' })).toHaveAttribute('href', '/owner/dashboard/properties');
  await expect(dropdown.getByRole('link', { name: 'Leads' })).toHaveAttribute('href', '/owner/dashboard/leads');
  await expect(page.locator('header').getByRole('button', { name: 'Sign Out' })).toBeVisible();
  await expect(dropdown.getByRole('link', { name: 'Saved Homes' })).toHaveCount(0);
  await expect(dropdown.getByRole('link', { name: 'My Activity' })).toHaveCount(0);

  // Close User Account dropdown before clicking Switch Role on /profile
  await page.keyboard.press('Escape');
  // Switch to BUYER via Profile -> Buyer sidebar & dropdown remain unchanged
  await page.getByTestId('switch-role-option-BUYER').click();
  await page.waitForURL((u) => u.pathname === '/');
  await page.goto('/profile');
  await expect(page.getByTestId('workspace-role')).toHaveText('Buyer');
  const sidebarNavLinks = (await page.locator('main aside a, main aside button').allTextContents())
    .map((t) => t.trim())
    .filter(Boolean);
  expect(sidebarNavLinks).toEqual(['My Activity', 'Saved Homes', 'New Projects', 'Logout']);
  await page.getByRole('button', { name: 'User Account' }).click();
  await expect(dropdown.getByRole('link', { name: 'Saved Homes' })).toBeVisible();
  await expect(dropdown.getByRole('link', { name: 'My Activity' })).toBeVisible();
  expect(consoleErrors).toEqual([]);
});

test('Add Property replicates exact 7 mobile steps, validations, RERA, location coordinates, photos & submission', async ({ page }) => {
  test.setTimeout(90_000);
  const state = defaultApiState({ role: 'OWNER' });
  await installOwnerApiMock(page, state);
  await loginAsOwner(page);

  await page.goto('/owner/dashboard/add-property');
  await expect(page.getByTestId('post-property-wizard')).toBeVisible();

  // Verify 7 steps exist verbatim
  const expectedLabels = ['1\nBasic', '2\nLocation', '3\nDetails', '4\nPricing', '5\nPhotos', '6\nAmenities', '7\nReview'];
  for (let s = 1; s <= 7; s++) {
    await expect(page.getByTestId(`wizard-step-tab-${s}`)).toBeVisible();
    expect((await page.getByTestId(`wizard-step-tab-${s}`).innerText()).replace(/\s+/g, '\n')).toBe(expectedLabels[s - 1]);
  }

  // Step 1 validation & conditional behavior
  await expect(page.getByTestId('wizard-step-title')).toHaveText('Add Property');
  await page.getByTestId('wizard-next-btn').click();
  await expect(page.getByTestId('wizard-step-1').getByText('Please select a property type')).toBeVisible();

  // Commercial hides BHK; Plot hides BHK too; Apartment restores BHK
  await page.getByTestId('category-Commercial').click();
  await expect(page.getByTestId('bhk-2 BHK')).toHaveCount(0);
  await page.getByTestId('category-Residential').click();
  await page.getByTestId('property-type-Plot').click();
  await expect(page.getByTestId('bhk-2 BHK')).toHaveCount(0);
  await page.getByTestId('property-type-Apartment').click();
  await expect(page.getByTestId('bhk-2 BHK')).toBeVisible();

  await page.getByTestId('posted-as-owner').click();
  await page.getByTestId('bhk-2 BHK').click();
  await page.getByTestId('contact-phone-input').fill('9840123456');
  await page.getByTestId('contact-email-input').fill('owner@example.com');
  await page.getByTestId('wizard-next-btn').click();

  // Step 2: Location cascade + Map Pin coordinates required
  await expect(page.getByTestId('wizard-step-title')).toHaveText('Property Location');
  // Multi-word state typing keeps whitespace cleanly; district is editable and restricted to chosen state
  await page.getByTestId('location-state-input').fill('Tamil Nadu');
  await expect(page.getByTestId('location-state-input')).toHaveValue('Tamil Nadu');
  await expect(page.getByText('Suggestions are restricted to Tamil Nadu.')).toBeVisible();

  await page.getByTestId('location-state-input').fill('Mahar');
  await page.getByRole('button', { name: /Maharashtra/ }).first().click();
  await expect(page.getByTestId('location-state-input')).toHaveValue('Maharashtra');
  await page.getByTestId('location-district-input').fill('Mumbai');
  await page.getByRole('button', { name: /Mumbai Suburban/ }).first().click();
  await page.getByTestId('location-locality-input').fill('Andheri West');
  await page.getByTestId('location-pincode-input').fill('400053');

  // Cannot advance without pinning map coordinates
  await page.getByTestId('wizard-next-btn').click();
  await expect(page.getByTestId('map-location-error')).toContainText("Please set the property's exact location on the map before publishing.");

  // Open LocationPickerModal & confirm suggested place with coordinates
  await page.getByTestId('open-location-picker-btn').click();
  await expect(page.getByTestId('location-picker-modal')).toBeVisible();
  await page.getByTestId('location-picker-search-input').fill('Andheri');
  await page.getByTestId('place-suggestion-place-andheri-west').click();
  await expect(page.getByTestId('confirm-location-btn')).toBeEnabled();
  await page.getByTestId('confirm-location-btn').click();
  await page.getByTestId('wizard-next-btn').click();

  // Step 3: Details + RERA + Floor validation
  await expect(page.getByTestId('wizard-step-title')).toHaveText('Property Details');
  await page.getByTestId('property-name-input').fill('Sea Breeze 2 BHK');
  await page.getByTestId('carpet-area-input').fill('980');
  await page.getByTestId('total-floors-input').fill('10');
  await page.getByTestId('floor-on-input').fill('12'); // invalid > 10
  await page.getByTestId('wizard-next-btn').click();
  await expect(page.getByTestId('wizard-step-3').getByText('Property floor cannot exceed total floors')).toBeVisible();
  await page.getByTestId('floor-on-input').fill('5');

  // RERA Yes -> empty blocked -> valid passes
  await page.getByTestId('rera-option-Yes').click();
  await page.getByTestId('wizard-next-btn').click();
  await expect(page.getByTestId('wizard-step-3').getByText('Enter the RERA registration number.')).toBeVisible();
  await page.getByTestId('rera-number-input').fill('TN/29/Building/0007/2017');
  await page.getByTestId('wizard-next-btn').click();

  // Step 4: Pricing & Terms (Rent & Deposit + Resale toggle check)
  await expect(page.getByTestId('wizard-step-title')).toHaveText('Rent & Deposit');
  await page.getByTestId('price-input').fill('35000');
  await page.getByTestId('security-deposit-input').fill('150000');
  await page.getByTestId('available-from-Immediately').click();
  await page.getByRole('button', { name: 'Family', exact: true }).click();
  await page.getByTestId('wizard-next-btn').click();

  // Step 5: Photos & Details
  await expect(page.getByTestId('wizard-step-title')).toHaveText('Photos & Details');
  await page.getByTestId('add-photo-btn').click();
  await expect(page.getByTestId('photo-category-modal')).toBeVisible();
  await page.getByTestId('photo-category-Kitchen').click();
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByTestId('select-photos-proceed-btn').click(),
  ]);
  await chooser.setFiles({
    name: 'kitchen.png',
    mimeType: 'image/png',
    buffer: TINY_PNG_BUFFER,
  });
  await expect(page.getByTestId('photo-card-0')).toBeVisible();
  await page.getByTestId('description-input').fill('Spacious sunlit 2 BHK near Andheri West metro.');
  await page.getByTestId('wizard-next-btn').click();

  // Step 6: Amenities & Expandable Features
  await expect(page.getByTestId('wizard-step-title')).toHaveText('Amenities');
  await page.getByRole('button', { name: 'Freehold' }).click();
  await page.getByRole('button', { name: '+ View More Features' }).click();
  await page.getByRole('button', { name: 'Gated Community' }).click();
  await page.getByRole('button', { name: 'Lift' }).click();
  await page.getByTestId('wizard-next-btn').click();

  // Step 7: Review & Publish
  await expect(page.getByTestId('wizard-step-title')).toHaveText('Review Property');
  await page.getByTestId('wizard-publish-btn').click();
  await expect(page.getByTestId('add-property-success')).toBeVisible();
  await expect(page.getByText('Listing Submitted')).toBeVisible();

  // Verify exact backend payloads & sequence
  expect(state.createdPayloads).toHaveLength(1);
  const created = state.createdPayloads[0];
  expect(created.posted_as).toBe('OWNER');
  expect(created.state).toBe('Maharashtra');
  expect(created.district).toBe('Mumbai Suburban');
  expect(created.latitude).toBe(19.1364);
  expect(created.longitude).toBe(72.8296);
  expect(created.has_rera).toBe(true);
  expect(created.rera_number).toBe('TN/29/BUILDING/0007/2017');
  expect(created.photos_expected).toBe(1);
  expect(state.uploadedPhotos).toHaveLength(1);
  expect(state.uploadedPhotos[0].category).toBe('Kitchen');
  expect(state.completedListingIds).toEqual([901]);
});

test('My Properties provides Edit & Resubmit flow for rejected listings via Add Property Edit Mode', async ({ page }) => {
  const state = defaultApiState({
    role: 'OWNER',
    existingListings: [
      {
        listing_id: 777,
        title: 'Sunrise Heights',
        transaction_type: 'RESALE',
        property_type: 'APARTMENT',
        property_subtype: 'Apartment',
        price_paise: 950000000,
        price_period: 'TOTAL',
        price_display: '₹95 Lakhs',
        construction_status: 'READY_TO_MOVE',
        verification_status: 'REJECTED',
        listing_status: 'AVAILABLE',
        removed: false,
        description: 'Well-maintained resale 3 BHK flat with covered parking.',
        locality: 'Adyar',
        city: 'Chennai',
        district: 'Chennai',
        state: 'Tamil Nadu',
        state_code: 'TN',
        pincode: '600020',
        address_line: 'Adyar, Chennai',
        latitude: 13.0012,
        longitude: 80.2565,
        bedrooms: 3,
        bathrooms: 2,
        balconies: 1,
        area_value: 1450,
        area_unit: 'sqft',
        total_floors: 6,
        floor_on: 'G',
        is_duplex: false,
        furnishing: 'SEMI_FURNISHED',
        ownership_type: 'FREEHOLD',
        power_backup: 'PARTIAL',
        contact_phone: '9840123456',
        has_rera: false,
        amenities: ['Lift'],
        property_features: [],
        other_rooms: [],
        cover_image_url: 'https://cdn.example.com/existing.jpg',
        photos: [
          {
            id: 301,
            url: 'https://cdn.example.com/existing.jpg',
            category: 'Living Room',
            order_index: 0,
            is_cover: true,
          },
        ],
      },
    ],
  });

  await installOwnerApiMock(page, state);
  await loginAsOwner(page);

  await page.goto('/owner/dashboard/properties');
  await expect(page.getByTestId('edit-property-777')).toContainText('Edit & Resubmit');
  await page.getByTestId('edit-property-777').click();

  await page.waitForURL('**/owner/dashboard/add-property?edit=777&step=5');
  await expect(page.getByTestId('wizard-step-title')).toHaveText('Photos & Details');
  // Verify uppercase backend enums hydrated onto Step 3 & Step 6 chips cleanly
  await page.getByTestId('wizard-step-tab-3').click();
  await expect(page.getByTestId('floor-on-input')).toHaveValue('G');
  await expect(page.getByRole('button', { name: 'Semi-Furnished' })).toHaveClass(/border-\[#087ed9\]/);
  await page.getByTestId('wizard-step-tab-6').click();
  await expect(page.getByRole('button', { name: 'Freehold' })).toHaveClass(/border-\[#087ed9\]/);
  await expect(page.getByRole('button', { name: 'Partial' })).toHaveClass(/border-\[#087ed9\]/);

  await page.getByTestId('wizard-step-tab-7').click();
  await expect(page.getByTestId('wizard-publish-btn')).toContainText('Save & Resubmit');
  await page.getByTestId('wizard-publish-btn').click();

  await expect(page.getByText('Listing Resubmitted for Review')).toBeVisible();
  expect(state.updatedPayloads).toHaveLength(1);
  expect(state.updatedPayloads[0].id).toBe(777);
  expect(state.updatedPayloads[0].body.photos).toBeTruthy();
  expect(state.updatedPayloads[0].body.floor_on).toBe('G');
  expect(state.submittedListingIds).toEqual([777]);
});

test('Add Property Save Draft saves to backend and Resume Draft restores progress across reload', async ({ page }) => {
  const state = defaultApiState({ role: 'OWNER' });
  await installOwnerApiMock(page, state);
  await loginAsOwner(page);

  await page.goto('/owner/dashboard/add-property');
  await page.getByTestId('posted-as-mediator').click();
  await page.getByTestId('looking-to-Resale').click();
  await page.getByTestId('property-type-Apartment').click();
  await page.getByTestId('bhk-3 BHK').click();
  await page.getByTestId('contact-phone-input').fill('9840123456');
  await page.getByTestId('wizard-next-btn').click();

  await expect(page.getByTestId('wizard-step-title')).toHaveText('Property Location');
  await page.getByTestId('location-state-input').fill('Tamil Nadu');
  await page.getByTestId('save-draft-btn').click();
  await expect(page.getByTestId('save-draft-btn')).toContainText('Saved');
  expect(state.savedDrafts).toHaveLength(1);
  expect((state.savedDrafts[0] as { form_data?: { postedAs?: string } }).form_data?.postedAs).toBe('MEDIATOR');

  await page.reload();
  await expect(page.getByTestId('resume-draft-banner')).toBeVisible();
  await page.getByTestId('resume-draft-btn').click();
  await expect(page.getByTestId('wizard-step-title')).toHaveText('Property Location');
  await expect(page.getByTestId('location-state-input')).toHaveValue('Tamil Nadu');
});

test('District autocomplete renders backend district names, filters by state, selects, resets and shows an empty state', async ({ page }) => {
  test.setTimeout(60_000);
  const state = defaultApiState({ role: 'OWNER' });
  await installOwnerApiMock(page, state);
  await loginAsOwner(page);
  await page.goto('/owner/dashboard/add-property');
  await expect(page.getByTestId('post-property-wizard')).toBeVisible();

  // Step 1 minimum to reach Location
  await page.getByTestId('posted-as-owner').click();
  await page.getByTestId('property-type-Apartment').click();
  await page.getByTestId('bhk-2 BHK').click();
  await page.getByTestId('contact-phone-input').fill('9840123456');
  await page.getByTestId('contact-email-input').fill('owner@example.com');
  await page.getByTestId('wizard-next-btn').click();
  await expect(page.getByTestId('wizard-step-title')).toHaveText('Property Location');

  await page.getByTestId('location-state-input').fill('Tamil');
  await page.getByRole('button', { name: /Tamil Nadu/ }).first().click();
  await expect(page.getByTestId('location-state-input')).toHaveValue('Tamil Nadu');

  // Filtering + rendering: "co" lists named, non-blank options incl. Coimbatore
  const district = page.getByTestId('location-district-input');
  await district.fill('co');
  const options = page.getByTestId('location-district-option');
  await expect(options.first()).toBeVisible();
  await expect(options.filter({ hasText: 'Coimbatore' })).toHaveCount(1);
  const texts = await options.locator('p.font-medium').allInnerTexts();
  expect(texts.length).toBeGreaterThan(0);
  for (const t of texts) {
    expect(t.trim().length).toBeGreaterThan(0);
    expect(t.toLowerCase()).toContain('co');
  }

  // Every Tamil Nadu district is searchable by its full name
  for (const name of TAMIL_NADU_DISTRICTS) {
    await district.fill(name);
    await expect(options.filter({ hasText: new RegExp(`^${name}`) }).first()).toBeVisible();
  }

  // Keyboard: ArrowDown from input focuses first option, Enter selects it
  await district.fill('Coimb');
  await expect(options.filter({ hasText: 'Coimbatore' })).toBeVisible();
  await district.press('ArrowDown');
  await expect(options.first()).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(district).toHaveValue('Coimbatore');
  await expect(page.getByTestId('location-district-suggestions')).toHaveCount(0);

  // Empty results
  await district.fill('zzzq');
  await expect(page.getByTestId('location-district-empty')).toHaveText('No districts found');
  await expect(options).toHaveCount(0);

  // Select by click, then changing State clears the incompatible district
  await district.fill('co');
  await options.filter({ hasText: 'Coimbatore' }).click();
  await expect(district).toHaveValue('Coimbatore');
  await page.getByTestId('location-state-input').fill('Mahar');
  await page.getByRole('button', { name: /Maharashtra/ }).first().click();
  await expect(district).toHaveValue('');
  await district.fill('co');
  await expect(page.getByTestId('location-district-empty')).toHaveText('No districts found');

  // Mobile viewport: dropdown still renders readable names
  await page.setViewportSize({ width: 390, height: 844 });
  await district.fill('Pu');
  await expect(options.filter({ hasText: 'Pune' })).toBeVisible();
});
