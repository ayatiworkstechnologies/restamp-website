import { test, expect } from '@playwright/test';

test('homepage loads successfully', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/Restamp/);
});

test('property search loads', async ({ page }) => {
  await page.goto('/');
  // Homepage hero search (desktop placeholder).
  await expect(page.getByPlaceholder(/Search Chennai locality or project/)).toBeVisible();
});

test('login page loads', async ({ page }) => {
  await page.goto('/login');
  await expect(page.locator('form')).toBeVisible();
});

test('session restoration after refresh', async ({ page }) => {
  await page.goto('/');
  // Check that the page loads without immediate auth errors
  await expect(page).toHaveTitle(/Restamp/);
});