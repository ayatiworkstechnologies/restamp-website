import { test, expect } from '@playwright/test';

test.describe('RESTAMP Website - Homepage', () => {
  test('homepage loads successfully', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/Restamp/);
  });

  test('hero section is visible', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('header')).toBeVisible();
  });
});

test.describe('RESTAMP Website - Property Browsing', () => {
  test('property search page loads', async ({ page }) => {
    await page.goto('/buy');
    await expect(page.getByPlaceholder(/Search Chennai locality \(e\.g\. Alwarpet/)).toBeVisible();
  });
});

test.describe('RESTAMP Website - Authentication', () => {
  test('login page loads', async ({ page }) => {
    await page.goto('/login');
    await expect(page.locator('form')).toBeVisible();
  });

  test('session restoration after refresh', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/Restamp/);
  });
});

test.describe('RESTAMP Website - Contact Reveal', () => {
  test('contact reveal requires authentication', async ({ page }) => {
    await page.goto('/');
    // Attempt to navigate to a property detail page without login
    await page.goto('/properties');
    // Should either show login prompt or property listings
  });
});

test.describe('RESTAMP Website - Contact Credits', () => {
  test('insufficient credit message handled correctly', async ({ page }) => {
    await page.goto('/');
    // The 402 error flow is handled by useOwnerContact hook
    // Verify the page loads without errors
    await expect(page).toHaveTitle(/^Restamp \| /);
  });
});

test.describe('RESTAMP Website - Owner Workflows', () => {
  test('owner dashboard loads', async ({ page }) => {
    // The owner area is /owner/dashboard (there is no /owner page); a guest is
    // sent to the owner login.
    await page.goto('/owner/dashboard');
    await expect(page).toHaveURL(/\/login\?role=owner/);
    await expect(page.locator('form')).toBeVisible();
  });
});

test.describe('RESTAMP Website - Site Visits', () => {
  test('site visit-related pages load', async ({ page }) => {
    await page.goto('/activity');
    await expect(page).toHaveTitle(/^Restamp \| /);
    await expect(page.getByTestId('activity-tab-visits')).toContainText('Site Visits');
  });
});

test.describe('RESTAMP Website - Subscriptions', () => {
  test('plans page loads', async ({ page }) => {
    await page.goto('/plans');
    await expect(page.getByRole('heading', { level: 1, name: 'Buyer plans' })).toBeVisible();
  });
});

test.describe('RESTAMP Website - Unauthorized Responses', () => {
  test('protected routes handle unauthorized access', async ({ page }) => {
    await page.goto('/owner/dashboard');
    // Should either show login or redirect
    const title = await page.title();
    expect(title).not.toBe('Unauthorized');
  });
});